"""Logins: links, e-mail, password, GitHub. Accounts that end."""

import time

import pytest
from fastapi.testclient import TestClient

from tests.webapp.conftest import URL, Person, Server, small_data, token_of


def _invite(admin, name="Eva", *locales):
    body = {"name": name, "locales": locales or ["es_es"]}
    return admin.http.post("/api/accounts", json=body).json()


def _open(server, token):
    person = server.visitor()
    return person, person.http.post("/api/login/link", json={"token": token})


def _mail(server, count=1):
    """The e-mail for a login goes out in the background."""
    for _ in range(100):
        if len(server.mailer.sent) >= count:
            break
        time.sleep(0.01)
    return server.mailer.sent[-1]


def test_link_is_for_a_person_with_a_button(server, admin):
    account = _invite(admin)
    token = token_of(account["link"])
    for _ in range(3):  # previews of chat apps
        look = server.visitor().http.post("/api/login/look", json={"token": token})
        assert look.json() == {"name": "Eva", "confirms_email": ""}
    eva, answer = _open(server, token)
    assert answer.status_code == 204
    cookie = answer.headers["set-cookie"].lower()
    assert "httponly" in cookie and "samesite=lax" in cookie
    session = eva.get("session")
    assert session["account"]["name"] == "Eva"
    assert session["account"]["license_accepted_at"] is None
    # The second device of the same person
    assert _open(server, token)[1].status_code == 204


def test_link_ends_after_14_days_but_the_device_stays_signed_in(server, admin):
    token = token_of(_invite(admin)["link"])
    eva, _ = _open(server, token)
    server.clock.wait(days=15)
    assert _open(server, token)[1].status_code == 404
    assert eva.get("session")["account"]
    server.clock.wait(days=179)  # counted from the last visit
    assert eva.get("session")["account"]
    server.clock.wait(days=181)
    assert eva.get("session")["account"] is None


def test_cancel_access(server, admin):
    account = _invite(admin)
    eva, _ = _open(server, token_of(account["link"]))
    admin.http.post(f"/api/accounts/{account['id']}/cancel")
    assert eva.get("session")["account"] is None
    assert _open(server, token_of(account["link"]))[1].status_code == 404


def test_email_counts_only_after_the_click(server, ana):
    ana.http.patch("/api/session", json={"email": " Ana@Example.org "})
    assert ana.get("session")["account"]["email"] is None
    to, text = _mail(server)
    assert to == "ana@example.org"
    assert _open(server, token_of(text))[1].status_code == 204
    assert ana.get("session")["account"]["email"] == "ana@example.org"
    assert _open(server, token_of(text))[1].status_code == 404  # works once


def _with_email(server, person, email):
    person.http.patch("/api/session", json={"email": email})
    _open(server, token_of(_mail(server)[1]))
    server.mailer.sent.clear()


def test_login_with_an_email_link(server, ana):
    _with_email(server, ana, "ana@example.org")
    http = server.visitor().http
    known = http.post("/api/login/email", json={"email": "ana@example.org"})
    unknown = http.post("/api/login/email", json={"email": "bob@example.org"})
    assert (known.status_code, known.text) == (unknown.status_code, unknown.text)
    person, _ = _open(server, token_of(_mail(server)[1]))
    assert person.get("session")["account"]["name"] == "Ana"
    assert len(server.mailer.sent) == 1


def test_known_address_is_not_shown_to_others(server, admin, ana):
    _with_email(server, ana, "ana@example.org")
    answer = admin.http.patch("/api/session", json={"email": "ana@example.org"})
    assert answer.status_code == 200
    assert "another account" in _mail(server)[1]


def test_password(server, ana):
    short = ana.http.patch("/api/session", json={"password": "long enough 1"})
    assert short.json()["errors"][0]["code"] == "needs_email"
    _with_email(server, ana, "ana@example.org")
    assert ana.http.patch("/api/session", json={"password": "x"}).status_code == 422
    ana.http.patch("/api/session", json={"password": "long enough 1"})
    person = server.visitor()
    login = {"email": "Ana@example.org", "password": "long enough 1"}
    wrong = person.http.post("/api/login/password", json=login | {"password": "no"})
    unknown = person.http.post("/api/login/password", json=login | {"email": "x@y.zz"})
    assert wrong.status_code == unknown.status_code == 401
    assert wrong.text == unknown.text
    assert person.http.post("/api/login/password", json=login).status_code == 204
    assert person.get("session")["account"]["name"] == "Ana"


