"""Tests for `al-tools build`: from CSV files to the CrowdAnki format."""

import json
import re
import shutil
from pathlib import Path

import pytest
import yaml

from al_tools.build import build_decks
from al_tools.core import csv2sqlite
from al_tools.registry import DeckRegistry

REPO = Path(__file__).parents[2]
DATA = Path(__file__).parent / "testdata" / "test_build"


@pytest.fixture
def project(tmp_path):
    """A small project: two words, the real templates, one deck."""
    shutil.copytree(DATA, tmp_path / "src/data")
    shutil.copytree(REPO / "src/note_models", tmp_path / "src/note_models")
    (tmp_path / "src/headers").mkdir()
    shutil.copy(REPO / "src/headers/default.yaml", tmp_path / "src/headers")
    (tmp_path / "description.html").write_text("<b>A deck</b>")
    audio = tmp_path / "src/media/audio/es_ES"
    audio.mkdir(parents=True)
    (audio / "al_es_es_el_gato.mp3").write_bytes(b"meow")
    deck = {
        "name": "Spanish",
        "tag_name": "EN_to_ES_625_Words",
        "description_file": str(tmp_path / "description.html"),
        "content_dir": "",
        "version": "1.0.0",
        "deck_type": "625",
        "source_locale": "en_us",
        "target_locale": "es_es",
        "crowdanki_uuid": "deck-uuid",
        "note_model_uuid": "model-uuid",
        "note_model_name": "EN to ES",
    }
    (tmp_path / "decks.yaml").write_text(yaml.dump({"decks": {"en_to_es_625": deck}}))
    csv2sqlite(tmp_path / "src/data", tmp_path / "test.db", force=True)
    return tmp_path


def _build(project: Path) -> dict:
    build_decks(
        project / "test.db",
        project / "src/data",
        project / "src",
        project / "build",
        project / "decks.yaml",
    )
    return json.loads((project / "build/EN_to_ES_625_Words/deck.json").read_text())


def test_notes_have_the_fields_of_the_note_type(project):
    deck = _build(project)
    model = deck["note_models"][0]
    names = [f["name"] for f in model["flds"]]
    cat, dog = (dict(zip(names, n["fields"], strict=True)) for n in deck["notes"])

    assert [n["guid"] for n in deck["notes"]] == ["a1", "a2"]
    assert deck["notes"][0]["note_model_uuid"] == model["crowdanki_uuid"]
    assert deck["notes"][0]["tags"] == ["AnkiLangs::ES"]
    assert (cat["Source Text"], cat["Target Text"]) == ("the cat", "el gato")
    assert cat["Target Audio"] == "[sound:al_es_es_el_gato.mp3]"
    assert cat["Source & License"] == (
        "Picture:<br>Unsplash<br><br>"
        "Audio:<br>Google Cloud TTS<br>Voice: es-ES-Studio-C"
    )
    assert dog["Source & License"] == ""


def test_label_is_in_the_source_language(project):
    model = _build(project)["note_models"][0]
    assert [t["name"] for t in model["tmpls"]] == [
        "Pronunciation",
        "Spelling",
        "Listening",
        "Reading",
    ]
    for template in model["tmpls"]:
        label = f"Spanish | {template['name']}"
        assert label in template["qfmt"] and label in template["afmt"]
        assert "%LABEL%" not in template["qfmt"] + template["afmt"]


def test_media_folder_has_only_current_files(project):
    media = project / "build/EN_to_ES_625_Words/media"
    media.mkdir(parents=True)
    (media / "old.mp3").write_bytes(b"old")
    (media / "al_es_es_el_gato.mp3").write_bytes(b"other recording")
    deck = _build(project)
    # The style of the cards needs the font for IPA.
    assert deck["media_files"] == ["_al_ipa_regular.woff2", "al_es_es_el_gato.mp3"]
    assert sorted(f.name for f in media.iterdir()) == deck["media_files"]
    assert 'url("_al_ipa_regular.woff2")' in deck["note_models"][0]["css"]
    assert (media / "al_es_es_el_gato.mp3").read_bytes() == b"meow"


def test_new_entry_gets_a_guid_that_stays(project):
    pairs = project / "src/data/625_words-from-en_us-to-es_es.csv"
    pairs.write_text(pairs.read_text().replace("the dog,a2", "the dog,"))
    csv2sqlite(project / "src/data", project / "test.db", force=True)
    first = _build(project)["notes"][1]["guid"]
    assert first
    assert first in pairs.read_text()
    csv2sqlite(project / "src/data", project / "test.db", force=True)
    assert _build(project)["notes"][1]["guid"] == first


def test_every_published_deck_has_its_own_ids():
    decks = DeckRegistry(REPO / "decks.yaml").all()
    ids = [i for d in decks for i in (d.crowdanki_uuid, d.note_model_uuid)]
    assert all(re.fullmatch(r"[0-9a-f-]{36}", i) for i in ids)
    assert len(set(ids)) == len(ids)
