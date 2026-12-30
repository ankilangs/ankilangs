"""Card rules: which notes a deck gets, their hints and their problems (ADR-007).

Pure functions. The web app uses them for the preview and the to-do lists, `al-tools build` for the
decks, so both always agree.
"""

import hashlib
import html
import json
import re
from collections import defaultdict
from dataclasses import dataclass, field
from typing import Any, Callable, Iterable

from al_tools.i18n import get_ui_string
from al_tools.markup import to_html as line
from al_tools.markup import with_links
from al_tools.model import (
    CARDS,
    EXTRA,
    LISTENING,
    MAIN,
    PRONUNCIATION,
    RARE,
    READING,
    Check,
    Data,
    DeckData,
    Word,
)

SOURCE_SEPARATOR = " / "
SERIOUS, INFO = "serious", "info"
SMALL_NOTE_CARDS = (LISTENING, READING)


@dataclass(eq=False)
class Note:
    """One Anki note. Compare notes with `is`: they refer to each other."""

    deck: str
    concepts: list[str]  # the first one gives the GUID
    word: str  # the word in the target language
    small: bool  # only Reading and Listening
    guid: str
    source_text: str
    target_text: str
    ipa: str
    audio: str
    picture: str
    notes: str
    source: str  # source and license
    explanation: str
    priority: str
    hints: dict[str, str] = field(default_factory=dict)
    # Why a card needs a hint: the other notes with the same question
    same_question: dict[str, list["Note"]] = field(default_factory=dict)
    which: str = (
        ""  # first line of `notes`: which of the notes with the same source text
    )
    question: str = ""  # main word in the source language
    listening_keys: tuple[str, ...] = ()

    @property
    def concept(self) -> str:
        return self.concepts[0]

    @property
    def key(self) -> tuple[str, str]:
        """Key for GUIDs and hints in the deck: (concept, word or "")."""
        return self.concept, self.word if self.small else ""

    @property
    def link_id(self) -> str:
        """For the address of the note in the app. It must never change, like the GUID."""
        return "-".join(k for k in self.key if k)

    @property
    def cards(self) -> tuple[str, ...]:
        return SMALL_NOTE_CARDS if self.small else CARDS

    @property
    def content(self) -> str:
        """Hash of all that a learner sees. A review of a card is valid until it changes."""
        seen = [self.source_text, self.target_text, self.notes, self.picture]
        seen += [self.hints.get(c, "") for c in CARDS]
        return hashlib.sha256(json.dumps(seen).encode()).hexdigest()[:16]


@dataclass(frozen=True)
class Problem:
    level: str  # SERIOUS, INFO
    kind: str
    text: str
    concept: str = ""
    word: str = ""


def _joined(parts: Iterable[str], separator: str) -> str:
    return separator.join(dict.fromkeys(p for p in parts if p))


def _common_explanation(explanations: list[str]) -> str:
    """For `sie` and "they": "plural, male" and "plural, female" together are only "plural"."""
    groups: dict[str, list[str]] = {}
    for explanation in filter(None, explanations):
        parts = [p.strip() for p in explanation.split(",")]
        common = groups.setdefault(parts[0], parts)
        groups[parts[0]] = [p for p in common if p in parts]
    return "; ".join(", ".join(parts) for parts in groups.values())


def included_concepts(data: Data, deck: DeckData) -> list[str]:
    """Rule 1: without excluded concepts, and those with no own word in both languages."""
    out = []
    for id_ in sorted(data.lists[deck.list].concepts):
        special = deck.concepts.get(id_)
        locales = {deck.source_locale, deck.target_locale}
        if special and special.excluded_reason:
            continue
        if locales <= data.concepts[id_].no_own_word:
            continue
        out.append(id_)
    return out


def _groups(data: Data, deck: DeckData) -> list[list[str]]:
    """Rule 2: concepts that look the same on both sides are one note."""
    groups: dict[tuple[str, ...], list[str]] = {}
    for id_ in included_concepts(data, deck):
        source = data.main_word(id_, deck.source_locale)
        target = data.main_word(id_, deck.target_locale)
        if not source or not target:
            continue
        special = deck.concepts.get(id_)
        alone = id_ if special and special.keep_separate else ""
        groups.setdefault((source.text, target.id, alone), []).append(id_)
    return list(groups.values())


def _listening_keys(word: Word) -> tuple[str, ...]:
    """Two words sound the same if they share a key. For "text", see `_differ_in_sound`."""
    ipa = re.sub(r"[\s/\[\].]", "", word.valid_ipa)
    keys = (f"word {word.id}", f"text {word.text.casefold()}")
    return (*keys, f"ipa {ipa}") if ipa else keys


def _differ_in_sound(note: Note, other: Note, question: str) -> bool:
    """The same text can have two sounds (Persian "nine" and "no"), if both IPAs are known."""
    both = bool(note.ipa and other.ipa)
    return question.startswith("text ") and both and note.word != other.word


