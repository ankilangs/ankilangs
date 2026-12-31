"""Decks made of sentences: edit, review, undo, audio and export."""

import pytest

from al_tools import data_files
from al_tools.app_client import make_audio, pull
from tests.webapp.test_al_tools import client

RULE = {
    "op": "set_sentence_field",
    "note": "s0001",
    "field": "rule",
    "value": "a fact",
    "old": "",
}
NEW = {
    "op": "create_sentence_note",
    "deck": "es_gaps",
    "fields": {"sentence": "Él {es} alto.", "translation": "He is tall."},
}


def notes(person, deck="es_gaps"):
    return {n["id"]: n for n in person.get(f"decks/{deck}/cards")["notes"]}


def confirm(note, deck="es_gaps"):
    return {
        "op": "confirm",
        "aspect": "card",
        "deck": deck,
        "concept": note["id"],
        "value": note["content"],
    }


def test_deck_list_shows_what_is_left(ana):
    (deck,) = [d for d in ana.get("decks") if d["id"] == "es_gaps"]
    assert (deck["kind"], deck["notes"], deck["checked"]) == ("gap", 1, 0)


def test_cards_are_those_of_anki(ana):
    page = ana.get("decks/es_gaps/cards")
    (note,) = page["notes"]
    fields = dict(zip(page["model"]["fields"], note["fields"]))
    assert fields["Gap"] == 'Madrid <span class="gap">…</span> la capital.'
    assert fields["Sentence"] == "Madrid <b>es</b> la capital."
    template = page["model"]["templates"]["Gap"]
    assert "What is missing?" in template["front"]
    assert "{{Rule}}" in template["back"] and "%" not in template["back"]


def test_confirmed_until_the_text_changes(server, ana):
    ana.send(confirm(notes(ana)["s0001"]))
    assert notes(ana)["s0001"]["checked"]
    change = ana.send(RULE)
    assert not notes(ana)["s0001"]["checked"]
    ana.undo(change["id"])
    assert "rule" not in notes(ana)["s0001"]["values"]
    assert notes(ana)["s0001"]["checked"]


def test_tags_do_not_need_a_new_review(ana):
    ana.send(confirm(notes(ana)["s0001"]))
    ana.send(RULE | {"field": "tags", "value": "ser-estar"})
    assert notes(ana)["s0001"]["checked"]


def test_nobody_confirms_what_they_did_not_see(ana):
    old = confirm(notes(ana)["s0001"])
    ana.send(RULE)
    assert ana.fails(old, status=409)["code"] == "conflict"


@pytest.mark.parametrize(
    "field, value",
    [
        ("sentence", ""),
        ("sentence", "Madrid es la capital."),
        ("sentence", "Madrid {es} la {capital."),
        ("word", "x"),
    ],
)
def test_wrong_texts_are_refused(ana, field, value):
    old = notes(ana)["s0001"]["values"].get(field, "")
    op = RULE | {"field": field, "value": value, "old": old}
    assert (error := ana.fails(op))["code"] == "invalid"
    assert error["field"] == field


def test_word_keeps_at_least_one_sentence(admin):
    op = {"op": "set_sentence_field", "note": "s0002", "field": "sentence_1"}
    remove = op | {"value": "", "old": "A {fox} ran away."}
    assert admin.fails(remove)["code"] == "invalid"
    second = op | {"field": "sentence_2", "value": "The {fox}!", "old": ""}
    admin.send(second, remove)
    page = admin.get("decks/en_words/cards")
    fields = dict(zip(page["model"]["fields"], page["notes"][0]["fields"]))
    assert fields["Sentence 1"] == "The <b>fox</b>!"
    assert fields["Gap 1"] == 'The <span class="gap">…</span>!'


def test_hint_is_on_the_question_of_the_word_card(admin):
    op = {"op": "set_sentence_field", "note": "s0002", "field": "hint"}
    admin.send(op | {"value": "an animal", "old": ""})
    page = admin.get("decks/en_words/cards")
    fields = dict(zip(page["model"]["fields"], page["notes"][0]["fields"]))
    assert fields["Hint"] == "an animal"
    templates = page["model"]["templates"]
    assert "{{Hint}}" in templates["Word"]["front"]
    assert "{{Hint}}" not in templates["Meaning"]["front"]


