"""Visitors without an account: they read the decks and send feedback, and see nothing private."""

import json

import pytest

from webapp.server.feedback import client_of

ADDRESS = "ada@example.org"
DECK, NOTE = "en_de", "c0004"


def _send(person, status=204, **body):
    answer = person.http.post("/api/feedback", json=body)
    assert answer.status_code == status, answer.text
    return answer.json() if status != 204 else None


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


def test_feedback_until_an_admin_closes_it(server, admin):
    _send(server.visitor(), deck=DECK, note=NOTE, text=" Wrong! ", contact="a@b.org")
    (message,) = admin.get("feedback")
    assert (message["text"], message["contact"]) == ("Wrong!", "a@b.org")
    assert message["title"]
    assert admin.http.delete(f"/api/feedback/{message['id']}").status_code == 204
    assert admin.get("feedback") == []
    assert admin.http.delete(f"/api/feedback/{message['id']}").status_code == 404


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
    for _ in range(5):
        _send(visitor, text="x")
    assert _send(visitor, status=429, text="x")["errors"][0]["code"] == "too_many"
    server.clock.wait(minutes=61)
    _send(visitor, text="y")
    server.clock.wait(days=366)
    assert [m["text"] for m in type(admin)(server, admin.id).get("feedback")] == []


def test_one_household_counts_as_one():
    assert client_of("2001:db8::1") == client_of("2001:db8::ffff:2")
    assert client_of("192.0.2.1") != client_of("192.0.2.2")


def test_email_to_the_admins(server, monkeypatch):
    feedback = server.app.state.feedback
    monkeypatch.setattr(feedback, "to", (ADDRESS,))
    text = "Wrong!\nSubject: x"
    _send(server.visitor(), deck=DECK, note=NOTE, text=text, contact="Eve\n x")
    ((to, mail),) = server.mailer.sent
    assert to == ADDRESS
    assert "Wrong!" in mail and "Contact: Eve x" in mail
    assert f"/n/{DECK}/{NOTE}" in mail

    class Broken:
        def send(self, *_):
            raise OSError("no connection")

    monkeypatch.setattr(feedback, "mailer", Broken())
    _send(server.visitor(), text="y")  # saved anyway
