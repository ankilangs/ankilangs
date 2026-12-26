"""Explains how the decks change with the concept model (`al-tools report-differences`)."""

import re
from collections import defaultdict
from pathlib import Path

from al_tools.cards import Note, deck_notes
from al_tools.import_csv import ImportReport, csv_rows, import_csv
from al_tools.model import CARDS, Data
from al_tools.registry import Deck, DeckRegistry

RULES = {
    "Merged": "Two concepts with the same words in both languages are one note, without a hint "
    "(rule 2). Learners keep the old second note, it only gets no updates.",
    "New hint": "The card had no hint, but another card has the same question (rule 5). The text is "
    "the explanation of the concept.",
    "Hint in another language": "The hint was in English in a deck for speakers of another "
    "language. Now it is the explanation in their language.",
    "Other hint": "The hint now fits the note after a merge.",
    "Audio": "The same word had two recordings, the first one stays.",
    "Notes": "The notes of the merged concepts are together.",
}


def _old_notes(data_dir: Path, deck: Deck) -> dict[str, dict[str, str]]:
    """Cards of today by GUID."""

    def rows(name: str) -> dict[str, dict[str, str]]:
        return {r["key"]: r for r in csv_rows(data_dir / name)}

    source, target = deck.source_locale, deck.target_locale
    s, t = source.split("_")[0], target.split("_")[0]
    questions = rows(f"625_words-base-{source}.csv")
    answers = rows(f"625_words-base-{target}.csv")
    return {
        row["guid"]: {
            "Source Text": questions[key][f"text:{s}"],
            "Target Text": answers[key][f"text:{t}"],
            "IPA": answers[key][f"ipa:{t}"],
            "Audio": answers[key][f"audio:{t}"],
            "Notes": row["notes"],
            **{c: row[f"{c.lower()} hint"] for c in CARDS},
        }
        for key, row in rows(f"625_words-from-{source}-to-{target}.csv").items()
    }


def _new_note(note: Note) -> dict[str, str]:
    return {
        "Source Text": note.source_text,
        "Target Text": note.target_text,
        "IPA": note.ipa,
        "Audio": f"[sound:{note.audio}]" if note.audio else "",
        "Notes": note.notes,
        **{c: note.hints.get(c, "") for c in CARDS},
    }


Row = tuple[str, str]  # rule, description


def _old_note_search(old: dict[str, str], new: dict[str, str]) -> str:
    """Finds the old second note of a merge in the Anki browser, but not the merged note.

    Learners can have the text of an older release, so it asks for any hint, not for this one.
    """
    hint = next((c for c in CARDS if old[c] and not new[c]), None)
    if hint is None:
        return ""

    def term(field: str, value: str) -> str:
        return f'"{field}:{value}"'

    def exact(field: str) -> str:
        return term(field, re.sub(r'([\\"*_:])', r"\\\1", old[field]))

    return " ".join(
        [exact("Source Text"), exact("Target Text"), term(f"{hint} Hint", "_*")]
    )


def old_note_searches(data: Data, deck: Deck, data_dir: Path) -> list[str]:
    """One line for each note that learners keep after a merge."""
    old = _old_notes(data_dir, deck)
    out = []
    for note in deck_notes(data, deck.deck_id):
        guids = {data.decks[deck.deck_id].guids[c, ""] for c in note.concepts}
        for guid in sorted(guids - {note.guid}):
            search = _old_note_search(old[guid], _new_note(note))
            name = f"{note.source_text} ↔ {note.target_text}"
            out.append(f"`{search}`" if search else f"{name}: no search possible")
    return out


def compare(data: Data, deck: Deck, data_dir: Path) -> list[Row]:
    old = _old_notes(data_dir, deck)
    out: list[Row] = []
    seen = set()
    for note in deck_notes(data, deck.deck_id):
        name = f"{note.source_text} ↔ {note.target_text}"
        before, after = old[note.guid], _new_note(note)
        seen.add(note.guid)
        if len(note.concepts) > 1:
            labels = ", ".join(data.concepts[c].label for c in note.concepts)
            out.append(("Merged", f"{name}: {labels}"))
            seen.update(data.decks[deck.deck_id].guids[c, ""] for c in note.concepts)
        for field, value in after.items():
            if value == before[field]:
                continue
            text = f"{name}: {before[field] or '(none)'} → {value or '(none)'}"
            if field in CARDS:
                if len(note.concepts) > 1:
                    rule = "Merged" if not value else "Other hint"
                elif not before[field]:
                    rule = "New hint"
                else:
                    rule = "Hint in another language"
                out.append((rule, f"{text} ({field})"))
            elif field in ("Audio", "Notes"):
                out.append((field, text))
            else:
                raise ValueError(f"{deck.deck_id}: no rule explains {field} of {text}")
    if missing := set(old) - seen:
        raise ValueError(f"{deck.deck_id}: notes disappeared: {missing}")
    return out


def _import_section(report: ImportReport) -> list[str]:
    parts = [
        (
            "Same text, different IPA",
            "Each is two or more words now. Most are only two spellings of the same sound. An "
            "admin can connect their concepts to one word.",
            report.different_ipa,
        ),
        (
            "Texts with several words",
            "Not split by the import. An admin splits them with the to-do list.",
            report.several_words,
        ),
        (
            "Hints in another language",
            "English hints in decks for speakers of another language. They are not used as an "
            "explanation. They stay on the card only if there is no explanation.",
            report.foreign_hints,
        ),
    ]
    out = ["## Import", ""]
    for title, text, entries in parts:
        out += [f"### {title} ({len(entries)})", "", text, ""]
        out += [f"- {e}" for e in entries] + [""]
    return out


def report_differences(data_dir: Path, registry: DeckRegistry) -> str:
    decks = registry.by_type("625")
    locales = {d.deck_id: (d.source_locale, d.target_locale) for d in decks}
    data, report = import_csv(data_dir, locales)
    rows = {d.deck_id: compare(data, d, data_dir) for d in decks}
    lines = [
        "# Differences of the Decks with the Concept Model",
        "",
        "Written by `al-tools report-differences`. It compares each note that is built from the CSV",
        "files today with the note from the card rules ([ADR-007](adr-007-concept-model.md)). All",
        "GUIDs stay. A difference that no rule explains is an error.",
        "",
        "| Rule | Cards | Why |",
        "|---|---|---|",
    ]
    counts: dict[str, int] = defaultdict(int)
    for entries in rows.values():
        for rule, _ in entries:
            counts[rule] += 1
    lines += [f"| {r} | {counts[r]} | {t} |" for r, t in RULES.items() if counts[r]]
    lines += [""] + _import_section(report)
    for deck in decks:
        lines += [f"## {deck.deck_id} ({len(rows[deck.deck_id])})", ""]
        for rule in RULES:
            entries = [text for r, text in rows[deck.deck_id] if r == rule]
            if entries:
                lines += [f"**{rule}** ({len(entries)})", ""]
                lines += [f"- {e}" for e in entries] + [""]
        if searches := old_note_searches(data, deck, data_dir):
            lines += [f"**Old notes** ({len(searches)})", ""]
            lines += [
                "Learners keep them after the update. Search in the Anki browser:",
                "",
            ]
            lines += [f"- {s}" for s in searches] + [""]
        if not rows[deck.deck_id]:
            lines += ["No differences.", ""]
    return "\n".join(lines).rstrip() + "\n"
