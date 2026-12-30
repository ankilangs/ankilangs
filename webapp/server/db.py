"""The database of the web app: schema, loading, and writes that can be undone."""

import json
import re
import sqlite3
from contextlib import suppress
from functools import partial
from pathlib import Path
from typing import Any, Callable, Iterable

from al_tools.cards import Note, deck_notes
from al_tools.crowdanki import new_guid
from al_tools.model import (
    EXTRA,
    Check,
    Concept,
    ConceptList,
    Data,
    DeckConcept,
    DeckData,
    Hint,
    Recording,
    SentenceDeck,
    SentenceNote,
    Word,
)

# Decks with their own sentences. An empty field is the same as no row.
SENTENCE_TABLES = """
CREATE TABLE sentence_deck(
    id TEXT PRIMARY KEY, kind TEXT NOT NULL, name TEXT NOT NULL,
    source_locale TEXT NOT NULL, target_locale TEXT NOT NULL);
CREATE TABLE sentence_note(
    id TEXT PRIMARY KEY, deck_id TEXT NOT NULL REFERENCES sentence_deck(id),
    guid TEXT UNIQUE NOT NULL, audio TEXT NOT NULL DEFAULT '',
    audio_for TEXT NOT NULL DEFAULT '', audio_source TEXT NOT NULL DEFAULT '');
CREATE INDEX sentence_note_deck ON sentence_note(deck_id);
CREATE TABLE sentence_field(
    note_id TEXT NOT NULL REFERENCES sentence_note(id), name TEXT NOT NULL,
    value TEXT NOT NULL, PRIMARY KEY(note_id, name));
"""

STATE_TABLE = "CREATE TABLE state(name TEXT PRIMARY KEY, value TEXT NOT NULL);"

# More recordings per note, and the order of learning. `sentence_…` are all decks with own notes.
AUDIO_TABLE = """
CREATE TABLE sentence_audio(
    note_id TEXT NOT NULL REFERENCES sentence_note(id), slot TEXT NOT NULL,
    audio TEXT NOT NULL DEFAULT '', audio_for TEXT NOT NULL DEFAULT '',
    audio_source TEXT NOT NULL DEFAULT '', PRIMARY KEY(note_id, slot));
"""
POSITION_COLUMN = """
ALTER TABLE sentence_note ADD COLUMN position REAL NOT NULL DEFAULT 0;
UPDATE sentence_note SET position = CAST(substr(id, 2) AS INTEGER);
"""

# Messages of visitors. Not in the history, and deleted when an admin is done.
FEEDBACK_TABLE = """
CREATE TABLE feedback(
    id INTEGER PRIMARY KEY AUTOINCREMENT, at TEXT NOT NULL, deck_id TEXT NOT NULL,
    note_id TEXT NOT NULL, text TEXT NOT NULL, contact TEXT NOT NULL);
"""

# The rights of an API key. An empty role: the same as the account, as all keys had before.
KEY_COLUMNS = """
ALTER TABLE credential ADD COLUMN role TEXT NOT NULL DEFAULT '';
ALTER TABLE credential ADD COLUMN locales TEXT NOT NULL DEFAULT '[]';
"""

SCHEMA_VERSION = 9
# From version n to n + 1. A new database gets the whole schema at once.
MIGRATIONS = {
    1: "ALTER TABLE concept ADD COLUMN priority TEXT NOT NULL DEFAULT ''",
    2: SENTENCE_TABLES,
    3: STATE_TABLE,
    4: AUDIO_TABLE + POSITION_COLUMN,
    5: FEEDBACK_TABLE,
    6: "ALTER TABLE account ADD COLUMN github_id INTEGER",
    7: "ALTER TABLE account ADD COLUMN rights_confirmed_at TEXT",
    8: KEY_COLUMNS,
}

