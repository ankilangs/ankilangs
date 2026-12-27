"""The services outside of the app: e-mail and GitHub login. Tests use fakes."""

import json
import smtplib
import ssl
import urllib.request
from dataclasses import dataclass, field
from email.message import EmailMessage
from typing import Any, Protocol
from urllib.parse import urlencode

TIMEOUT_SECONDS = 10


class LoginError(Exception):
    pass


class Mailer(Protocol):
    def send(self, to: str, subject: str, text: str) -> None: ...


class GithubLogin(Protocol):
    def url(self, state: str) -> str: ...

    def user(self, code: str) -> tuple[str, int]:
        """The GitHub login name, and the number that never changes. Raises `LoginError`."""
        ...


# "none" is for a server on the same machine.
SMTP_PORTS = {"starttls": 587, "tls": 465, "none": 25}


@dataclass(frozen=True)
class Smtp:
    """The settings, and a `Mailer`."""

    host: str
    port: int
    security: str
    user: str
    password: str = field(repr=False)
    sender: str

    def send(self, to: str, subject: str, text: str) -> None:
        message = EmailMessage()
        message["From"], message["To"] = self.sender, to
        message["Subject"] = subject
        message.set_content(text)
        context = ssl.create_default_context()
        address, timeout = (self.host, self.port), TIMEOUT_SECONDS
        server: smtplib.SMTP
        if self.security == "tls":
            server = smtplib.SMTP_SSL(*address, timeout=timeout, context=context)
        else:
            server = smtplib.SMTP(*address, timeout=timeout)
        with server:
            if self.security == "starttls":
                server.starttls(context=context)
            if self.user:
                server.login(self.user, self.password)
            server.send_message(message)


@dataclass(frozen=True)
class Github:
    client_id: str
    client_secret: str = field(repr=False)
    redirect_uri: str

    def url(self, state: str) -> str:
        query = {
            "client_id": self.client_id,
            "redirect_uri": self.redirect_uri,
            "state": state,
        }
        return f"https://github.com/login/oauth/authorize?{urlencode(query)}"

    def user(self, code: str) -> tuple[str, int]:
        secret = {"client_id": self.client_id, "client_secret": self.client_secret}
        token = self._call(
            "https://github.com/login/oauth/access_token", {**secret, "code": code}
        ).get("access_token")
        if not token:
            raise LoginError("GitHub refused the login. Try again.")
        user = self._call("https://api.github.com/user", token=str(token))
        if not user.get("login") or not user.get("id"):
            raise LoginError("GitHub sent no user.")
        return str(user["login"]), int(user["id"])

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
