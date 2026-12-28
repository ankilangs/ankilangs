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
        "ALTER TABLE concept DROP COLUMN priority; PRAGMA user_version = 1;"
    )
    old.execute("INSERT INTO concept(id, label) VALUES ('c1', 'sky')")
    old.close()
    conn = connect(path)
    assert tuple(conn.execute("SELECT label, priority FROM concept").fetchone()) == (
        "sky",
        "",
    )
    assert conn.execute("SELECT count(*) FROM sentence_note").fetchone()[0] == 0
    conn.close()
    assert sqlite3.connect(path).execute("PRAGMA user_version").fetchone() == (
        SCHEMA_VERSION,
    )