# "" means "nothing" in all text columns, so that it can be in a primary key and in a comparison.
SCHEMA = (
    SENTENCE_TABLES
    + STATE_TABLE
    + AUDIO_TABLE
    + POSITION_COLUMN
    + FEEDBACK_TABLE
    + """
CREATE TABLE concept(
    id TEXT PRIMARY KEY, label TEXT UNIQUE NOT NULL,
    clarification TEXT NOT NULL DEFAULT '', picture TEXT NOT NULL DEFAULT '',
    picture_source TEXT NOT NULL DEFAULT '', priority TEXT NOT NULL DEFAULT '');
CREATE TABLE word(
    id TEXT PRIMARY KEY, locale TEXT NOT NULL, text TEXT NOT NULL,
    ipa TEXT NOT NULL DEFAULT '', ipa_for TEXT NOT NULL DEFAULT '',
    audio TEXT NOT NULL DEFAULT '', audio_for TEXT NOT NULL DEFAULT '',
    audio_source TEXT NOT NULL DEFAULT '', tts_text TEXT NOT NULL DEFAULT '',
    tts_is_ssml INTEGER NOT NULL DEFAULT 0);
CREATE INDEX word_text ON word(locale, text);
CREATE TABLE concept_word(
    concept_id TEXT NOT NULL REFERENCES concept(id),
    word_id TEXT NOT NULL REFERENCES word(id),
    role TEXT NOT NULL CHECK(role IN ('main', 'extra', 'rare')),
    PRIMARY KEY(concept_id, word_id));
CREATE INDEX concept_word_word ON concept_word(word_id);
CREATE TABLE concept_locale(
    concept_id TEXT NOT NULL REFERENCES concept(id), locale TEXT NOT NULL,
    explanation TEXT NOT NULL DEFAULT '', no_own_word INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY(concept_id, locale));
CREATE TABLE list(id TEXT PRIMARY KEY, name TEXT NOT NULL);
CREATE TABLE list_concept(
    list_id TEXT NOT NULL REFERENCES list(id),
    concept_id TEXT NOT NULL REFERENCES concept(id),
    PRIMARY KEY(list_id, concept_id));
CREATE TABLE deck(
    id TEXT PRIMARY KEY, list_id TEXT NOT NULL REFERENCES list(id),
    source_locale TEXT NOT NULL, target_locale TEXT NOT NULL,
    builds_on TEXT NOT NULL DEFAULT '');
CREATE TABLE deck_concept(
    deck_id TEXT NOT NULL REFERENCES deck(id),
    concept_id TEXT NOT NULL REFERENCES concept(id),
    excluded_reason TEXT NOT NULL DEFAULT '', keep_separate INTEGER NOT NULL DEFAULT 0,
    notes TEXT NOT NULL DEFAULT '', PRIMARY KEY(deck_id, concept_id));
-- No foreign keys: a GUID stays forever, also if the concept or the word is gone.
CREATE TABLE note(
    guid TEXT PRIMARY KEY, deck_id TEXT NOT NULL, concept_id TEXT NOT NULL,
    word_id TEXT NOT NULL DEFAULT '', UNIQUE(deck_id, concept_id, word_id));
CREATE TABLE hint(
    deck_id TEXT NOT NULL REFERENCES deck(id),
    concept_id TEXT NOT NULL REFERENCES concept(id),
    word_id TEXT NOT NULL DEFAULT '', card TEXT NOT NULL,
    addition TEXT NOT NULL DEFAULT '', replacement TEXT NOT NULL DEFAULT '',
    PRIMARY KEY(deck_id, concept_id, word_id, card));

CREATE TABLE account(
    id TEXT PRIMARY KEY, name TEXT NOT NULL, credit_name TEXT NOT NULL DEFAULT '',
    email TEXT UNIQUE, password_hash TEXT, github TEXT UNIQUE,
    role TEXT NOT NULL CHECK(role IN ('reviewer', 'admin')),
    locales TEXT NOT NULL DEFAULT '[]', known_locales TEXT NOT NULL DEFAULT '[]',
    can_read_ipa INTEGER NOT NULL DEFAULT 0, license_accepted_at TEXT,
    settings TEXT NOT NULL DEFAULT '{}', created_at TEXT NOT NULL,
    last_visit TEXT, deleted_at TEXT, github_id INTEGER, rights_confirmed_at TEXT);
CREATE TABLE credential(
    token_hash TEXT PRIMARY KEY, account_id TEXT NOT NULL REFERENCES account(id),
    kind TEXT NOT NULL CHECK(kind IN ('link', 'email_link', 'session', 'api_key')),
    label TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL, expires_at TEXT);
CREATE TABLE checked(
    account_id TEXT NOT NULL REFERENCES account(id), aspect TEXT NOT NULL,
    concept_id TEXT NOT NULL DEFAULT '', word_id TEXT NOT NULL DEFAULT '',
    deck_id TEXT NOT NULL DEFAULT '', value TEXT NOT NULL, at TEXT NOT NULL,
    PRIMARY KEY(account_id, aspect, concept_id, word_id, deck_id));
CREATE TABLE issue(
    id TEXT PRIMARY KEY, account_id TEXT NOT NULL REFERENCES account(id),
    kind TEXT NOT NULL, concept_id TEXT NOT NULL DEFAULT '',
    word_id TEXT NOT NULL DEFAULT '', deck_id TEXT NOT NULL DEFAULT '',
    text TEXT NOT NULL DEFAULT '', state TEXT NOT NULL DEFAULT 'open',
    at TEXT NOT NULL);
CREATE TABLE change(
    id TEXT PRIMARY KEY, number INTEGER NOT NULL UNIQUE,
    account_id TEXT NOT NULL REFERENCES account(id), by_agent INTEGER NOT NULL,
    at TEXT NOT NULL, title TEXT NOT NULL, ops TEXT NOT NULL, inverse TEXT NOT NULL,
    result TEXT NOT NULL, undone_by TEXT NOT NULL DEFAULT '');
CREATE TABLE change_about(
    change_id TEXT NOT NULL REFERENCES change(id), about TEXT NOT NULL,
    PRIMARY KEY(change_id, about));
CREATE INDEX change_about_about ON change_about(about);
CREATE TABLE media(name TEXT PRIMARY KEY, sha256 TEXT NOT NULL);
"""
    + KEY_COLUMNS
)