def _raw_notes(data: Data, deck: DeckData, also_correct: str) -> list[Note]:
    """Rules 3 and 4: notes without hints."""
    full, small = [], []
    seen_small = set()
    for concepts in _groups(data, deck):
        first = concepts[0]
        questions = [
            w.text
            for c in concepts
            for w in data.words_of(c, deck.source_locale, MAIN, EXTRA)
        ]
        main = data.main_word(first, deck.target_locale)
        assert main is not None
        others = {
            w.id: w
            for c in concepts
            for w in data.words_of(c, deck.target_locale, EXTRA, RARE)
            if w.id != main.id
        }
        owned = [data.concepts[c] for c in concepts]
        with_picture = next((c for c in owned if c.picture), None)
        own_notes = _joined(
            (deck.concepts[c].notes for c in concepts if c in deck.concepts), "\n"
        )
        common: dict[str, Any] = {
            "deck": deck.id,
            "concepts": concepts,
            "source_text": _joined(questions, SOURCE_SEPARATOR),
            "picture": with_picture.picture if with_picture else "",
            "explanation": _common_explanation(
                [c.explanations.get(deck.source_locale, "") for c in owned]
            ),
            "question": questions[0],
            "priority": min((c.priority for c in owned if c.priority), default=""),
        }
        picture_source = with_picture.picture_source if with_picture else ""
        also = _joined((w.text for w in others.values()), ", ")
        full.append(
            Note(
                **common,
                **_target(main, picture_source),
                small=False,
                guid=deck.guids.get((first, ""), ""),
                notes=_joined(
                    (also_correct.format(also) if also else "", own_notes), "\n"
                ),
            )
        )
        for c in concepts:
            for word in data.words_of(c, deck.target_locale, EXTRA):
                key = (questions[0], word.id)
                if word.id == main.id or key in seen_small:
                    continue
                seen_small.add(key)
                small.append(
                    Note(
                        **{**common, "concepts": [c, *(x for x in concepts if x != c)]},
                        **_target(word, picture_source),
                        small=True,
                        guid=deck.guids.get((c, word.id), ""),
                        notes=own_notes,
                    )
                )
    # The full note of another concept can already ask for the same pair of words.
    pairs = {(n.question, n.word) for n in full}
    return full + [n for n in small if (n.question, n.word) not in pairs]


def _target(word: Word, picture_source: str) -> dict[str, Any]:
    parts = []
    if picture_source:
        parts.append(f"Picture:\n{picture_source}")
    if word.audio_source:
        parts.append(f"Audio:\n{word.audio_source}")
    return {
        "word": word.id,
        "target_text": word.text,
        "ipa": word.valid_ipa,
        "audio": word.audio,
        "source": "\n\n".join(parts),
        "listening_keys": _listening_keys(word),
    }


def _questions(note: Note) -> list[tuple[str, str]]:
    """What the learner sees or hears first, per card. Spelling needs no hint by rule."""
    out = [(READING, note.target_text)]
    out += [(LISTENING, key) for key in note.listening_keys]
    if not note.small:
        out.append((PRONUNCIATION, note.question))
    return out


def _earlier_notes(data: Data, deck: DeckData) -> list[Note]:
    """Notes of the decks that this deck builds on."""
    out: list[Note] = []
    seen = {deck.id}
    current = data.decks.get(deck.builds_on)
    while current and current.id not in seen:
        seen.add(current.id)
        out += _raw_notes(data, current, "{}")
        current = data.decks.get(current.builds_on)
    return out


def deck_notes(data: Data, deck_id: str) -> list[Note]:
    """All notes of a deck, with the fixed texts in its source language."""
    locale = data.decks[deck_id].source_locale
    return make_notes(data, deck_id, get_ui_string(locale, "also_correct"))


def make_notes(
    data: Data, deck_id: str, also_correct: str = "Also correct: {}"
) -> list[Note]:
    """All notes of a deck. `also_correct` is a text in the source language of the deck."""
    deck = data.decks[deck_id]
    notes = _raw_notes(data, deck, also_correct)
    by_question: dict[tuple[str, str], list[Note]] = defaultdict(list)
    for note in [*notes, *_earlier_notes(data, deck)]:
        for question in _questions(note):
            by_question[question].append(note)
    for note in notes:
        for card, text in _questions(note):
            for other in by_question[card, text]:
                same = note.same_question.setdefault(card, [])
                # Two forms of one concept have the same answer: `désolé`, `désolée`.
                if other is note or _share_concept(other, note):
                    continue
                if card == LISTENING and _differ_in_sound(note, other, text):
                    continue
                if not any(other is o for o in same):
                    same.append(other)
        note.same_question = {c: o for c, o in note.same_question.items() if o}
        note.hints = {c: h for c in note.cards if (h := _hint(deck, note, c))}
    _explain_answers(notes)
    return notes


def _share_concept(note: Note, other: Note) -> bool:
    return not set(note.concepts).isdisjoint(other.concepts)


def _explain_answers(notes: list[Note]) -> None:
    """Rule 5: `la profesora` is "the teacher", as `el profesor`. The answer says which one."""
    by_source: dict[str, list[Note]] = defaultdict(list)
    for note in notes:
        by_source[note.source_text].append(note)
    for note in notes:
        if any(not _share_concept(note, o) for o in by_source[note.source_text]):
            note.which = note.explanation
            note.notes = _joined((note.which, note.notes), "\n")


