"""Sets of changes: the special cases of the requirements, conflicts, and undo."""

import json

from al_tools.model import EXTRA, MAIN, Check

SKY, HEAVEN, SHIP, CAT = "c0001", "c0002", "c0003", "c0004"


def _set_word(concept, word, text, **more):
    return {
        "op": "set_word",
        "concept": concept,
        "word": word.id,
        "text": text,
        "old": word.text,
        **more,
    }


def _confirm(aspect, word, value, **more):
    return {"op": "confirm", "aspect": aspect, "word": word.id, "value": value, **more}


def _pair(*values):
    return json.dumps(values, ensure_ascii=False, separators=(",", ":"))


def _guids(server, deck="deck"):
    return {n.key: n.guid for n in server.store.notes(deck)}


# --- Words


def test_corrected_text_makes_audio_and_ipa_old(server, ana):
    cielo = server.word("es_es", "el cielo")
    ana.send(_set_word(SKY, cielo, "los cielos"))
    word = server.data.words[cielo.id]
    assert word.text == "los cielos"
    assert (word.audio_outdated, word.ipa_outdated) == (True, True)
    # The change is the work of a native speaker, so the text is checked.
    assert Check("word", SKY, cielo.id) in server.data.checked
    assert Check("word", HEAVEN, cielo.id) in server.data.checked


def test_correct_a_shared_word_for_one_concept(server, ana):
    cielo = server.word("es_es", "el cielo")
    ana.send(_set_word(HEAVEN, cielo, "el paraíso", scope="concept"))
    assert server.data.main_word(SKY, "es_es").text == "el cielo"
    assert server.data.main_word(HEAVEN, "es_es").text == "el paraíso"
    assert server.data.main_word(HEAVEN, "es_es").audio == ""


def test_text_that_exists_already_connects_to_that_word(server, ana):
    gato, barco = server.word("es_es", "el gato"), server.word("es_es", "el barco")
    result = ana.send(_set_word(CAT, gato, " el barco "))["results"][0]
    assert result == {"word": barco.id, "connected": True, "audio": barco.audio}
    assert server.data.main_word(CAT, "es_es").id == barco.id


def test_same_text_with_different_sound_asks_which_word(server, admin):
    cielo = server.word("es_es", "el cielo")
    gato = server.word("es_es", "el gato")
    new = {**_set_word(CAT, gato, "el cielo"), "existing": "new"}
    result = admin.send(new)["results"][0]
    assert result == {"word": gato.id, "connected": False, "audio": gato.audio}
    barco = server.word("es_es", "el barco")
    error = admin.fails(_set_word(SHIP, barco, "el cielo"))
    assert error["code"] == "several_words"
    assert [c["id"] for c in error["choices"]] == [cielo.id, gato.id]
    admin.send(_set_word(SHIP, barco, "el cielo", existing=cielo.id))
    assert server.data.main_word(SHIP, "es_es").id == cielo.id


def test_text_is_nfc_and_never_empty(server, ana):
    gato = server.word("es_es", "el gato")
    ana.send(_set_word(CAT, gato, "el ratón".replace("ó", "o\u0301")))
    assert server.data.words[gato.id].text == "el ratón"
    assert (
        ana.fails(_set_word(CAT, server.data.words[gato.id], "  "))["code"] == "empty"
    )


def test_new_ipa_gets_slashes_and_belongs_to_the_text(server, ana):
    gato = server.word("es_es", "el gato")
    op = {"op": "update_word", "word": gato.id, "field": "ipa", "old": ""}
    ana.send(op | {"value": "[ˈɡato]"})
    word = server.data.words[gato.id]
    assert (word.ipa, word.ipa_for) == ("/ˈɡato/", "el gato")


def test_one_click_says_that_audio_is_still_right(server, ana):
    gato = server.word("es_es", "el gato")
    ana.send(_set_word(CAT, gato, "el Gato"))
    value = _pair("el Gato", gato.audio)
    assert ana.fails(_confirm("audio", gato, value))["code"] == "out_of_date"
    ana.send(_confirm("audio", gato, value, still_right=True))
    assert not server.data.words[gato.id].audio_outdated
    assert Check("audio", word=gato.id) in server.data.checked