KEYS = {
    "concept": ("id",),
    "word": ("id",),
    "concept_word": ("concept_id", "word_id"),
    "concept_locale": ("concept_id", "locale"),
    "list": ("id",),
    "list_concept": ("list_id", "concept_id"),
    "deck": ("id",),
    "deck_concept": ("deck_id", "concept_id"),
    "note": ("guid",),
    "hint": ("deck_id", "concept_id", "word_id", "card"),
    "sentence_deck": ("id",),
    "sentence_note": ("id",),
    "sentence_field": ("note_id", "name"),
    "sentence_audio": ("note_id", "slot"),
    "checked": ("account_id", "aspect", "concept_id", "word_id", "deck_id"),
    "issue": ("id",),
}
# If these changed later, an undo leaves them alone. They are no content.
STATUS_TABLES = {"checked", "issue"}

Row = dict[str, Any]
Insert = Callable[[str, list[tuple[Any, ...]]], None]


def keep_private(path: Path) -> None:
    """It has e-mail addresses and hashes of passwords: not for other users of the computer."""
    with suppress(OSError):  # the file of somebody else
        path.chmod(0o600)


def connect(path: Path) -> sqlite3.Connection:
    """Open the database. Makes the tables if the file is new."""
    path.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(path, check_same_thread=False, isolation_level=None)
    conn.row_factory = sqlite3.Row
    keep_private(path)  # before the other files of SQLite, which get the same rights
    conn.execute("PRAGMA journal_mode = WAL")
    conn.execute("PRAGMA foreign_keys = ON")
    conn.execute("PRAGMA secure_delete = ON")  # the privacy notice says "deleted"
    version = conn.execute("PRAGMA user_version").fetchone()[0]
    if version == 0:
        conn.executescript(
            f"BEGIN; {SCHEMA} PRAGMA user_version = {SCHEMA_VERSION}; COMMIT;"
        )
    elif version > SCHEMA_VERSION:
        raise RuntimeError(f"{path} is from a newer version of the app")
    else:
        for old in range(version, SCHEMA_VERSION):
            conn.executescript(
                f"BEGIN; {MIGRATIONS[old]}; PRAGMA user_version = {old + 1}; COMMIT;"
            )
    return conn


class Conflict(Exception):
    """Somebody else changed a value in the meantime."""

    def __init__(self, fields: list[Row]) -> None:
        super().__init__("changed in the meantime")
        self.fields = fields


