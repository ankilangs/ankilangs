"""Tests for the prototypes: the real files must build, and a card must not show its answer."""

import json
import re
from pathlib import Path

import pytest

from al_tools.prototypes import (
    build_prototype,
    build_prototypes,
    embed_fonts,
    gap,
    names,
)

REPO = Path(__file__).parents[2]
ROOT = REPO / "prototypes"
WORDS = REPO / "src/data/625_words-base-es_es.csv"

pytestmark = pytest.mark.skipif(not WORDS.is_file(), reason="the CSV files are gone")


@pytest.fixture(scope="module")
def decks(tmp_path_factory):
    out = tmp_path_factory.mktemp("prototypes")
    files = build_prototypes(ROOT, REPO / "src", out, [], apkg=False)
    return {f.parent.name: (f, json.loads(f.read_text())) for f in files}


def _notes(deck: dict) -> list[dict[str, str]]:
    columns = [f["name"] for f in deck["note_models"][0]["flds"]]
    return [dict(zip(columns, n["fields"], strict=True)) for n in deck["notes"]]


def test_all_prototypes_build_with_their_media(decks):
    assert set(decks) == set(names(ROOT))
    for file, deck in decks.values():
        assert deck["notes"]
        media = {f.name for f in (file.parent / "media").iterdir()}
        assert media == set(deck["media_files"])
        html = json.dumps(deck["note_models"])
        assert "%LABEL%" not in html


def test_every_gap_hides_the_answer(decks):
    """A gap card has exactly one gap, and no brace is left over."""
    for _, deck in decks.values():
        for note in _notes(deck):
            assert not re.search(r"[{}]", "".join(note.values())), note
            if "Gap" in note:
                assert note["Gap"].count('class="gap"') == 1, note
                assert "<b>" not in note["Gap"]


def test_ids_stay_the_same_in_each_build(decks, tmp_path):
    name = "es_grammar_gaps"
    again = json.loads(build_prototype(ROOT, name, REPO / "src", tmp_path).read_text())
    assert again == decks[name][1]


def test_words_of_a_sentence_do_not_play_by_themselves(decks):
    note = _notes(decks["es_sentences"][1])[0]
    assert "<audio" in note["Words"] and "[sound:" not in note["Words"]


def test_gap_with_first_letter():
    assert ">p…<" in gap("a {pecuniary} penalty", first_letter=True)
    assert "p…" not in gap("a {pecuniary} penalty")


def test_unknown_word_or_deck_stops_the_build(tmp_path):
    with pytest.raises(ValueError, match="Unknown: nothing"):
        build_prototypes(ROOT, REPO / "src", tmp_path, ["nothing"], apkg=False)


def test_preview_embeds_only_fonts_that_the_deck_has(tmp_path):
    (tmp_path / "_a.woff2").write_bytes(b"font")
    css = embed_fonts('src: url("_a.woff2"); src: url("_b.ttf");', tmp_path)
    assert css == 'src: url(data:;base64,Zm9udA==); src: url("_b.ttf");'
