"""Tests an exported .apkg: what a new user and a user of an old release get.

From Ultimate History (tools/check_apkg.py), adapted. It uses temporary collections, never your own
Anki.
"""

import json
import re
import tempfile
import time
import unicodedata
from collections import Counter
from collections.abc import Iterator
from contextlib import contextmanager
from pathlib import Path
from typing import Any, NamedTuple

from anki import import_export_pb2 as pb
from anki.collection import (
    Collection,
    DeckIdLimit,
    ExportAnkiPackageOptions,
    ImportAnkiPackageOptions,
    ImportAnkiPackageRequest,
)

SHOWN = 5
NEXT = " (next release)"
Schedule = dict[tuple[str, str], tuple[int, int]]


class Content(NamedTuple):
    note_type: str
    fields: dict[str, str]
    tags: list[str]


Notes = dict[str, Content]


def source_notes(deck: dict[str, Any]) -> Notes:
    types = {m["crowdanki_uuid"]: m for m in deck["note_models"]}
    out: Notes = {}
    for note in deck["notes"]:
        kind = types[note["note_model_uuid"]]
        names = [f["name"] for f in kind["flds"]]
        nfc = [unicodedata.normalize("NFC", f) for f in note["fields"]]
        fields = dict(zip(names, nfc, strict=True))
        out[note["guid"]] = Content(kind["name"], fields, sorted(note["tags"]))
    return out


def _original_name(field: str) -> str:
    """Anki adds a hash to a file name if a file with other content has this name already."""
    return re.sub(r"(\[sound:[^\]]*?)-[0-9a-f]{40}(\.\w+\])", r"\1\2", field)


def notes_of(col: Collection) -> Notes:
    notes = [col.get_note(i) for i in col.find_notes("")]
    return {
        n.guid: Content(
            n.note_type()["name"],
            {k: _original_name(v) for k, v in n.items()},
            sorted(n.tags),
        )
        for n in notes
    }


@contextmanager
def collection(file: Path | None, *, schedule: bool = False) -> Iterator[Collection]:
    with tempfile.TemporaryDirectory(prefix="al-apkg-") as folder:
        col = Collection(str(Path(folder, "collection.anki2")))
        try:
            if file:
                import_file(col, file, schedule=schedule)
            yield col
        finally:
            col.close()


def import_file(
    col: Collection, file: Path, *, upgrade_steps: bool = False, schedule: bool = False
) -> None:
    """`upgrade_steps`: what website/content/one-time-update.md says."""
    options = ImportAnkiPackageOptions(
        merge_notetypes=upgrade_steps, with_scheduling=schedule
    )
    if upgrade_steps:
        options.update_notes = pb.IMPORT_ANKI_PACKAGE_UPDATE_CONDITION_ALWAYS
    path = str(file.resolve())
    col.import_anki_package(
        ImportAnkiPackageRequest(package_path=path, options=options)
    )
    col.models._clear_cache()


def learn_all(col: Collection) -> None:
    for i, card_id in enumerate(col.find_cards("")):
        card = col.get_card(card_id)
        card.type, card.queue, card.ivl, card.due = 2, 2, 10 + i, 100 + i
        col.update_card(card)


def schedule_of(col: Collection) -> Schedule:
    cards = (col.get_card(i) for i in col.find_cards("is:review"))
    return {(c.note().guid, c.template()["name"]): (c.ivl, c.due) for c in cards}


def _export(col: Collection, out: Path) -> None:
    deck_id = next(d for d in col.decks.all_names_and_ids() if d.id != 1).id
    col.export_anki_package(
        out_path=str(out),
        limit=DeckIdLimit(deck_id),
        options=ExportAnkiPackageOptions(with_media=True, legacy=True),
    )


def make_apkg(deck_json: Path, published: Path | None, out: Path) -> None:
    """Make the .apkg like the maintainer: CrowdAnki import into a profile that has the
    published note types, then an export."""
    deck = json.loads(deck_json.read_text(encoding="utf-8"))
    with collection(published) as col:
        known_decks = [d.id for d in col.decks.all_names_and_ids() if d.id != 1]
        deck_id = known_decks[0] if known_decks else col.decks.id(deck["name"])
        types = {}
        for source in deck["note_models"]:
            kind = col.models.by_name(source["name"])
            if kind is None:
                kind = col.models.new(source["name"])
                for field in source["flds"]:
                    col.models.add_field(kind, col.models.new_field(field["name"]))
                for template in source["tmpls"]:
                    col.models.add_template(
                        kind, col.models.new_template(template["name"])
                    )
            have = {f["name"] for f in kind["flds"]}
            for field in source["flds"]:
                if field["name"] not in have:
                    col.models.add_field(kind, col.models.new_field(field["name"]))
            kind["css"] = source["css"]
            for old, new in zip(kind["tmpls"], source["tmpls"], strict=True):
                old.update(name=new["name"], qfmt=new["qfmt"], afmt=new["afmt"])
            if kind["id"]:
                col.models.save(kind)
            else:
                col.models.add(kind)
            types[source["crowdanki_uuid"]] = col.models.by_name(source["name"])
        for file in (deck_json.parent / "media").iterdir():
            Path(col.media.dir(), file.name).write_bytes(file.read_bytes())
        old_notes = {col.get_note(i).guid: i for i in col.find_notes("")}
        for entry in deck["notes"]:
            known = old_notes.pop(entry["guid"], None)
            note = (
                col.get_note(known)
                if known
                else col.new_note(types[entry["note_model_uuid"]])
            )
            note.fields, note.tags = list(entry["fields"]), list(entry["tags"])
            if known:
                col.update_note(note)
            else:
                note.guid = entry["guid"]
                col.add_note(note, deck_id)
        col.remove_notes(list(old_notes.values()))
        col.db.execute("update notes set mod = ?", int(time.time()) + 60)
        _export(col, out)