# --- Roles of words, and small notes


def test_new_extra_word_gets_a_small_note(server, admin):
    before = _guids(server)
    op = {"op": "add_word", "concept": SHIP, "locale": "es_es", "text": "el buque"}
    admin.send(op)
    after = _guids(server)
    assert before.items() <= after.items()
    (key,) = after.keys() - before.keys()
    assert key == (SHIP, server.word("es_es", "el buque").id)
    assert admin.fails(op)["code"] == "exists"


def _by_word(server):
    """Text of the word → GUID: what a learner knows"""
    return {n.target_text: n.guid for n in server.store.notes("deck")}


def _add(admin, text, role="extra", concept=SHIP):
    op = {"op": "add_word", "concept": concept, "locale": "es_es", "text": text}
    return admin.send(op | {"role": role})["results"][0]["word"]


def test_with_another_main_word_the_progress_stays_with_the_word(server, admin):
    buque = _add(admin, "el buque")
    before = _by_word(server)
    op = {"op": "set_role", "concept": SHIP, "word": buque, "role": "main"}
    change = admin.send(op | {"old": "extra"})
    assert server.data.links[SHIP][buque] == MAIN
    assert server.data.links[SHIP][server.word("es_es", "el barco").id] == EXTRA
    assert _by_word(server) == before
    admin.undo(change["id"])
    assert _by_word(server) == before
    assert server.data.links[SHIP][buque] == EXTRA


def test_a_new_main_word_does_not_get_the_progress_of_the_old_one(server, admin):
    before = _by_word(server)
    rare = _add(admin, "la nave", "rare")
    op = {"op": "set_role", "concept": SHIP, "word": rare, "role": "main"}
    change = admin.send(op | {"old": "rare"})
    after = _by_word(server)
    assert after["el barco"] == before["el barco"]
    assert after["la nave"] not in before.values()
    admin.undo(change["id"])
    assert _by_word(server) == before


def test_merge_keeps_the_progress_of_both_words(server, admin):
    _add(admin, "el minino", concept=CAT)
    before = _by_word(server)
    change = admin.send({"op": "merge_concepts", "concept": SHIP, "other": CAT})
    assert _by_word(server) == before
    admin.undo(change["id"])
    assert _by_word(server) == before


def test_split_takes_the_progress_with_the_word(server, admin):
    buque = _add(admin, "el buque")
    barco = server.word("es_es", "el barco").id
    before = _by_word(server)
    op = {"op": "split_concept", "concept": SHIP, "label": "the boat"}
    # The main word goes to the new concept.
    change = admin.send(op | {"new_only": [barco], "old_only": [buque]})
    assert server.data.main_word(SHIP, "es_es").text == "el buque"
    assert _by_word(server) == before
    admin.undo(change["id"])
    assert _by_word(server) == before


def test_swap_guids(server, admin):
    before = _by_word(server)
    op = {"op": "swap_guids", "deck": "deck", "note": SHIP, "other": CAT}
    change = admin.send(op)
    after = _by_word(server)
    assert after["el barco"] == before["el gato"]
    assert after["el gato"] == before["el barco"]
    assert admin.get("changes/groups")["groups"]
    admin.undo(change["id"])
    assert _by_word(server) == before
    assert admin.fails(op | {"other": "c9999"})["code"] == "not_found"


def test_guid_comes_back_when_the_word_comes_back(server, admin):
    op = {"op": "add_word", "concept": SHIP, "locale": "es_es", "text": "el buque"}
    buque = admin.send(op)["results"][0]["word"]
    before = _guids(server)
    remove = {"op": "set_role", "concept": SHIP, "word": buque, "role": ""}
    admin.send(remove | {"old": "extra"})
    assert (SHIP, buque) not in _guids(server)
    admin.send(op)
    assert _guids(server) == before


