"""Decks of letters, sounds and pairs: the same rights, history and export as decks of sentences."""

from pathlib import Path

import pytest

from al_tools import data_files
from al_tools.app_client import AppError, make_audio, pull
from webapp.server.__main__ import _add_decks
from tests.webapp.conftest import Server, small_data
from tests.webapp.test_al_tools import client

REPO = Path(__file__).parents[2]
PAIRS, SOUNDS = "en_to_de_minimal_pairs", "en_to_fr_ipa"
LETTERS = "en_to_ar_alphabet"


@pytest.fixture(scope="module")
def full(tmp_path_factory):
    """With the real words, which the letters need. Each test undoes its changes."""
    server = Server(tmp_path_factory.mktemp("full"), source_dir=REPO / "src")
    server.store.fill(data_files.read(REPO / "src/data"))
    return server


@pytest.fixture(scope="module")
def boss(full):
    return full.person("Ada", role="admin")


def _notes(person, deck):
    return {n["title"]: n for n in person.get(f"decks/{deck}/cards")["notes"]}


def _set(note, field, value):
    about = {"note": note["id"], "field": field, "old": note["values"].get(field, "")}
    return {"op": "set_sentence_field", **about, "value": value}


def _summary(person, deck):
    return {d["id"]: d for d in person.get("decks")}[deck]


def _errors(person, deck):
    return {
        title: p["text"]
        for title, n in _notes(person, deck).items()
        for p in n["problems"]
        if p["kind"] == "note_wrong"
    }


@pytest.mark.parametrize("deck", [PAIRS, SOUNDS, LETTERS, "en_to_hi_alphabet"])
def test_the_real_decks_have_no_serious_problem(boss, deck):
    assert _summary(boss, deck)["serious"] == 0


def test_letters_have_the_real_cards(boss):
    page = boss.get(f"decks/{LETTERS}/cards")
    beh = {n["title"]: n for n in page["notes"]}["ب"]
    assert beh["subtitle"] == "b"
    assert beh["cards"][:3] == ["Letter", "Writing", "Shapes"]
    assert beh["sentences"] == 3
    assert {"label": "the door", "text": "الْبَاب", "ipa": "/albaːb/"}.keys() == (
        page["examples"][0].keys()
    )
    shapes = page["model"]["templates"]["Shapes"]["front"]
    assert "changing" in shapes and "<script" not in shapes
    assert boss.http.get("/media/fonts/_al_arabic_regular.woff2").status_code == 200
    assert boss.http.get("/media/fonts/decks.yaml").status_code == 404


def test_edit_a_pair(full, boss):
    dieter = full.person("Dieter", "de_de")
    pair = _notes(dieter, PAIRS)["ihn / in"]
    check = {"op": "confirm", "aspect": "card", "deck": PAIRS, "concept": pair["id"]}
    checked = dieter.send(check | {"value": pair["content"]})["id"]
    change = dieter.send(_set(pair, "text_2", "im"))["id"]
    now = _notes(dieter, PAIRS)["ihn / im"]
    assert not now["checked"]
    assert [r["old"] for r in now["recordings"]] == [False, True]
    assert _summary(dieter, PAIRS)["serious"] == 1
    dieter.undo(change)
    assert _notes(dieter, PAIRS)["ihn / in"]["checked"]
    dieter.undo(checked)
    ana = full.person("Ana", "es_es")
    assert ana.fails(_set(pair, "text_2", "im"), status=403)["code"] == "forbidden"


def test_both_recordings_of_a_pair(boss, recording):
    pair = _notes(boss, PAIRS)["ihn / in"]
    first, second = pair["recordings"]
    upload = boss.upload(recording)["upload"]
    op = {"op": "set_sentence_audio", "note": pair["id"], "upload": upload}
    change = boss.send(op | {"slot": "text_2", "old": second["audio"]})["id"]
    now = _notes(boss, PAIRS)["ihn / in"]["recordings"]
    assert now[0] == first and now[1]["audio"] != second["audio"]
    boss.undo(change)
    assert _notes(boss, PAIRS)["ihn / in"]["recordings"] == [first, second]
    assert boss.fails(op | {"slot": "ipa_2", "old": ""})["code"] == "invalid"


def test_the_order_of_the_letters_matters(boss):
    notes = _notes(boss, LETTERS)
    beh, last = notes["ب"], list(notes.values())[-1]
    change = boss.send({"op": "move_note", "note": beh["id"], "after": last["id"]})
    assert list(_notes(boss, LETTERS))[-1] == "ب"
    # Other letters have words with this one.
    assert any("ب, too early" in e for e in _errors(boss, LETTERS).values())
    boss.undo(change["id"])
    first = boss.send({"op": "move_note", "note": beh["id"]})
    assert next(iter(_notes(boss, LETTERS))) == "ب"
    boss.undo(first["id"])
    assert _notes(boss, LETTERS) == notes


