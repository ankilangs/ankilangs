"""The app with a small set of data, a real database, and fakes for the outside services."""

import re
import subprocess
from dataclasses import dataclass, field
from datetime import datetime, timedelta, timezone
from itertools import count
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from al_tools.model import SentenceDeck, SentenceNote
from tests.cards.builder import Builder
from webapp.server.app import create_app
from webapp.server.config import Config
from webapp.server.outside import LoginError

URL = "http://localhost:8000"


@dataclass
class FakeClock:
    now: datetime = datetime(2026, 1, 1, 12, tzinfo=timezone.utc)

    def __call__(self) -> datetime:
        return self.now

    def wait(self, **time: float) -> None:
        self.now += timedelta(**time)


@dataclass
class FakeMailer:
    sent: list[tuple[str, str]] = field(default_factory=list)

    def send(self, to: str, subject: str, text: str) -> None:
        self.sent.append((to, text))


class FakeGithub:
    def url(self, state: str) -> str:
        return f"https://github.example/?state={state}"

    def user(self, code: str) -> tuple[str, int]:
        """The code is the name, and the number if it is not 1: `omar.2`"""
        if code == "bad":
            raise LoginError("no")
        name, _, number = code.partition(".")
        return name, int(number or 1)


class Person:
    """A signed-in browser."""

    _ids = count(1)

    def __init__(self, server: "Server", account: str = "") -> None:
        self.server = server
        self.http = TestClient(server.app, base_url=URL, headers={"Origin": URL})
        self.id = account
        if account:
            link = server.accounts.login_link(account)
            answer = self.http.post("/api/login/link", json={"token": token_of(link)})
            assert answer.status_code == 204

    def get(self, path: str):
        answer = self.http.get(f"/api/{path}")
        assert answer.status_code == 200, answer.text
        return answer.json()

    def send(self, *ops: dict, status: int = 200, **more):
        body = {"id": f"change-{next(self._ids):04}", "title": "Test", "ops": ops}
        answer = self.http.post("/api/changes", json=body | more)
        assert answer.status_code == status, answer.text
        return answer.json()

    def fails(self, *ops: dict, status: int = 422) -> dict:
        (error,) = self.send(*ops, status=status)["errors"]
        return error

    def undo(self, change: str, status: int = 200):
        body = {"id": f"change-{next(self._ids):04}"}
        answer = self.http.post(f"/api/changes/{change}/undo", json=body)
        assert answer.status_code == status, answer.text
        return answer.json()

    def upload(self, audio: bytes, status: int = 201):
        answer = self.http.post("/api/audio", content=audio)
        assert answer.status_code == status, answer.text
        return answer.json()


def token_of(text: str) -> str:
    found = re.search(r"/login#(\S+)", text)
    assert found
    return found[1]


class Server:
    def __init__(self, folder: Path, **config) -> None:
        self.clock, self.mailer = FakeClock(), FakeMailer()
        self.config = Config(folder, URL, **config)
        self.app = create_app(
            self.config, mailer=self.mailer, github=FakeGithub(), clock=self.clock
        )
        self.store, self.accounts = self.app.state.store, self.app.state.accounts

    def person(self, name: str, *locales: str, role: str = "reviewer") -> Person:
        account = self.accounts.create(name, list(locales), role)
        self.accounts.update(account["id"], rights_confirmed_at="2026-01-01")
        return Person(self, account["id"])

    def visitor(self) -> Person:
        return Person(self)

    @property
    def data(self):
        return self.store.data

    def word(self, locale: str, text: str):
        (word,) = [
            w for w in self.data.words.values() if (w.locale, w.text) == (locale, text)
        ]
        return word


def small_data():
    """c0001 sky and c0002 heaven share a word in German and Spanish."""
    b = Builder("en_us", "es_es")
    b.deck("de_es", "de_de", "es_es")
    b.deck("en_de", "en_us", "de_de")
    b.concept("the sky", en_us="the sky", de_de="der Himmel", es_es="el cielo /ˈθjelo/")
    b.concept("heaven", en_us="heaven", de_de="der Himmel", es_es="el cielo /ˈθjelo/")
    b.concept("the ship", en_us="the ship", de_de="das Schiff", es_es="el barco")
    b.concept("the cat", en_us="the cat", de_de="die Katze", es_es="el gato")
    b.data.sentence_decks = {
        "es_gaps": SentenceDeck(
            "es_gaps",
            "gap",
            "Spanish (EN to ES) | Gaps | AnkiLangs.org",
            "en_us",
            "es_es",
            {
                "s0001": SentenceNote(
                    "s0001",
                    "guid-1",
                    {
                        "sentence": "Madrid {es} la capital.",
                        "translation": "Madrid is the capital.",
                    },
                )
            },
        ),
        "en_words": SentenceDeck(
            "en_words",
            "word",
            "English | Words | AnkiLangs.org",
            "en_us",
            "en_us",
            {
                "s0002": SentenceNote(
                    "s0002",
                    "guid-2",
                    {
                        "word": "fox",
                        "definition": "a wild animal",
                        "sentence_1": "A {fox} ran away.",
                    },
                )
            },
        ),
    }
    b.data.media = {w.audio: f"hash of {w.audio}" for w in b.data.words.values()}
    return b.data


@pytest.fixture
def server(tmp_path):
    server = Server(tmp_path)
    server.store.fill(small_data())
    return server


@pytest.fixture
def admin(server):
    return server.person("Ada", "en_us", role="admin")


@pytest.fixture
def ana(server):
    """Reviewer for Spanish."""
    return server.person("Ana", "es_es")


def _sound(*args: str) -> bytes:
    command = ["ffmpeg", "-v", "error", *args, "-f", "wav", "pipe:1"]
    return subprocess.run(command, capture_output=True, check=True).stdout


@pytest.fixture(scope="session")
def recording() -> bytes:
    """0.5 s silence, 0.8 s quiet tone, 0.7 s silence."""
    tone = "sine=frequency=300:duration=0.8,volume=0.5,adelay=500,apad=pad_dur=0.7"
    return _sound("-f", "lavfi", "-i", tone)


@pytest.fixture(scope="session")
def silence() -> bytes:
    return _sound("-f", "lavfi", "-i", "anullsrc=r=24000:cl=mono", "-t", "1")
