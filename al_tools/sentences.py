"""Decks with their own notes. Most are made of sentences: words and grammar in context.

Pure functions, used by the web app and by `al-tools build`. The kinds of notes:

- `word`: a word or an expression with 1 to 5 sentences. The cards show another one from day to day.
- `gap`: one sentence with a gap, and the reason for the answer.
- `letter`: a letter of another script, see `al_tools.alphabet`.
- `sound`: a sound and its IPA symbol, see `al_tools.ipa`.
- `pair`: two words that differ in one sound.

In a sentence, text between braces is what a card asks for: `Madrid {es} la capital.`
The examples of letters and sounds are names of concepts. A letter can also have a word of its own:
`word|/IPA/|meaning`.
"""

import hashlib
import html
import json
import re
from collections import defaultdict
from collections.abc import Callable, Mapping

from al_tools.cards import INFO, SERIOUS, Problem
from al_tools.i18n import get_card_type_name, get_language_name
from al_tools.alphabet import own_word, show as show_letter
from al_tools.model import PRIORITIES, Check, Data, SentenceDeck, SentenceNote

ASKED = re.compile(r"\{(.+?)\}")
SENTENCES = tuple(f"sentence_{n}" for n in range(1, 6))

# The fields of a note, in the order of the form in the app: names in the note type.
KINDS: dict[str, dict[str, str]] = {
    "word": {
        "word": "Word",
        "ipa": "IPA",
        "part_of_speech": "Part of Speech",
        "definition": "Definition",
        **{s: f"Sentence {n}" for n, s in enumerate(SENTENCES, 1)},
        "usage": "Usage",
        "say_it": "Say It",
        "tags": "",
    },
    "gap": {
        "sentence": "Sentence",
        "cue": "Cue",
        "translation": "Translation",
        "rule": "Rule",
        "also_correct": "Also Correct",
        "tags": "",
    },
    # These have their own functions for the fields of Anki.
    "letter": dict.fromkeys(
        (
            *("letter", "romanization", "ipa", "group", "sound", "tip", "hint", "say"),
            *("word_1", "word_2", "word_3", "listen_for", "listen_to", "priority"),
        ),
        "",
    ),
    "sound": dict.fromkeys(
        (
            *("symbol", "sound", "spellings", "tip"),
            *("word_1", "word_2", "word_3", "priority"),
        ),
        "",
    ),
    "pair": dict.fromkeys(
        (
            *("text_1", "ipa_1", "meaning_1", "text_2", "ipa_2", "meaning_2"),
            "tags",
        ),
        "",
    ),
}
# These fields have the name of a concept.
EXAMPLES = {
    "letter": ("word_1", "word_2", "word_3", "listen_to"),
    "sound": ("word_1", "word_2", "word_3"),
}
REQUIRED = {
    "word": ("word", "definition"),
    "gap": ("sentence", "translation"),
    "letter": ("letter", "romanization", "ipa", "group", "sound", "priority"),
    "sound": ("symbol", "sound", "spellings", *EXAMPLES["sound"], "priority"),
    "pair": ("text_1", "ipa_1", "meaning_1", "text_2", "ipa_2", "meaning_2"),
}
CARD_TYPES = {
    "word": {
        "Meaning": "sentence_meaning",
        "Word": "sentence_word",
        "Pronunciation": "sentence_pronunciation",
    },
    "gap": {"Gap": "sentence_gap"},
}


# ---------------------------------------------------------------- Text


def _html(text: str) -> str:
    return html.escape(text, quote=False).replace("\n", "<br>")


def show(sentence: str) -> str:
    return ASKED.sub(r"<b>\1</b>", _html(sentence))


def gap(sentence: str, first_letter: bool = False) -> str:
    """With the first letter of each word, a synonym is not a possible answer."""

    def hide(asked: str) -> str:
        words = [w if len(w) == 1 else f"{w[0]}…" for w in asked.split()]
        shown = _html(" ".join(words)) if first_letter else "…"
        return f'<span class="gap">{shown}</span>'

    parts = ASKED.split(sentence)  # text, asked, text, asked, text
    return "".join(hide(p) if n % 2 else _html(p) for n, p in enumerate(parts))


