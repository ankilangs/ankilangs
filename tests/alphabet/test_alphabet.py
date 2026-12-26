"""Tests for the alphabet decks: from one row per letter to Anki notes."""

import json
import re
import shutil
from pathlib import Path

import pytest

from al_tools import data_files
from al_tools.alphabet import (
    alphabet_notes,
    ensure_guids,
    make_alphabet_audio,
    mark,
    romanize,
    unknown_letters,
)
from al_tools.build import build_decks
from al_tools.core import csv2sqlite
from al_tools.import_csv import csv_rows
from al_tools.ipa import examples_from_csv
from al_tools.phrases import import_all
from al_tools.registry import DeckRegistry

REPO = Path(__file__).parents[2]
REGISTRY = DeckRegistry(REPO / "decks.yaml")
DECK = REGISTRY.get("en_to_hi_alphabet")
LETTERS = REPO / "src/data/alphabet/en_us-to-hi_in.csv"
pytestmark = pytest.mark.skipif(
    data_files.exists(REPO / "src/data"), reason="the CSV files are gone"
)


def _build(tmp: Path, data=None) -> dict:
    build_decks(
        tmp / "test.db",
        REPO / "src/data",
        REPO / "src",
        tmp / "build",
        REPO / "decks.yaml",
        deck_ids=[DECK.deck_id],
        data=data,
    )
    return json.loads((tmp / "build" / DECK.tag_name / "deck.json").read_text())


@pytest.fixture(scope="module")
def deck(tmp_path_factory):
    tmp = tmp_path_factory.mktemp("alphabet")
    csv2sqlite(REPO / "src/data", tmp / "test.db", force=True)
    return _build(tmp)


@pytest.fixture(scope="module")
def notes(deck):
    names = [f["name"] for f in deck["note_models"][0]["flds"]]
    return {
        n["fields"][0]: dict(zip(names, n["fields"], strict=True)) | {"tags": n["tags"]}
        for n in deck["notes"]
    }


@pytest.fixture
def copy(tmp_path):
    """The file of the letters, to change it."""
    (tmp_path / "alphabet").mkdir()
    return Path(shutil.copy(LETTERS, tmp_path / "alphabet"))


def _notes(data_dir: Path):
    words, meanings = (
        examples_from_csv(REPO / "src/data", locale) for locale in ("hi_in", "en_us")
    )
    audio = REPO / "src/media/audio/hi_IN"
    return alphabet_notes(data_dir, DECK, words, meanings, audio, [])


def test_a_letter_with_its_words(notes):
    note = notes["क"]
    assert (note["Romanization"], note["IPA"]) == ("ka", "/k/")
    assert (note["Read"], note["Romanization 1"]) == ("नमक", "namak")
    assert (note["Word 2"], note["Meaning 2"]) == ("ना<b>क</b>", "the nose")
    assert note["Audio 1"] == "[sound:al_hi_in_salt.mp3]"
    assert "AnkiLangs::Alphabet::Consonant" in note["tags"]
    assert "AnkiLangs::Priority::1_Essential" in note["tags"]


def test_signs_have_a_circle_and_similar_letters_a_listening_card(notes):
    assert notes["◌ि"]["Group"] == "vowel sign"
    tta = notes["ट"]
    assert "त" in tta["Listening Options"] and "ट" in tta["Listening Options"]
    assert (tta["Listening Answer"], tta["Listening Word"]) == ("त", "रा<b>त</b>")


def test_the_answer_of_listening_cards_is_not_always_the_new_letter(notes):
    cards = [n for n in notes.values() if n["Listening Audio"]]
    new = sum(n["Listening Answer"] == n["Letter"] for n in cards)
    assert len(cards) / 4 < new < len(cards) * 3 / 4


def test_all_letters_of_the_625_words_are_in_the_deck():
    order = [r["letter"] for r in csv_rows(LETTERS)]
    assert len(set(order)) == len(order)
    for word in examples_from_csv(REPO / "src/data", "hi_in").values():
        assert unknown_letters(word.text.replace("-", ""), order, order) == []


def test_fonts_are_in_the_deck(deck):
    fonts = re.findall(r'url\("(.+?)"\)', deck["note_models"][0]["css"])
    assert len(fonts) == 2 and set(fonts) <= set(deck["media_files"])


def test_same_deck_from_the_data_of_the_app(tmp_path, deck):
    """Only the recording can differ: there, a word with two meanings has one recording."""

    def without_recordings(notes: list[dict]) -> list:
        return [
            (n["guid"], n["tags"], [re.sub(r"\[sound:.+?\]", "♪", f) for f in fields])
            for n in notes
            for fields in [n["fields"][:-1]]  # the last one is the source of the audio
        ]

    data, _ = import_all(REPO / "src/data", REGISTRY)
    again = _build(tmp_path, data)["notes"]
    assert without_recordings(again) == without_recordings(deck["notes"])


def test_word_with_a_later_letter_stops_the_build(tmp_path, copy):
    copy.write_text(copy.read_text().replace(",salt,", ",happy,", 1))
    with pytest.raises(ValueError, match="क: खुश has ख ु श, too early"):
        _notes(tmp_path)


def test_joined_letters_are_letters_too():
    order = ["स", "त", "र", "ह", "्", "त्र"]
    assert unknown_letters("सत्रह", order[:5], order) == ["त्र"]
    assert unknown_letters("सत्रह", order, order) == []
    assert unknown_letters("सत्रह", ["स", "ह", "त्र"], order) == []


@pytest.mark.parametrize("text", ["ज़मीन", "ज\u093cमीन"])
def test_dotted_letters_are_the_same_in_both_encodings(text):
    assert unknown_letters(text, ["ज", "म", "ी", "न"], []) == ["ज\u093c"]
    assert mark(text, "ज़").startswith("<b>")


def test_marks_the_whole_syllable():
    assert mark("किताब", "ि") == "<b>कि</b>ताब"
    assert mark("दर्द", "र्") == "द<b>र्द</b>"
    with pytest.raises(ValueError, match="is not in"):
        mark("किताब", "ु")


@pytest.mark.parametrize(
    "ipa, expected",
    [
        ("/t͡ʃʰoːʈaː/", "chhoṭā"),
        ("/maː̃/", "māⁿ"),
        ("/ɖʱũːɖʱnaː/", "ḍhūⁿḍhnā"),
        ("/sət̪rəh/", "satrah"),
    ],
)
def test_romanization(ipa, expected):
    assert romanize(ipa, "hi_in") == expected


def test_audio_is_made_once_and_only_for_letters_and_own_words(tmp_path, copy):
    spoken = []

    def speak(text: str, ssml: bool, voice: str) -> bytes:
        spoken.append(text)
        return b"mp3"

    audio = tmp_path / "audio"
    args = (tmp_path, "hi_in", audio, ["A"], speak)
    assert make_alphabet_audio(*args, limit=2, delay=0) == 2
    rest = make_alphabet_audio(*args, delay=0)
    assert rest > 50 and make_alphabet_audio(*args, delay=0) == 0
    assert len(set(spoken)) == len(spoken) == rest + 2
    assert "क" in spoken and "नाम" in spoken and "नमक" not in spoken
    assert all(f.name.isascii() for f in audio.iterdir())


def test_new_letter_gets_a_guid_that_stays(tmp_path, copy):
    rows = csv_rows(copy)
    copy.write_text(copy.read_text().replace(rows[0]["guid"], "", 1))
    assert ensure_guids(tmp_path, DECK) == 1
    assert csv_rows(copy)[1:] == rows[1:]
    assert ensure_guids(tmp_path, DECK) == 0
