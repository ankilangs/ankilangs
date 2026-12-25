"""The JSON files keep all data, and give the same decks."""

from pathlib import Path

import pytest

from al_tools import data_files
from al_tools.cards import make_notes
from al_tools.differences import report_differences
from al_tools.import_csv import import_csv
from al_tools.model import READING, Check, DeckConcept, Hint
from al_tools.registry import DeckRegistry
from tests.cards.builder import Builder

REPO = Path(__file__).parents[2]


@pytest.fixture
def full():
    """Data with a value in every field."""
    b = Builder()
    sky = b.concept(
        "sky", en="the sky", es=["el cielo", "el aire"], explain={"en": "x"}
    )
    word, extra = b.word("es", "el cielo"), b.word("es", "el aire")
    word.text, word.ipa, word.ipa_for = "los cielos", "/x/", "el cielo"
    word.tts_text, word.tts_is_ssml = "<speak>x</speak>", True
    concept = b.data.concepts[sky]
    concept.no_own_word, concept.clarification = {"fr"}, "above"
    concept.picture, concept.picture_source = "al_sky.jpg", "https://example.org"
    deck = b.data.decks["deck"]
    deck.guids[sky, extra.id] = "small"
    deck.hints[sky, "", READING] = Hint("more", "")
    deck.concepts[sky] = DeckConcept("reason", True, "a note")
    b.data.media = {w.audio: f"hash {w.id}" for w in b.data.words.values()}
    b.data.checked = {
        Check("audio", word=word.id),
        Check("ipa", word=word.id),
        Check("word", sky, word.id),
        Check("card", sky, "", "deck"),
        Check("card", sky, extra.id, "deck"),
    }
    return b.data


def test_files_keep_all_data(full, tmp_path):
    data_files.write(tmp_path, data_files.to_files(full))
    assert data_files.read(tmp_path) == full


def test_only_changed_files_are_written(full, tmp_path):
    files = data_files.to_files(full)
    assert len(data_files.write(tmp_path, files)) == 4
    assert data_files.write(tmp_path, files) == []
    full.words["w00001"].text = "sky"
    assert data_files.write(tmp_path, data_files.to_files(full)) == ["words/en.json"]


def test_a_change_of_one_word_changes_one_line(full, tmp_path):
    data_files.write(tmp_path, data_files.to_files(full))
    before = (tmp_path / "words/es.json").read_text().splitlines()
    full.words["w00003"].text = "el viento"
    data_files.write(tmp_path, data_files.to_files(full))
    after = (tmp_path / "words/es.json").read_text().splitlines()
    assert len([1 for a, b in zip(before, after, strict=True) if a != b]) == 1


@pytest.mark.skipif(
    data_files.exists(REPO / "src/data"), reason="the CSV files are gone"
)
def test_real_data_every_difference_has_a_rule():
    """The report raises an error for a difference that no rule explains."""
    registry = DeckRegistry(REPO / "decks.yaml")
    text = report_differences(REPO / "src/data", registry)
    assert text == (REPO / "docs/concept-model-differences.md").read_text(), (
        "Run: uv run al-tools report-differences"
    )


@pytest.mark.skipif(
    data_files.exists(REPO / "src/data"), reason="the CSV files are gone"
)
def test_real_data_gives_the_same_decks_after_export_and_import():
    decks = {
        d.deck_id: (d.source_locale, d.target_locale)
        for d in DeckRegistry(REPO / "decks.yaml").by_type("625")
    }
    data, _ = import_csv(REPO / "src/data", decks)
    again = data_files.from_files(data_files.to_files(data))
    for deck in decks:
        old, new = make_notes(data, deck), make_notes(again, deck)
        assert [n.content for n in old] == [n.content for n in new]
        assert all(n.guid for n in new)


def test_priority_survives_and_the_highest_wins():
    b = Builder()
    sky = b.concept("sky", en="sky", es="el cielo")
    heaven = b.concept("heaven", en="sky", es="el cielo")
    b.data.concepts[sky].priority = "3"
    b.data.concepts[heaven].priority = "2"
    data = data_files.from_files(data_files.to_files(b.data))
    assert data.concepts[sky].priority == "3"
    (note,) = make_notes(data, "deck")  # one note for both
    assert note.priority == "2"
