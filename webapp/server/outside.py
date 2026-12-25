"""The services outside of the app: e-mail and GitHub login. Tests use fakes."""

import json
import smtplib
import ssl
import urllib.request
from dataclasses import dataclass
from email.message import EmailMessage
from typing import Any, Protocol
from urllib.parse import unquote, urlencode, urlparse

TIMEOUT_SECONDS = 10


class LoginError(Exception):
    pass


class Mailer(Protocol):
    def send(self, to: str, subject: str, text: str) -> None: ...


class GithubLogin(Protocol):
    def url(self, state: str) -> str: ...

    def user(self, code: str) -> str:
        """The GitHub login name. Raises `LoginError`."""
        ...


@dataclass(frozen=True)
class SmtpMailer:
    """`smtps://user:password@host:465` or `smtp://user:password@host:587` (STARTTLS)."""

    url: str
    sender: str

    def send(self, to: str, subject: str, text: str) -> None:
        message = EmailMessage()
        message["From"], message["To"] = self.sender, to
        message["Subject"] = subject
        message.set_content(text)
        url = urlparse(self.url)
        host, context = url.hostname or "", ssl.create_default_context()
        server: smtplib.SMTP
        if url.scheme == "smtps":
            server = smtplib.SMTP_SSL(
                host, url.port or 465, timeout=TIMEOUT_SECONDS, context=context
            )
        else:
            server = smtplib.SMTP(host, url.port or 587, timeout=TIMEOUT_SECONDS)
        with server:
            if url.scheme != "smtps":
                server.starttls(context=context)
            if url.username:
                server.login(unquote(url.username), unquote(url.password or ""))
            server.send_message(message)


@dataclass(frozen=True)
class Github:
    client_id: str
    client_secret: str
    redirect_uri: str

    def url(self, state: str) -> str:
        query = {
            "client_id": self.client_id,
            "redirect_uri": self.redirect_uri,
            "state": state,
        }
        return f"https://github.com/login/oauth/authorize?{urlencode(query)}"

    def user(self, code: str) -> str:
        secret = {"client_id": self.client_id, "client_secret": self.client_secret}
        token = self._call(
            "https://github.com/login/oauth/access_token", {**secret, "code": code}
        ).get("access_token")
        if not token:
            raise LoginError("GitHub refused the login. Try again.")
        user = self._call("https://api.github.com/user", token=str(token))
        if not user.get("login"):
            raise LoginError("GitHub sent no user.")
        return str(user["login"])

    @staticmethod
    def _call(
        url: str, data: dict[str, str] | None = None, token: str = ""
    ) -> dict[str, Any]:
        headers = {"Accept": "application/json", "User-Agent": "ankilangs"}
        if token:
            headers["Authorization"] = f"Bearer {token}"
        body = urlencode(data).encode() if data else None
        request = urllib.request.Request(url, data=body, headers=headers)
        try:
            with urllib.request.urlopen(request, timeout=TIMEOUT_SECONDS) as response:
                answer = json.load(response)
        except (OSError, ValueError) as e:
            raise LoginError("GitHub did not answer. Try again.") from e
        return answer if isinstance(answer, dict) else {}
