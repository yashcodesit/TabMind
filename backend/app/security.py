"""Ephemeral local pairing and bounded request processing."""
import asyncio
import hmac
import re
import secrets
import time

from fastapi import Request
from fastapi.responses import JSONResponse

PAIRING_CODE = secrets.token_hex(32)
MAX_BYTES = 8 * 1024 * 1024  # Includes JSON escaping for 500 Unicode-rich tabs.
MAX_ACTIVE = 2
_active = 0
_challenges: dict[str, float] = {}


def sign(data: bytes) -> str:
    return hmac.digest(PAIRING_CODE.encode(), data, "sha256").hex()


def challenge(nonce: str):
    if not re.fullmatch("[0-9a-f]{64}", nonce):
        return JSONResponse({}, 400)
    now = time.monotonic()
    for key in list(_challenges):
        if _challenges[key] <= now:
            del _challenges[key]
    if len(_challenges) >= 128:
        return JSONResponse({}, 429)
    # Include server randomness so repeating a client nonce cannot replay a POST.
    ticket = secrets.token_hex(32)
    _challenges[ticket] = now + 30
    return JSONResponse({"ticket": ticket, "proof": sign(f"server:{nonce}:{ticket}".encode())},
                        headers={"Cache-Control": "no-store"})


async def bounded_post(request: Request, call_next):
    global _active
    if _active >= MAX_ACTIVE:
        return JSONResponse({"detail": "Server busy."}, 503)
    _active += 1
    try:
        body = bytearray()
        try:
            async with asyncio.timeout(10):
                async for chunk in request.stream():
                    if len(body) + len(chunk) > MAX_BYTES:
                        return JSONResponse({"detail": "Request too large."}, 413)
                    body.extend(chunk)
        except TimeoutError:
            return JSONResponse({"detail": "Read timed out."}, 408)

        ticket = request.headers.get("x-tabmind-ticket", "")
        if ticket:
            expiry = _challenges.pop(ticket, 0)
            expected = sign(b"cluster:" + ticket.encode() + b":" + body)
            valid = (request.url.path == "/cluster" and expiry > time.monotonic()
                     and hmac.compare_digest(expected.encode(), request.headers.get("x-tabmind-proof", "").encode()))
        else:
            valid = hmac.compare_digest(PAIRING_CODE.encode(), request.headers.get("x-tabmind-key", "").encode())
        if not valid:
            return JSONResponse({"detail": "Pair with the running server."}, 401)
        # Replay only the bounded, authenticated bytes for FastAPI's JSON parser.
        request._body = bytes(body)
        return await call_next(request)
    finally:
        _active -= 1
