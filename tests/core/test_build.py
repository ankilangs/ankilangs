"""Tests for `al-tools build`: from the data to the CrowdAnki format."""

import json
import re
import shutil
from pathlib import Path

import pytest
import yaml

from al_tools import data_files
from al_tools.build import build_decks
from al_tools.registry import DeckRegistry
from tests.cards.builder import Builder

REPO = Path(__file__).parents[2]
DECK = "en_to_es_625"


@pytest.fixture
def project(tmp_path):
    """A small project: two words, the real templates, one deck."""
    b = Builder("en_us", "es_es")
    b.data.decks = {}
    deck_data = b.deck(DECK, "en_us", "es_es")
    cat = b.concept("the cat", en_us="the cat", es_es="el gato")
    dog = b.concept("the dog", en_us="the dog", es_es="el perro")
    deck_data.guids = {(cat, ""): "a1", (dog, ""): "a2"}
    b.data.concepts[cat].picture = "al_cat.jpg"
    b.data.concepts[cat].picture_source = "Unsplash"
    for word in b.data.words.values():
        word.audio = word.audio_for = ""
    gato = b.word("es_es", "el gato")
    gato.audio, gato.audio_for = "al_es_es_el_gato.mp3", "el gato"
    gato.audio_source = "Google Cloud TTS\nVoice: es-ES-Studio-C"
    data_files.write(tmp_path / "src/data", data_files.to_files(b.data))
    (tmp_path / "src/media/imgs").mkdir(parents=True)
    (tmp_path / "src/media/imgs/al_cat.jpg").write_bytes(b"a cat")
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
    (tmp_path / "decks.yaml").write_text(yaml.dump({"decks": {DECK: deck}}))
    return tmp_path


def _build(project: Path) -> dict:
    build_decks(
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


def test_each_answer_links_to_its_note_in_the_app(project):
    deck = _build(project)
    assert [n["fields"][-1] for n in deck["notes"]] == ["c0001", "c0002"]
    for template in deck["note_models"][0]["tmpls"]:
        url = f"https://app.ankilangs.org/n/{DECK}/{{{{ID}}}}"
        assert f'href="{url}"' in template["afmt"] and url not in template["qfmt"]


def test_the_id_is_the_last_field_of_all_note_types():
    """A field at another place would break the update of published decks again."""
    files = list((REPO / "src/note_models").rglob("note_model.yaml"))
    assert len(files) == 6
    for file in files:
        fields = [f["name"] for f in yaml.safe_load(file.read_text())["fields"]]
        assert fields.index("ID") == len(fields) - 1, file


def test_media_folder_has_only_current_files(project):
    media = project / "build/EN_to_ES_625_Words/media"
    media.mkdir(parents=True)
    (media / "old.mp3").write_bytes(b"old")
    (media / "al_es_es_el_gato.mp3").write_bytes(b"other recording")
    deck = _build(project)
    # The style of the cards needs the font for IPA.
    assert deck["media_files"] == [
        "_al_ipa_regular.woff2",
        "al_cat.jpg",
        "al_es_es_el_gato.mp3",
    ]
    assert sorted(f.name for f in media.iterdir()) == deck["media_files"]
    assert 'url("_al_ipa_regular.woff2")' in deck["note_models"][0]["css"]
    assert (media / "al_es_es_el_gato.mp3").read_bytes() == b"meow"


def test_note_without_guid_stops_the_build(project):
    """A new GUID at each build would give learners the note twice."""
    file = project / "src/data/decks" / f"{DECK}.json"
    file.write_text(file.read_text().replace('"guid": "a2"', '"guid": ""'))
    with pytest.raises(ValueError, match="no GUID for el perro"):
        _build(project)


def test_every_published_deck_has_its_own_ids():
    decks = DeckRegistry(REPO / "decks.yaml").all()
    ids = [i for d in decks for i in (d.crowdanki_uuid, d.note_model_uuid)]
    assert all(re.fullmatch(r"[0-9a-f-]{36}", i) for i in ids)
    assert len(set(ids)) == len(ids)


def test_an_extra_word_has_only_two_cards(project):
    """Main and extra words have one note type, because Anki ignores an update to another type."""
    path = project / "src/data"
    data = data_files.read(path)
    (cat,) = (c for c in data.concepts.values() if c.label == "the cat")
    dog = next(w for w in data.words.values() if w.text == "el perro")
    data.links[cat.id][dog.id] = "extra"
    data.decks[DECK].guids[cat.id, dog.id] = "a3"
    data_files.write(path, data_files.to_files(data))
    deck = _build(project)
    (model,) = deck["note_models"]
    names = [f["name"] for f in model["flds"]]
    extra = {n["guid"]: n["fields"][names.index("Extra Word")] for n in deck["notes"]}
    assert extra == {"a1": "", "a2": "", "a3": "1"}
    hidden = [t["name"] for t in model["tmpls"] if "{{^Extra Word}}" in t["qfmt"]]
    assert hidden == ["Pronunciation", "Spelling"]
