"""Decks from files (letters, sounds, minimal pairs): people check them, but do not edit them here."""

from pathlib import Path

import pytest

from al_tools import data_files
from tests.webapp.conftest import Server, small_data

REPO = Path(__file__).parents[2]
PAIRS = "en_to_de_minimal_pairs"
LETTERS = "en_to_ar_alphabet"


@pytest.fixture
def server(tmp_path):
    server = Server(tmp_path, decks_file=REPO / "decks.yaml")
    server.store.fill(small_data())
    return server


@pytest.fixture(scope="module")
def full(tmp_path_factory):
    """With the real words, which the letters need."""
    server = Server(
        tmp_path_factory.mktemp("full"),
        decks_file=REPO / "decks.yaml",
        source_dir=REPO / "src",
    )
    server.store.fill(data_files.read(REPO / "src/data"))
    return server


@pytest.fixture
def dieter(server):
    return server.person("Dieter", "de_de")


def _summary(person, deck):
    return {d["id"]: d for d in person.get("decks")}[deck]


def _confirm(note, deck=PAIRS):
    about = {"deck": deck, "concept": note["id"], "value": note["content"]}
    return {"op": "confirm", "aspect": "card", **about}


def test_only_decks_with_languages_of_the_app(server, dieter):
    ids = {d["id"] for d in dieter.get("session")["decks"]}
    assert PAIRS in ids and LETTERS not in ids


def test_check_and_undo(server, dieter):
    first, *_ = dieter.get(f"decks/{PAIRS}/cards")["notes"]
    assert first["title"] == "vieler / Filla" and not first["checked"]
    change = dieter.send(_confirm(first))["id"]
    assert dieter.get(f"decks/{PAIRS}/cards")["notes"][0]["checked"]
    assert _summary(dieter, PAIRS)["checked"] == 1
    dieter.undo(change)
    assert _summary(dieter, PAIRS)["checked"] == 0


def test_check_needs_the_current_content_and_the_language(server, dieter, ana):
    first, *_ = dieter.get(f"decks/{PAIRS}/cards")["notes"]
    old = {**first, "content": "old"}
    assert dieter.fails(_confirm(old), status=409)["code"] == "conflict"
    assert ana.fails(_confirm(first), status=403)["code"] == "forbidden"


def test_comment_reaches_the_admin(server, dieter, admin):
    first, *_ = dieter.get(f"decks/{PAIRS}/cards")["notes"]
    op = {"op": "open_issue", "kind": "comment", "deck": PAIRS, "text": "old word"}
    dieter.send({**op, "concept": first["id"]})
    (issue,) = admin.get(f"decks/{PAIRS}/cards")["notes"][0]["issues"]
    assert (issue["text"], issue["name"]) == ("old word", "Dieter")
    assert _summary(admin, PAIRS)["comments"] == 1
    assert admin.get("issues")[0]["label"] == "vieler / Filla"
    assert admin.get("todo?locales=de_de")["comments"] == []
    assert dieter.fails({**op, "concept": "f0"})["code"] == "not_found"


def test_letters_have_the_real_cards(full):
    admin = full.person("Ada", role="admin")
    found = admin.get(f"decks/{LETTERS}/cards")
    assert found["error"] == ""
    by_title = {n["title"]: n for n in found["notes"]}
    beh = by_title["ب"]
    assert beh["subtitle"] == "b"
    assert beh["cards"][:3] == ["Letter", "Writing", "Shapes"]
    assert beh["sentences"] == 3
    shapes = found["model"]["templates"]["Shapes"]["front"]
    assert "changing" in shapes and "<script" not in shapes
    font = admin.http.get("/media/fonts/_al_arabic_regular.woff2")
    assert font.status_code == 200


def test_a_word_that_does_not_fit_any_more_does_not_break_the_list(full):
    admin = full.person("Ben", role="admin")
    word = full.data.main_word(
        next(c.id for c in full.data.concepts.values() if c.label == "the door"),
        "ar_xa",
    )
    op = {"op": "update_word", "word": word.id, "field": "ipa", "old": word.ipa}
    change = admin.send({**op, "value": ""})["id"]
    assert _summary(admin, LETTERS)["serious"] == 1
    assert "the door" in admin.get(f"decks/{LETTERS}/cards")["error"]
    admin.undo(change)
    assert _summary(admin, LETTERS)["serious"] == 0


def test_fonts_are_only_fonts(full):
    admin = full.person("Cy", role="admin")
    assert admin.http.get("/media/fonts/decks.yaml").status_code == 404
