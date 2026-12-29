"""Card rules: one test per row of the tables in ADR-007, then hints and problems."""

from pathlib import Path

import pytest

from al_tools.cards import (
    find_problems,
    make_notes,
    note_fields,
)
from al_tools.model import (
    CARDS,
    LISTENING,
    PRONUNCIATION,
    RARE,
    READING,
    SPELLING,
    Check,
    DeckConcept,
    Hint,
)
from tests.cards.builder import Builder


def _pairs(notes):
    return [(n.source_text, n.target_text, n.small) for n in notes]


def _by_source(notes):
    return {n.source_text: n for n in notes}


def test_same_words_in_both_languages_are_one_note():
    b = Builder("de", "es")
    explain = {"de": "religiös"}
    b.concept("the sky", de="der Himmel", es="el cielo", explain={"de": "Natur"})
    b.concept("heaven", de="der Himmel", es="el cielo", explain=explain)
    (note,) = make_notes(b.data, "deck")
    assert note.guid == "deck-c0001"
    assert note.hints == {}


def test_one_word_for_two_concepts_gives_two_notes_with_hints():
    b = Builder()
    b.concept("the sky", en="the sky", es="el cielo", explain={"en": "nature"})
    b.concept("heaven", en="heaven", es="el cielo", explain={"en": "religion"})
    sky, heaven = make_notes(b.data, "deck")
    assert sky.hints == {READING: "nature", LISTENING: "nature"}
    assert heaven.hints == {READING: "religion", LISTENING: "religion"}


def test_extra_word_of_the_target_language_gets_a_small_note():
    b = Builder()
    ship = b.concept("the ship", en="the ship", es=["el barco", "el buque"])
    extra = b.word("es", "el buque")
    b.data.decks["deck"].guids[ship, extra.id] = "small"
    full, small = make_notes(b.data, "deck")
    assert (full.target_text, full.small) == ("el barco", False)
    assert full.notes == "Also correct: el buque"
    assert (small.target_text, small.small, small.guid) == ("el buque", True, "small")
    assert small.cards == (LISTENING, READING)
    assert small.source_text == "the ship"


def test_rare_word_is_only_a_correct_answer():
    b = Builder()
    ship = b.concept("the ship", en="the ship", es=["el barco", "el buque"])
    b.data.links[ship][b.word("es", "el buque").id] = RARE
    (note,) = make_notes(b.data, "deck", "Auch richtig: {}")
    assert note.notes == "Auch richtig: el buque"


def test_concept_without_own_word_in_both_languages_is_not_in_the_deck():
    b = Builder()
    you = b.concept("you two", en="you two", es="vosotros dos")
    b.data.concepts[you].no_own_word = {"en", "es"}
    assert make_notes(b.data, "deck") == []
    b.data.concepts[you].no_own_word = {"es"}
    assert len(make_notes(b.data, "deck")) == 1


def test_words_of_the_source_language_are_together():
    b = Builder("en", "de")
    big = b.concept("big", en=["big", "large", "sizable"], de="groß")
    b.data.links[big][b.word("en", "sizable").id] = RARE
    assert _pairs(make_notes(b.data, "deck")) == [("big / large", "groß", False)]


def test_words_of_the_source_language_have_own_cards_in_the_other_direction():
    b = Builder("de", "en")
    b.concept("big", en=["big", "large"], de="groß")
    assert _pairs(make_notes(b.data, "deck")) == [
        ("groß", "big", False),
        ("groß", "large", True),
    ]


def test_admin_can_exclude_a_concept_or_keep_notes_separate():
    b = Builder("de", "es")
    sky = b.concept("the sky", de="der Himmel", es="el cielo", explain={"de": "Natur"})
    b.concept("heaven", de="der Himmel", es="el cielo", explain={"de": "religiös"})
    special = b.data.decks["deck"].concepts
    special[sky] = DeckConcept(keep_separate=True)
    first, second = make_notes(b.data, "deck")
    assert first.hints[PRONUNCIATION] == "Natur"
    assert second.hints[PRONUNCIATION] == "religiös"
    special[sky] = DeckConcept(excluded_reason="too similar")
    assert [n.guid for n in make_notes(b.data, "deck")] == ["deck-c0002"]