def test_wrong_words_are_refused(boss):
    beh = _notes(boss, LETTERS)["ب"]
    for value in ("the unicorn", "word|/IPA/", ""):
        op = _set(beh, "priority" if not value else "word_2", value)
        assert boss.fails(op)["code"] == "invalid"
    change = boss.send(_set(beh, "word_2", "كَلْب|/kalb/|a dog"))["id"]
    now = _notes(boss, LETTERS)["ب"]
    assert [r["slot"] for r in now["recordings"]] == ["", "word_1", "word_2"]
    boss.undo(change)


def test_a_reviewer_adds_a_sound(full, boss):
    fields = {"symbol": "ŋ", "sound": "like ng", "spellings": "ng", "priority": "3"}
    fields |= {f"word_{n}": "wine" for n in (1, 2, 3)}
    op = {"op": "create_sentence_note", "deck": SOUNDS, "fields": fields}
    line = full.person("Line", "fr_fr")
    change = line.send(op)["id"]
    assert list(_notes(line, SOUNDS))[-1] == "/ŋ/"
    assert "/ŋ/ must be once" in _errors(line, SOUNDS)["/ŋ/"]
    line.undo(change)


def test_names_of_concepts_stay_connected(full, boss):
    concept = next(c for c in full.data.concepts.values() if c.label == "wine")
    used = {
        t for t, n in _notes(boss, SOUNDS).items() if "wine" in n["values"].values()
    }
    assert used
    delete = {"op": "delete_concept", "concept": concept.id}
    assert boss.fails(delete)["code"] == "in_use"
    op = {"op": "update_concept", "concept": concept.id, "field": "label"}
    change = boss.send(op | {"value": "the wine!", "old": "wine"})["id"]
    after = _notes(boss, SOUNDS)
    assert all("the wine!" in after[t]["values"].values() for t in used)
    assert _errors(boss, SOUNDS) == {}
    boss.undo(change)
    assert _errors(boss, SOUNDS) == {}


def test_a_changed_word_shows_the_problem(full, boss):
    door = next(c.id for c in full.data.concepts.values() if c.label == "the door")
    word = full.data.main_word(door, "ar_xa")
    op = {"op": "update_word", "word": word.id, "field": "ipa", "old": word.ipa}
    change = boss.send(op | {"value": ""})["id"]
    assert _summary(boss, LETTERS)["serious"] > 0
    assert any("the door" in e for e in _errors(boss, LETTERS).values())
    boss.undo(change)
    assert _summary(boss, LETTERS)["serious"] == 0


def test_export_is_equal_to_git(full):
    """The order, all recordings and the names of the fields survive the way through the app."""
    files = full.visitor().http.get("/api/export").json()["files"]
    for deck in (PAIRS, SOUNDS, LETTERS):
        path = f"sentences/{deck}.json"
        assert files[path] == (REPO / "src/data" / path).read_text()


# ---------------------------------------------------------------- An older database


def test_add_the_decks_that_are_only_in_git(tmp_path):
    server = Server(tmp_path, source_dir=REPO / "src")
    server.store.fill(small_data())
    boss = server.person("Ada", role="admin")
    # Otherwise, a pull from this app would delete the decks in Git.
    folder = tmp_path / "src"
    (folder / "data/sentences").mkdir(parents=True)
    (folder / "data/sentences" / f"{PAIRS}.json").write_text("{}")
    with pytest.raises(AppError, match="add-decks"):
        pull(client(boss), folder)

    _add_decks(server.config, REPO / "src")
    _add_decks(server.config, REPO / "src")  # nothing more to do
    server.store.forget()
    pairs = _notes(boss, PAIRS)
    assert len(pairs) == 6
    name = pairs["ihn / in"]["recordings"][1]["audio"]
    assert boss.http.get(f"/media/audio/{name}").status_code == 200
    # These IDs were in use here.
    ids = [i for d in server.data.sentence_decks.values() for i in d.notes]
    assert len(ids) == len(set(ids)) and server.data.sentence_decks["es_gaps"].notes


def test_audio_command_makes_all_recordings(server, admin, recording):
    fields = {"text_1": "Ofen", "ipa_1": "/ˈoːfn̩/", "meaning_1": "oven"}
    fields |= {"text_2": "offen", "ipa_2": "/ˈɔfn̩/", "meaning_2": "open"}
    deck = {"op": "create_sentence_deck", "id": "p", "kind": "pair", "name": "P"}
    admin.send(
        deck | {"source_locale": "en_us", "target_locale": "de_de"},
        {"op": "create_sentence_note", "deck": "p", "fields": fields},
    )
    said = []

    def speak(text, is_ssml, voice):
        said.append(text)
        return recording

    make_audio(client(admin), "de_de", ["A"], speak, delay=0)
    assert said[-2:] == ["Ofen", "offen"]
    assert _notes(admin, "p")["Ofen / offen"]["problems"][0]["kind"] == "not_checked"
