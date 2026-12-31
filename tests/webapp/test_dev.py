"""`make dev`: data and users for tests on one computer."""

import sqlite3

import pytest
from fastapi.testclient import TestClient

from al_tools import data_files
from tests.webapp.conftest import URL, small_data, token_of
from webapp.dev import WITH_CHANGES, prepare
from webapp.dev_examples import FEEDBACK
from webapp.server.app import create_app
from webapp.server.config import Config


@pytest.fixture
def source(tmp_path):
    data_files.write(tmp_path / "src/data", data_files.to_files(small_data()))
    return tmp_path / "src"


def _links(lines):
    return {line.split()[0]: line for line in lines if "/login#" in line}


def _browser(folder, line):
    http = TestClient(
        create_app(Config(folder, URL)), base_url=URL, headers={"Origin": URL}
    )
    answer = http.post("/api/login/link", json={"token": token_of(line)})
    assert answer.status_code == 204
    return http


def _concepts(http):
    return http.get("/api/health").json()["concepts"]


def test_first_start_imports_data_and_makes_users(tmp_path, source):
    links = _links(prepare(tmp_path / "dev", source=source))
    assert len(links) > 1
    http = _browser(tmp_path / "dev", links["Ada"])
    assert http.get("/api/session").json()["account"]["role"] == "admin"
    new = 1  # from the examples
    assert _concepts(http) == len(small_data().concepts) + new


def test_empty_database_has_users(tmp_path, source):
    links = _links(prepare(tmp_path / "dev", empty=True, source=source))
    assert _concepts(_browser(tmp_path / "dev", links["Ada"])) == 0


def test_second_start_keeps_data_and_warns_about_new_source(tmp_path, source):
    first = prepare(tmp_path / "dev", source=source)
    same = prepare(tmp_path / "dev", source=source)
    assert _links(same).keys() == _links(first).keys()
    assert not any("WARNING" in line for line in same)

    data = small_data()
    data.concepts["c0001"].label = "the blue sky"
    data_files.write(source / "data", data_files.to_files(data))
    assert any("WARNING" in line for line in prepare(tmp_path / "dev", source=source))


def test_other_data_gets_no_test_users(tmp_path, server, admin):
    server.store.conn.close()
    assert _links(prepare(server.config.data_dir)).keys() == {"Ada"}


def test_feedback_examples_come_once(tmp_path, source):
    folder = tmp_path / "dev"
    http = _browser(folder, _links(prepare(folder, source=source))["Ada"])
    messages = http.get("/api/feedback").json()
    assert len(messages) == len(FEEDBACK)
    assert [m["at"] for m in messages] == sorted((m["at"] for m in messages))[::-1]
    http.post("/api/feedback/delete", json={"ids": [m["id"] for m in messages]})
    http = _browser(folder, _links(prepare(folder, source=source))["Ada"])
    assert http.get("/api/feedback").json() == []


def _titles(http):
    return [c["title"] for c in http.get("/api/changes").json()]


def test_change_examples_come_once(tmp_path, source):
    folder = tmp_path / "dev"
    http = _browser(folder, _links(prepare(folder, source=source))["Ada"])
    examples = _titles(http)
    assert "4 words checked" in examples
    http = _browser(folder, _links(prepare(folder, source=source))["Ada"])
    assert _titles(http) == examples


def test_change_examples_are_older_than_the_changes_of_today(tmp_path, source):
    folder = tmp_path / "dev"
    lines = prepare(folder, source=source)
    count = len(_titles(_browser(folder, _links(lines)["Ada"])))
    http = _browser(folder, _links(prepare(folder, source=source))["Ada"])
    comment = {"op": "open_issue", "kind": "comment", "concept": "c0001", "text": "Hm"}
    sent = {"id": "f" * 24, "title": "Mine", "ops": [comment]}
    assert http.post("/api/changes", json=sent).status_code == 200
    (folder / WITH_CHANGES).unlink()  # as in a folder from an older version
    http = _browser(folder, _links(prepare(folder, source=source))["Ada"])
    titles = _titles(http)
    assert titles[0] == "Mine"
    assert len(titles) > count + 1


def test_other_data_gets_no_examples(server):
    server.store.conn.close()
    prepare(server.config.data_dir)
    rows = sqlite3.connect(server.config.data_dir / "ankilangs.sqlite")
    for table in ("feedback", "change"):
        assert rows.execute(f"SELECT count(*) FROM {table}").fetchone() == (0,)


def test_never_deletes_a_folder_with_other_files(tmp_path, source):
    (tmp_path / "dev").mkdir()
    (tmp_path / "dev/diary.txt").write_text("mine")
    with pytest.raises(OSError):
        prepare(tmp_path / "dev", source=source)
    assert (tmp_path / "dev/diary.txt").read_text() == "mine"