class Transaction:
    """Writes rows and records how to undo it."""

    def __init__(self, conn: sqlite3.Connection) -> None:
        self.conn = conn
        self.patches: list[Row] = []

    def rows(self, sql: str, *args: Any) -> list[Row]:
        return [dict(r) for r in self.conn.execute(sql, args)]

    def get(self, table: str, **key: Any) -> Row | None:
        where = " AND ".join(f"{k} = ?" for k in key)
        found = self.rows(f'SELECT * FROM "{table}" WHERE {where}', *key.values())
        return found[0] if found else None

    def set(self, table: str, key: Row, **values: Any) -> None:
        """Insert or change a row."""
        current = self.get(table, **key)
        if current is None:
            self._insert(table, {**key, **values})
            after = self.get(table, **key)
            assert after is not None
            self._record(table, key, None, after)
            return
        changed = {k: v for k, v in values.items() if current[k] != v}
        if not changed:
            return
        names = ", ".join(f"{k} = ?" for k in changed)
        where = " AND ".join(f"{k} = ?" for k in key)
        self.conn.execute(
            f'UPDATE "{table}" SET {names} WHERE {where}',
            (*changed.values(), *key.values()),
        )
        self._record(table, key, {k: current[k] for k in changed}, changed)

    def delete(self, table: str, **key: Any) -> None:
        """Delete the rows with this key, or with this part of a key."""
        where = " AND ".join(f"{k} = ?" for k in key)
        for row in self.rows(f'SELECT * FROM "{table}" WHERE {where}', *key.values()):
            full_key = {k: row[k] for k in KEYS[table]}
            full = " AND ".join(f"{k} = ?" for k in full_key)
            self.conn.execute(
                f'DELETE FROM "{table}" WHERE {full}', tuple(full_key.values())
            )
            self._record(table, full_key, row, None)

    def _insert(self, table: str, row: Row) -> None:
        names, marks = ", ".join(row), ", ".join("?" * len(row))
        self.conn.execute(
            f'INSERT INTO "{table}" ({names}) VALUES ({marks})', tuple(row.values())
        )

    def _record(self, table: str, key: Row, before: Row | None, after: Row | None):
        self.patches.append(
            {"table": table, "key": key, "before": before, "after": after}
        )

    def revert(self, patches: list[Row], *, skip_changed: bool = False) -> list[Row]:
        """Undo patches. Fields that somebody changed later are a conflict.

        With `skip_changed`, these fields stay as they are. Returns them.
        """
        conflicts: list[Row] = []
        for patch in reversed(patches):
            table, key = patch["table"], patch["key"]
            before, after = patch["before"], patch["after"]
            current = self.get(table, **key)
            if after is None:  # was deleted
                if current is None:
                    self.set(table, key, **before)
                elif current != before:
                    conflicts.append({"table": table, "key": key, "field": ""})
                continue
            if current is None:
                if table not in STATUS_TABLES and before is not None:
                    conflicts.append({"table": table, "key": key, "field": ""})
                continue
            later = [k for k, v in after.items() if current[k] != v]
            if later and table in STATUS_TABLES:
                continue
            conflicts += [
                {"table": table, "key": key, "field": k, "current": current[k]}
                for k in later
            ]
            if before is None:
                if not later:
                    self.delete(table, **key)
                continue
            self.set(table, key, **{k: v for k, v in before.items() if k not in later})
        if conflicts and not skip_changed:
            raise Conflict(conflicts)
        return conflicts


# ---------------------------------------------------------------- Values that a person checks


def _pair(*values: str) -> str:
    """The same as `JSON.stringify` in the browser."""
    return json.dumps(values, ensure_ascii=False, separators=(",", ":"))


def word_value(text: str) -> str:
    return text


def audio_value(text: str, audio: str) -> str:
    """The name is enough: the content of an audio file never changes."""
    return _pair(text, audio)


def ipa_value(text: str, ipa: str) -> str:
    return _pair(text, ipa)


# ---------------------------------------------------------------- Database ↔ Data