def test_a_new_password_signs_out_the_other_devices(server, ana):
    _with_email(server, ana, "ana@example.org")
    other, stranger = Person(server, ana.id), server.person("Bea", "es_es")
    ana.http.patch("/api/session", json={"password": "short"})
    assert other.get("session")["account"]
    ana.http.patch("/api/session", json={"password": "long enough 1"})
    assert other.get("session")["account"] is None
    assert ana.get("session")["account"] and stranger.get("session")["account"]


def test_too_many_logins(server):
    http = server.visitor().http
    login = {"email": "ana@example.org", "password": "guess"}
    codes = [
        http.post("/api/login/password", json=login).status_code for _ in range(11)
    ]
    assert codes == [401] * 10 + [429]
    server.clock.wait(minutes=16)
    assert http.post("/api/login/password", json=login).status_code == 401


@pytest.fixture
def with_github(tmp_path):
    server = Server(tmp_path, admins=frozenset({"omar"}))
    server.store.fill(small_data())
    return server


def _github(person, code):
    url = person.http.get("/auth/github", follow_redirects=False).headers["location"]
    state = url.split("state=")[1]
    path = f"/auth/callback?code={code}&state={state}"
    return person.http.get(path, follow_redirects=False).headers["location"]


def test_admins_sign_in_with_github(with_github):
    admin = with_github.visitor()
    assert _github(admin, "Omar") == "/"
    assert admin.get("session")["account"]["role"] == "admin"
    other = with_github.visitor()
    assert _github(other, "eve") == "/login?error=not_admin"
    assert _github(other, "bad") == "/login?error=github"
    assert other.get("session")["account"] is None


def test_somebody_else_with_the_name_of_an_admin_is_refused(tmp_path):
    """GitHub gives the old name of a person to anybody."""
    server = Server(tmp_path, admins=frozenset({"omar", "omar-new"}))
    server.accounts.create("Omar", [], "admin", "omar")  # before numbers were saved
    admin, thief = server.visitor(), server.visitor()
    assert _github(admin, "omar.7") == "/"
    assert _github(thief, "omar.8") == "/login?error=not_admin"
    assert thief.get("session")["account"] is None
    before = admin.get("session")["account"]["id"]
    assert _github(admin, "omar-new.7") == "/"
    assert admin.get("session")["account"]["id"] == before


def test_github_login_from_another_browser_is_refused(with_github):
    url = "/auth/callback?code=omar&state=x"
    person = with_github.visitor()
    answer = person.http.get(url, follow_redirects=False)
    assert answer.headers["location"] == "/login?error=browser"


def test_deleted_account_keeps_the_corrections(server, admin, ana):
    _with_email(server, ana, "ana@example.org")
    gato = server.word("es_es", "el gato")
    ana.http.patch("/api/session", json={"credit_name": "Ana M."})
    upload = server.store.media.stage(b"mp3")
    ana.send({"op": "set_audio", "word": gato.id, "upload": upload, "old": gato.audio})
    assert "Ana M." in server.data.words[gato.id].audio_source
    admin.http.delete(f"/api/accounts/{ana.id}")
    assert ana.get("session")["account"] is None
    assert [a["name"] for a in admin.get("accounts")] == ["Ada"]
    assert [c["name"] for c in admin.get("changes")] == ["Ana M."]
    row = server.store.row("SELECT * FROM account WHERE id = ?", ana.id)
    assert row["email"] is None


def test_person_removes_their_account_and_name(server, admin, ana):
    gato = server.word("es_es", "el gato")
    ana.http.patch("/api/session", json={"credit_name": "Ana M."})
    upload = server.store.media.stage(b"mp3")
    ana.send({"op": "set_audio", "word": gato.id, "upload": upload, "old": gato.audio})
    assert ana.http.delete("/api/session?remove_name=true").status_code == 204
    dump = "\n".join(server.store.conn.iterdump())
    assert "Ana" not in dump
    assert server.data.words[gato.id].audio.endswith(".mp3")


