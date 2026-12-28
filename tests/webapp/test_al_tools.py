"""`al-tools pull` and `al-tools audio` with the real server."""

import threading
from http.server import BaseHTTPRequestHandler, HTTPServer

import pytest

from al_tools import data_files
from al_tools.app_client import (
    AppClient,
    AppError,
    create_deck,
    format_problems,
    http,
    make_audio,
    marked_locales,
    pull,
)
from tests.webapp.conftest import Person


def client(person: Person) -> AppClient:
    def send(method, path, body, content_type):
        headers = {"Content-Type": content_type} if body is not None else {}
        answer = person.http.request(method, path, content=body, headers=headers)
        return answer.status_code, answer.content

    return AppClient(send)


@pytest.fixture
def recorded(server, ana, recording):
    """All words without audio, except one with a recording."""
    with server.store.writing() as conn:
        conn.execute("UPDATE word SET audio = '', audio_for = '', audio_source = ''")
    server.store.forget()
    word = server.word("es_es", "el gato")
    upload = ana.upload(recording)["upload"]
    ana.send({"op": "set_audio", "word": word.id, "upload": upload, "old": ""})
    return server


def test_pull_gets_data_and_audio_and_removes_old_files(recorded, ana, tmp_path):
    app = client(recorded.visitor())  # the data is public
    source = tmp_path / "src"
    other = source / "media/audio/es_ES/of_another_deck.mp3"
    other.parent.mkdir(parents=True)
    other.write_bytes(b"x")

    first = pull(app, source)

    assert "words/es_es.json" in first.data
    assert first.audio == ["es_ES/al_es_es_the_cat.mp3"]
    assert data_files.read(source / "data").words == recorded.data.words
    assert not pull(app, source).anything

    word = recorded.word("es_es", "el gato")
    ana.send({"op": "set_audio", "word": word.id, "upload": "", "old": word.audio})
    second = pull(app, source)
    assert second.removed == ["es_ES/al_es_es_the_cat.mp3"]
    assert [f.name for f in other.parent.iterdir()] == [other.name]


def test_audio_for_all_words_that_need_it(recorded, admin, ana, recording):
    cat = recorded.word("es_es", "el gato")
    ana.send({"op": "open_issue", "kind": "audio", "word": cat.id})
    said = []

    def speak(text, is_ssml, voice):
        said.append((text, voice))
        return recording

    app = client(admin)
    count = make_audio(app, "es_es", ["A"], speak, delay=0)

    assert count == 4
    assert {t for t, _ in said} == {
        "el cielo",
        "el barco",
        "el gato",
        "Madrid es la capital.",
    }
    assert recorded.word("es_es", "el barco").audio_source.endswith("Voice: A")
    assert make_audio(app, "es_es", ["A"], speak, delay=0) == 0


def test_marked_audio_gets_another_voice(recorded, admin, ana, recording):
    app, voices = client(admin), []

    def speak(text, is_ssml, voice):
        voices.append(voice)
        return recording

    make_audio(app, "es_es", ["A", "B"], speak, delay=0)
    ship = recorded.word("es_es", "el barco")
    first = ship.audio_source[-1]
    ana.send({"op": "open_issue", "kind": "audio", "word": ship.id})
    make_audio(app, "es_es", ["A", "B"], speak, delay=0)
    assert voices[-1] != first


def test_audio_only_for_some_words(recorded, admin, recording):
    app, said = client(admin), []

    def speak(text, is_ssml, voice):
        said.append(text)
        return recording

    words, source = ["el barco"], "Gemini\nVoice: "
    make_audio(app, "es_es", ["A"], speak, delay=0, words=words, source=source)
    assert said == ["el barco"]
    assert recorded.word("es_es", "el barco").audio_source == "Gemini\nVoice: A"
    with pytest.raises(AppError, match="el barco"):
        make_audio(app, "es_es", ["A"], speak, delay=0, words=["el cielo", *words])
    assert said == ["el barco"]


def test_only_marked_audio(recorded, admin, ana, recording):
    app, said = client(admin), []

    def speak(text, is_ssml, voice):
        said.append(text)
        return recording

    assert marked_locales(app) == []
    cat = recorded.word("es_es", "el gato")
    ana.send({"op": "open_issue", "kind": "audio", "word": cat.id})
    assert marked_locales(app) == ["es_es"]
    # Also if the audio is out of date
    op = {"op": "set_word", "concept": "c0004", "word": cat.id, "scope": "all"}
    ana.send(op | {"old": "el gato", "text": "el gatito"})
    assert make_audio(app, "es_es", ["A"], speak, delay=0, marked=True) == 1
    assert said == ["el gatito"]
    assert marked_locales(app) == []


def test_force_replaces_audio_that_is_right(recorded, admin, recording):
    app, said = client(admin), []

    def speak(text, is_ssml, voice):
        said.append((text, voice))
        return recording

    make_audio(app, "es_es", ["A"], speak, delay=0)
    said.clear()
    words = ["el barco", "Madrid es la capital."]
    count = make_audio(
        app, "es_es", ["A", "B"], speak, delay=0, words=words, force=True
    )
    assert count == 2 and sorted(said) == [(w, "B") for w in sorted(words)]
    assert recorded.word("es_es", "el barco").audio_source.endswith("Voice: B")
    with pytest.raises(AppError, match="Not in the app: el perro"):
        make_audio(app, "es_es", ["A"], speak, words=["el perro"], force=True)
    with pytest.raises(AppError, match="which words"):
        make_audio(app, "es_es", ["A"], speak, force=True)


def test_audio_needs_an_admin(ana):
    with pytest.raises(AppError, match="403"):
        make_audio(client(ana), "es_es", ["A"], lambda *_: b"", delay=0)


def test_problems_before_a_release(recorded):
    problems = client(recorded.visitor()).get("/api/decks/en_de/problems")
    text = format_problems(problems)
    # "der Himmel" is "the sky" and "heaven", without any hint.
    assert text.startswith("Serious problems: 4\n")
    assert "not checked: 3" in text


def test_new_deck_gets_its_notes(server, admin):
    create_deck(client(admin), "es_to_de_625", "es_es", "de_de", "words")
    deck = server.data.decks["es_to_de_625"]
    assert (deck.source_locale, deck.target_locale) == ("es_es", "de_de")
    assert len(set(deck.guids.values())) == len(deck.guids) >= 3
    with pytest.raises(AppError, match="there is a deck"):
        create_deck(client(admin), "es_to_de_625", "es_es", "de_de", "words")


def test_the_key_goes_only_to_the_app():
    """Not without encryption, and not to another server after a redirect."""
    with pytest.raises(AppError, match="https"):
        http("http://app.example.org", "secret")
    keys = []

    class Handler(BaseHTTPRequestHandler):
        def do_GET(self):
            keys.append(self.headers.get("Authorization"))
            self.send_response(302 if self.path == "/start" else 200)
            port = self.server.server_port
            self.send_header("Location", f"http://127.0.0.1:{port}/other")
            self.end_headers()

        def log_message(self, *args):
            pass

    with HTTPServer(("127.0.0.1", 0), Handler) as app:
        threading.Thread(target=app.serve_forever, daemon=True).start()
        send = http(f"http://localhost:{app.server_port}", "secret")
        assert send("GET", "/start", None, "")[0] == 200
        app.shutdown()
    assert keys == ["Bearer secret", None]