def test_corrected_extra_word_keeps_its_small_note(server, admin):
    op = {"op": "add_word", "concept": SHIP, "locale": "es_es", "text": "el buqe"}
    typo = admin.send(op)["results"][0]["word"]
    guid = _guids(server)[SHIP, typo]
    op = {"op": "add_word", "concept": CAT, "locale": "es_es", "text": "el buque"}
    right = admin.send(op)["results"][0]["word"]
    admin.send(_set_word(SHIP, server.data.words[typo], "el buque"))
    assert _guids(server)[SHIP, right] == guid


def test_main_word_cannot_go_while_there_are_others(server, admin):
    admin.send({"op": "add_word", "concept": SHIP, "locale": "es_es", "text": "nave"})
    barco = server.word("es_es", "el barco")
    op = {"op": "set_role", "concept": SHIP, "word": barco.id, "old": "main"}
    assert admin.fails(op | {"role": ""})["code"] == "needs_main"
    assert admin.fails(op | {"role": "rare"})["code"] == "needs_main"


# --- Concepts


def test_split_and_merge(server, admin):
    himmel = server.word("de_de", "der Himmel")
    op = {
        "op": "split_concept",
        "concept": SHIP,
        "label": "the boat",
        "explanations": {"en_us": "small"},
    }
    new = admin.send(op)["results"][0]["concept"]
    assert server.data.links[new] == server.data.links[SHIP]
    assert new in server.data.lists["words"].concepts
    assert server.data.concepts[new].explanations == {"en_us": "small"}
    guid = _guids(server)[SHIP, ""]
    change = admin.send({"op": "merge_concepts", "concept": SHIP, "other": new})
    assert new not in server.data.concepts
    assert server.data.concepts[SHIP].explanations == {"en_us": "small"}
    assert _guids(server)[SHIP, ""] == guid
    admin.undo(change["id"])
    assert server.data.concepts[new].label == "the boat"
    assert himmel.id in server.data.links[SKY]


def test_merge_makes_the_other_main_word_an_extra_word(server, admin):
    admin.send({"op": "merge_concepts", "concept": SHIP, "other": CAT})
    roles = server.data.links[SHIP]
    assert roles[server.word("es_es", "el barco").id] == MAIN
    assert roles[server.word("es_es", "el gato").id] == EXTRA


def test_split_moves_a_word_to_the_new_concept(server, admin):
    admin.send({"op": "add_word", "concept": SHIP, "locale": "es_es", "text": "bote"})
    bote = server.word("es_es", "bote")
    op = {"op": "split_concept", "concept": SHIP, "label": "the boat"}
    only = {"new_only": [bote.id], "old_only": [server.word("es_es", "el barco").id]}
    new = admin.send(op | only)["results"][0]["concept"]
    assert server.data.main_word(new, "es_es").text == "bote"
    assert bote.id not in server.data.links[SHIP]


def test_an_id_of_a_deleted_concept_is_not_used_again(server, admin, monkeypatch):
    chance = iter("aaaaaaaabbbb")  # the second concept gets the same one first
    monkeypatch.setattr("webapp.server.ids.secrets.choice", lambda _: next(chance))
    op = {"op": "create_concept", "label": "dog", "lists": ["words"]}
    first = admin.send(op)["results"][0]["concept"]
    admin.send({"op": "delete_concept", "concept": first})
    second = admin.send(op)["results"][0]["concept"]
    assert (first[-4:], second[-4:]) == ("aaaa", "bbbb")


def test_a_reviewer_adds_a_concept_to_a_deck(server, ana):
    op = {"op": "create_concept", "label": "the bench", "lists": ["words"]}
    words = {"en_us": "the bench", "es_es": "el banco"}
    result = ana.send(op | {"words": words})["results"][0]
    note = {n.concept: n for n in server.store.notes("deck")}[result["concept"]]
    assert (note.source_text, note.target_text) == ("the bench", "el banco")
    # Only the word in their own language counts as checked.
    checked = {c.word for c in server.data.checked}
    assert result["words"]["es_es"] in checked
    assert result["words"]["en_us"] not in checked
    other = op | {"label": "the desk", "words": {"de_de": "der Tisch"}}
    assert ana.fails(other, status=403)["code"] == "forbidden"
    assert ana.fails(op, status=403)["code"] == "forbidden"


