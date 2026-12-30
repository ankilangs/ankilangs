"""GUIDs: Anki finds the card of a learner, and with it the progress, only by the GUID.

A GUID belongs to a word with a meaning in a deck. `build/` in Git has the notes of the last release.
"""

import difflib
import html
import json
import re
from collections.abc import Iterable
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

from al_tools.cards import Note
from al_tools.model import Data

SIMILAR = 0.7  # of difflib. More: the same word, with a small correction


def released_deck(folder: Path) -> dict[str, Any] | None:
    file = folder / "deck.json"
    return json.loads(file.read_text(encoding="utf-8")) if file.is_file() else None


def prefer_released(
    data: Data, deck_id: str, notes: list[Note], released: Iterable[str]
) -> None:
    """If a note can have several GUIDs, use the one that learners have.

    Several concepts can share a note, and a word can have a GUID as main and as extra word. Without a
    release, the oldest concept decides.
    """
    deck, known = data.decks[deck_id], set(released)
    used = {n.guid for n in notes}
    for note in notes:
        if note.guid in known:
            continue
        keys = []
        for concept in note.concepts:
            main = data.main_word(concept, deck.target_locale)
            if main and main.id == note.word:
                keys.append((concept, ""))
            keys.append((concept, note.word))
        guids = [deck.guids[k] for k in keys if k in deck.guids]
        if better := next((g for g in guids if g in known and g not in used), None):
            used.add(better)
            note.guid = better


# ---------------------------------------------------------------- Compare with the last release


@dataclass(frozen=True)
class Card:
    """A note as learners see it, with the texts of the fields as they are in Anki."""

    source: str
    target: str
    id: str = ""

    def __str__(self) -> str:
        return html.unescape(f"{self.source} ↔ {self.target}")


@dataclass
class Moved:
    """The GUID asks another word now, and the old word has a new GUID."""

    old: Card
    now: Card
    other: Card  # has the old word


@dataclass
class Comparison:
    note_type: str
    moved: list[Moved] = field(default_factory=list)
    other_word: list[tuple[Card, Card]] = field(default_factory=list)
    small: list[tuple[Card, Card]] = field(default_factory=list)
    merged: list[Card] = field(default_factory=list)
    gone: list[Card] = field(default_factory=list)


def _cards(deck: dict[str, Any]) -> dict[str, Card]:
    names = {
        m["crowdanki_uuid"]: [f["name"] for f in m["flds"]] for m in deck["note_models"]
    }
    out = {}
    for note in deck["notes"]:
        fields = dict(zip(names[note["note_model_uuid"]], note["fields"]))
        if "Target Text" in fields:  # not letters, sounds, sentences
            out[note["guid"]] = Card(
                fields["Source Text"], fields["Target Text"], fields.get("ID", "")
            )
    return out


def _is_small_correction(old: str, new: str) -> bool:
    """Typing errors, or one of the words that were in one text before (`a / b`)."""
    old, new = html.unescape(old).casefold(), html.unescape(new).casefold()
    words = [w.strip() for w in re.split("[;/]", old)]
    return new in words or difflib.SequenceMatcher(None, old, new).ratio() >= SIMILAR


def compare(old_deck: dict[str, Any], new_deck: dict[str, Any]) -> Comparison:
    old, new = _cards(old_deck), _cards(new_deck)
    out = Comparison(new_deck["note_models"][0]["name"])
    pairs = {(c.source, c.target) for c in new.values()}
    added = {c.target: c for g, c in new.items() if g not in old}
    for guid, card in old.items():
        now = new.get(guid)
        if now is None:
            is_there = (card.source, card.target) in pairs
            (out.merged if is_there else out.gone).append(card)
        elif now.target != card.target:
            if other := added.get(card.target):
                out.moved.append(Moved(card, now, other))
            elif _is_small_correction(card.target, now.target):
                out.small.append((card, now))
            else:
                out.other_word.append((card, now))
    return out


def _search(note_type: str, cards: list[Card]) -> str:
    """For the card browser of Anki. The name of a deck can be different for each learner."""

    def term(name: str, value: str) -> str:
        return '"' + name + ":" + re.sub(r'([\\"*_:])', r"\\\1", value) + '"'

    either = " OR ".join(
        f"({term('Source Text', c.source)} {term('Target Text', c.target)})"
        for c in cards
    )
    return f'"note:{note_type}" ({either})'


def report(found: Comparison) -> str:
    """For the person who makes the release. Empty: nothing to decide."""
    lines: list[str] = []
    if found.moved:
        lines.append(
            f"PROGRESS GOES TO ANOTHER WORD ({len(found.moved)}). Correct it with "
            "`al-tools check-guids --fix`:"
        )
        lines += [
            f"  • {m.old}: now asks {html.unescape(m.now.target)!r} ({m.now.id}). "
            f"The old word has a new GUID ({m.other.id})."
            for m in found.moved
        ]
    if found.other_word:
        lines.append(f"The answer is another word ({len(found.other_word)}):")
        lines += [f"  • {a} → {html.unescape(b.target)}" for a, b in found.other_word]
        lines.append(
            "  For the release notes: to learn these again from the start, search for them "
            "in the card browser, select all and reset them:"
        )
        lines.append(f"  {_search(found.note_type, [b for _, b in found.other_word])}")
    if found.small:
        lines.append(f"The answer has a small correction ({len(found.small)}):")
        lines += [f"  • {a} → {html.unescape(b.target)}" for a, b in found.small]
    if found.merged:
        lines.append(
            f"Two equal cards are one now ({len(found.merged)}). Learners keep both, and one gets "
            f"no more updates: {', '.join(map(str, found.merged))}"
        )
    if found.gone:
        lines.append(f"No longer in the deck ({len(found.gone)}):")
        lines += [f"  • {c}" for c in found.gone]
        lines.append("  For the release notes: search for them, and delete them:")
        lines.append(f"  {_search(found.note_type, found.gone)}")
    return "\n".join(lines)
