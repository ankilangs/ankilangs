"""The real decks made of sentences must build, and a card must not show its answer."""

import json
import re
from pathlib import Path

import pytest

from al_tools import data_files
from al_tools.build import build_decks
from al_tools.cards import SERIOUS
from al_tools.model import Data, SentenceDeck, SentenceNote
from al_tools.registry import DeckRegistry
from al_tools.sentences import content, find_problems

REPO = Path(__file__).parents[2]
DECKS = [
    d for d in DeckRegistry(REPO / "decks.yaml").all() if d.deck_type == "sentences"
]


@pytest.fixture(scope="module")
def built(tmp_path_factory):
    out = tmp_path_factory.mktemp("build")
    ids = [d.deck_id for d in DECKS]
    build_decks(REPO / "src/data", REPO / "src", out, REPO / "decks.yaml", ids)
    return {
        d.deck_id: json.loads((out / d.tag_name / "deck.json").read_text())
        for d in DECKS
    }


@pytest.fixture(scope="module")
def data():
    return data_files.read(REPO / "src/data")


def _notes(deck):
    names = [f["name"] for f in deck["note_models"][0]["flds"]]
    return [dict(zip(names, n["fields"], strict=True)) for n in deck["notes"]]


def test_each_deck_of_the_app_is_in_the_registry(data):
    decks = [
        d
        for d in DeckRegistry(REPO / "decks.yaml").all()
        if d.deck_id not in data.decks
    ]
    assert {d.deck_id for d in decks} == set(data.sentence_decks)
    for deck in decks:
        content = data.sentence_decks[deck.deck_id]
        assert (deck.name, deck.source_locale, deck.target_locale) == (
            content.name,
            content.source_locale,
            content.target_locale,
        )


@pytest.mark.parametrize("deck_id", [d.deck_id for d in DECKS])
def test_no_serious_problems(data, deck_id):
    assert [p for p in find_problems(data, deck_id) if p.level == SERIOUS] == []


def test_a_gap_hides_the_answer(built):
    for deck in built.values():
        for note in _notes(deck):
            assert not re.search(r"[{}]", "".join(note.values())), note
            gaps = [v for k, v in note.items() if k.startswith("Gap") and v]
            assert gaps
            assert all('class="gap"' in g and "<b>" not in g for g in gaps)


def test_templates_and_tags_are_complete(built):
    for deck in built.values():
        assert not re.search(r"%[A-Z]+%", json.dumps(deck["note_models"]))
        assert all(n["tags"][0].startswith("AnkiLangs::") for n in deck["notes"])


def _deck(*notes: SentenceNote) -> Data:
    data = Data()
    deck = SentenceDeck("d", "gap", "x", "en_us", "es_es", {n.id: n for n in notes})
    data.sentence_decks["d"] = deck
    return data


def test_problems_before_a_release():
    good = {"sentence": "Él {es} alto.", "translation": "He is tall."}
    data = _deck(
        SentenceNote("s1", "g1", good, "a.mp3", "Él está alto."),
        SentenceNote("s2", "g2", good, "b.mp3", "Él es alto."),
        SentenceNote("s3", "g3", {"sentence": "Sí", "translation": "Yes"}),
    )
    found = {(p.kind, p.concept) for p in find_problems(data, "d", lambda n: n == "s2")}
    assert found == {
        ("audio_outdated", "s1"),
        ("note_twice", "s2"),
        ("note_wrong", "s3"),
        ("audio_missing", "s3"),
        ("open_comments", "s2"),
        *{("not_checked", s) for s in ("s1", "s2", "s3")},
    }


def test_text_is_safe_in_html_and_tags_are_not_part_of_a_review():
    note = SentenceNote("s1", "g1", {"sentence": "a < {b} & c", "translation": "x"})
    before = content(note)
    note.fields["tags"] = "A2"
    assert content(note) == before
    note.fields["cue"] = "b"
    assert content(note) != before
