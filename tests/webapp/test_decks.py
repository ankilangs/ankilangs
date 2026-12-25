"""Tests for the list of decks."""


def test_decks_of_two_lists_can_be_told_apart(ana):
    decks = {d["id"]: d for d in ana.get("decks")}
    assert set(decks) >= {"de_es", "en_de"}
    assert decks["de_es"]["notes"] == 3  # sky and heaven are one card
    assert all(d["list_name"] for d in decks.values())
    overview = ana.get("session")["decks"]
    assert {d["id"]: d["list_name"] for d in overview} == {
        k: d["list_name"] for k, d in decks.items()
    }
