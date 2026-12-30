"""Who may do what. The lists here must name each route and each operation."""

import pytest
from fastapi.routing import APIRoute

from tests.webapp.conftest import URL
from webapp.server.ops import ALL_OPS

PUBLIC = {
    "GET /api/session",
    "GET /api/export",
    "GET /api/health",
    "GET /api/privacy",
    "GET /api/decks/{deck_id}/problems",
    "GET /api/concepts",
    "GET /api/decks",
    "GET /api/decks/{deck_id}/cards",
    "GET /api/decks/{deck_id}/notes/{note_id}",
    "POST /api/feedback",
    "GET /auth/github",
    "GET /auth/callback",
    "GET /media/audio/{name}",
    "GET /media/images/{name}",
    "GET /media/fonts/{name}",
    "GET /{path:path}",
    "POST /api/login/look",
    "POST /api/login/link",
    "POST /api/login/password",
    "POST /api/login/email",
    "POST /api/logout",
}
SIGNED_IN = {
    "PATCH /api/session",
    "DELETE /api/session",
    "GET /api/review/{locale}",
    "GET /api/concepts/{concept_id}",
    "GET /api/words",
    "GET /api/issues",
    "GET /api/changes",
    "GET /api/changes/groups",
    "POST /api/changes",
    "POST /api/changes/{change_id}/undo",
    "POST /api/audio",
    "GET /media/uploads/{sha256}.mp3",
}
ADMIN = {"GET /api/todo", "GET /api/audio/needed/{locale}"}  # the second: also a key
ADMIN_IN_BROWSER = {
    "GET /api/accounts",
    "POST /api/accounts",
    "PATCH /api/accounts/{account_id}",
    "DELETE /api/accounts/{account_id}",
    "POST /api/accounts/{account_id}/link",
    "POST /api/accounts/{account_id}/cancel",
    "POST /api/accounts/{account_id}/undo",
    "GET /api/keys",
    "POST /api/keys",
    "DELETE /api/keys/{key_id}",
    "GET /api/feedback",
    "POST /api/feedback/delete",
}

CAT = "c0004"
# One valid operation of each kind, for Spanish where a language matters.
OPS = {
    "set_word": {"concept": CAT, "word": "w00010", "text": "x", "old": "el gato"},
    "update_word": {"word": "w00010", "field": "ipa", "value": "x", "old": ""},
    "set_audio": {"word": "w00010", "upload": "", "old": "w00010.mp3"},
    "set_explanation": {
        "concept": CAT,
        "locale": "es_es",
        "value": "x",
        "old": "",
    },
    "set_hint": {"deck": "deck", "concept": CAT, "card": "Reading", "addition": "x"},
    "set_notes": {"deck": "deck", "concept": CAT, "value": "x", "old": ""},
    "confirm": {"aspect": "word", "concept": CAT, "word": "w00010", "value": "el gato"},
    "open_issue": {"kind": "comment", "concept": CAT, "text": "x"},
    "add_word": {"concept": CAT, "locale": "es_es", "text": "x"},
    "set_role": {"concept": CAT, "word": "w00010", "role": "main", "old": "main"},
    "delete_word": {"word": "w00010"},
    "create_concept": {"label": "x", "words": {"es_es": "x"}},
    "update_concept": {
        "concept": CAT,
        "field": "clarification",
        "value": "",
        "old": "",
    },
    "delete_concept": {"concept": CAT},
    "split_concept": {"concept": CAT, "label": "x"},
    "merge_concepts": {"concept": CAT, "other": "c0003"},
    "set_no_own_word": {"concept": CAT, "locale": "es_es", "value": True, "old": False},
    "exclude": {"deck": "deck", "concept": CAT, "reason": "x", "old": ""},
    "keep_separate": {"deck": "deck", "concept": CAT, "value": True, "old": False},
    "swap_guids": {"deck": "deck", "note": CAT, "other": "c0003"},
    "create_list": {"id": "x", "name": "x"},
    "set_in_list": {"list": "words", "concept": CAT, "value": True},
    "create_deck": {
        "id": "x",
        "list": "words",
        "source_locale": "de_de",
        "target_locale": "en_us",
    },
    "create_sentence_deck": {
        "id": "x",
        "kind": "gap",
        "name": "x",
        "source_locale": "es_es",
        "target_locale": "es_es",
    },
    "create_sentence_note": {
        "deck": "es_gaps",
        "fields": {"sentence": "Él {es} alto.", "translation": "x"},
    },
    "set_sentence_field": {"note": "s0001", "field": "rule", "value": "x", "old": ""},
    "set_sentence_audio": {"note": "s0001", "upload": "", "old": ""},
    "delete_sentence_note": {"note": "s0001"},
    "move_note": {"note": "s0001"},
}
FOR_REVIEWERS = {
    "create_sentence_note",
    "create_concept",
    "set_word",
    "update_word",
    "set_audio",
    "set_explanation",
    "set_hint",
    "set_notes",
    "confirm",
    "open_issue",
    "close_issue",
    "set_sentence_field",
    "set_sentence_audio",
}