def sentences_of(fields: Mapping[str, str]) -> list[str]:
    """Without holes between them."""
    return [text for name in SENTENCES if (text := fields.get(name, ""))]


def recordings(kind: str, fields: Mapping[str, str]) -> dict[str, str]:
    """What the recordings of the note say. "" is the main one."""
    if kind == "word":
        return {"": fields.get("word", "")}
    if kind == "gap":
        return {"": ASKED.sub(r"\1", fields.get("sentence", ""))}
    if kind == "sound":
        return {"": fields.get("symbol", "")}
    if kind == "pair":
        return {"": fields.get("text_1", ""), "text_2": fields.get("text_2", "")}
    out = {"": fields["say"]} if fields.get("say") else {}
    for name in EXAMPLES["letter"]:
        if own := own_word(fields.get(name, "")):
            out[name] = own[0]
    return out


def spoken(kind: str, fields: Mapping[str, str], slot: str = "") -> str:
    return recordings(kind, fields).get(slot, "")


def title(kind: str, fields: Mapping[str, str]) -> str:
    """A short name of the note for lists."""
    if kind == "letter":
        return show_letter(fields.get("letter", ""))
    if kind == "sound":
        return f"/{fields.get('symbol', '')}/"
    if kind == "pair":
        return f"{fields.get('text_1', '')} / {fields.get('text_2', '')}"
    return spoken(kind, fields)


# ---------------------------------------------------------------- Rules


def field_error(kind: str, name: str, value: str) -> str:
    """Why this field cannot have this text. "" if it can."""
    if name not in KINDS[kind]:
        return f"there is no field {name!r}"
    if name in REQUIRED[kind] and not value:
        return "the text is empty"
    if name == "priority" and value not in PRIORITIES:
        return "the priority is 1, 2 or 3"
    if name in EXAMPLES.get(kind, ()) and "|" in value:
        if kind != "letter" or own_word(value) is None:
            return "write the name of a concept, or for a letter: word|/IPA/|meaning"
    if name != "sentence" and name not in SENTENCES:
        return ""
    if value and not ASKED.search(value):
        return "put the words that the card asks for in braces: Madrid {es} la capital."
    if re.search(r"[{}]", ASKED.sub("", value)) or "{" in "".join(ASKED.findall(value)):
        return "a brace has no partner"
    return ""


def note_error(kind: str, fields: Mapping[str, str]) -> tuple[str, str]:
    """Field and reason, for the first thing that is wrong with a note. Empty if nothing is."""
    for name in {**dict.fromkeys(REQUIRED[kind]), **dict.fromkeys(fields)}:
        if error := field_error(kind, name, fields.get(name, "")):
            return name, error
    if kind == "word" and not sentences_of(fields):
        return SENTENCES[0], "a word needs at least one sentence"
    return "", ""


# ---------------------------------------------------------------- Cards


def cards(kind: str, fields: Mapping[str, str]) -> list[str]:
    """The cards that Anki makes from this note."""
    without = set() if fields.get("say_it") else {"Pronunciation"}
    return [c for c in CARD_TYPES[kind] if c not in without]


def anki_fields(deck: SentenceDeck, note: SentenceNote) -> dict[str, str]:
    """The fields of the note type, as HTML."""
    raw = note.fields
    out = {
        column: _html(raw.get(name, ""))
        for name, column in KINDS[deck.kind].items()
        if column
    }
    if deck.kind == "word":
        texts = sentences_of(raw)
        for number in range(len(SENTENCES)):
            text = texts[number] if number < len(texts) else ""
            out[f"Sentence {number + 1}"] = show(text)
            out[f"Gap {number + 1}"] = gap(text, first_letter=True)
    else:
        out["Sentence"] = show(raw.get("sentence", ""))
        out["Gap"] = gap(raw.get("sentence", ""))
    out["Audio"] = f"[sound:{note.audio}]" if note.audio else ""
    return out


