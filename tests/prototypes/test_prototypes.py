"""Tests for the prototypes: the real files must build, and a card must not show its answer."""

import json
import re
import shutil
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
    """A gap card has a gap, and no brace is left over."""
    for _, deck in decks.values():
        for note in _notes(deck):
            assert not re.search(r"[{}]", "".join(note.values())), note
            gaps = [v for k, v in note.items() if k.startswith("Gap") and v]
            assert gaps
            for text in gaps:
                assert 'class="gap"' in text and "<b>" not in text, note


def test_ids_stay_the_same_in_each_build(decks, tmp_path):
    name = "es_grammar_gaps"
    again = json.loads(build_prototype(ROOT, name, REPO / "src", tmp_path).read_text())
    assert again == decks[name][1]


def _word_deck(root: Path, sentences: str) -> dict:
    """The real note type with one own note."""
    shutil.copytree(ROOT / "note_types", root / "note_types")
    shutil.copytree(ROOT / "en_advanced_words", root / "words")
    columns = "Word,Sentence 1,Sentence 2,Sentence 3,Sentence 4,Sentence 5"
    others = "IPA,Audio,Part of Speech,Definition,Usage,Say It"
    text = f"{columns},{others}\nfox,{sentences},,,,,,\n"
    (root / "words/notes.csv").write_text(text)
    file = build_prototype(root, "words", REPO / "src", root / "out")
    return json.loads(file.read_text())


def test_one_to_five_sentences_without_holes(tmp_path):
    (note,) = _notes(_word_deck(tmp_path, "A {fox}.,,The {fox} ran.,,"))
    assert note["Sentence 2"] == "The <b>fox</b> ran."
    assert ">f…<" in note["Gap 2"]
    assert note["Sentence 3"] == note["Gap 3"] == ""


@pytest.mark.parametrize("sentences", [",,,,", "A {fox}.,No braces.,,,"])
def test_word_without_a_marked_sentence_stops_the_build(tmp_path, sentences):
    with pytest.raises(ValueError, match="fox: each sentence needs braces"):
        _word_deck(tmp_path, sentences)


def test_cards_with_several_sentences_have_the_script(decks):
    meaning, word, _ = decks["de_in_de"][1]["note_models"][0]["tmpls"]
    for side in (meaning["qfmt"], meaning["afmt"], word["qfmt"], word["afmt"]):
        assert "<script>" in side and "%ROTATE%" not in side
    # The same sentence in question and answer, another one on the other card
    assert re.findall(r'shift="(\d)"', meaning["qfmt"] + meaning["afmt"]) == ["0"] * 3
    assert re.findall(r'shift="(\d)"', word["qfmt"] + word["afmt"]) == ["1"] * 3


def test_gap_with_first_letter():
    assert ">c… o…<" in gap("It was {called off}.", first_letter=True)
    assert ">v… a<" in gap("{Vuelve a} casa.".lower(), first_letter=True)
    assert ">p…<" in gap("a {pecuniary} penalty", first_letter=True)
    assert "p…" not in gap("a {pecuniary} penalty")


def test_unknown_word_or_deck_stops_the_build(tmp_path):
    with pytest.raises(ValueError, match="Unknown: nothing"):
        build_prototypes(ROOT, REPO / "src", tmp_path, ["nothing"], apkg=False)


def test_preview_embeds_only_fonts_that_the_deck_has(tmp_path):
    (tmp_path / "_a.woff2").write_bytes(b"font")
    css = embed_fonts('src: url("_a.woff2"); src: url("_b.ttf");', tmp_path)
    assert css == 'src: url(data:;base64,Zm9udA==); src: url("_b.ttf");'