def _name(op_class):
    return op_class.model_fields["op"].annotation.__args__[0]


def _routes(server):
    return {
        f"{method} {route.path}"
        for route in server.app.routes
        if isinstance(route, APIRoute)
        for method in route.methods
    }


def _call(person, route):
    method, path = route.split(" ", 1)
    path = path.replace("{", "").replace("}", "")
    return person.http.request(method, path, json={}).status_code


def test_each_route_has_a_level(server):
    levels = [PUBLIC, SIGNED_IN, ADMIN, ADMIN_IN_BROWSER]
    assert set().union(*levels) == _routes(server)
    assert sum(map(len, levels)) == len(_routes(server))


def test_routes_refuse_others(server, ana):
    visitor = server.visitor()
    for route in SIGNED_IN | ADMIN | ADMIN_IN_BROWSER:
        assert _call(visitor, route) == 401, route
    for route in ADMIN | ADMIN_IN_BROWSER:
        assert _call(ana, route) == 403, route


def _agent(server, admin, **rights):
    answer = admin.http.post("/api/keys", json={"label": "agent"} | rights)
    assert answer.status_code == 201, answer.text
    agent = server.visitor()
    agent.http.headers["Authorization"] = f"Bearer {answer.json()['key']}"
    return agent


@pytest.fixture
def limited(server, admin):
    """An API key of Ada, only to review Spanish. She did not confirm her rights."""
    server.accounts.update(admin.id, rights_confirmed_at=None)
    return _agent(server, admin, role="reviewer", locales=["es_es"])


def test_api_key_cannot_manage_accounts(server, admin):
    agent = _agent(server, admin, role="admin")
    assert agent.get("todo")
    for route in ADMIN_IN_BROWSER | {"PATCH /api/session", "DELETE /api/session"}:
        assert _call(agent, route) == 403, route
    op = {"op": "set_word"} | OPS["set_word"]
    agent.send(op)
    assert admin.get("changes")[0]["by_agent"] is True
    assert server.data.checked == set()
    confirm = {"op": "confirm"} | OPS["confirm"] | {"value": "x"}
    assert agent.fails(confirm)["code"] == "not_for_agents"
    (info,) = admin.get("keys")
    admin.http.delete(f"/api/keys/{info['id']}")
    assert agent.http.get("/api/todo").status_code == 401


@pytest.mark.parametrize("name", OPS)
def test_a_limited_key_can_do_what_a_reviewer_can(server, admin, limited, name):
    op = {"op": name} | OPS[name]
    french = _agent(server, admin, role="reviewer", locales=["fr_fr"])
    if name == "confirm":
        assert limited.fails(op)["code"] == "not_for_agents"
    elif name in FOR_REVIEWERS:
        if name != "open_issue":
            assert french.fails(op, status=403)["code"] == "forbidden"
        limited.send(op)
        assert admin.get("changes")[0]["by_agent"] is True
        assert server.data.checked == set()
    else:
        assert limited.fails(op, status=403)["code"] == "forbidden"


def test_a_limited_key_has_no_rights_of_its_admin(server, admin, limited):
    for route in ADMIN | ADMIN_IN_BROWSER | {"PATCH /api/session"}:
        assert _call(limited, route) == 403, route
    # What the admin did is not the work of the agent, also if it has the same account.
    change = admin.send({"op": "delete_sentence_note", "note": "s0001"})
    limited.undo(change["id"], status=403)
    comment = {"op": "open_issue", "kind": "comment", "concept": CAT, "text": "?"}
    issue = admin.send(comment)["results"][0]["issue"]
    assert limited.fails({"op": "close_issue", "issue": issue}, status=403)
    source = {"op": "update_word"} | OPS["update_word"] | {"field": "audio_source"}
    assert limited.fails(source, status=403)["code"] == "forbidden"
    account = limited.get("session")["account"]
    assert (account["role"], account["locales"]) == ("reviewer", ["es_es"])
    assert admin.get("session")["account"]["role"] == "admin"