def pair_fields(note: SentenceNote) -> list[str]:
    raw, out = note.fields, []
    for number, slot in ((1, ""), (2, "text_2")):
        audio = note.recording(slot).audio
        out += [
            _html(raw[f"text_{number}"]),
            f"[sound:{audio}]" if audio else "",
            _html(raw[f"ipa_{number}"]),
            _html(raw[f"meaning_{number}"]),
        ]
    return out


def labels(deck: SentenceDeck) -> dict[str, str]:
    """The line above each card: "Spanish | What is missing?" """
    language = get_language_name(deck.source_locale, deck.target_locale)
    language = language[0].upper() + language[1:]
    return {
        card: f"{language} | {get_card_type_name(deck.source_locale, key)}"
        for card, key in CARD_TYPES[deck.kind].items()
    }


def content(note: SentenceNote) -> str:
    """Hash of all that a learner sees. A review of a note is valid until it changes."""
    seen = {k: v for k, v in note.fields.items() if v and k != "tags"}
    text = json.dumps([sorted(seen.items()), note.audio])
    return hashlib.sha256(text.encode()).hexdigest()[:16]


def outdated_audio(deck: SentenceDeck, note: SentenceNote) -> list[str]:
    """The recordings that say something else than the text now."""
    wanted = recordings(deck.kind, note.fields)
    return [
        slot
        for slot, text in wanted.items()
        if (now := note.recording(slot)).audio and now.audio_for != text
    ]


def missing_audio(deck: SentenceDeck, note: SentenceNote) -> list[str]:
    """No voice says a single sound well. So these recordings are optional."""
    if deck.kind == "sound":
        return []
    wanted = recordings(deck.kind, note.fields)
    return [slot for slot in wanted if not note.recording(slot).audio]


def find_problems(
    data: Data,
    deck_id: str,
    open_comments: Callable[[str], int] = lambda note: 0,
    errors: Mapping[str, str] | None = None,
) -> list[Problem]:
    """What the maintainer should know before a release. Serious problems first.

    `errors`: why Anki cannot show a note, see `al_tools.note_decks.render`. It also knows if the words
    of a letter fit.
    """
    deck = data.sentence_decks[deck_id]
    if errors is None:
        found = {n.id: note_error(deck.kind, n.fields) for n in deck.notes.values()}
        errors = {id_: ": ".join(e) for id_, e in found.items() if e[1]}
    out: list[Problem] = []
    by_title: dict[str, list[str]] = defaultdict(list)
    has_audio = deck.kind == "sound" or any(
        n.audio or n.more_audio for n in deck.notes.values()
    )
    for note in deck.notes.values():
        name = title(deck.kind, note.fields)
        by_title[name.casefold()].append(note.id)

        def add(level: str, kind: str, text: str, note: str = note.id) -> None:
            out.append(Problem(level, kind, f"{name}: {text}", note))

        if error := errors.get(note.id):
            add(SERIOUS, "note_wrong", error)
        if len(by_title[name.casefold()]) > 1:
            add(SERIOUS, "note_twice", "is in the deck twice")
        for slot in outdated_audio(deck, note):
            said = note.recording(slot).audio_for
            add(SERIOUS, "audio_outdated", f"the audio says {said!r}")
        if has_audio and missing_audio(deck, note):
            add(INFO, "audio_missing", "no audio")
        if Check("card", note.id, deck=deck_id) not in data.checked:
            add(INFO, "not_checked", "not checked")
        if count := open_comments(note.id):
            add(INFO, "open_comments", f"{count} open comments")
    if not has_audio and deck.notes:
        text = f"{deck.name}: no audio"
        out.append(Problem(INFO, "language_without_audio", text))
    return sorted(out, key=lambda p: (p.level != SERIOUS, p.kind))