def test_small_note_that_repeats_a_full_note_is_left_out():
    b = Builder("de", "en")
    b.concept("big", de="groß", en=["big", "tall"])
    b.concept("tall", de="groß", en="tall")
    notes = make_notes(b.data, "deck")
    assert _pairs(notes) == [("groß", "big", False), ("groß", "tall", False)]


# --- Hints


def test_pronunciation_hint_for_the_same_source_word():
    b = Builder()
    b.concept("bank", en="the bank", es="el banco", explain={"en": "for money"})
    b.concept("shore", en="the bank", es="la orilla", explain={"en": "of a river"})
    money, river = make_notes(b.data, "deck")
    assert money.hints == {PRONUNCIATION: "for money"}
    assert river.hints == {PRONUNCIATION: "of a river"}


def test_words_that_sound_the_same_need_only_a_listening_hint():
    b = Builder("en", "fr")
    b.concept("mother", en="the mother", fr="la mère /la mɛʁ/", explain={"en": "human"})
    b.concept("sea", en="the sea", fr="la mer /la mɛʁ/", explain={"en": "water"})
    mother, sea = make_notes(b.data, "deck")
    assert mother.hints == {LISTENING: "human"}
    assert sea.hints == {LISTENING: "water"}


def test_same_text_with_two_sounds_needs_only_a_reading_hint():
    b = Builder("en", "fa")
    b.concept("nine", en="nine", fa="نه /noh/", explain={"en": "number"})
    b.concept("no", en="no", fa="نه /næ/", explain={"en": "answer"})
    nine, no = make_notes(b.data, "deck")
    assert nine.hints == {READING: "number"}
    assert no.hints == {READING: "answer"}


def test_same_text_needs_a_listening_hint_while_a_sound_is_unknown():
    b = Builder("en", "fa")
    b.concept("nine", en="nine", fa="نه /noh/", explain={"en": "number"})
    b.concept("no", en="no", fa="نه", explain={"en": "answer"})
    assert all(LISTENING in n.hints for n in make_notes(b.data, "deck"))


def test_ipa_that_is_out_of_date_is_not_on_the_card():
    b = Builder()
    b.concept("cat", en="the cat", es="el gato /ˈɡato/")
    word = b.word("es", "el gato /ˈɡato/")
    assert make_notes(b.data, "deck")[0].ipa == "/ˈɡato/"
    word.text = "la gata"
    (note,) = make_notes(b.data, "deck")
    assert (note.target_text, note.ipa) == ("la gata", "")


def test_hint_can_have_an_addition_or_a_replacement():
    b = Builder()
    foot = b.concept("foot", en="foot", es="el pie", explain={"en": "body part"})
    b.concept("unit", en="foot (unit)", es="el pie", explain={"en": "unit"})
    hints = b.data.decks["deck"].hints
    hints[foot, "", READING] = Hint(addition="below the ankle")
    hints[foot, "", LISTENING] = Hint(replacement="has toes")
    hints[foot, "", SPELLING] = Hint(addition="three letters")
    note = _by_source(make_notes(b.data, "deck"))["foot"]
    assert note.hints == {
        READING: "body part, below the ankle",
        LISTENING: "has toes",
        SPELLING: "three letters",
    }


def test_deck_that_builds_on_another_deck():
    """The basic deck does not change. No hint means: the word from the basic deck."""
    b = Builder()
    b.concept("letter", en="the letter", es="la carta", explain={"en": "written"})
    b.deck("more", "en", "es", list_="more", builds_on="deck")
    explain = {"en": "in a restaurant"}
    b.concept("menu", "more", en="the menu", es="la carta", explain=explain)
    assert make_notes(b.data, "deck")[0].hints == {}
    (menu,) = make_notes(b.data, "more")
    assert menu.hints == {READING: "in a restaurant", LISTENING: "in a restaurant"}