def test_a_new_deck_that_builds_on_another_one(server, admin):
    admin.send(
        {"op": "create_list", "id": "more", "name": "More words"},
        {
            "op": "create_deck",
            "id": "more_deck",
            "list": "more",
            "source_locale": "en_us",
            "target_locale": "es_es",
            "builds_on": "deck",
        },
        {
            "op": "create_concept",
            "label": "the menu",
            "lists": ["more"],
            "words": {"en_us": "the menu", "es_es": "el gato"},
        },
    )
    (note,) = server.store.notes("more_deck")
    assert note.guid and note.same_question


# --- Hints


def test_explanation_is_for_all_decks_and_hint_for_one(server, ana):
    explanation = {"op": "set_explanation", "concept": SKY, "old": ""}
    ana.send(explanation | {"locale": "en_us", "value": "weather"})
    note = server.store.notes("deck")[0]
    assert note.hints == {"Reading": "weather", "Listening": "weather"}
    hint = {"op": "set_hint", "deck": "deck", "concept": SKY, "card": "Reading"}
    ana.send(hint | {"replacement": "above us"})
    assert server.store.notes("deck")[0].hints["Reading"] == "above us"
    ana.send(hint | {"old_replacement": "above us"})
    assert server.data.decks["deck"].hints == {}


# --- Rules for a set of changes


def test_all_or_nothing_with_all_errors(server, admin):
    gato = server.word("es_es", "el gato")
    errors = admin.send(
        _set_word(CAT, gato, "x"),
        _set_word("c9999", gato, "y"),
        {"op": "delete_concept", "concept": "c9999"},
        status=409,
    )["errors"]
    assert [e["op"] for e in errors] == [1, 2]
    assert server.data.words[gato.id].text == "el gato"
    assert admin.get("changes") == []


def test_sending_again_is_safe(server, ana):
    op = _set_word(CAT, server.word("es_es", "el gato"), "la gata")
    first = ana.send(op, id="same-id-1")
    assert ana.send(op, id="same-id-1") == first
    assert len(ana.get("changes")) == 1


def test_dry_run_changes_nothing(server, ana):
    gato, barco = server.word("es_es", "el gato"), server.word("es_es", "el barco")
    result = ana.send(_set_word(CAT, gato, "el barco"), dry_run=True)
    assert result["results"][0]["word"] == barco.id
    assert server.data.main_word(CAT, "es_es").id == gato.id
    assert ana.get("changes") == []


def test_conflict_shows_the_current_value(server, admin, ana):
    gato = server.word("es_es", "el gato")
    admin.send(_set_word(CAT, gato, "la gata"))
    error = ana.fails(_set_word(CAT, gato, "el gatito"), status=409)
    assert (error["code"], error["field"], error["current"]) == (
        "conflict",
        "text",
        "la gata",
    )


# --- Undo


def test_undo_restores_everything_and_can_be_undone(server, ana):
    before = server.data
    gato = server.word("es_es", "el gato")
    change = ana.send(_set_word(CAT, gato, "la gata"))
    undo = ana.undo(change["id"])
    assert server.data == before
    assert ana.undo(change["id"], status=409)["errors"][0]["code"] == "undone"
    ana.undo(undo["id"])
    assert server.data.words[gato.id].text == "la gata"
    states = {c["id"]: bool(c["undone_by"]) for c in ana.get("changes")}
    assert states[change["id"]] is False


def test_undo_lists_fields_that_changed_later(server, admin, ana):
    gato = server.word("es_es", "el gato")
    change = ana.send(_set_word(CAT, gato, "la gata"))
    admin.send(_set_word(CAT, server.data.words[gato.id], "el gatito"))
    (error,) = admin.undo(change["id"], status=409)["errors"]
    assert (error["code"], error["field"], error["current"]) == (
        "conflict",
        "text",
        "el gatito",
    )


