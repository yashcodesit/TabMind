"""Start from the repository root with python -m backend.app."""

import uvicorn

from .config import HOST, PORT
from .main import app
from .security import PAIRING_CODE

if __name__ == "__main__":
    print("TabMind pairing code (private, valid until restart):", PAIRING_CODE, flush=True)
    uvicorn.run(app, host=HOST, port=PORT, access_log=False, proxy_headers=False, limit_concurrency=16)
