"""Commands of the server: `python -m webapp.server --help`."""

import argparse
import shutil
import sys
from pathlib import Path

from al_tools import data_files
from al_tools.import_csv import import_csv
from al_tools.registry import DeckRegistry
from webapp.server.accounts import Accounts
from webapp.server.app import create_app
from webapp.server.audio import MediaStore
from webapp.server.config import Config
from webapp.server.store import Store


def _store(config: Config) -> Store:
    return Store(
        config.data_dir / "ankilangs.sqlite", MediaStore(config.data_dir / "media")
    )


def _import(config: Config, source: Path, decks: Path) -> None:
    """Fill an empty database from the CSV files, or from the copy in Git (restore)."""
    store = _store(config)
    data_dir = source / "data"
    if data_files.exists(data_dir):
        data = data_files.read(data_dir)
    else:
        pairs = {
            d.deck_id: (d.source_locale, d.target_locale)
            for d in DeckRegistry(decks).by_type("625")
        }
        data, _ = import_csv(data_dir, pairs, source / "media/audio")
    store.fill(data)
    for folder, target in (("audio", store.media.audio), ("imgs", store.media.images)):
        for file in sorted((source / "media" / folder).rglob("*")):
            if file.is_file() and (folder == "imgs" or file.name in data.media):
                shutil.copyfile(file, target / file.name)
    print(f"{len(data.concepts)} concepts, {len(data.words)} words")


def main() -> int:
    parser = argparse.ArgumentParser(prog="webapp.server")
    commands = parser.add_subparsers(dest="command", required=True)
    serve = commands.add_parser("serve", help="Start the server")
    serve.add_argument("--host", default="127.0.0.1")
    serve.add_argument("--port", type=int, default=8000)
    serve.add_argument(
        "--proxy", default="", help="Trust the client address from this proxy (IP or *)"
    )
    load = commands.add_parser("import", help=_import.__doc__)
    load.add_argument("--source", type=Path, default=Path("src"))
    load.add_argument("--decks", type=Path, default=Path("decks.yaml"))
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
        )
    elif args.command == "import":
        _import(config, args.source, args.decks)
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
