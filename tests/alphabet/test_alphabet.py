"""Tests for the alphabet decks: from one row per letter to Anki notes."""

import json
import re
from pathlib import Path

import pytest

from al_tools import data_files, note_decks
from al_tools.alphabet import (
    mark,
    romanize,
    shapes,
    unknown_letters,
)
from al_tools.build import build_decks
from al_tools.ipa import examples_from_data
from al_tools.registry import DeckRegistry

REPO = Path(__file__).parents[2]
REGISTRY = DeckRegistry(REPO / "decks.yaml")
DECK = REGISTRY.get("en_to_hi_alphabet")
ARABIC = REGISTRY.get("en_to_ar_alphabet")


def _examples(locale: str):
    return examples_from_data(data_files.read(REPO / "src/data"), locale)


def _build(tmp: Path, deck=DECK) -> dict:
    build_decks(
        REPO / "src/data",
        REPO / "src",
        tmp / "build",
        REPO / "decks.yaml",
        deck_ids=[deck.deck_id],
    )
    return json.loads((tmp / "build" / deck.tag_name / "deck.json").read_text())


@pytest.fixture(scope="module")
def deck(tmp_path_factory):
    return _build(tmp_path_factory.mktemp("hindi"))


@pytest.fixture(scope="module")
def arabic_deck(tmp_path_factory):
    return _build(tmp_path_factory.mktemp("arabic"), ARABIC)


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
    decks = data_files.read(REPO / "src/data").sentence_decks.values()
    (deck,) = [d for d in decks if (d.kind, d.target_locale) == ("letter", locale)]
    order = [n.fields["letter"] for n in deck.notes.values()]
    assert len(set(order)) == len(order)
    for word in _examples(locale).values():
        # Signs between two forms, and the line of an Arabic ending
        letters = re.sub(r"[-/ـ]", "", word.text)
        assert unknown_letters(letters, order, order) == []


@pytest.mark.parametrize("fixture", ["deck", "arabic_deck"])
def test_fonts_are_in_the_deck(fixture, request):
    deck = request.getfixturevalue(fixture)
    fonts = re.findall(r'url\("(.+?)"\)', deck["note_models"][0]["css"])
    assert len(fonts) == 2 and set(fonts) <= set(deck["media_files"])


def test_a_word_with_a_later_letter_is_an_error_only_of_this_letter():
    data = data_files.read(REPO / "src/data")
    deck = data.sentence_decks[DECK.deck_id]
    note = next(n for n in deck.notes.values() if n.fields["letter"] == "क")
    note.fields["word_1"] = "happy"
    done = note_decks.render(data, deck, note_decks.note_model(REPO / "src", deck))
    assert {i: n.error for i, n in done.items() if n.error} == {
        note.id: "खुश has ख ु श, too early"
    }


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


# ---------------------------------------------------------------- Arabic


def test_arabic_letter_with_its_shapes(arabic):
    note = arabic["ب"]
    assert [note[f"Shape {n}"] for n in (1, 2, 3, 4)] == ["بـ", "ـبـ", "ـب", ""]
    assert note["Place 2"] == "in the middle"
    assert [note[f"Ask {n}"] for n in (1, 2, 3, 4)] == ["1", "1", "1", ""]
    assert note["Write Shapes"] == "alone · at the start · in the middle · at the end"
    assert (note["Read"], note["Romanization 1"]) == ("بَاب", "bāb")


def test_no_shape_card_for_a_letter_with_only_one_other_shape(arabic, notes):
    assert arabic["د"]["Shape 1"] == "ـد" and not arabic["د"]["Ask 1"]
    assert arabic["د"]["Write Shapes"] == "alone · joined to the letter before"
    for note in (arabic["◌َ"], arabic["ء"], notes["क"]):
        assert not note["Shape 1"] and not note["Write Shapes"]


@pytest.mark.parametrize(
    "letter, places",
    [("ئ", "start middle end"), ("لا", "joined"), ("ة", "joined"), ("َ", ""), ("न", "")],
)
def test_shapes(letter, places):
    assert " ".join(s.place for s in shapes(letter)) == places


def test_writing_comes_directly_after_the_letter(arabic_deck):
    """Anki shows the cards of a note on different days, in this order."""
    model = arabic_deck["note_models"][0]
    names = [t["name"] for t in model["tmpls"]]
    shape_cards = ["Shape 1", "Shape 2", "Shape 3", "Shape 4"]
    assert names == ["Letter", "Writing", "Reading", *shape_cards, "Listening"]
    html = "".join(t["qfmt"] + t["afmt"] for t in model["tmpls"])
    assert not re.search("%[A-Z]+%", html) and "<script>" not in html
    assert "direction: rtl" in model["css"]


def test_each_shape_has_its_own_card(arabic_deck):
    """One card for all shapes would have one interval for easy and difficult ones."""
    model = arabic_deck["note_models"][0]
    fields = [f["name"] for f in model["flds"]]
    second = next(t for t in model["tmpls"] if t["name"] == "Shape 2")
    assert "{{Shape 2}}" in second["qfmt"] and "{{Shape 1}}" not in second["qfmt"]
    needs = {model["tmpls"][o]["name"]: fields[f] for o, _, (f,) in model["req"]}
    assert needs == {
        "Letter": "Letter",
        "Writing": "Write",
        "Reading": "Read",
        **{f"Shape {n}": f"Ask {n}" for n in (1, 2, 3, 4)},
        "Listening": "Listening Audio",
    }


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


@pytest.mark.parametrize("deck_id", ["en_to_ar_alphabet", "en_to_hi_alphabet"])
def test_texts_are_escaped(deck_id):
    data = data_files.read(REPO / "src/data")
    deck = data.sentence_decks[deck_id]
    bad, safe = "<img src=x>[sound:../x]", "&lt;img src=x&gt;&#91;sound:../x]"
    names = ("ipa", "group", "sound", "tip", "hint")
    for note in deck.notes.values():
        note.fields |= dict.fromkeys(names, bad)
    for word in data.words.values():
        word.audio_source = bad
        if word.locale == "en_us":  # the meaning
            word.text = bad
    model = note_decks.note_model(REPO / "src", deck)
    for done in note_decks.render(data, deck, model).values():
        assert not done.error
        html = "".join(done.fields)
        assert html.count(safe) >= len(names)
        assert "<img" not in html and "../x" not in done.media
