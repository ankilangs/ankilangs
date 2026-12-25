"""`al-tools pull` and `al-tools audio` with the real server."""

import pytest

from al_tools import data_files
from al_tools.app_client import (
    AppClient,
    AppError,
    format_problems,
    make_audio,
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


def test_pull_does_not_mix_with_the_csv_files(recorded, tmp_path):
    (tmp_path / "data").mkdir()
    (tmp_path / "data/625_words-base-es_es.csv").write_text("key\n")
    with pytest.raises(AppError, match="changeover"):
        pull(client(recorded.visitor()), tmp_path)


def test_audio_for_all_words_that_need_it(recorded, admin, ana, recording):
    cat = recorded.word("es_es", "el gato")
    ana.send({"op": "open_issue", "kind": "audio", "word": cat.id})
    said = []

    def speak(text, is_ssml, voice):
        said.append((text, voice))
        return recording

    app = client(admin)
    count = make_audio(app, "es_es", ["A"], speak, delay=0)

    assert count == 3
    assert {t for t, _ in said} == {"el cielo", "el barco", "el gato"}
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


def test_audio_needs_an_admin(ana):
    with pytest.raises(AppError, match="403"):
        make_audio(client(ana), "es_es", ["A"], lambda *_: b"", delay=0)


def test_problems_before_a_release(recorded):
    problems = client(recorded.visitor()).get("/api/decks/en_de/problems")
    text = format_problems(problems)
    # "der Himmel" is "the sky" and "heaven", without any hint.
    assert text.startswith("Serious problems: 4\n")
    assert "not checked: 3" in text
