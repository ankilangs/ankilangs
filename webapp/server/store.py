"""Applies sets of changes to the database, and undoes them. One writer at a time."""

import json
import sqlite3
import threading
from collections.abc import Callable
from contextlib import contextmanager
from dataclasses import dataclass, replace
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Iterator

from al_tools.cards import Note, Problem, deck_notes, find_problems
from al_tools import note_decks, sentences
from al_tools.model import Data
from webapp.server import db
from webapp.server.audio import MediaStore
from webapp.server.db import Conflict, Row, Transaction
from webapp.server.ops import Context, Op, OpError, check_rights


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


def stamp(at: datetime) -> str:
    return at.strftime("%Y-%m-%dT%H:%M:%SZ")


class ChangeError(Exception):
    """Nothing was changed. `errors` has all reasons."""

    def __init__(self, errors: list[Row], status: int = 422) -> None:
        super().__init__(json.dumps(errors))
        self.errors, self.status = errors, status


@dataclass
class OwnDeck:
    """A deck with its own notes, as Anki shows it."""

    model: note_decks.Model
    notes: dict[str, note_decks.Rendered]


class _DryRun(Exception):
    pass


class Store:
    def __init__(
        self,
        path: Path,
        media: MediaStore,
        clock: Callable[[], datetime] = utc_now,
        source_dir: Path = Path("src"),
    ) -> None:
        self.path = path
        self.conn = db.connect(path)
        self.media = media
        self.clock = clock
        self.source_dir = source_dir
        self._own_decks: dict[str, OwnDeck] = {}  # like `_notes`
        self.lock = threading.RLock()
        self._data: Data | None = None
        self._notes: dict[str, list[Note]] = {}  # they do not depend on `checked`
        self._checked_is_old = True

    @property
    def now(self) -> str:
        return stamp(self.clock())

    def later(self, **time: float) -> str:
        return stamp(self.clock() + timedelta(**time))

    # ------------------------------------------------------------ Reading

    @property
    def data(self) -> Data:
        with self.lock:
            if self._data is None:
                self._data, self._notes = db.load(self.conn), {}
                self._own_decks = {}
                self._checked_is_old = True
            if self._checked_is_old:
                self._checked_is_old = False
                self._data = replace(
                    self._data,
                    checked=db.load_checked(
                        self.conn, self._data, self._notes_of, self._own_contents
                    ),
                )
            return self._data

    def notes(self, deck_id: str) -> list[Note]:
        with self.lock:
            _ = self.data
            return self._notes_of(deck_id)

    def _notes_of(self, deck_id: str) -> list[Note]:
        assert self._data is not None
        if deck_id not in self._notes:
            self._notes[deck_id] = deck_notes(self._data, deck_id)
        return self._notes[deck_id]

    def own_deck(self, deck_id: str) -> OwnDeck:
        with self.lock:
            _ = self.data
            return self._own_deck(deck_id)

    def _own_deck(self, deck_id: str) -> OwnDeck:
        assert self._data is not None
        if deck_id not in self._own_decks:
            deck = self._data.sentence_decks[deck_id]
            model = note_decks.note_model(self.source_dir, deck)
            notes = note_decks.render(self._data, deck, model)
            self._own_decks[deck_id] = OwnDeck(model, notes)
        return self._own_decks[deck_id]

    def _own_contents(self, deck_id: str) -> dict[str, str]:
        """Without the notes that have an error: nobody can check them."""
        notes = self._own_deck(deck_id).notes
        return {id_: n.content for id_, n in notes.items() if not n.error}

    def problems(self, deck_id: str) -> list[Problem]:
        with self.lock:
            open_: dict[tuple[str, str], int] = {}
            for row in self.rows(
                "SELECT concept_id, word_id FROM issue WHERE state = 'open'"
            ):
                key = (row["concept_id"], row["word_id"])
                open_[key] = open_.get(key, 0) + 1

            def comments(concept: str, word: str) -> int:
                about_word = sum(n for (_, w), n in open_.items() if w == word)
                return about_word + open_.get((concept, ""), 0)

            if deck_id in self.data.sentence_decks:
                notes = self.own_deck(deck_id).notes
                errors = {id_: n.error for id_, n in notes.items() if n.error}
                return sentences.find_problems(
                    self.data, deck_id, lambda note: open_.get((note, ""), 0), errors
                )
            return find_problems(self.data, deck_id, self.notes(deck_id), comments)

    def rows(self, sql: str, *args: Any) -> list[Row]:
        with self.lock:
            named = len(args) == 1 and isinstance(args[0], dict)
            found = self.conn.execute(sql, args[0] if named else args)
            return [dict(r) for r in found]

    def row(self, sql: str, *args: Any) -> Row | None:
        return next(iter(self.rows(sql, *args)), None)

    @contextmanager
    def writing(self) -> Iterator[sqlite3.Connection]:
        """For data that is not part of the history: accounts and credentials."""
        with self.lock:
            self.conn.execute("BEGIN IMMEDIATE")
            try:
                yield self.conn
            except BaseException:
                self.conn.execute("ROLLBACK")
                raise
            self.conn.execute("COMMIT")

    def forget(self) -> None:
        """Load the data again: somebody wrote to the database without `apply`."""
        with self.lock:
            self._data = None

    def fill(self, data: Data) -> None:
        with self.lock:
            # To know the content of the notes that somebody checked.
            self._data, self._own_decks = data, {}
            try:
                db.save_new(self.conn, data, self.now, self._own_contents)
            finally:
                self._data = None

    def add_missing_decks(self, data: Data) -> dict[str, str]:
        with self.writing() as conn:
            media = db.add_missing_decks(conn, data, self.now)
        self.forget()
        return media

    # ------------------------------------------------------------ Changes

    def apply(
        self,
        account: Row,
        change_id: str,
        title: str,
        ops: list[Op],
        *,
        dry_run: bool = False,
        by_agent: bool = False,
    ) -> Row:
        """All operations or none. The same ID again gives the same answer."""
        with self.lock:
            if known := self._known(account, change_id):
                return known
            data = self.data

            def run(tx: Transaction) -> Row:
                context = Context(
                    tx,
                    data,
                    self._notes_of,
                    self._own_contents,
                    account,
                    by_agent,
                    self.now,
                    self.media,
                    dry_run,
                )
                results, errors = [], []
                for i, op in enumerate(ops):
                    try:
                        check_rights(op, context)
                        results.append(op.apply(context))
                    except OpError as e:
                        errors.append({"op": i, **e.body})
                if errors:
                    raise ChangeError(errors, _status(errors))
                return {"id": change_id, "results": results}

            dumped = [op.model_dump() for op in ops]
            return self._write(
                run, account, change_id, title, dumped, dry_run, by_agent
            )

    def _known(self, account: Row, change_id: str) -> Row | None:
        """The answer to a change that this person sent before."""
        known = self.row("SELECT * FROM change WHERE id = ?", change_id)
        if known and known["account_id"] != account["id"]:
            raise ChangeError(
                [{"op": None, "code": "exists", "message": "ID is used"}], 409
            )
        return json.loads(known["result"]) if known else None

    def _write(
        self,
        run: Callable[[Transaction], Row],
        account: Row,
        change_id: str,
        title: str,
        ops: list[Row],
        dry_run: bool,
        by_agent: bool,
    ) -> Row:
        tx = Transaction(self.conn)
        try:
            with self.writing() as conn:
                conn.execute("PRAGMA defer_foreign_keys = ON")
                result = {**run(tx), "dry_run": dry_run}
                db.ensure_guids(conn)
                self._check_main_words(tx)
                self._check_references()
                if dry_run:
                    raise _DryRun
                self._save_change(tx, account, change_id, title, ops, result, by_agent)
        except _DryRun:
            return result
        except sqlite3.IntegrityError as e:
            raise ChangeError(
                [{"op": None, "code": "in_use", "message": str(e)}], 409
            ) from e
        finally:
            self._forget(tx)
        return result

    def _forget(self, tx: Transaction) -> None:
        """A review must stay fast, so load only what can be different."""
        if all(p["table"] in db.STATUS_TABLES for p in tx.patches):
            self._checked_is_old = True
        else:
            self._data = None

    def _check_references(self) -> None:
        if broken := self.rows("PRAGMA foreign_key_check"):
            tables = ", ".join(sorted({r["table"] for r in broken}))
            message = f"something else uses it now ({tables})"
            raise ChangeError([{"op": None, "code": "in_use", "message": message}], 409)

    def _check_main_words(self, tx: Transaction) -> None:
        wrong = tx.rows(
            "SELECT cw.concept_id, w.locale FROM concept_word cw "
            "JOIN word w ON w.id = cw.word_id GROUP BY cw.concept_id, w.locale "
            "HAVING sum(cw.role = 'main') <> 1"
        )
        if wrong:
            where = ", ".join(f"{r['concept_id']} {r['locale']}" for r in wrong)
            message = f"a concept needs exactly one main word: {where}"
            raise ChangeError(
                [{"op": None, "code": "main_word", "message": message}], 409
            )

    def _save_change(
        self,
        tx: Transaction,
        account: Row,
        change_id: str,
        title: str,
        ops: list[Row],
        result: Row,
        by_agent: bool,
    ) -> None:
        patches, about = tx.patches, set()
        for patch in patches:
            for name, value in {**(patch["after"] or {}), **patch["key"]}.items():
                if name in ("concept_id", "word_id", "deck_id", "note_id") and value:
                    about.add(value)
            if patch["table"] in (
                "concept",
                "word",
                "deck",
                "sentence_deck",
                "sentence_note",
            ):
                about.add(patch["key"]["id"])
        number = tx.rows("SELECT coalesce(max(number), 0) + 1 AS n FROM change")
        self.conn.execute(
            "INSERT INTO change VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, '')",
            (
                change_id,
                number[0]["n"],
                account["id"],
                int(by_agent),
                self.now,
                title,
                json.dumps(ops, ensure_ascii=False),
                json.dumps(patches, ensure_ascii=False),
                json.dumps(result, ensure_ascii=False),
            ),
        )
        self.conn.executemany(
            "INSERT INTO change_about VALUES (?, ?)", [(change_id, a) for a in about]
        )

    def undo(self, account: Row, change_id: str, undo_id: str) -> Row:
        """Raises `ChangeError` with the fields that somebody changed later."""
        with self.lock:
            if known := self._known(account, undo_id):
                return known
            change = self.row("SELECT * FROM change WHERE id = ?", change_id)
            if change is None:
                raise ChangeError([_error("not_found", "change not found")], 404)
            if account["role"] != "admin" and change["account_id"] != account["id"]:
                raise ChangeError([_error("forbidden", "not your change")], 403)
            if change["undone_by"]:
                raise ChangeError([_error("undone", "this is undone already")], 409)

            def run(tx: Transaction) -> Row:
                try:
                    tx.revert(json.loads(change["inverse"]))
                except Conflict as e:
                    errors = [
                        {**_error("conflict", "changed later"), **f} for f in e.fields
                    ]
                    raise ChangeError(errors, 409) from e
                self.conn.execute(
                    "UPDATE change SET undone_by = ? WHERE id = ?", (undo_id, change_id)
                )
                # An undo of an undo: the first change counts again.
                self.conn.execute(
                    "UPDATE change SET undone_by = '' WHERE undone_by = ?", (change_id,)
                )
                return {"id": undo_id, "undone": [change_id], "skipped": []}

            title = f"Undo: {change['title']}"
            ops = [{"op": "undo", "change": change_id}]
            return self._write(run, account, undo_id, title, ops, False, False)

    def undo_account(self, admin: Row, account_id: str, undo_id: str) -> Row:
        """Undo all changes of a person. What others changed later stays, and is listed."""
        with self.lock:
            if known := self._known(admin, undo_id):
                return known
            changes = self.rows(
                "SELECT * FROM change WHERE account_id = ? AND undone_by = '' "
                "ORDER BY number DESC",
                account_id,
            )

            def run(tx: Transaction) -> Row:
                skipped: list[Row] = []
                for change in changes:
                    fields = tx.revert(json.loads(change["inverse"]), skip_changed=True)
                    skipped += [{"title": change["title"], **f} for f in fields]
                    self.conn.execute(
                        "UPDATE change SET undone_by = ? WHERE id = ?",
                        (undo_id, change["id"]),
                    )
                ids = [c["id"] for c in changes]
                return {"id": undo_id, "undone": ids, "skipped": skipped}

            person = self.row("SELECT name FROM account WHERE id = ?", account_id)
            title = f"Undo all changes of {person['name'] if person else account_id}"
            ops = [{"op": "undo_account", "account": account_id}]
            return self._write(run, admin, undo_id, title, ops, False, False)

    def backup(self, folder: Path, keep: int = 14) -> Path:
        """One copy per day."""
        folder.mkdir(parents=True, exist_ok=True)
        target = folder / f"ankilangs-{self.now[:10]}.sqlite"
        part = target.with_suffix(".part")
        part.unlink(missing_ok=True)
        part.touch()
        db.keep_private(part)
        source = sqlite3.connect(self.path)
        copy = sqlite3.connect(part)
        try:
            source.backup(copy)
        finally:
            source.close()
            copy.close()
        part.replace(target)
        for old in sorted(folder.glob("ankilangs-*.sqlite"))[:-keep]:
            old.unlink()
        return target


def _error(code: str, message: str) -> Row:
    return {"op": None, "field": "", "code": code, "message": message}


def _status(errors: list[Row]) -> int:
    codes = {e["code"] for e in errors}
    if "forbidden" in codes:
        return 403
    return 409 if "conflict" in codes else 422