def test_a_limited_key_sends_audio_with_its_source(server, limited):
    assert limited.get("audio/needed/es_es")
    assert limited.http.get("/api/audio/needed/de_de").status_code == 403
    word = server.word("es_es", "el gato")
    upload = server.store.media.stage(b"mp3")
    op = {"op": "set_audio", "word": word.id, "upload": upload, "old": word.audio}
    assert limited.fails(op)["field"] == "source"
    limited.send(op | {"source": "Google Cloud TTS"})
    assert server.data.words[word.id].audio_source == "Google Cloud TTS"


def test_a_limited_key_changes_the_text_for_the_voice(server, admin, limited):
    word = server.word("es_es", "el gato")
    op = {"op": "update_word", "word": word.id}
    text = op | {"field": "tts_text", "value": "el gáto", "old": ""}
    ssml = op | {"field": "tts_is_ssml", "value": True, "old": False}
    french = _agent(server, admin, role="reviewer", locales=["fr_fr"])
    for change in (text, ssml):
        assert french.fails(change, status=403)["code"] == "forbidden"
        limited.send(change)
    word = server.data.words[word.id]
    assert (word.tts_text, word.tts_is_ssml) == ("el gáto", True)


def test_a_key_ends(server, admin):
    agent = _agent(server, admin, role="admin", days=1)
    _agent(server, admin, role="reviewer", locales=["es_es", "de_de"])
    first, second = admin.get("keys")
    assert (first["role"], first["locales"]) == ("admin", [])
    assert first["expires_at"] == "2026-01-02T12:00:00Z"
    assert (second["role"], second["locales"]) == ("reviewer", ["de_de", "es_es"])
    assert second["expires_at"] is None
    server.clock.wait(hours=23)
    assert agent.get("todo")
    server.clock.wait(hours=2)
    assert agent.http.get("/api/todo").status_code == 401
    assert [k["role"] for k in admin.get("keys")] == ["reviewer"]


@pytest.mark.parametrize(
    "rights",
    [
        {},
        {"role": "reviewer"},
        {"role": "admin", "locales": ["es_es"]},
        {"role": "admin", "days": 0},
    ],
)
def test_rights_of_a_key_must_be_clear(admin, rights):
    body = {"label": "x"} | rights
    assert admin.http.post("/api/keys", json=body).status_code == 422
    assert admin.get("keys") == []


def test_each_op_is_listed():
    assert {_name(op) for op in ALL_OPS} == OPS.keys() | {"close_issue"}
    assert {_name(op) for op in ALL_OPS if op.reviewer} == FOR_REVIEWERS


@pytest.mark.parametrize("name", OPS)
def test_op_rights(server, ana, name):
    """Ana reviews Spanish. Ben reviews a language that these ops do not touch."""
    op = {"op": name} | OPS[name]
    ben = server.person("Ben", "fr_fr")
    if name not in FOR_REVIEWERS:
        assert ana.fails(op, status=403)["code"] == "forbidden"
    elif name == "open_issue":
        ben.send(op)  # everybody can comment
    else:
        assert ben.fails(op, status=403)["code"] == "forbidden"
        ana.send(op)


def test_admin_may_use_each_op(server, admin):
    assert server.word("es_es", "el gato").id == "w00010"
    for name, op in OPS.items():
        body = {"op": name} | op
        if name == "delete_word":
            assert admin.send(body, dry_run=True, status=422)["errors"][0]["code"] == (
                "in_use"
            )
        else:
            admin.send(body, dry_run=True)


def test_reviewers_close_only_their_own_comments(server, admin, ana):
    comment = {"op": "open_issue", "kind": "comment", "concept": CAT, "text": "?"}
    close = {"op": "close_issue"}
    of_admin = admin.send(comment)["results"][0]["issue"]
    assert ana.fails(close | {"issue": of_admin}, status=403)
    ana.send(close | {"issue": ana.send(comment)["results"][0]["issue"]})
    assert len(admin.get("issues")) == 1


