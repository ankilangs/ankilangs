import sqlite3

from webapp.server.db import SCHEMA_VERSION, connect


def test_admin_sets_the_priority(server, admin):
    op = {"op": "update_concept", "concept": "c0001", "field": "priority", "old": ""}
    assert admin.fails(op | {"value": "9"})["field"] == "value"
    admin.send(op | {"value": "1"})
    assert admin.get("concepts/c0001")["priority"] == "1"


def test_database_of_version_1_gets_the_column(tmp_path):
    path = tmp_path / "old.sqlite"
    old = connect(path)
    old.executescript(
        "DROP TABLE sentence_field; DROP TABLE sentence_note; DROP TABLE sentence_deck;"
        "DROP TABLE state; DROP TABLE sentence_audio; DROP TABLE feedback;"
        "ALTER TABLE account DROP COLUMN github_id;"
        "ALTER TABLE account DROP COLUMN rights_confirmed_at;"
        "ALTER TABLE credential DROP COLUMN role;"
        "ALTER TABLE credential DROP COLUMN locales;"
        "ALTER TABLE concept DROP COLUMN priority; PRAGMA user_version = 1;"
    )
    old.execute("INSERT INTO concept(id, label) VALUES ('c1', 'sky')")
    old.execute(
        "INSERT INTO account(id, name, role, created_at) VALUES ('a1', 'Ada', 'admin', '')"
    )
    old.execute(
        "INSERT INTO credential VALUES ('hash', 'a1', 'api_key', 'x', '', NULL)"
    )
    old.close()
    conn = connect(path)
    assert tuple(conn.execute("SELECT label, priority FROM concept").fetchone()) == (
        "sky",
        "",
    )
    assert conn.execute("SELECT count(*) FROM sentence_note").fetchone()[0] == 0
    key = conn.execute("SELECT role, locales FROM credential").fetchone()
    assert tuple(key) == ("", "[]")  # still the rights of the account
    conn.close()
    assert sqlite3.connect(path).execute("PRAGMA user_version").fetchone() == (
        SCHEMA_VERSION,
    )