def write_next_release(release: Path, out: Path) -> Notes:
    """A release with the same note types and a change in every note."""
    with collection(release) as col:
        for note_id in col.find_notes(""):
            note = col.get_note(note_id)
            note.fields[-1] += NEXT
            col.update_note(note)
        # A real next release is newer than the import of this one.
        col.db.execute("update notes set mod = ?", int(time.time()) + 3600)
        _export(col, out)
        return notes_of(col)


class Report:
    def __init__(self) -> None:
        self.failed = False

    def result(self, name: str, problems: list[str], note: str = "") -> None:
        self.failed |= bool(problems)
        print(f"  {name}: {'FAILED' if problems else 'OK'}{note}")
        for problem in problems:
            print(f"    {problem}")


def label(note: Content) -> str:
    return " ↔ ".join(list(note.fields.values())[:2])[:60]


def some(text: str, names: list[str]) -> list[str]:
    more = ", …" if len(names) > SHOWN else ""
    return [f"{text} ({len(names)}): {', '.join(names[:SHOWN])}{more}"][: len(names)]


def differences(col: Collection, want: Notes) -> list[str]:
    have = notes_of(col)
    missing = [label(n) for g, n in want.items() if g not in have]
    other = [label(n) for g, n in want.items() if g in have and have[g] != n]
    return [*some("Missing notes", missing), *some("Not equal to the source", other)]


def lost(before: Schedule, after: Schedule) -> list[str]:
    count = sum(after.get(card) != value for card, value in before.items())
    return [f"{count} of {len(before)} cards lost their learning progress"][:count]


def empty_cards(col: Collection) -> str:
    ids = [i for n in col.get_empty_cards().notes for i in n.card_ids]
    names = Counter(col.get_card(i).template()["name"] for i in ids)
    return ", ".join(f"{count} empty cards {name!r}" for name, count in names.items())


def check_new_user(report: Report, new: Path, want: Notes, media: list[str]) -> None:
    with collection(new, schedule=True) as col:
        problems = differences(col, want)
        extra = [n for g, n in notes_of(col).items() if g not in want]
        problems += some("Not in the source", [label(n) for n in extra])
        files = {p.name for p in Path(col.media.dir()).iterdir()}
        used = " ".join(f for n in want.values() for f in n.fields.values())
        wanted = [m for m in media if m in used]
        problems += some("Missing media", [m for m in wanted if m not in files])
        if learned := len(col.find_cards("-is:new")):
            problems.append(f"{learned} cards have a schedule: export without it")
        if empty := empty_cards(col):
            problems.append(empty)
        cards = len(col.find_cards(""))
        report.result("New user", problems, f", {len(want)} notes, {cards} cards")


def check_update(
    report: Report, old: Path, new: Path, following: tuple[Path, Notes], want: Notes
) -> None:
    with collection(old) as col:
        learn_all(col)
        before, known = schedule_of(col), notes_of(col)
        print(f"User of {old.name} ({len(known)} notes, {len(before)} cards)")
        import_file(col, new)
        stale = differences(col, want)
        print(f"  Normal import: {'does not update all' if stale else 'updates all'}")
        for text in stale:
            print(f"    {text}")
        # Not a failure: these people can still do the upgrade steps, see below.
        if progress := lost(before, schedule_of(col)):
            report.result("Normal import", progress)
        import_file(col, new, upgrade_steps=True)
        problems = differences(col, want) + lost(before, schedule_of(col))
        report.result("After that, the upgrade steps", problems)

    with collection(old) as col:
        learn_all(col)
        import_file(col, new, upgrade_steps=True)
        problems = differences(col, want) + lost(before, schedule_of(col))
        report.result("Upgrade steps", problems)
        file, changed = following
        import_file(col, file)
        problems = differences(col, changed) + lost(before, schedule_of(col))
        report.result("Then a normal import of the next release", problems)
        gone = [label(n) for g, n in known.items() if g not in want]
        for text in some("Notes without updates, name them in the release notes", gone):
            print(f"    {text}")


def check_apkg(deck_json: Path, new: Path | None, old_files: list[Path]) -> bool:
    deck = json.loads(deck_json.read_text(encoding="utf-8"))
    want, report = source_notes(deck), Report()
    with tempfile.TemporaryDirectory(prefix="al-apkg-") as folder:
        if new is None:
            new = Path(folder, "new.apkg")
            make_apkg(deck_json, old_files[0], new)
        print(f"Test of {new.name}")
        check_new_user(report, new, want, deck["media_files"])
        following = Path(folder, "next.apkg")
        changed = write_next_release(new, following)
        for old in old_files:
            check_update(report, old, new, (following, changed), want)
    return not report.failed