def test_undo_all_changes_of_a_person(server, admin, ana):
    gato, barco = server.word("es_es", "el gato"), server.word("es_es", "el barco")
    cielo = server.word("es_es", "el cielo")
    ana.send(_set_word(CAT, gato, "x1"))
    ana.send(_set_word(CAT, server.data.words[gato.id], "x2"))
    ana.send(_set_word(SHIP, barco, "x3"), _set_word(SKY, cielo, "x4", scope="concept"))
    admin.send(_set_word(SHIP, server.data.words[barco.id], "la nave"))
    answer = admin.http.post(f"/api/accounts/{ana.id}/undo", json={"id": "undo-all-1"})
    result = answer.json()
    assert len(result["undone"]) == 3
    assert [s["current"] for s in result["skipped"]] == ["la nave"]
    assert server.data.words[gato.id].text == "el gato"
    assert server.data.main_word(SKY, "es_es").id == cielo.id
    assert server.data.words[barco.id].text == "la nave"
    assert server.data.checked == set()


# --- Checks and marks


def test_confirm_only_what_the_reviewer_saw(server, admin, ana):
    gato = server.word("es_es", "el gato")
    ops = (
        _confirm("word", gato, "el gato", concept=CAT),
        _confirm("audio", gato, _pair("el gato", gato.audio)),
    )
    ana.send(*ops)
    assert server.data.checked == {
        Check("word", CAT, gato.id),
        Check("audio", word=gato.id),
    }
    admin.send(_set_word(CAT, gato, "la gata"))
    assert server.data.checked == set()
    assert ana.send(*ops, status=409)["errors"][0]["code"] == "conflict"


def test_check_of_a_card_ends_when_the_card_changes(server, ana):
    def card():
        cards = ana.get("decks/deck/cards")["notes"]
        return next(c for c in cards if c["concept"] == CAT)

    op = {"op": "confirm", "aspect": "card", "deck": "deck", "concept": CAT}
    ana.send(op | {"value": card()["content"]})
    assert card()["checked"]
    note = {"op": "set_notes", "deck": "deck", "concept": CAT, "old": ""}
    ana.send(note | {"value": "Also: la gata"})
    assert not card()["checked"]


def test_marked_word_comes_back_after_the_admin_replaced_it(server, admin, ana):
    gato = server.word("es_es", "el gato")
    mark = {"op": "open_issue", "kind": "audio", "word": gato.id}
    first = ana.send(mark)["results"][0]
    assert ana.send(mark | {"text": "noise"})["results"][0] == first
    assert [i["text"] for i in admin.get("todo")["audio_marked"]] == ["noise"]
    upload = server.store.media.stage(b"new mp3")
    admin.send(
        {"op": "set_audio", "word": gato.id, "upload": upload, "old": gato.audio}
    )
    assert admin.get("todo")["audio_marked"] == []

    def mine():
        words = ana.get("review/es_es")["words"]
        return next(w for w in words if w["id"] == gato.id).get("issues")

    assert [i["state"] for i in mine()] == ["replaced"]
    new = server.data.words[gato.id]
    ana.send(_confirm("audio", new, _pair("el gato", new.audio)))
    assert mine() is None
    ana.send(mark)
    assert [i["state"] for i in mine()] == ["open"]


# --- Pages


def test_review_shows_the_concept_in_a_known_language(server, ana):
    page = ana.get("review/es_es?known=de_de,en_us")
    assert [w["text"] for w in page["words"]] == ["el cielo", "el barco", "el gato"]
    assert page["words"][0]["concepts"] == [SKY, HEAVEN]
    assert page["concepts"][CAT] == {"text": "die Katze", "locale": "de_de"}


def test_review_has_what_its_filters_need(server, admin, ana):
    op = {"op": "update_concept", "concept": CAT, "field": "priority", "old": ""}
    admin.send(op | {"value": "1"})
    page = ana.get("review/es_es")
    assert page["concepts"][CAT]["priority"] == "1"
    assert page["decks"]["de_es"] == sorted(w["id"] for w in page["words"])
    assert "en_de" not in page["decks"]
    assert {"de_es", "en_de"} <= ana.get("review/de_de")["decks"].keys()


