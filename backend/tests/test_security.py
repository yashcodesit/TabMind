"""Pairing, request budget and privacy regression checks."""
import asyncio
import json

import httpx
import pytest

from backend.app import security
from backend.app.config import EXTENSION_ORIGIN
from backend.app.main import app


def call(method, path, **kwargs):
    async def send():
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app),
                                     base_url="http://127.0.0.1:8000") as client:
            return await client.request(method, path, **kwargs)
    return asyncio.run(send())


@pytest.mark.parametrize("path", ["/cluster", "/preprocess", "/vectorize"])
def test_requires_pairing_before_parsing(path):
    response = call("POST", path, headers={"Content-Type": "application/json"}, content="private")
    assert response.status_code == 401
    assert "private" not in response.text


def test_ticket_authenticates_one_request():
    nonce = "a" * 64
    headers = {"Origin": EXTENSION_ORIGIN}
    pair = call("GET", "/pair?nonce=" + nonce, headers=headers)
    assert pair.headers["cache-control"] == "no-store"
    assert pair.headers["access-control-allow-origin"] == EXTENSION_ORIGIN
    ticket = pair.json()["ticket"]
    assert pair.json()["proof"] == security.sign(f"server:{nonce}:{ticket}".encode())
    body = json.dumps({"tabs": [{"id": 1, "title": "React hooks"}]}).encode()
    headers.update({"Content-Type": "application/json", "X-TabMind-Ticket": ticket,
                    "X-TabMind-Proof": security.sign(b"cluster:" + ticket.encode() + b":" + body)})
    assert call("POST", "/cluster", headers=headers, content=body).status_code == 200
    assert call("POST", "/cluster", headers=headers, content=body).status_code == 401


def test_pairing_scope_and_request_budget(monkeypatch):
    assert call("GET", "/pair", headers={"Origin": "https://example.org"}).status_code == 403
    assert call("GET", "/pair?nonce=invalid").status_code == 400
    monkeypatch.setattr(security, "MAX_BYTES", 4)
    assert call("POST", "/cluster", json={"tabs": []}).status_code == 413
    monkeypatch.setattr(security, "MAX_ACTIVE", 0)
    assert call("POST", "/cluster", json={}).status_code == 503
