"""Tests for the IPA decks: from one row per sound to Anki notes."""

import json
import re
from pathlib import Path

import pytest

from al_tools import data_files, note_decks
from al_tools.build import build_decks
from al_tools.ipa import examples_from_data, mark
from al_tools.registry import DeckRegistry

REPO = Path(__file__).parents[2]
REGISTRY = DeckRegistry(REPO / "decks.yaml")
DECK = REGISTRY.get("en_to_fr_ipa")


@pytest.fixture(scope="module")
def deck(tmp_path_factory):
    """The real deck, built like a release."""
    tmp = tmp_path_factory.mktemp("ipa")
    build_decks(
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
        e.ipa
        for e in examples_from_data(
            data_files.read(REPO / "src/data"), "fr_fr"
        ).values()
    )
    for symbol in sorted(notes, key=len, reverse=True):  # nasal vowels first
        text = text.replace(symbol, "")
    # ŋ is only in loan words ("le parking")
    assert set(text) <= set("/ .ˈ‿ŋ")


def test_labels_and_media(deck):
    front = [t["qfmt"] for t in deck["note_models"][0]["tmpls"]]
    assert "French | Say this sound" in front[0]
    assert len(deck["media_files"]) > 90
    fonts = re.findall(r'url\("(.+?)"\)', deck["note_models"][0]["css"])
    assert len(fonts) == 2 and set(fonts) <= set(deck["media_files"])


def test_mark_tells_nasal_vowels_apart():
    assert mark("/lə pɔ̃/", "ɔ̃", "?") == "/lə p?/"
    assert mark("/lə ʒənu/", "ə", "?") == "/lə ʒ?nu/"
    with pytest.raises(ValueError, match="must be once"):
        mark("/lə pɔ̃/", "ɔ", "?")


def test_word_without_the_sound_stops_the_build(tmp_path):
    data = data_files.read(REPO / "src/data")
    note = next(iter(data.sentence_decks[DECK.deck_id].notes.values()))
    note.fields["word_1"] = "the cat"
    data_files.write(tmp_path, data_files.to_files(data))
    with pytest.raises(ValueError, match="must be once in /lə ʃa/"):
        build_decks(
            tmp_path,
            REPO / "src",
            tmp_path / "out",
            REPO / "decks.yaml",
            [DECK.deck_id],
        )


def test_texts_are_escaped():
    data = data_files.read(REPO / "src/data")
    deck = data.sentence_decks[DECK.deck_id]
    bad, safe = "<img src=x>[sound:../x]", "&lt;img src=x&gt;&#91;sound:../x]"
    note = next(iter(deck.notes.values()))
    note.fields |= {"sound": bad, "spellings": bad, "tip": bad}
    for concept in data.concepts.values():
        if concept.label == note.fields["word_1"]:
            word = data.main_word(concept.id, "fr_fr")
    word.text = word.ipa_for = word.audio_source = bad
    model = note_decks.note_model(REPO / "src", deck)
    done = note_decks.render(data, deck, model)[note.id]
    assert not done.error
    html = "".join(done.fields)
    assert html.count(safe) == 5
    assert "<img" not in html and "../x" not in done.media
