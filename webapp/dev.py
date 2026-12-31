"""`make dev`: the server and the UI for tests on this computer, with data and users."""

import argparse
import hashlib
import os
import shutil
import signal
import socket
import subprocess
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

from al_tools import data_files
from webapp.dev_examples import add_changes, add_feedback
from webapp.server.__main__ import _import
from webapp.server.accounts import Accounts
from webapp.server.audio import MediaStore
from webapp.server.config import Config
from webapp.server.store import Store

FOLDER = Path("webapp-data-dev")
SOURCE = Path("src")
UI = Path("webapp/ui")
SERVER_PORT, UI_PORT = 8000, 5173  # also in webapp/ui/vite.config.ts
SERVER_URL = f"http://localhost:{SERVER_PORT}"
UI_URL = f"http://localhost:{UI_PORT}"
USERS = (
    ("Ada", "admin", []),
    ("Ana", "reviewer", ["es_es"]),
    ("Dieter", "reviewer", ["de_de"]),
    ("Pari", "reviewer", ["fa_ir"]),
)
IMPORTED = "imported.sha256"  # which data the database was made from
# So that deleted examples do not come back
WITH_FEEDBACK = "feedback.added"
WITH_CHANGES = "changes.added"


def _fingerprint(source: Path) -> str:
    data = source / "data"
    files = [data / data_files.CONCEPTS_FILE]
    for folder in data_files.FOLDERS:
        files += sorted((data / folder).glob("*.json"))
    result = hashlib.sha256()
    for file in files:
        result.update(f"{file.relative_to(data)}\n".encode())
        result.update(file.read_bytes())
    return result.hexdigest()


def _accounts(folder: Path) -> Accounts:
    store = Store(folder / "ankilangs.sqlite", MediaStore(folder / "media"))
    return Accounts(store, None, UI_URL)


def prepare(folder: Path, *, empty: bool = False, source: Path = SOURCE) -> list[str]:
    """Make the data if there is none. Returns the lines to print: users and links."""
    lines = []
    if not (folder / "ankilangs.sqlite").exists():
        # Elsewhere first: if somebody stops the import, no half of the data stays.
        new = folder.with_name(folder.name + ".new")
        shutil.rmtree(new, ignore_errors=True)
        new.mkdir(parents=True)
        if not empty:
            print(f"Importing {source}/ into {folder}/ ...", flush=True)
            _import(Config(new), source)
            (new / IMPORTED).write_text(_fingerprint(source))
        accounts = _accounts(new)
        for name, role, locales in USERS:
            accounts.create(name, locales, role)
        accounts.store.conn.close()
        if folder.exists():
            folder.rmdir()  # only an empty folder: never delete the files of somebody
        new.rename(folder)
    imported = folder / IMPORTED
    if imported.exists() and imported.read_text() != _fingerprint(source):
        lines += [
            f"WARNING: {source}/data changed after the import. To import it again",
            "(this deletes your test changes): make clean dev",
            "",
        ]
    accounts = _accounts(folder)
    # Only for data that we made here, never for a copy of real data.
    if imported.exists() and not (folder / WITH_FEEDBACK).exists():
        add_feedback(accounts.store)
        (folder / WITH_FEEDBACK).touch()
    if imported.exists() and not (folder / WITH_CHANGES).exists():
        print("Adding example changes ...", flush=True)
        add_changes(accounts.store, accounts.all())
        (folder / WITH_CHANGES).touch()
    lines.append("Open a link to sign in:")
    for account in accounts.all():
        about = " ".join([account["role"], *account["locales"]])
        link = accounts.login_link(account["id"])
        lines.append(f"  {account['name']:<8} {about:<15} {link}")
    accounts.store.conn.close()
    return lines


def _in_use(port: int) -> bool:
    try:
        socket.create_connection(("localhost", port), timeout=1).close()
    except OSError:
        return False
    return True


def _answers(url: str) -> bool:
    try:
        urllib.request.urlopen(url, timeout=2).close()
    except (urllib.error.URLError, OSError):
        return False
    return True


def _run(folder: Path, lines: list[str]) -> int:
    """Both servers until Ctrl-C, or until one of them stops."""
    env = {
        **os.environ,
        "AL_DATA_DIR": str(folder.resolve()),
        "AL_PUBLIC_URL": SERVER_URL,
        "AL_UI_URL": UI_URL,
    }
    server = [sys.executable, "-m", "webapp.server", "serve"]
    server += ["--port", str(SERVER_PORT)]
    # Not `npm run dev`: npm does not always stop its child.
    vite = [str((UI / "node_modules/.bin/vite").resolve())]
    vite += ["--port", str(UI_PORT), "--strictPort", "--clearScreen", "false"]
    processes: list[subprocess.Popen] = []
    signal.signal(signal.SIGTERM, lambda *_: sys.exit(0))
    try:
        processes.append(subprocess.Popen(server, env=env))
        processes.append(subprocess.Popen(vite, env=env, cwd=UI))
        ready = False
        while all(p.poll() is None for p in processes):
            if not ready and _answers(f"{SERVER_URL}/api/health") and _answers(UI_URL):
                ready = True
                text = [f"AnkiLangs: {UI_URL}   Data: {folder}/", "", *lines]
                print("\n" + "\n".join([*text, "", "Ctrl-C stops all."]), flush=True)
            time.sleep(0.3)
        return 1
    except KeyboardInterrupt:
        return 0
    finally:
        for process in processes:
            if process.poll() is None:
                process.terminate()
        for process in processes:
            try:
                process.wait(timeout=5)
            except subprocess.TimeoutExpired:
                process.kill()


def main() -> int:
    parser = argparse.ArgumentParser(prog="webapp.dev", description=__doc__)
    parser.add_argument("--empty", action="store_true", help="Users, but no data")
    parser.add_argument("--data", type=Path, help="Another folder for the data")
    args = parser.parse_args()
    for port in (SERVER_PORT, UI_PORT):
        if _in_use(port):
            sys.exit(f"Port {port} is in use. Stop the other server first.")
    folder = args.data or FOLDER / ("empty" if args.empty else "full")
    return _run(folder, prepare(folder, empty=args.empty))


if __name__ == "__main__":
    sys.exit(main())
