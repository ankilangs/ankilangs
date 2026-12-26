"""Tests for the IPA decks: from one row per sound to Anki notes."""

import json
import re
from pathlib import Path

import pytest

from al_tools import data_files
from al_tools.build import build_decks
from al_tools.core import csv2sqlite
from al_tools.import_csv import csv_rows
from al_tools.ipa import ensure_guids, examples_from_csv, ipa_notes, mark
from al_tools.phrases import import_all
from al_tools.registry import DeckRegistry

REPO = Path(__file__).parents[2]
REGISTRY = DeckRegistry(REPO / "decks.yaml")
DECK = REGISTRY.get("en_to_fr_ipa")
SOUNDS = REPO / "src/data/ipa/en_us-to-fr_fr.csv"
from_csv = pytest.mark.skipif(
    data_files.exists(REPO / "src/data"), reason="the CSV files are gone"
)


@pytest.fixture(scope="module")
def deck(tmp_path_factory):
    """The real deck, built like a release."""
    tmp = tmp_path_factory.mktemp("ipa")
    csv2sqlite(REPO / "src/data", tmp / "test.db", force=True)
    build_decks(
        tmp / "test.db",
        REPO / "src/data",
        REPO / "src",
        tmp / "build",
        REPO / "decks.yaml",
        deck_ids=[DECK.deck_id],
    )
    return json.loads((tmp / "build" / DECK.tag_name / "deck.json").read_text())


@pytest.fixture(scope="module")
def notes(deck):
    names = [f["name"] for f in deck["note_models"][0]["flds"]]
    return {
        n["fields"][0]: {
            **dict(zip(names, n["fields"], strict=True)),
            "tags": n["tags"],
        }
        for n in deck["notes"]
    }


def test_a_sound_with_its_examples(notes):
    wine = notes["ɛ̃"]
    assert (wine["Word 1"], wine["IPA 1"]) == ("le vin", "/lə v<b>ɛ̃</b>/")
    assert wine["Gap"] == '/lə v<span class="gap">?</span>/'
    assert wine["Audio 1"] == "[sound:al_fr_fr_wine.mp3]"
    assert wine["Spellings"].startswith("Usual spellings: <b>in, im")
    assert "Google Cloud TTS" in wine["Source & License"]
    assert "AnkiLangs::Priority::1_Essential" in wine["tags"]


def test_known_sounds_have_no_listening_card(notes):
    for note in notes.values():
        known = "AnkiLangs::Priority::3_Later" in note["tags"]
        assert bool(note["Gap"]) is not known, note["Symbol"]


def test_the_gap_does_not_show_the_symbol(notes):
    for symbol, note in notes.items():
        word = note["Gap"].rpartition(" ")[2].replace("span", "").replace("class", "")
        if len(symbol) == 1 and symbol not in "ap":
            assert symbol not in word.replace(symbol + "\u0303", ""), symbol


def test_every_sound_of_the_words_is_in_the_deck(notes):
    text = "".join(
        e.ipa for e in examples_from_csv(REPO / "src/data", "fr_fr").values()
    )
    for symbol in sorted(notes, key=len, reverse=True):  # nasal vowels first
        text = text.replace(symbol, "")
    assert set(text) <= set("/ .ˈ‿")


def test_labels_and_media(deck):
    front = [t["qfmt"] for t in deck["note_models"][0]["tmpls"]]
    assert "French | Say this sound" in front[0]
    assert len(deck["media_files"]) > 90
    fonts = re.findall(r'url\("(.+?)"\)', deck["note_models"][0]["css"])
    assert len(fonts) == 2 and set(fonts) <= set(deck["media_files"])


@from_csv
def test_same_deck_from_the_data_of_the_app(tmp_path, notes):
    data, _ = import_all(REPO / "src/data", REGISTRY)
    build_decks(
        tmp_path / "unused.db",
        REPO / "src/data",
        REPO / "src",
        tmp_path,
        REPO / "decks.yaml",
        deck_ids=[DECK.deck_id],
        data=data,
    )
    again = json.loads((tmp_path / DECK.tag_name / "deck.json").read_text())
    assert [n["fields"] for n in again["notes"]] == [
        [v for k, v in n.items() if k != "tags"] for n in notes.values()
    ]


def test_mark_tells_nasal_vowels_apart():
    assert mark("/lə pɔ̃/", "ɔ̃", "?") == "/lə p?/"
    assert mark("/lə ʒənu/", "ə", "?") == "/lə ʒ?nu/"
    with pytest.raises(ValueError, match="must be once"):
        mark("/lə pɔ̃/", "ɔ", "?")


def test_word_without_the_sound_stops_the_build(tmp_path):
    (tmp_path / "ipa").mkdir()
    text = SOUNDS.read_text().replace(",wine,", ",the cat,", 1)
    (tmp_path / "ipa" / SOUNDS.name).write_text(text)
    examples = examples_from_csv(REPO / "src/data", "fr_fr")
    with pytest.raises(ValueError, match="must be once in /lə ʃa/"):
        ipa_notes(tmp_path, DECK, examples, [])


def test_new_sound_gets_a_guid_that_stays(tmp_path):
    (tmp_path / "ipa").mkdir()
    file = tmp_path / "ipa" / SOUNDS.name
    rows = csv_rows(SOUNDS)
    file.write_text(SOUNDS.read_text().replace(rows[0]["guid"], "", 1))
    assert ensure_guids(tmp_path, DECK) == 1
    now = csv_rows(file)
    assert now[0]["guid"] and now[1:] == rows[1:]
    assert ensure_guids(tmp_path, DECK) == 0
