"""Tests for the phrases decks: from three CSV files to Anki notes and to the app's data."""

import json
import shutil
from pathlib import Path

import pytest
import yaml

from al_tools.build import build_decks
from al_tools.cards import SERIOUS, find_problems, is_gender_pair
from al_tools.core import csv2sqlite
from al_tools.import_csv import csv_rows
from al_tools.phrases import import_all, import_phrases, make_phrase_audio, phrase_decks
from al_tools.model import Data
from al_tools.registry import DeckRegistry

REPO = Path(__file__).parents[2]
DECK = "en_to_es_phrases"
real_data = pytest.mark.skipif(
    not (REPO / "src/data/phrases").is_dir(), reason="the CSV files are gone"
)

PHRASES = """key,clarification,priority,explanation:en_us
Hello.,,1,
Good evening.,,1,when you arrive
Good night.,,2,before you go to sleep
"""
WORDS = """key,locale,text,ipa,audio,audio source,tts text
Hello.,en_us,Hello.,,,,
Good evening.,en_us,Good evening.,,,,
Good night.,en_us,Good night.,,,,
Hello.,es_es,Hola.,/ˈo.la/,,,
Good evening.,es_es,Buenas noches.,/ˈbwe.nas ˈno.tʃes/,,,
Good night.,es_es,Buenas noches.,/ˈbwe.nas ˈno.tʃes/,,,
"""


@pytest.fixture
def project(tmp_path):
    data = tmp_path / "src/data"
    shutil.copytree(REPO / "tests/core/testdata/test_build", data)
    shutil.copytree(REPO / "src/note_models", tmp_path / "src/note_models")
    (tmp_path / "src/headers").mkdir()
    shutil.copy(REPO / "src/headers/default.yaml", tmp_path / "src/headers")
    (tmp_path / "description.html").write_text("Phrases")
    (data / "phrases").mkdir()
    (data / "phrases/phrases.csv").write_text(PHRASES)
    (data / "phrases/words.csv").write_text(WORDS)
    (data / "phrases/notes.csv").write_text(
        f"deck,key,guid,notes\n{DECK},Hello.,g1,A note\n"
    )
    deck = {
        "name": "Spanish",
        "tag_name": "Phrases",
        "description_file": str(tmp_path / "description.html"),
        "content_dir": "",
        "version": "1.0.0",
        "deck_type": "phrases",
        "source_locale": "en_us",
        "target_locale": "es_es",
        "crowdanki_uuid": "deck-uuid",
        "note_model_uuid": "model-uuid",
        "note_model_name": "EN to ES | Basic Phrases",
    }
    (tmp_path / "decks.yaml").write_text(yaml.dump({"decks": {DECK: deck}}))
    csv2sqlite(data, tmp_path / "test.db", force=True)
    return tmp_path


def _build(project: Path) -> list[dict[str, str]]:
    build_decks(
        project / "test.db",
        project / "src/data",
        project / "src",
        project / "build",
        project / "decks.yaml",
    )
    deck = json.loads((project / "build/Phrases/deck.json").read_text())
    names = [f["name"] for f in deck["note_models"][0]["flds"]]
    return [
        {**dict(zip(names, n["fields"], strict=True)), "guid": n["guid"]}
        for n in deck["notes"]
    ]


def _speak(text: str, ssml: bool, voice: str) -> bytes:
    return f"{voice} {ssml} {text}".encode()


def _make_audio(project: Path, limit: int | None = None) -> int:
    folder = project / "src/media/audio/es_ES"
    data = project / "src/data"
    return make_phrase_audio(data, "es_es", folder, ["A"], _speak, limit, delay=0)


def test_same_answer_gets_the_explanations_as_hints(project):
    hello, evening, night = _build(project)
    assert (hello["guid"], hello["Notes"]) == ("g1", "A note")
    assert hello["Reading Hint"] == ""
    assert evening["Reading Hint"] == "when you arrive"
    assert night["Listening Hint"] == "before you go to sleep"
    assert night["Pronunciation Hint"] == ""


def test_new_phrase_gets_a_guid_that_stays(project):
    first = [n["guid"] for n in _build(project)]
    assert len(set(first)) == 3 and all(first)
    assert [n["guid"] for n in _build(project)] == first


def test_same_text_shares_one_recording(project):
    assert _make_audio(project) == 2
    _, evening, night = _build(project)
    name = "al_es_es_phrase_fe6aa755.mp3"  # from the text: new phrases change nothing
    assert evening["Target Audio"] == f"[sound:{name}]"
    assert night["Target Audio"] == evening["Target Audio"]
    media = project / "build/Phrases/media" / name
    assert media.read_bytes() == b"A False Buenas noches."
    assert _make_audio(project) == 0  # nothing is made twice


def test_limit_and_error_keep_what_is_done(project):
    assert _make_audio(project, limit=1) == 1
    rows = csv_rows(project / "src/data/phrases/words.csv")
    assert [r["key"] for r in rows if r["audio"]] == ["Hello."]
    assert _make_audio(project) == 1


def test_words_and_phrases_are_two_lists_in_the_app(project):
    data, _ = import_all(
        project / "src/data", DeckRegistry(project / "decks.yaml"), None
    )
    assert set(data.lists) == {"625_words", "phrases"}
    assert data.decks[DECK].list == "phrases"
    ids = [c for list_ in data.lists.values() for c in list_.concepts]
    assert len(ids) == len(set(ids)) == len(data.concepts)


@pytest.mark.parametrize(
    ("text", "pair"),
    [
        ("Obrigado. / Obrigada.", True),
        ("Enchanté. / Enchantée.", True),
        ("Soy alérgico a eso. / Soy alérgica a eso.", True),
        ("Voy a casa. / Voy a comer.", False),
        ("Hola. / Hola.", False),
        ("Hola. / Buenas.", False),
    ],
)
def test_gender_forms_of_a_phrase_are_one_word(text, pair):
    assert is_gender_pair(text) is pair


@real_data
def test_real_phrases_have_no_serious_problem():
    decks = phrase_decks(DeckRegistry(REPO / "decks.yaml"))
    data = Data()
    import_phrases(data, REPO / "src/data", decks)
    assert decks
    for deck in decks:
        problems = find_problems(data, deck)
        assert [p.text for p in problems if p.level == SERIOUS] == []
        assert [p.text for p in problems if p.kind == "ipa_missing"] == []


@real_data
def test_real_phrases_keep_two_forms_only_for_gender():
    for row in csv_rows(REPO / "src/data/phrases/words.csv"):
        if " / " in row["text"]:
            assert is_gender_pair(row["text"]), row["text"]
            assert row["tts text"].startswith("<speak>")
