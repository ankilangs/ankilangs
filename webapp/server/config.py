"""Settings from environment variables, see webapp/README.md."""

import os
from collections.abc import Mapping
from dataclasses import dataclass, field
from pathlib import Path
from urllib.parse import urlparse


@dataclass(frozen=True)
class Config:
    data_dir: Path
    public_url: str = "http://localhost:8000"
    ui_url: str = ""  # for login links, if Vite serves the UI
    admins: frozenset[str] = frozenset()  # GitHub logins, lower case
    github_client_id: str = ""
    github_client_secret: str = field(default="", repr=False)
    smtp_url: str = field(default="", repr=False)
    mail_from: str = ""
    notify: tuple[str, ...] = ()  # who gets an e-mail about changes
    operator: str = ""
    contact: str = ""
    version: str = "dev"
    ui_dir: Path = Path("webapp/ui/dist")
    source_dir: Path = Path("src")
    decks_file: Path = Path("decks.yaml")

    @property
    def https(self) -> bool:
        return self.public_url.startswith("https://")

    @property
    def host(self) -> str:
        return urlparse(self.public_url).netloc

    @staticmethod
    def from_env(env: Mapping[str, str] = os.environ) -> "Config":
        def secret(name: str) -> str:
            """Docker secrets are files."""
            if path := env.get(f"{name}_FILE"):
                return Path(path).read_text().strip()
            return env.get(name, "")

        admins = env.get("AL_ADMINS", "").replace(",", " ").split()
        config = Config(
            data_dir=Path(env.get("AL_DATA_DIR", "webapp-data")),
            public_url=env.get("AL_PUBLIC_URL", Config.public_url).rstrip("/"),
            ui_url=env.get("AL_UI_URL", "").rstrip("/"),
            admins=frozenset(a.lower() for a in admins),
            github_client_id=env.get("AL_GITHUB_CLIENT_ID", ""),
            github_client_secret=secret("AL_GITHUB_CLIENT_SECRET"),
            smtp_url=secret("AL_SMTP_URL"),
            mail_from=env.get("AL_MAIL_FROM", ""),
            notify=tuple(env.get("AL_NOTIFY", "").replace(",", " ").split()),
            operator=env.get("AL_OPERATOR", ""),
            contact=env.get("AL_CONTACT", ""),
            version=env.get("AL_VERSION", "dev"),
            ui_dir=Path(env.get("AL_UI_DIR", str(Config.ui_dir))),
            source_dir=Path(env.get("AL_SOURCE_DIR", str(Config.source_dir))),
        )
        if config.https and not (config.operator and config.contact):
            raise ValueError(
                "A public server needs a privacy notice: set AL_OPERATOR and AL_CONTACT"
            )
        if config.smtp_url and not config.mail_from:
            raise ValueError("AL_SMTP_URL needs AL_MAIL_FROM")
        if config.notify and not config.smtp_url:
            raise ValueError("AL_NOTIFY needs AL_SMTP_URL")
        return config