def test_admin_accounts_are_not_managed_in_the_app(server, admin):
    other = server.person("Bob", "en_us", role="admin")
    for action in ("link", "cancel"):
        answer = admin.http.post(f"/api/accounts/{other.id}/{action}")
        assert answer.status_code == 403


def test_profile(server, ana):
    body = {"known_locales": ["de_de"], "can_read_ipa": True, "settings": {"pause": 2}}
    ana.http.patch("/api/session", json=body)
    ana.http.patch("/api/session", json={"settings": {"speed": 0.8}})
    account = ana.get("session")["account"]
    assert account["settings"] == {"pause": 2, "speed": 0.8}
    assert (account["known_locales"], account["can_read_ipa"]) == (["de_de"], True)
    assert isinstance(ana, Person)


def test_shortcuts_are_off_and_the_admin_can_switch_them(server, admin, ana):
    assert "shortcuts" not in ana.get("session")["account"]["settings"]
    ana.http.patch("/api/session", json={"settings": {"speed": 1.2}})
    path = f"/api/accounts/{ana.id}"
    assert admin.http.patch(path, json={"shortcuts": True}).status_code == 200
    settings = ana.get("session")["account"]["settings"]
    assert settings == {"speed": 1.2, "shortcuts": True}
    assert ana.http.patch(path, json={"shortcuts": False}).status_code == 403


def test_a_removed_name_changes_nothing_of_others(server, admin, ana):
    """People select their name for the credits, so it can be the one of somebody else."""
    dieter = server.person("Dieter", "de_de")
    dieter.http.patch("/api/session", json={"credit_name": "Dieter"})
    word = server.word("de_de", "die Katze")
    upload = server.store.media.stage(b"mp3")
    op = {"op": "set_audio", "word": word.id, "upload": upload, "old": word.audio}
    dieter.send(op, title="New audio: die Katze")
    for name in ("Dieter", "e"):
        eve = server.person("Eve", "es_es")
        eve.http.patch("/api/session", json={"credit_name": name})
        eve.http.delete("/api/session?remove_name=true")
    assert "Dieter" in server.data.words[word.id].audio_source
    assert [c["title"] for c in admin.get("changes")] == ["New audio: die Katze"]


def test_a_removed_name_is_gone_from_sentences_and_undo(server, admin, ana):
    ana.http.patch("/api/session", json={"credit_name": "Ana M."})
    upload = server.store.media.stage(b"mp3")
    ana.send({"op": "set_sentence_audio", "note": "s0001", "upload": upload, "old": ""})
    assert "Ana" in server.data.sentence_decks["es_gaps"].notes["s0001"].audio_source
    ana.send(
        {"op": "set_notes", "deck": "deck", "concept": "c0004", "value": "x", "old": ""}
    )
    path = f"/api/accounts/{ana.id}/undo"
    undone = admin.http.post(path, json={"id": "undo-of-all-1"})
    assert undone.status_code == 200
    assert admin.http.post(
        "/api/changes/undo-of-all-1/undo", json={"id": "undo-again-1"}
    ).is_success
    admin.http.delete(f"/api/accounts/{ana.id}?remove_name=true")
    assert "Ana" not in "\n".join(server.store.conn.iterdump())


@pytest.mark.parametrize("text", ['"\\ud800"', "NaN", "1e999"])
def test_settings_that_no_answer_can_have(server, admin, ana, text):
    json_type = {"Content-Type": "application/json"}
    body = f'{{"settings": {{"x": {text}}}}}'
    answer = ana.http.patch("/api/session", content=body, headers=json_type)
    assert answer.status_code == 422
    assert admin.get("accounts") and ana.get("session")["account"]


def test_one_household_has_one_limit(server):
    """An IPv6 network has more addresses than any limit."""
    statuses = []
    for n in range(31):
        http = TestClient(server.app, base_url=URL, client=(f"2001:db8::{n:x}", 1))
        login = {"email": f"{n}@example.org", "password": "wrong"}
        statuses.append(http.post("/api/login/password", json=login).status_code)
    assert statuses == [401] * 30 + [429]


def test_other_users_of_the_computer_cannot_read_the_database(server, tmp_path):
    backup = server.store.backup(tmp_path / "backups")
    files = [*tmp_path.glob("ankilangs.sqlite*"), backup]
    assert {f.stat().st_mode & 0o777 for f in files} == {0o600}
