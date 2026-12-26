"""The JSON files keep all data, and give the same decks."""

from pathlib import Path

import pytest

from al_tools import data_files
from al_tools.model import READING, Check, DeckConcept, Hint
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


def test_real_data_stays_the_same_after_reading_and_writing(tmp_path):
    source = REPO / "src/data"
    data_files.write(tmp_path, data_files.to_files(data_files.read(source)))
    files = sorted(tmp_path.rglob("*.json"))
    assert len(files) > 40
    for file in files:
        assert file.read_text() == (source / file.relative_to(tmp_path)).read_text()
