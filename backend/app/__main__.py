"""Start from the repository root with python -m backend.app."""

import uvicorn

from .config import HOST, PORT
from .main import app

if __name__ == "__main__":
    uvicorn.run(app, host=HOST, port=PORT, access_log=False, proxy_headers=False)