def _reviewed(person, word):
    words = person.get("review/es_es")["words"]
    return next(w for w in words if w["id"] == word.id)


def _check_all(person, word, *concepts):
    ops = [_confirm("word", word, word.text, concept=c) for c in concepts]
    person.send(*ops, _confirm("audio", word, _pair(word.text, word.audio)))


def test_review_says_what_changed_since_the_last_check(server, admin, ana):
    gato = server.word("es_es", "el gato")
    assert "changed" not in _reviewed(ana, gato)  # nobody checked it
    _check_all(ana, gato, CAT)
    assert "changed" not in _reviewed(ana, gato)

    server.store.conn.execute(
        "UPDATE word SET audio = 'new.mp3' WHERE id = ?", [gato.id]
    )
    server.store._data = None
    assert _reviewed(ana, gato)["changed"] == ["audio"]
    admin.send(_set_word(CAT, gato, "la gata"))
    assert _reviewed(ana, gato)["changed"] == ["text"]


def test_review_says_that_a_checked_ipa_changed(server, admin, ana):
    cielo = server.word("es_es", "el cielo")
    ana.send(_confirm("ipa", cielo, _pair(cielo.text, cielo.ipa)))
    op = {"op": "update_word", "word": cielo.id, "field": "ipa", "old": cielo.ipa}
    admin.send(op | {"value": "/new/"})
    assert _reviewed(ana, cielo)["changed"] == ["ipa"]


def test_a_new_concept_of_a_checked_word_needs_a_check(server, admin, ana):
    cielo = server.word("es_es", "el cielo")
    ana.send(_confirm("word", cielo, cielo.text, concept=SKY))
    assert _reviewed(ana, cielo)["changed"] == ["meaning"]


def test_review_and_table_count_the_people_who_checked(server, admin, ana):
    gato = server.word("es_es", "el gato")
    other = server.person("Bea", "es_es")
    _check_all(ana, gato, CAT)
    assert (_reviewed(other, gato)["people"], _reviewed(other, gato)["mine"]) == (
        1,
        False,
    )
    assert _reviewed(ana, gato)["mine"]
    _check_all(other, gato, CAT)
    assert _reviewed(other, gato)["people"] == 2
    rows = ana.get("concepts?locales=es_es")["concepts"]
    (cell,) = next(r for r in rows if r["id"] == CAT)["cells"]["es_es"]
    assert cell["people"] == 2


def test_admin_sees_who_checked_and_who_is_the_author(server, admin, ana):
    gato = server.word("es_es", "el gato")
    ana.send(_set_word(CAT, gato, "la gata"))
    server.clock.wait(days=1)
    other = server.person("Bea", "es_es")
    other.send(_confirm("word", gato, "la gata", concept=CAT))
    words = admin.get(f"concepts/{CAT}")["words"]
    checks = next(w for w in words if w["id"] == gato.id)["checks"]
    assert [(c["name"], c["author"], c["aspects"]) for c in checks] == [
        ("Ana", True, ["word"]),
        ("Bea", False, ["word"]),
    ]


def test_history_of_a_word_shows_old_and_new_values(server, admin, ana):
    gato = server.word("es_es", "el gato")
    admin.send(_set_word(CAT, gato, "la gata"))
    (change,) = ana.get(f"changes?about={gato.id}")
    assert (change["name"], change["by_agent"]) == ("Ada", False)
    detail = change["details"][0]
    assert (detail["field"], detail["old"], detail["new"]) == (
        "text",
        "el gato",
        "la gata",
    )


