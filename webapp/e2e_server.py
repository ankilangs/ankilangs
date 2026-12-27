"""The app with a copy of the real data in a temporary folder, for the browser tests.

Prints one JSON line with login links when it is ready.
"""

import json
import os
import sys
import tempfile
from pathlib import Path

import uvicorn

from webapp.server.__main__ import _import
from webapp.server.app import create_app
from webapp.server.config import Config


def main() -> None:
    port = int(os.environ.get("E2E_PORT", "8123"))
    with tempfile.TemporaryDirectory() as folder:
        config = Config(Path(folder), f"http://localhost:{port}")
        _import(config, Path("src"))
        app = create_app(config)
        accounts = app.state.accounts

        def link(name: str, *locales: str, role: str = "reviewer") -> dict[str, str]:
            id_ = accounts.create(name, list(locales), role)["id"]
            return {"id": id_, "link": accounts.login_link(id_)}

        ready = {
            "url": config.public_url,
            "admin": link("Ada", role="admin"),
            # Their settings change during a test.
            "admins": [link(f"Ben {i}", role="admin") for i in range(2)],
            "reviewers": [link(f"Ana {i}", "es_es") for i in range(6)],
            "persian": link("Pari", "fa_ir"),
        }
        Path(os.environ["E2E_INFO"]).write_text(json.dumps(ready))
        print("ready", flush=True)
        uvicorn.run(app, port=port, log_level="warning")


if __name__ == "__main__":
    sys.exit(main())
