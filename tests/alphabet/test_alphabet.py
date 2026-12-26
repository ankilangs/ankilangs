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
    shapes,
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
ARABIC = REGISTRY.get("en_to_ar_alphabet")
LETTERS = REPO / "src/data/alphabet/en_us-to-hi_in.csv"
pytestmark = pytest.mark.skipif(
    data_files.exists(REPO / "src/data"), reason="the CSV files are gone"
)


def _build(tmp: Path, data=None, deck=DECK) -> dict:
    build_decks(
        tmp / "test.db",
        REPO / "src/data",
        REPO / "src",
        tmp / "build",
        REPO / "decks.yaml",
        deck_ids=[deck.deck_id],
        data=data,
    )
    return json.loads((tmp / "build" / deck.tag_name / "deck.json").read_text())


@pytest.fixture(scope="module")
def database(tmp_path_factory):
    tmp = tmp_path_factory.mktemp("alphabet")
    csv2sqlite(REPO / "src/data", tmp / "test.db", force=True)
    return tmp


@pytest.fixture(scope="module")
def deck(database):
    return _build(database)


@pytest.fixture(scope="module")
def arabic_deck(database):
    return _build(database, deck=ARABIC)


@pytest.fixture(scope="module")
def notes(deck):
    return _by_letter(deck)


@pytest.fixture(scope="module")
def arabic(arabic_deck):
    return _by_letter(arabic_deck)


def _by_letter(deck: dict) -> dict:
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


@pytest.mark.parametrize("fixture", ["notes", "arabic"])
def test_the_answer_of_listening_cards_is_not_always_the_new_letter(fixture, request):
    notes = request.getfixturevalue(fixture)
    cards = [n for n in notes.values() if n["Listening Audio"]]
    new = sum(n["Listening Answer"] == n["Letter"] for n in cards)
    assert len(cards) / 4 < new < len(cards) * 3 / 4


@pytest.mark.parametrize("locale", ["hi_in", "ar_xa"])
def test_all_letters_of_the_625_words_are_in_the_deck(locale):
    rows = csv_rows(LETTERS.with_name(f"en_us-to-{locale}.csv"))
    order = [r["letter"] for r in rows]
    assert len(set(order)) == len(order)
    for word in examples_from_csv(REPO / "src/data", locale).values():
        assert unknown_letters(word.text.replace("-", ""), order, order) == []


@pytest.mark.parametrize("fixture", ["deck", "arabic_deck"])
def test_fonts_are_in_the_deck(fixture, request):
    deck = request.getfixturevalue(fixture)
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
def test_romanization_of_hindi(ipa, expected):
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


# ---------------------------------------------------------------- Arabic


def test_arabic_letter_with_its_shapes(arabic):
    note = arabic["ب"]
    assert [note[f"Shape {n}"] for n in (1, 2, 3, 4)] == ["بـ", "ـبـ", "ـب", ""]
    assert note["Place 2"] == "in the middle"
    assert note["Ask Shapes"]
    assert note["Write Shapes"] == "alone · at the start · in the middle · at the end"
    assert (note["Read"], note["Romanization 1"]) == ("بَاب", "bāb")


def test_no_shape_card_for_a_letter_with_only_one_other_shape(arabic, notes):
    assert arabic["د"]["Shape 1"] == "ـد" and not arabic["د"]["Ask Shapes"]
    assert arabic["د"]["Write Shapes"] == "alone · joined to the letter before"
    for note in (arabic["◌َ"], arabic["ء"], notes["क"]):
        assert not note["Shape 1"] and not note["Write Shapes"]


@pytest.mark.parametrize(
    "letter, places",
    [("ئ", "start middle end"), ("لا", "joined"), ("ة", "joined"), ("َ", ""), ("न", "")],
)
def test_shapes(letter, places):
    assert " ".join(place for _, place in shapes(letter)) == places


def test_writing_comes_directly_after_the_letter(arabic_deck):
    """Anki shows the cards of a note on different days, in this order."""
    model = arabic_deck["note_models"][0]
    names = [t["name"] for t in model["tmpls"]]
    assert names == ["Letter", "Writing", "Shapes", "Reading", "Listening"]
    html = "".join(t["qfmt"] + t["afmt"] for t in model["tmpls"])
    assert "%LABEL%" not in html and "%ROTATE%" not in html and "<script>" in html
    assert "direction: rtl" in model["css"]


def test_joined_lam_and_alef_are_found_in_spite_of_vowel_marks():
    assert unknown_letters("لَا", ["ل", "ا", "َ"], ["ل", "ا", "َ", "لا"]) == ["لا"]


def test_marked_arabic_letters_keep_their_shape():
    """The invisible joiner on both sides of the tag, only where the letters are joined."""
    j = "\u200d"
    assert mark("كِتَاب", "ت") == f"كِ{j}<b>{j}تَ{j}</b>{j}اب"
    assert mark("كِتَاب", "ب") == "كِتَا<b>ب</b>"
    assert mark("ثَلَاثَة", "ا") == f"ثَ{j}<b>{j}لَا</b>ثَة"  # one shape, one color
    assert mark("نَعَم", "ع") == f"نَ{j}<b>{j}عَ{j}</b>{j}م"


@pytest.mark.parametrize(
    "ipa, text, expected",
    [
        ("/albajt/", "الْبَيْت", "al-bayt"),
        ("/atˤtˤabiːb/", "الطَّبِيب", "aṭ-ṭabīb"),
        ("/aððahab/", "الذَّهَب", "adh-dhahab"),
        ("/ʔalf/", "أَلْف", "alf"),
        ("/naʕam/", "نَعَم", "naʿam"),
    ],
)
def test_romanization_of_arabic(ipa, text, expected):
    assert romanize(ipa, "ar_xa", text) == expected