def load(conn: sqlite3.Connection) -> Data:
    data = Data()

    def rows(sql: str) -> Iterable[sqlite3.Row]:
        return conn.execute(sql)

    for r in rows("SELECT * FROM concept ORDER BY id"):
        data.concepts[r["id"]] = Concept(*r)
        data.links[r["id"]] = {}
    for r in rows("SELECT * FROM word ORDER BY id"):
        word = data.words[r["id"]] = Word(*r)
        word.tts_is_ssml = bool(word.tts_is_ssml)
    for concept, word_id, role in rows("SELECT * FROM concept_word ORDER BY word_id"):
        data.links[concept][word_id] = role
    for concept, locale, explanation, none in rows("SELECT * FROM concept_locale"):
        if explanation:
            data.concepts[concept].explanations[locale] = explanation
        if none:
            data.concepts[concept].no_own_word.add(locale)
    for id_, name in rows("SELECT * FROM list ORDER BY id"):
        data.lists[id_] = ConceptList(id_, name)
    for id_, concept in rows("SELECT * FROM list_concept ORDER BY concept_id"):
        data.lists[id_].concepts.append(concept)
    for r in rows("SELECT * FROM deck ORDER BY id"):
        data.decks[r["id"]] = DeckData(*r)
    for deck, concept, reason, separate, notes in rows("SELECT * FROM deck_concept"):
        special = DeckConcept(reason, bool(separate), notes)
        if special:
            data.decks[deck].concepts[concept] = special
    for guid, deck, concept, word_id in rows("SELECT * FROM note"):
        if deck in data.decks:
            data.decks[deck].guids[concept, word_id] = guid
    for deck, concept, word_id, card, *texts in rows("SELECT * FROM hint"):
        if any(texts):
            data.decks[deck].hints[concept, word_id, card] = Hint(*texts)
    for r in rows("SELECT * FROM sentence_deck ORDER BY id"):
        data.sentence_decks[r["id"]] = SentenceDeck(*r)
    sentence_notes = {}
    for id_, deck, guid, *audio in rows(
        "SELECT id, deck_id, guid, audio, audio_for, audio_source FROM sentence_note "
        "ORDER BY position, id"
    ):
        note = sentence_notes[id_] = SentenceNote(id_, guid, {}, *audio)
        data.sentence_decks[deck].notes[id_] = note
    for id_, name, value in rows("SELECT * FROM sentence_field"):
        if value:
            sentence_notes[id_].fields[name] = value
    for id_, slot, *audio in rows("SELECT * FROM sentence_audio"):
        if audio[0]:
            sentence_notes[id_].more_audio[slot] = Recording(*audio)
    data.media = {name: hash_ for name, hash_ in rows("SELECT * FROM media")}
    data.freeze()
    return data


def _word_now(data: Data, aspect: str, concept: str, word_id: str) -> str | None:
    """The value that a check of this word needs to be valid now"""
    word = data.words.get(word_id)
    if word is None:
        return None
    if aspect == "word" and word_id in data.links.get(concept, {}):
        return word_value(word.text)
    if aspect == "audio" and word.audio and not word.audio_outdated:
        return audio_value(word.text, word.audio)
    if aspect == "ipa" and word.valid_ipa:
        return ipa_value(word.text, word.ipa)
    return None


def word_checks(conn: sqlite3.Connection, data: Data) -> dict[str, list[Row]]:
    """All checks of each word, with `valid`. The others were right before a later change."""
    out: dict[str, list[Row]] = {}
    for row in conn.execute("SELECT * FROM checked WHERE aspect <> 'card'"):
        now = _word_now(data, row["aspect"], row["concept_id"], row["word_id"])
        valid = now is not None and now == row["value"]
        out.setdefault(row["word_id"], []).append({**dict(row), "valid": valid})
    return out


def load_checked(
    conn: sqlite3.Connection,
    data: Data,
    notes_of: Callable[[str], list[Note]],
    own_contents: Callable[[str], dict[str, str]],
) -> set[Check]:
    """Only what is still valid: the checked value is equal to the current one."""
    out: set[Check] = set()
    contents: dict[str, dict[tuple[str, str], str]] = {}
    for aspect, concept, word_id, deck, value in conn.execute(
        "SELECT aspect, concept_id, word_id, deck_id, value FROM checked"
    ):
        current = None
        if aspect == "card" and deck in data.sentence_decks:
            current = own_contents(deck).get(concept)
        elif aspect == "card" and deck in data.decks:
            if deck not in contents:
                contents[deck] = {n.key: n.content for n in notes_of(deck)}
            current = contents[deck].get((concept, word_id))
        elif aspect != "card":
            current = _word_now(data, aspect, concept, word_id)
        if current is not None and current == value:
            out.add(Check(aspect, concept, word_id, deck))
    return out