def test_the_list_says_what_was_checked_and_marked(server, admin, ana):
    gato = server.word("es_es", "el gato")
    check = {"op": "confirm", "word": gato.id}
    ana.send(
        check | {"aspect": "word", "concept": CAT, "value": "el gato"},
        check | {"aspect": "audio", "value": f'["el gato","{gato.audio}"]'},
    )
    mark = {"op": "open_issue", "kind": "audio", "word": gato.id}
    ana.send(mark | {"text": "too fast"})
    marked, checked = admin.get("changes")
    (line,) = checked["about"]
    assert (line["kind"], line["word"], line["label"]) == (
        "checked",
        "el gato",
        "the cat",
    )
    assert line["aspects"] == ["word", "audio"]
    (line,) = marked["about"]
    assert (line["issue"], line["word"], line["text"]) == (
        "audio",
        "el gato",
        "too fast",
    )
    admin.undo(marked["id"])
    undo, marked, _ = admin.get("changes")
    assert marked["about"][0]["text"] == "too fast"  # the mark itself is gone
    assert undo["about"] == []


def test_export_gives_the_same_data_and_only_credit_names(server, ana):
    from al_tools import data_files

    gato = server.word("es_es", "el gato")
    ana.http.patch("/api/session", json={"credit_name": "Ana M."})
    ana.send(_confirm("word", gato, "el gato", concept=CAT))
    export = server.visitor().get("export")
    files = {k: json.loads(v) for k, v in export["files"].items()}
    assert files.pop("credits.json") == {"es_es": ["Ana M."]}
    data = data_files.from_files(files)
    data.media = export["media"]
    assert data == server.data


def test_control_characters_are_removed(server, ana):
    word = server.word("es_es", "el gato")
    op = {"op": "set_word", "concept": "c0004", "word": word.id, "old": "el gato"}
    ana.send(op | {"text": "el\x00 ga\x1bta"})
    assert server.data.words[word.id].text == "el gata"


# --- Groups of changes


def _comment(text, **about):
    return {"op": "open_issue", "kind": "comment", "text": text, **about}


def _texts(page):
    return [[a["text"] for c in g["changes"] for a in c["about"]] for g in page]


def test_work_without_a_long_pause_is_one_group(server, admin, ana):
    ana.send(_comment("1", concept=CAT))
    server.clock.wait(minutes=20)
    admin.send(_comment("other person", concept=CAT))
    ana.send(_comment("2", concept=CAT))
    server.clock.wait(minutes=31)
    ana.send(_comment("3", concept=CAT))
    page = admin.get("changes/groups")
    assert _texts(page["groups"]) == [["3"], ["2", "1"], ["other person"]]
    assert page["groups"][1]["name"] == "Ana"
    assert page["next"] is None
    # Reviewers see only their own.
    assert _texts(ana.get("changes/groups")["groups"]) == [["3"], ["2", "1"]]


def test_a_page_never_cuts_a_group(server, admin, ana, monkeypatch):
    monkeypatch.setattr("webapp.server.views.CHANGES", 3)
    for text in ("1", "2", "3", "4"):
        ana.send(_comment(text, concept=CAT))
    server.clock.wait(hours=1)
    for text in ("5", "6"):
        ana.send(_comment(text, concept=CAT))
    first = admin.get("changes/groups")
    assert _texts(first["groups"]) == [["6", "5"]]
    second = admin.get(f"changes/groups?before={first['next']}")
    # Too long for a page: it is alone there.
    assert _texts(second["groups"]) == [["4", "3", "2", "1"]]
    assert (second["groups"][0]["more"], second["next"]) == (0, None)


def test_filter_the_groups(server, admin, ana):
    gato = server.word("es_es", "el gato")
    ana.send(_confirm("word", gato, "el gato", concept=CAT))
    ana.send(_comment("mark", word=gato.id))
    ana.send(_set_word(CAT, gato, "la gata"))
    katze = server.word("de_de", "die Katze")
    admin.send(_set_word(CAT, katze, "der Kater"))

    def numbers(query):
        found = admin.get(f"changes/groups?{query}")["groups"]
        return [c["number"] for g in found for c in g["changes"]]

    assert numbers("kind=checks") == [1]
    assert numbers("kind=marks") == [2]
    assert numbers("kind=changes") == [4, 3]
    assert numbers("locale=de_de") == [4]
    assert numbers("locale=es_es&after=1") == [3, 2]
    assert numbers("by=agents") == []