# --- Fields


def test_fields_are_escaped_html():
    b = Builder()
    cat = b.concept("cat", en="cat & <dog>", es="el gato")
    b.data.concepts[cat].picture = "al_cat.jpg"
    b.data.concepts[cat].picture_source = "https://example.org/cat"
    b.word("es", "el gato").audio_source = "Google\nVoice: A"
    fields = note_fields(make_notes(b.data, "deck")[0])
    assert fields[0] == "cat &amp; &lt;dog&gt;"
    assert fields[3] == "[sound:w00002.mp3]"
    assert fields[4] == '<img src="al_cat.jpg">'
    assert fields[10] == (
        'Picture:<br><a href="https://example.org/cat">https://example.org/cat</a>'
        "<br><br>Audio:<br>Google<br>Voice: A"
    )


def test_texts_cannot_leave_their_place():
    b = Builder()
    b.concept("cat", en="[sound:../../x.mp3]", es="[LaTeX]x[/latex]")
    word = b.word("es", "[LaTeX]x[/latex]")
    word.audio_source = 'https://x"onmouseover="alert(1)'
    fields = note_fields(make_notes(b.data, "deck")[0])
    assert fields[0] == "&#91;sound:../../x.mp3]"
    assert fields[1] == "&#91;LaTeX]x&#91;/latex]"
    assert '<a href="https://x">https://x</a>"onmouseover' in fields[10]


# --- Problems


def _kinds(b):
    return {(p.level, p.kind) for p in find_problems(b.data, "deck")}


@pytest.fixture
def checked():
    """A deck without any problem."""
    b = Builder()
    cat = b.concept("cat", en="the cat", es="el gato /ˈɡato/")
    word = b.word("es", "el gato /ˈɡato/")
    b.data.checked = {Check("audio", word=word.id), Check("word", cat, word.id)}
    return b, word


def test_checked_deck_has_no_problems(checked):
    assert _kinds(checked[0]) == set()


def test_changed_text_makes_audio_and_ipa_out_of_date(checked):
    b, word = checked
    word.text = "la gata"
    assert ("serious", "audio_outdated") in _kinds(b)
    assert ("info", "ipa_missing") in _kinds(b)


def test_missing_word_is_serious_unless_the_language_has_none(checked):
    b, _ = checked
    it = b.concept("it", en="it")
    assert _kinds(b) == {("serious", "word_missing")}
    b.data.concepts[it].no_own_word = {"es"}
    assert _kinds(b) == {("info", "word_missing")}


def test_same_question_without_or_with_the_same_hint_is_serious():
    b = Builder()
    b.concept("sky", en="the sky", es="el cielo", explain={"en": "above"})
    heaven = b.concept("heaven", en="heaven", es="el cielo")
    assert ("serious", "hint_missing") in _kinds(b)
    b.data.concepts[heaven].explanations["en"] = "above"
    assert ("serious", "hint_missing") not in _kinds(b)
    assert ("serious", "hint_same") in _kinds(b)


def test_language_without_audio_is_one_problem():
    b = Builder()
    for text in ("uno", "dos"):
        b.concept(text, en=text, es=text)
        b.word("es", text).audio = ""
    problems = find_problems(b.data, "deck")
    assert [p.kind for p in problems if "audio" in p.kind] == ["language_without_audio"]


def test_the_answer_says_which_of_two_concepts_with_the_same_source_text():
    b = Builder()
    b.concept("teacher m", en="the teacher", es="el profesor", explain={"en": "male"})
    b.concept(
        "teacher f", en="the teacher", es="la profesora", explain={"en": "female"}
    )
    b.concept("cat", en="the cat", es="el gato", explain={"en": "animal"})
    man, woman, cat = make_notes(b.data, "deck")
    assert (man.hints, man.notes) == ({PRONUNCIATION: "male"}, "male")
    assert (woman.hints, woman.notes) == ({PRONUNCIATION: "female"}, "female")
    assert (cat.hints, cat.notes) == ({}, "")