def test_second_editor_does_not_overwrite_the_first(ana, admin):
    admin.send(RULE)
    error = ana.fails(RULE | {"value": "other"}, status=409)
    assert (error["code"], error["current"]) == ("conflict", "a fact")


def test_new_note_and_its_undo(server, admin):
    change = admin.send(NEW)
    id_ = change["results"][0]["note"]
    assert id_ > "s0002"
    assert notes(admin)[id_]["values"] == NEW["fields"]
    admin.undo(change["id"])
    assert id_ not in notes(admin)
    # An ID is never used for another note.
    assert admin.send(NEW)["results"][0]["note"] != id_


def test_deleted_note_comes_back_with_everything(server, admin, ana):
    ana.send(confirm(notes(ana)["s0001"]))
    ana.send(
        {
            "op": "open_issue",
            "kind": "comment",
            "deck": "es_gaps",
            "concept": "s0001",
            "text": "?",
        }
    )
    before = notes(admin)
    change = admin.send({"op": "delete_sentence_note", "note": "s0001"})
    assert notes(admin) == {}
    assert admin.get("issues") == []
    admin.undo(change["id"])
    assert notes(admin) == before


def test_comments_are_for_the_author_and_the_admin(server, admin, ana):
    ben = server.person("Ben", "es_es")
    op = {"op": "open_issue", "kind": "comment", "concept": "s0001", "text": "odd"}
    issue = ana.send(op | {"deck": "es_gaps"})["results"][0]["issue"]
    (seen,) = notes(admin)["s0001"]["issues"]
    assert (seen["text"], seen["name"]) == ("odd", "Ana")
    assert notes(ben)["s0001"]["issues"] == []
    (listed,) = admin.get("issues")
    assert (listed["label"], listed["deck_id"]) == ("Madrid es la capital.", "es_gaps")
    assert admin.get("todo")
    admin.send({"op": "close_issue", "issue": issue})
    assert notes(ana)["s0001"]["issues"] == []


def test_history_names_the_note_and_the_field(admin):
    admin.send(RULE)
    (change,) = admin.get("changes?about=s0001")
    (detail,) = change["details"]
    assert (detail["label"], detail["field"], detail["deck"], detail["new"]) == (
        "Madrid es la capital.",
        "rule",
        "es_gaps",
        "a fact",
    )


def test_audio_belongs_to_the_text(server, ana, recording):
    upload = ana.upload(recording)["upload"]
    ana.send({"op": "set_sentence_audio", "note": "s0001", "upload": upload, "old": ""})
    (main,) = notes(ana)["s0001"]["recordings"]
    assert main["audio"].endswith(".mp3") and not main["old"]
    assert ana.http.get(f"/media/audio/{main['audio']}").status_code == 200
    ana.send(
        RULE
        | {
            "field": "sentence",
            "value": "Roma {es} la capital.",
            "old": "Madrid {es} la capital.",
        }
    )
    assert notes(ana)["s0001"]["recordings"][0]["old"]


def test_audio_command_and_pull(server, admin, recording, tmp_path):
    said = []

    def speak(text, is_ssml, voice):
        said.append(text)
        return recording

    app = client(admin)
    assert make_audio(app, "en_us", ["A"], speak, delay=0) == 1
    assert said == ["fox"]
    # The other test data has no real audio files.
    with server.store.writing() as conn:
        conn.execute("UPDATE word SET audio = '', audio_for = '', audio_source = ''")
    server.store.forget()

    result = pull(app, tmp_path)

    assert "sentences/en_words.json" in result.data
    assert len(result.audio) == 1
    again = data_files.read(tmp_path / "data")
    assert again.sentence_decks == server.data.sentence_decks


def test_deck_id_is_free_in_both_kinds(admin):
    deck = {
        "op": "create_sentence_deck",
        "id": "de_es",
        "kind": "gap",
        "name": "x",
        "source_locale": "es_es",
        "target_locale": "es_es",
    }
    assert admin.fails(deck)["code"] == "exists"
    admin.send(deck | {"id": "new"})
    assert admin.get("decks/new/cards")["notes"] == []


def test_reviewers_are_in_the_credits(server, ana):
    ana.http.patch("/api/session", json={"credit_name": "Ana B."})
    ana.send(RULE)
    assert "Ana B." in str(server.visitor().http.get("/api/export").json())