def test_reviewers_cannot_change_the_text_for_the_voice(server, ana):
    op = {"op": "update_word"} | OPS["update_word"] | {"field": "tts_text"}
    assert ana.fails(op, status=403)["code"] == "forbidden"


def test_reviewers_undo_only_their_own_changes(server, admin, ana):
    change = admin.send({"op": "set_word"} | OPS["set_word"])
    assert ana.undo(change["id"], status=403)
    assert ana.get("changes") == []


def test_license_and_rights_come_before_the_first_change(server, admin):
    link = admin.http.post(
        "/api/accounts", json={"name": "Eva", "locales": ["es_es"]}
    ).json()
    eva = type(admin)(server, link["id"])
    op = {"op": "set_word"} | OPS["set_word"]
    assert eva.send(op, status=403)["errors"][0]["code"] == "forbidden"
    # They accepted the license before the app asked for the rights.
    server.accounts.update(link["id"], license_accepted_at="2026-01-01")
    eva.send(op, status=403)
    eva.http.patch("/api/session", json={"confirm_rights": True})
    eva.send(op)
    account = server.accounts.get(link["id"])
    assert account["license_accepted_at"] == "2026-01-01"
    assert account["rights_confirmed_at"]


def test_other_origins_and_hosts_are_refused(server, ana):
    body = {"id": "change-12345", "title": "x", "ops": [{"op": "x"}]}
    foreign = {"Origin": "https://evil.example"}
    answer = ana.http.post("/api/changes", json=body, headers=foreign)
    assert (answer.status_code, answer.json()["errors"][0]["code"]) == (
        403,
        "forbidden_origin",
    )
    answer = ana.http.get("/api/session", headers={"Host": "evil.example"})
    assert answer.status_code == 403


def test_security_headers(server):
    headers = server.visitor().http.get("/api/session").headers
    assert "frame-ancestors 'none'" in headers["content-security-policy"]
    assert headers["x-content-type-options"] == "nosniff"
    assert headers["cache-control"] == "no-store"


def test_too_large_requests_are_refused(ana):
    body = b"x" * 2_100_000
    assert ana.http.post("/api/changes", content=body).status_code == 413


@pytest.mark.parametrize("path", ["..%2f..%2fankilangs.sqlite", "%2e%2e%2fx.mp3"])
def test_no_other_files(server, path):
    http = server.visitor().http
    assert http.get(f"/media/audio/{path}").status_code == 404
    assert http.get(f"/assets/{path}", headers={"Host": URL[7:]}).status_code == 404


def test_health_answers_the_container_itself(server):
    answer = server.visitor().http.get("/api/health", headers={"Host": "127.0.0.1"})
    assert answer.status_code == 200


def test_ids_of_others_give_no_answer(server, admin, ana):
    admin.send(OPS["create_list"] | {"op": "create_list"}, id="id-of-the-admin")
    body = {"id": "id-of-the-admin"}
    assert ana.http.post("/api/changes/x/undo", json=body).status_code == 409


def test_reviewers_cannot_invent_the_source_of_a_recording(server, ana):
    word = server.word("es_es", "el gato")
    upload = server.store.media.stage(b"mp3")
    op = {"op": "set_audio", "word": word.id, "upload": upload, "old": word.audio}
    ana.http.patch("/api/session", json={"credit_name": "Ana M."})
    ana.send(op | {"source": "https://example.org"})
    source = server.data.words[word.id].audio_source
    assert source == "Recording: Ana M. (CC BY-SA 4.0)"


def test_recordings_do_not_show_the_name_of_the_account(server, ana):
    word = server.word("es_es", "el gato")
    upload = server.store.media.stage(b"mp3")
    ana.send({"op": "set_audio", "word": word.id, "upload": upload, "old": word.audio})
    source = server.data.words[word.id].audio_source
    assert source == "Recording: a volunteer (CC BY-SA 4.0)"


def test_uploads_are_not_in_shared_caches(server, ana):
    upload = server.store.media.stage(b"mp3")
    answer = ana.http.get(f"/media/uploads/{upload}.mp3")
    assert answer.headers["cache-control"].startswith("private")
