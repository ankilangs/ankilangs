"""Settings from environment variables, see webapp/README.md."""

import os
from collections.abc import Mapping
from dataclasses import dataclass, field
from pathlib import Path
from urllib.parse import urlparse

from webapp.server.outside import SMTP_PORTS, Smtp


@dataclass(frozen=True)
class Config:
    data_dir: Path
    public_url: str = "http://localhost:8000"
    ui_url: str = ""  # for login links, if Vite serves the UI
    admins: frozenset[str] = frozenset()  # GitHub logins, lower case
    github_client_id: str = ""
    github_client_secret: str = field(default="", repr=False)
    smtp: Smtp | None = None
    mail_to: tuple[str, ...] = ()  # who gets an e-mail about changes
    operator: str = ""
    contact: str = ""
    version: str = "dev"
    ui_dir: Path = Path("webapp/ui/dist")
    source_dir: Path = Path("src")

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
            smtp=_smtp(env, secret("AL_SMTP_PASSWORD")),
            mail_to=tuple(env.get("AL_MAIL_TO", "").replace(",", " ").split()),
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
        if config.mail_to and not config.smtp:
            raise ValueError("AL_MAIL_TO needs AL_SMTP_HOST")
        return config


def _smtp(env: Mapping[str, str], password: str) -> Smtp | None:
    """An empty variable is the same as none."""
    host, sender = env.get("AL_SMTP_HOST", ""), env.get("AL_MAIL_FROM", "")
    if not host:
        return None
    if not sender:
        raise ValueError("AL_SMTP_HOST needs AL_MAIL_FROM")
    security = env.get("AL_SMTP_SECURITY") or "starttls"
    if security not in SMTP_PORTS:
        raise ValueError(f"AL_SMTP_SECURITY must be one of: {', '.join(SMTP_PORTS)}")
    port = env.get("AL_SMTP_PORT") or SMTP_PORTS[security]
    user = env.get("AL_SMTP_USER", "")
    if bool(user) != bool(password):
        raise ValueError("AL_SMTP_USER and AL_SMTP_PASSWORD belong together")
    if (
        password
        and security == "none"
        and host not in ("localhost", "127.0.0.1", "::1")
    ):
        raise ValueError(
            "AL_SMTP_SECURITY=none sends AL_SMTP_PASSWORD without encryption"
        )
    return Smtp(host, int(port), security, user, password, sender)
