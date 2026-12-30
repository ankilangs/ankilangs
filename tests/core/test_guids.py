"""Learners keep the progress of a word from one release to the next."""

from al_tools import guids
from al_tools.cards import make_notes
from tests.cards.builder import Builder


def _deck(*notes):
    fields = ["Source Text", "Target Text", "ID"]
    model = {"crowdanki_uuid": "m", "name": "EN to NL", "flds": []}
    model["flds"] = [{"name": f} for f in fields]
    return {
        "note_models": [model],
        "notes": [
            {"guid": g, "fields": list(f), "note_model_uuid": "m"} for g, *f in notes
        ],
    }


def test_a_guid_that_asks_another_word_is_found():
    old = _deck(("G1", "to call", "roepen", ""))
    new = _deck(("G1", "to call", "bellen", "c1"), ("G2", "to call", "roepen", "c2"))
    found = guids.compare(old, new)
    (moved,) = found.moved
    assert (moved.now.id, moved.other.id) == ("c1", "c2")
    assert "PROGRESS GOES TO ANOTHER WORD (1)" in guids.report(found)


def test_corrections_and_a_search_for_the_release_notes():
    old = _deck(
        ("G1", "the turkey", "Turquía", ""),
        ("G2", "the cat", "el gatto", ""),
        ("G3", "the actor", "el actor / la actriz", ""),
        ("G4", "the dog", "el perro", ""),
    )
    new = _deck(
        ("G1", "the turkey", "el pavo", "c1"),
        ("G2", "the cat", "el gato", "c2"),
        ("G3", "the actor", "el actor", "c3"),
        ("G4", "the dog", "el perro", "c4"),
    )
    found = guids.compare(old, new)
    assert [new.target for _, new in found.other_word] == ["el pavo"]
    assert [new.target for _, new in found.small] == ["el gato", "el actor"]
    search = '"note:EN to NL" (("Source Text:the turkey" "Target Text:el pavo"))'
    assert search in guids.report(found)


def test_equal_cards_that_became_one_and_cards_that_are_gone():
    old = _deck(
        ("G1", "the foot", "de voet", ""),
        ("G2", "the foot", "de voet", ""),
        ("G3", "*", "a_b", ""),
    )
    found = guids.compare(old, _deck(("G1", "the foot", "de voet", "c1")))
    assert (len(found.merged), len(found.gone)) == (1, 1)
    assert r'"Source Text:\*" "Target Text:a\_b"' in guids.report(found)
    assert guids.report(guids.compare(old, old)) == ""


def _sky(**given):
    b = Builder("de_de", "es_es")
    b.concept("heaven", de_de="der Himmel", es_es="el cielo")
    b.concept("the sky", de_de="der Himmel", es_es="el cielo")
    b.data.decks["deck"].guids = {("c0001", ""): "heaven", ("c0002", ""): "sky"}
    return b.data


def test_the_released_guid_wins_if_two_concepts_share_a_card():
    for released, wanted in (
        ([], "heaven"),
        (["sky"], "sky"),
        (["heaven", "sky"], "heaven"),
    ):
        data = _sky()
        notes = make_notes(data, "deck")
        guids.prefer_released(data, "deck", notes, released)
        assert [n.guid for n in notes] == [wanted]
