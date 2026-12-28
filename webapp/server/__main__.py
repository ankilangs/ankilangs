"""Commands of the server: `python -m webapp.server --help`."""

import argparse
import shutil
import sys
from pathlib import Path

from al_tools import data_files
from webapp.server.accounts import Accounts
from webapp.server.app import create_app
from webapp.server.audio import MediaStore
from webapp.server.config import Config
from webapp.server.store import Store


def _store(config: Config) -> Store:
    return Store(
        config.data_dir / "ankilangs.sqlite",
        MediaStore(config.data_dir / "media"),
        source_dir=config.source_dir,
    )


def _import(config: Config, source: Path, with_checks: bool = True) -> None:
    """Fill an empty database from the copy in Git."""
    store = _store(config)
    data = data_files.read(source / "data")
    if not with_checks:
        data.checked.clear()
    store.fill(data)
    for folder, target in (("audio", store.media.audio), ("imgs", store.media.images)):
        for file in sorted((source / "media" / folder).rglob("*")):
            if file.is_file() and (folder == "imgs" or file.name in data.media):
                shutil.copyfile(file, target / file.name)
    print(f"{len(data.concepts)} concepts, {len(data.words)} words")


def _add_decks(config: Config, source: Path) -> None:
    """Add the decks with own notes that are in Git but not in the database."""
    store = _store(config)
    media = store.add_missing_decks(data_files.read(source / "data"))
    for file in sorted((source / "media/audio").rglob("*.mp3")):
        if file.name in media:
            shutil.copyfile(file, store.media.audio / file.name)
    print(f"{len(store.data.sentence_decks)} decks with own notes")


def main() -> int:
    parser = argparse.ArgumentParser(prog="webapp.server")
    commands = parser.add_subparsers(dest="command", required=True)
    serve = commands.add_parser("serve", help="Start the server")
    serve.add_argument("--host", default="127.0.0.1")
    serve.add_argument("--port", type=int, default=8000)
    serve.add_argument(
        "--proxy", default="", help="Trust the client address from these proxies"
    )
    load = commands.add_parser("import", help=_import.__doc__)
    load.add_argument("--source", type=Path, default=Path("src"))
    add = commands.add_parser("add-decks", help=_add_decks.__doc__)
    add.add_argument("--source", type=Path, default=Path("src"))
    commands.add_parser("local-admin", help="Login link for an admin on this computer")
    backup = commands.add_parser("backup", help="Copy the database, one file per day")
    backup.add_argument("--keep", type=int, default=14)
    args = parser.parse_args()
    config = Config.from_env()

    if args.command == "serve":
        import uvicorn

        uvicorn.run(
            create_app(config),
            host=args.host,
            port=args.port,
            proxy_headers=bool(args.proxy),
            forwarded_allow_ips=args.proxy or None,
            server_header=False,
            # It would save IP addresses, and the codes of the GitHub login.
            access_log=False,
        )
    elif args.command == "import":
        _import(config, args.source)
    elif args.command == "add-decks":
        _add_decks(config, args.source)
    elif args.command == "local-admin":
        if config.https:
            sys.exit("Admins of a public server sign in with GitHub (AL_ADMINS)")
        accounts = Accounts(_store(config), None, config.public_url)
        admins = [a for a in accounts.all() if a["role"] == "admin"]
        admin = admins[0] if admins else accounts.create("Admin", [], "admin")
        print(accounts.login_link(admin["id"]))
    elif args.command == "backup":
        print(_store(config).backup(config.data_dir / "backups", args.keep))
    return 0


if __name__ == "__main__":
    sys.exit(main())