def _insert(conn: sqlite3.Connection, table: str, rows: list[tuple[Any, ...]]) -> None:
    if rows:
        marks = ", ".join("?" * len(rows[0]))
        conn.executemany(f'INSERT INTO "{table}" VALUES ({marks})', rows)


def _insert_own_notes(insert: Insert, s: SentenceDeck) -> None:
    insert("sentence_deck", [(s.id, s.kind, s.name, s.source_locale, s.target_locale)])
    notes = s.notes.values()
    insert(
        "sentence_note",
        [
            (n.id, s.id, n.guid, n.audio, n.audio_for, n.audio_source, position)
            for position, n in enumerate(notes, 1)
        ],
    )
    insert(
        "sentence_field",
        [(n.id, name, v) for n in notes for name, v in n.fields.items()],
    )
    insert(
        "sentence_audio",
        [
            (n.id, slot, *vars(r).values())
            for n in notes
            for slot, r in n.more_audio.items()
        ],
    )


def add_missing_decks(conn: sqlite3.Connection, data: Data) -> dict[str, str]:
    """Decks that the database does not have. Returns the audio files of their own notes."""
    _add_word_decks(conn, data)
    known = {r[0] for r in conn.execute("SELECT id FROM sentence_deck")}
    used = {r[0] for r in conn.execute("SELECT id FROM sentence_note")}
    used |= {r[0] for r in conn.execute("SELECT about FROM change_about")}
    files = {r[0] for r in conn.execute("SELECT name FROM media")}
    number = max([int(i[1:]) for i in used if re.fullmatch(r"s\d+", i)], default=0)
    media: dict[str, str] = {}
    for id_, deck in data.sentence_decks.items():
        if id_ in known:
            continue
        for note in deck.notes.values():
            if note.id in used:  # by another note of the app
                number += 1
                while f"s{number:04}" in _ids_of(data):
                    number += 1
                note.id = f"s{number:04}"
            for r in (note.recording(), *note.more_audio.values()):
                if r.audio:
                    media[r.audio] = data.media[r.audio]
        deck.notes = {n.id: n for n in deck.notes.values()}
        _insert_own_notes(partial(_insert, conn), deck)
    _insert(conn, "media", [m for m in media.items() if m[0] not in files])
    return media


def _add_word_decks(conn: sqlite3.Connection, data: Data) -> None:
    """With the GUIDs of Git: with others, learners would lose their progress."""

    def ids(sql: str) -> set[str]:
        return {r[0] for r in conn.execute(sql)}

    known, lists = ids("SELECT id FROM deck"), ids("SELECT id FROM list")
    concepts = ids("SELECT id FROM concept")
    words = ids("SELECT id FROM word") | {""}
    for id_, deck in data.decks.items():
        if id_ in known or deck.list not in lists:
            continue
        # A concept or a word can be gone in the app.
        deck.concepts = {k: v for k, v in deck.concepts.items() if k in concepts}
        deck.hints = {
            k: v for k, v in deck.hints.items() if k[0] in concepts and k[1] in words
        }
        # GUIDs are never deleted, so they can be there from a deck with this ID before.
        there = ids("SELECT guid FROM note")
        keys = set(
            conn.execute(
                "SELECT concept_id, word_id FROM note WHERE deck_id = ?", (id_,)
            )
        )
        deck.guids = {
            k: g for k, g in deck.guids.items() if g not in there and k not in keys
        }
        _insert_deck(partial(_insert, conn), deck)
    ensure_guids(conn)


def _insert_deck(insert: Insert, d: DeckData) -> None:
    insert("deck", [(d.id, d.list, d.source_locale, d.target_locale, d.builds_on)])
    insert(
        "deck_concept",
        [
            (d.id, id_, x.excluded_reason, x.keep_separate, x.notes)
            for id_, x in d.concepts.items()
        ],
    )
    insert("note", [(g, d.id, *key) for key, g in d.guids.items()])
    insert(
        "hint",
        [(d.id, *key, h.addition, h.replacement) for key, h in d.hints.items()],
    )