def _hint(deck: DeckData, note: Note, card: str) -> str:
    """Rule 6."""
    word = note.word if note.small else ""
    own = [
        h
        for c in note.concepts
        if (h := deck.hints.get((c, word, card))) and (h.addition or h.replacement)
    ]
    if own and own[0].replacement:
        return own[0].replacement
    explanation = note.explanation if card in note.same_question else ""
    return _joined((explanation, own[0].addition if own else ""), ", ")


def _notes_field(note: Note) -> str:
    """A card whose hint already says which one it is must not say it again (see style.css)."""
    said = [c for c in note.cards if note.which and note.which in note.hints.get(c, "")]
    if not said:
        return line(note.notes)
    classes = " ".join(f"not-{c.lower()}" for c in said)
    rest = note.notes.removeprefix(note.which)
    # The line break is inside, so that no empty line stays.
    end = "<br>" if rest else ""
    first = f'<span class="{classes}">{line(note.which)}{end}</span>'
    return first + line(rest.removeprefix("\n"))


def note_fields(note: Note) -> list[str]:
    """The fields of the Anki note, as HTML."""
    return [
        line(note.source_text),
        line(note.target_text),
        line(note.ipa),
        f"[sound:{note.audio}]" if note.audio else "",
        f'<img src="{html.escape(note.picture)}">' if note.picture else "",
        _notes_field(note),
        *(line(note.hints.get(card, "")) for card in CARDS[:2]),
        line(note.hints.get(READING, "")),
        line(note.hints.get(LISTENING, "")),
        with_links(note.source),
        "1" if note.small else "",  # hides the cards that a small note does not have
        note.link_id,
    ]


def has_several_words(text: str) -> bool:
    """`el barco; el buque`, `el actor / la actriz`. Such a text must be split (ADR-007)."""
    return re.search("[;/]", text) is not None


def hint_problems(data: Data, notes: list[Note]) -> list[Problem]:
    """Cards with the same question as another card, and no hint that helps."""
    out: list[Problem] = []
    for note in notes:
        for card, others in note.same_question.items():
            question = note.source_text if card == PRONUNCIATION else note.target_text
            name = f"{card} of {question!r} ({data.concepts[note.concept].label})"
            hint = note.hints.get(card, "")
            if not hint:
                text = f"{name}: no hint"
                out.append(Problem(SERIOUS, "hint_missing", text, note.concept))
            elif any(hint == o.hints.get(card) for o in others if o.deck == note.deck):
                text = f"{name}: another card has the same hint {hint!r}"
                out.append(Problem(SERIOUS, "hint_same", text, note.concept))
    return out


def find_problems(
    data: Data,
    deck_id: str,
    notes: list[Note] | None = None,
    open_comments: Callable[[str, str], int] = lambda concept, word: 0,
) -> list[Problem]:
    """Rule 7: what the maintainer should know before a release. Serious problems first."""
    deck = data.decks[deck_id]
    notes = deck_notes(data, deck_id) if notes is None else notes
    target_words = {n.word: data.words[n.word] for n in notes}
    has_audio = any(w.audio for w in target_words.values())
    in_list = set(data.lists[deck.list].concepts)
    out: list[Problem] = []

    def add(level: str, kind: str, text: str, concept: str = "", word: str = ""):
        out.append(Problem(level, kind, text, concept, word))

    for id_ in included_concepts(data, deck):
        concept = data.concepts[id_]
        for locale in (deck.source_locale, deck.target_locale):
            if data.main_word(id_, locale):
                continue
            level = INFO if locale in concept.no_own_word else SERIOUS
            add(level, "word_missing", f"{concept.label}: no word in {locale}", id_)

    out += hint_problems(data, notes)

    if not has_audio and notes:
        add(INFO, "language_without_audio", f"{deck.target_locale} has no audio")
    concepts_of = data.concepts_by_word()
    for word in target_words.values():
        concept = concepts_of[word.id][0]
        checks = [Check("audio", word=word.id)] if word.audio else []
        checks += [
            Check("word", c, word.id) for c in concepts_of[word.id] if c in in_list
        ]
        if word.audio_outdated:
            text = f"{word.text}: the audio says {word.audio_for!r}"
            add(SERIOUS, "audio_outdated", text, concept, word.id)
        elif has_audio and not word.audio:
            add(INFO, "audio_missing", f"{word.text}: no audio", concept, word.id)
        if not word.valid_ipa:
            state = "IPA out of date" if word.ipa else "no IPA"
            add(INFO, "ipa_missing", f"{word.text}: {state}", concept, word.id)
        if any(c not in data.checked for c in checks):
            add(INFO, "not_checked", f"{word.text}: not checked", concept, word.id)
        if count := open_comments(concept, word.id):
            text = f"{word.text}: {count} open comments"
            add(INFO, "open_comments", text, concept, word.id)
    return sorted(out, key=lambda p: (p.level != SERIOUS, p.kind))