def test_the_answer_does_not_repeat_the_hint_of_its_card():
    b = Builder()
    explain = {"en": "to a <friend>"}
    b.concept("du", en="you", es=["tú", "vos"], explain=explain)
    b.concept("usted", en="you", es="usted", explain={"en": "formal"})
    b.data.decks["deck"].hints["c0002", "", PRONUNCIATION] = Hint(replacement="polite")
    friend, formal, small = make_notes(b.data, "deck")
    assert note_fields(friend)[5] == (
        '<span class="not-pronunciation">to a &lt;friend&gt;<br></span>Also correct: vos'
    )
    # Another hint does not say it, and a small note has no Pronunciation card.
    assert note_fields(formal)[5] == "formal"
    assert note_fields(small)[5] == "to a &lt;friend&gt;"


def test_each_card_hides_what_its_hint_says():
    folder = Path("src/note_models/vocabulary")
    css = (folder / "style.css").read_text()
    for card in (c.lower() for c in CARDS):
        back = (folder / f"{card}.html").read_text().partition("\n--\n")[2]
        assert f'notes--{card}">{{{{Notes}}}}' in back
        assert f".notes--{card} .not-{card}" in css


def test_two_concepts_with_one_word_in_both_languages_stay_one_note():
    b = Builder("en", "fa")
    b.concept("teacher m", en="the teacher", fa="moallem", explain={"en": "male"})
    b.concept("teacher f", en="the teacher", fa="moallem", explain={"en": "female"})
    (note,) = make_notes(b.data, "deck")
    assert (note.guid, note.hints, note.notes) == ("deck-c0001", {}, "")


def test_hint_of_a_note_with_two_concepts_is_what_they_have_in_common():
    b = Builder("en", "de")
    b.concept("they m", en="they", de="sie", explain={"en": "plural, male or mixed"})
    b.concept("they f", en="they", de="sie", explain={"en": "plural, only female"})
    b.concept("she", en="she", de="sie", explain={"en": "one woman"})
    they, she = make_notes(b.data, "deck")
    assert they.hints == {READING: "plural", LISTENING: "plural"}
    assert she.hints == {READING: "one woman", LISTENING: "one woman"}


def test_only_similar_explanations_of_a_note_are_put_together():
    b = Builder("de", "es")
    b.concept("her", de="ihr", es="su", explain={"de": "eine Besitzerin"})
    b.concept("their m", de="ihr", es="su", explain={"de": "mehrere, gemischt"})
    b.concept("their f", de="ihr", es="su", explain={"de": "mehrere, nur weiblich"})
    b.concept("you", de="ihr", es="vosotros", explain={"de": "Personen"})
    note = make_notes(b.data, "deck")[0]
    assert note.hints == {PRONUNCIATION: "eine Besitzerin; mehrere"}


def test_two_concepts_that_sound_the_same_need_a_listening_hint():
    b = Builder("en", "fr")
    b.concept("friend m", en="the friend", fr="l'ami /la.mi/", explain={"en": "male"})
    b.concept(
        "friend f", en="the friend", fr="l'amie /la.mi/", explain={"en": "female"}
    )
    man, woman = make_notes(b.data, "deck")
    assert man.hints == {LISTENING: "male", PRONUNCIATION: "male"}
    assert woman.hints == {LISTENING: "female", PRONUNCIATION: "female"}


def test_two_forms_of_one_concept_need_no_hint():
    b = Builder("en", "fr")
    b.concept("sorry", en="I'm sorry.", fr=["Désolé. /dezɔle/", "Désolée. /dezɔle/"])
    full, small = make_notes(b.data, "deck")
    assert (full.hints, full.notes) == ({}, "Also correct: Désolée.")
    assert (small.hints, small.notes, small.small) == ({}, "", True)
    assert not [p for p in find_problems(b.data, "deck") if p.kind.startswith("hint")]