def _ids_of(data: Data) -> set[str]:
    return {id_ for deck in data.sentence_decks.values() for id_ in deck.notes}


def save_new(
    conn: sqlite3.Connection,
    data: Data,
    at: str,
    own_contents: Callable[[str], dict[str, str]],
) -> None:
    """Fill an empty database, from the CSV files or from the copy in Git."""
    if conn.execute("SELECT count(*) FROM concept").fetchone()[0]:
        raise ValueError("The database is not empty")

    insert = partial(_insert, conn)
    conn.execute("BEGIN")
    try:
        c = data.concepts.values()
        insert(
            "concept",
            [
                (
                    x.id,
                    x.label,
                    x.clarification,
                    x.picture,
                    x.picture_source,
                    x.priority,
                )
                for x in c
            ],
        )
        insert("word", [tuple(vars(w).values()) for w in data.words.values()])
        insert(
            "concept_word",
            [
                (x, w, role)
                for x, words in data.links.items()
                for w, role in words.items()
            ],
        )
        insert(
            "concept_locale",
            [
                (x.id, loc, x.explanations.get(loc, ""), loc in x.no_own_word)
                for x in c
                for loc in sorted({*x.explanations, *x.no_own_word})
            ],
        )
        insert("list", [(x.id, x.name) for x in data.lists.values()])
        insert(
            "list_concept",
            [(x.id, id_) for x in data.lists.values() for id_ in x.concepts],
        )
        for d in data.decks.values():
            _insert_deck(insert, d)
        for s in data.sentence_decks.values():
            _insert_own_notes(insert, s)
        insert("media", list(data.media.items()))
        if data.checked:
            _save_checked(conn, data, at, own_contents)
        ensure_guids(conn)
        conn.execute("COMMIT")
    except BaseException:
        conn.execute("ROLLBACK")
        raise


def _save_checked(
    conn: sqlite3.Connection,
    data: Data,
    at: str,
    own_contents: Callable[[str], dict[str, str]],
) -> None:
    """The copy in Git does not say who checked something."""
    conn.execute(
        "INSERT INTO account(id, name, role, created_at, deleted_at) "
        "VALUES ('restored', 'Before the restore', 'reviewer', ?, ?)",
        (at, at),
    )
    contents = {
        deck: {n.key: n.content for n in deck_notes(data, deck)}
        for deck in {c.deck for c in data.checked if c.deck in data.decks}
    }
    for c in data.checked:
        word = data.words.get(c.word)
        if c.deck in data.sentence_decks:
            value = own_contents(c.deck).get(c.concept, "")
        elif c.aspect == "card":
            value = contents[c.deck].get((c.concept, c.word), "")
        else:
            assert word is not None
            value = {
                "word": word_value(word.text),
                "audio": audio_value(word.text, word.audio),
                "ipa": ipa_value(word.text, word.ipa),
            }[c.aspect]
        conn.execute(
            "INSERT INTO checked VALUES ('restored', ?, ?, ?, ?, ?, ?)",
            (c.aspect, c.concept, c.word, c.deck, value, at),
        )


def ensure_guids(conn: sqlite3.Connection) -> None:
    """Each possible note needs a GUID, which is never changed or deleted."""
    missing = conn.execute(
        f"""
        SELECT d.id, lc.concept_id, '' FROM deck d
        JOIN list_concept lc ON lc.list_id = d.list_id
        LEFT JOIN note n ON n.deck_id = d.id AND n.concept_id = lc.concept_id
            AND n.word_id = ''
        WHERE n.guid IS NULL
        UNION ALL
        SELECT d.id, lc.concept_id, w.id FROM deck d
        JOIN list_concept lc ON lc.list_id = d.list_id
        JOIN concept_word cw ON cw.concept_id = lc.concept_id AND cw.role = '{EXTRA}'
        JOIN word w ON w.id = cw.word_id AND w.locale = d.target_locale
        LEFT JOIN note n ON n.deck_id = d.id AND n.concept_id = lc.concept_id
            AND n.word_id = w.id
        WHERE n.guid IS NULL
        """
    ).fetchall()
    conn.executemany(
        "INSERT INTO note VALUES (?, ?, ?, ?)", [(new_guid(), *r) for r in missing]
    )
