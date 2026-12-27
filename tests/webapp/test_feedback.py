"""Visitors without an account: they read the decks and send feedback, and see nothing private."""

import json

import pytest

from webapp.server.feedback import client_of
from webapp.server.notify import Notifier

ADDRESS = "ada@example.org"
DECK, NOTE = "en_de", "c0004"


def _send(person, status=204, **body):
    answer = person.http.post("/api/feedback", json=body)
    assert answer.status_code == status, answer.text
    return answer.json() if status != 204 else None


def _delete(admin, *ids):
    answer = admin.http.post("/api/feedback/delete", json={"ids": ids})
    assert answer.status_code == 204, answer.text


def test_a_visitor_reads_decks_but_no_names_or_comments(server, ana):
    comment = {"op": "open_issue", "kind": "comment", "text": "secret comment"}
    ana.send(comment | {"concept": "c0004"}, comment | {"concept": "s0001"})
    visitor = server.visitor()
    session = visitor.get("session")
    assert session["account"] is None and session["languages"]
    decks = visitor.get("decks")
    assert "serious" not in decks[0] and decks[0]["notes"]
    for deck in decks:
        page = visitor.get(f"decks/{deck['id']}/cards")
        assert page["notes"]
        text = json.dumps(page)
        assert "secret comment" not in text and "Ana" not in text
        assert not any(n["problems"] for n in page["notes"])


def test_a_visitor_reads_the_table_but_not_the_lists(server, ana):
    mark = {"op": "open_issue", "kind": "comment", "text": "secret comment"}
    ana.send(mark | {"concept": "c0004"})
    visitor = server.visitor()
    table = visitor.get("concepts?locales=en_us,es_es")
    assert {"en_us", "es_es"} == table["concepts"][0]["cells"].keys()
    text = json.dumps(table)
    assert "secret comment" not in text and "Ana" not in text
    assert visitor.http.get("/api/concepts/c0004").status_code == 401


def test_a_message_about_a_word_in_the_table(server, admin):
    gato = server.word("es_es", "el gato")
    _send(server.visitor(), note=f"c0004-{gato.id}", text="Or la gata?")
    server.clock.wait(seconds=11)
    _send(server.visitor(), note="c0004", text="French: le chat")
    titles = [m["title"] for m in admin.get("feedback")]
    assert sorted(titles) == ["the cat", "the cat: el gato (Spanish)"]


def test_the_link_on_a_card_opens_its_note(server):
    page = server.visitor().get(f"decks/{DECK}/notes/{NOTE}")
    assert [n["id"] for n in page["notes"]] == [NOTE]
    assert page["model"]["templates"]


def test_an_old_link_works_after_notes_were_joined_or_deleted(server):
    """heaven (c0002) and the sky (c0001) are one note in German and Spanish."""
    visitor = server.visitor()
    (note,) = visitor.get("decks/de_es/notes/c0002")["notes"]
    assert note["id"] == "c0001"
    (note,) = visitor.get("decks/de_es/notes/c0002-w99999")["notes"]
    assert note["id"] == "c0001"
    assert visitor.get(f"decks/{DECK}/notes/c9999")["notes"] == []
    assert visitor.http.get("/api/decks/nothing/notes/c0001").status_code == 404


def test_feedback_until_an_admin_deletes_it(server, admin):
    _send(server.visitor(), deck=DECK, note=NOTE, text=" Wrong! ", contact="a@b.org")
    (message,) = admin.get("feedback")
    assert (message["text"], message["contact"]) == ("Wrong!", "a@b.org")
    assert message["title"]
    _delete(admin, message["id"])
    assert admin.get("feedback") == []


def test_delete_many_messages(server, admin):
    visitor = server.visitor()
    for text in "abcd":
        _send(visitor, text=text)
        server.clock.wait(seconds=11)
    d, c, b, _ = admin.get("feedback")
    _delete(admin, d["id"], b["id"], c["id"], 999)
    assert [m["text"] for m in admin.get("feedback")] == ["a"]


def test_feedback_changes_no_data(server, admin):
    _send(server.visitor(), deck=DECK, note=NOTE, text="x")
    assert admin.get("changes") == [] and admin.get("issues") == []
    assert "feedback" not in admin.http.get("/api/export").text


def test_feedback_about_a_note_that_is_gone(server, admin):
    _send(server.visitor(), deck="old_deck", note="c9999", text="x")
    assert admin.get("feedback")[0]["title"] == ""


@pytest.mark.parametrize(
    "body",
    [
        {"text": "  "},
        {"text": "x" * 2001},
        {"text": "x", "contact": "x" * 201},
        {"text": "x", "note": "<b>"},
    ],
)
def test_wrong_feedback(server, body):
    assert _send(server.visitor(), status=422, **body)["errors"]


def test_limit_and_time_to_live(server, admin):
    visitor = server.visitor()
    _send(visitor, text="x")
    server.clock.wait(seconds=5)
    assert _send(visitor, status=429, text="x")["errors"][0]["code"] == "too_many"
    server.clock.wait(seconds=6)
    _send(visitor, text="y")
    assert len(admin.get("feedback")) == 2
    server.clock.wait(days=366)
    assert [m["text"] for m in type(admin)(server, admin.id).get("feedback")] == []


def test_one_household_counts_as_one():
    assert client_of("2001:db8::1") == client_of("2001:db8::ffff:2")
    assert client_of("192.0.2.1") != client_of("192.0.2.2")


def test_one_email_for_all_messages(server, admin):
    notifier = Notifier(server.store, server.mailer, (ADDRESS,), "https://al.example")
    visitor = server.visitor()
    text = "Wrong!\nSubject: x"
    _send(visitor, deck=DECK, note=NOTE, text=text, contact="Eve\n x")
    server.clock.wait(minutes=20)
    _send(visitor, text="Nice")
    server.clock.wait(minutes=20)
    assert not notifier.check_feedback()

    server.clock.wait(minutes=20)
    assert notifier.check_feedback()
    ((to, mail),) = server.mailer.sent
    assert to == ADDRESS
    assert f": https://al.example/n/{DECK}/{NOTE}\n    Wrong!\n    Subject: x\n" in mail
    assert "    Contact: Eve x\n" in mail and "General\n    Nice\n" in mail
    assert not notifier.check_feedback()


def test_no_email_about_deleted_messages(server, admin):
    notifier = Notifier(server.store, server.mailer, (ADDRESS,), "")
    _send(server.visitor(), text="x")
    _delete(admin, admin.get("feedback")[0]["id"])
    server.clock.wait(days=1)
    assert not notifier.check_feedback()


def test_too_many_messages(server, admin, monkeypatch):
    monkeypatch.setattr("webapp.server.feedback.MAX_STORED", 1)
    visitor = server.visitor()
    _send(visitor, text="x")
    server.clock.wait(seconds=11)
    _send(visitor, status=429, text="y")
    server.clock.wait(seconds=11)
    _delete(admin, admin.get("feedback")[0]["id"])
    _send(visitor, text="z")
