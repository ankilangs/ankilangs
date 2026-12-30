"""The app with fixed test data in a temporary folder, for the browser tests.

The data is `webapp/e2e_data/`, or the folder in `E2E_SOURCE`: the pictures for the website show the real data.

Writes the login links to the file `E2E_INFO` when it is ready. The e-mails go to a Mailpit in
Docker, where the tests read them.
"""

import json
import os
import signal
import subprocess
import sys
import tempfile
from collections.abc import Iterator
from contextlib import contextmanager
from datetime import timedelta
from pathlib import Path

import uvicorn

from webapp.server import feedback, notify
from webapp.server.__main__ import _import
from webapp.server.app import create_app
from webapp.server.config import Config
from webapp.server.outside import Smtp

MAILPIT = "axllent/mailpit:v1.35.1"
ADMIN_MAIL = "admin@example.org"


def _docker(*args: str, check: bool = True) -> str:
    done = subprocess.run(["docker", *args], capture_output=True, text=True)
    if check and done.returncode:
        sys.exit(f"The browser tests need Docker for Mailpit: {done.stderr}")
    return done.stdout


@contextmanager
def mailpit(name: str) -> Iterator[tuple[int, int]]:
    """A mail server that keeps all e-mails. Gives its ports for SMTP and for HTTP."""
    _docker("rm", "--force", name, check=False)  # from a run that was killed
    ports = [x for p in (1025, 8025) for x in ("--publish", f"127.0.0.1::{p}")]
    _docker("run", "--detach", "--rm", "--name", name, *ports, MAILPIT)
    try:
        smtp, http = (
            int(_docker("port", name, str(p)).split(":")[-1]) for p in (1025, 8025)
        )
        yield smtp, http
    finally:
        _docker("rm", "--force", name, check=False)


def main() -> None:
    # Playwright stops the server with this signal. Then `finally` must run.
    signal.signal(signal.SIGTERM, lambda *_: sys.exit(0))
    # The news for the admins come at once, not after half an hour.
    notify.QUIET, notify.EVERY_SECONDS = timedelta(seconds=1), 1
    feedback.SECONDS = 1
    port = int(os.environ.get("E2E_PORT", "8123"))
    with (
        tempfile.TemporaryDirectory() as folder,
        mailpit(f"ankilangs-e2e-{port}") as (smtp_port, mail_port),
    ):
        config = Config(
            Path(folder),
            f"http://localhost:{port}",
            smtp=Smtp("127.0.0.1", smtp_port, "none", "", "", "app@example.org"),
            mail_to=(ADMIN_MAIL,),
        )
        # A deck opens at the first card that nobody checked. New checks must not change the tests.
        source = Path(os.environ.get("E2E_SOURCE", "webapp/e2e_data"))
        _import(config, source, with_checks=False)
        app = create_app(config)
        accounts = app.state.accounts

        def link(name: str, *locales: str, role: str = "reviewer") -> dict[str, str]:
            id_ = accounts.create(name, list(locales), role)["id"]
            return {"id": id_, "link": accounts.login_link(id_)}

        ready = {
            "url": config.public_url,
            "mail": f"http://127.0.0.1:{mail_port}",
            "admin_mail": ADMIN_MAIL,
            "admin": link("Ada", role="admin"),
            # Who is for which test: see `Info` in webapp/ui/e2e/helpers.ts.
            "admins": [link(f"Ben {i}", role="admin") for i in range(3)],
            "reviewers": [link(f"Ana {i}", "es_es") for i in range(10)],
            "persian": link("Pari", "fa_ir"),
            "german": link("Dieter", "de_de"),
        }
        Path(os.environ["E2E_INFO"]).write_text(json.dumps(ready))
        print("ready", flush=True)
        uvicorn.run(app, port=port, log_level="warning")


if __name__ == "__main__":
    sys.exit(main())
