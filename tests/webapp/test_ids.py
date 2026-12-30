"""IDs that two apps never give to different things."""

import itertools

from webapp.server import ids

NOW = "2026-12-30T10:00:00Z"


def _new(now=NOW, is_used=lambda _: False):
    return ids.new_id("word", now, is_used)


def test_new_ids_sort_after_the_old_numbers_and_by_time():
    in_order = ["w00001", "w15870", "w19999", _new(), _new("2026-12-30T10:00:01Z")]
    in_order.append(_new("2050-01-01T00:00:00Z"))
    assert sorted(in_order) == in_order


def test_two_apps_get_different_ids_at_the_same_time():
    assert _new() != _new()


def test_an_id_that_is_used_is_not_given_again(monkeypatch):
    letters = itertools.chain("aaaabbbb")
    monkeypatch.setattr(ids.secrets, "choice", lambda _: next(letters))
    assert _new(is_used=lambda id_: id_.endswith("aaaa")).endswith("bbbb")
