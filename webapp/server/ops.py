"""The operations of a set of changes: what each one does, and who may use it.

An operation has the old value of what it changes. If the current value is different, somebody else
was faster: the operation fails with the current value.
"""

import re
import secrets
import unicodedata
from collections.abc import Callable, Iterator
from contextlib import contextmanager
from dataclasses import dataclass
from typing import Annotated, Any, ClassVar, Literal, Union

from pydantic import BaseModel, ConfigDict, Field, StringConstraints

from al_tools import alphabet, deck_creator, sentences
from al_tools.cards import Note
from al_tools.crowdanki import new_guid
from al_tools.model import EXTRA, MAIN, PRIORITIES, Data, SentenceNote
from webapp.server import ids
from webapp.server.db import (
    Row,
    Transaction,
    audio_value,
    ipa_value,
    word_value,
)


def _clean(text: str) -> str:
    """Without control characters and halves of characters, which can break files and answers."""
    text = "".join(
        c for c in text if c in "\n\t" or unicodedata.category(c) not in ("Cc", "Cs")
    )
    return unicodedata.normalize("NFC", text).strip()


Text = Annotated[str, StringConstraints(max_length=2000)]
ShortText = Annotated[str, StringConstraints(max_length=300)]
Id = Annotated[str, StringConstraints(max_length=100)]
Locale = Annotated[str, StringConstraints(pattern=r"^[a-z]{2,3}_[a-z]{2,4}$")]
Card = Literal["Pronunciation", "Spelling", "Listening", "Reading"]
Role = Literal["main", "extra", "rare"]


class OpError(Exception):
    def __init__(self, code: str, message: str, field: str = "", **more: Any) -> None:
        super().__init__(message)
        self.body: Row = {"code": code, "field": field, "message": message, **more}


@dataclass
class Context:
    tx: Transaction
    data: Data  # as it was before this set of changes
    notes_of: Callable[[str], list[Note]]  # same
    own_contents: Callable[[str], dict[str, str]]  # same, for decks with own notes
    account: Row
    by_agent: bool
    now: str
    media: Any  # MediaStore
    dry_run: bool

    @property
    def is_admin(self) -> bool:
        return self.account["role"] == "admin"

    @property
    def has_limited_key(self) -> bool:
        """An API key of an admin with the rights of a reviewer: `account` has these rights."""
        return self.by_agent and not self.is_admin

    def knows(self, locale: str) -> bool:
        """The own work of a person in their language counts as checked."""
        return not self.by_agent and locale in self.account["locales"]

    def check(self, aspect: str, value: str, **about: str) -> None:
        key = {"account_id": self.account["id"], "aspect": aspect}
        key |= {k: about.get(k, "") for k in ("concept_id", "word_id", "deck_id")}
        self.tx.set("checked", key, value=value, at=self.now)

    # ------------------------------------------------------------ Lookup

    def row(self, table: str, field: str, **key: str) -> Row:
        found = self.tx.get(table, **key)
        if found is None:
            raise OpError("not_found", f"{field} not found", field)
        return found

    def concept(self, id_: str) -> Row:
        return self.row("concept", "concept", id=id_)

    def word(self, id_: str) -> Row:
        return self.row("word", "word", id=id_)

    def deck(self, id_: str) -> Row:
        return self.row("deck", "deck", id=id_)

    def sentence_deck(self, id_: str) -> Row:
        return self.row("sentence_deck", "deck", id=id_)

    def sentence_note(self, id_: str) -> Row:
        return self.row("sentence_note", "note", id=id_)

    def sentence_fields(self, note: str) -> dict[str, str]:
        rows = self.tx.rows("SELECT * FROM sentence_field WHERE note_id = ?", note)
        return {r["name"]: r["value"] for r in rows if r["value"]}

    def words_of(self, concept: str, locale: str) -> list[Row]:
        return self.tx.rows(
            "SELECT w.*, cw.role FROM concept_word cw JOIN word w ON w.id = cw.word_id "
            "WHERE cw.concept_id = ? AND w.locale = ? ORDER BY cw.role = 'main' DESC, w.id",
            concept,
            locale,
        )

    def concepts_of(self, word: str) -> list[Row]:
        return self.tx.rows(
            "SELECT concept_id, role FROM concept_word WHERE word_id = ? "
            "ORDER BY concept_id",
            word,
        )

    def new_id(self, table: str) -> str:
        def is_used(id_: str) -> bool:
            # Also by what is deleted now, so an ID is never used again.
            return bool(
                self.tx.rows(f"SELECT 1 FROM {table} WHERE id = ?", id_)
                or self.tx.rows("SELECT 1 FROM change_about WHERE about = ?", id_)
            )

        return ids.new_id(table, self.now, is_used)


def expect(op: Any, field: str, current: Any, old: Any) -> None:
    if current != old:
        raise OpError("conflict", "changed in the meantime", field, current=current)


class Op(BaseModel):
    """`reviewer` says if reviewers may use it. The default is no."""

    model_config = ConfigDict(extra="forbid")
    reviewer: ClassVar[bool] = False

    def locales(self, ctx: Context) -> set[str]:
        """A reviewer needs one of these languages."""
        return set()

    def apply(self, ctx: Context) -> Row:
        raise NotImplementedError


def _word_locale(ctx: Context, word: str) -> set[str]:
    return {ctx.word(word)["locale"]}


def _deck_locales(ctx: Context, deck: str) -> set[str]:
    row = ctx.tx.get("sentence_deck", id=deck) or ctx.deck(deck)
    return {row["source_locale"], row["target_locale"]}


# ---------------------------------------------------------------- Words


def _clean_text(value: str, field: str = "text") -> str:
    text = _clean(value)
    if not text:
        raise OpError("empty", "the text is empty", field)
    if "\n" in text:
        raise OpError("invalid", "the text must be one line", field)
    return text


def clean_ipa(value: str) -> str:
    text = _clean(value)
    if not text:
        return ""
    inner = text.strip("/[] ")
    if not inner:
        raise OpError("invalid", "the IPA is empty", "value")
    return f"/{inner}/"


def _same_text(ctx: Context, locale: str, text: str, besides: str = "") -> list[Row]:
    return ctx.tx.rows(
        "SELECT * FROM word WHERE locale = ? AND text = ? AND id <> ? ORDER BY id",
        locale,
        text,
        besides,
    )


def _find_or_create(ctx: Context, locale: str, text: str, existing: str) -> str:
    """`existing`: ID of the word to use, "new" for a new one, "" if the caller did not say."""
    found = _same_text(ctx, locale, text)
    if existing and existing != "new":
        if existing not in {w["id"] for w in found}:
            raise OpError("not_found", "no such word with this text", "existing")
        return existing
    if found and not existing:
        if len(found) == 1:
            return found[0]["id"]
        raise OpError(
            "several_words",
            "several words have this text but a different sound",
            "existing",
            choices=[{k: w[k] for k in ("id", "text", "ipa", "audio")} for w in found],
        )
    id_ = ctx.new_id("word")
    ctx.tx.set("word", {"id": id_}, locale=locale, text=text)
    return id_


def _link(ctx: Context, concept: str, word: str, role: str) -> None:
    """There is one main word: the old one becomes an extra word."""
    if role == MAIN:
        locale = ctx.word(word)["locale"]
        for other in ctx.words_of(concept, locale):
            if other["role"] == MAIN and other["id"] != word:
                key = {"concept_id": concept, "word_id": other["id"]}
                ctx.tx.set("concept_word", key, role=EXTRA)
    ctx.tx.set("concept_word", {"concept_id": concept, "word_id": word}, role=role)


def _put_note(ctx: Context, guid: str, concept: str, word: str) -> None:
    """Give a GUID a new place. What is there now goes aside, because a GUID stays forever."""
    note = ctx.row("note", "note", guid=guid)
    place = {"concept_id": concept, "word_id": word}
    if all(note[k] == v for k, v in place.items()):
        return
    there = ctx.tx.get("note", deck_id=note["deck_id"], **place)
    if there:
        ctx.tx.set("note", {"guid": there["guid"]}, word_id=f"~{secrets.token_hex(4)}")
    ctx.tx.set("note", {"guid": guid}, **place)


@contextmanager
def _guids_follow_words(ctx: Context, concepts: list[str]) -> Iterator[None]:
    """A learner knows a word, not a concept. So after a split, a merge or with another main word, the
    progress goes with the word. The first concept in the list comes first if both have the word.

    A correction does not need this: there, the GUID stays and gets the right word.
    """

    def places() -> dict[tuple[str, str, str], str]:
        """(deck, concept, word) → "" for the main word, or the word"""
        marks = ", ".join("?" * len(concepts))
        rows = ctx.tx.rows(
            "SELECT d.id AS deck, cw.concept_id AS concept, w.id AS word, cw.role "
            "FROM concept_word cw JOIN word w ON w.id = cw.word_id "
            "JOIN deck d ON d.target_locale = w.locale "
            f"WHERE cw.concept_id IN ({marks}) AND cw.role IN ('{MAIN}', '{EXTRA}')",
            *concepts,
        )
        rows.sort(key=lambda r: concepts.index(r["concept"]))
        return {
            (r["deck"], r["concept"], r["word"]): "" if r["role"] == MAIN else r["word"]
            for r in rows
        }

    def guid_at(deck: str, concept: str, place: str) -> str | None:
        note = ctx.tx.get("note", deck_id=deck, concept_id=concept, word_id=place)
        return note["guid"] if note else None

    before = {
        key: guid
        for key, place in places().items()
        if (guid := guid_at(key[0], key[1], place))
    }
    yield
    after = places()
    free = {k: g for k, g in before.items() if k not in after}
    wanted: dict[tuple[str, str, str], str] = {}
    for key in after:
        deck, _, word = key
        if key in before:
            wanted[key] = before[key]
        elif lost := next((k for k in free if (k[0], k[2]) == (deck, word)), None):
            wanted[key] = free.pop(lost)
        elif known := guid_at(*key):  # it was an extra word before
            wanted[key] = known
    left = set()
    for (deck, concept, word), guid in wanted.items():
        old = ctx.row("note", "note", guid=guid)
        left.add((deck, old["concept_id"], old["word_id"]))
        _put_note(ctx, guid, concept, after[deck, concept, word])
    # Here and not in `ensure_guids`, so that an undo can put the old GUID back.
    for (deck, concept, _), place in after.items():
        if (deck, concept, place) in left and guid_at(deck, concept, place) is None:
            key = {"deck_id": deck, "concept_id": concept, "word_id": place}
            ctx.tx.set("note", {"guid": new_guid()}, **key)


def _relink(ctx: Context, concept: str, old: str, new: str) -> None:
    """The concept uses another word. Its small notes and hints go with it."""
    key = {"concept_id": concept, "word_id": old}
    role = ctx.row("concept_word", "concept", **key)["role"]
    ctx.tx.delete("concept_word", **key)
    known = ctx.tx.get("concept_word", concept_id=concept, word_id=new)
    if known is None or role == MAIN:
        _link(ctx, concept, new, role)
    for hint in ctx.tx.rows(
        "SELECT * FROM hint WHERE concept_id = ? AND word_id = ?", concept, old
    ):
        moved = {k: hint[k] for k in ("deck_id", "concept_id", "card")}
        ctx.tx.delete("hint", **moved, word_id=old)
        ctx.tx.set(
            "hint",
            {**moved, "word_id": new},
            addition=hint["addition"],
            replacement=hint["replacement"],
        )
    for note in ctx.tx.rows(
        "SELECT * FROM note n WHERE concept_id = ? AND word_id = ? AND NOT EXISTS ("
        "SELECT 1 FROM note x WHERE x.deck_id = n.deck_id "
        "AND x.concept_id = n.concept_id AND x.word_id = ?)",
        concept,
        old,
        new,
    ):
        ctx.tx.set("note", {"guid": note["guid"]}, word_id=new)


def _resolve(ctx: Context, word: str, *kinds: str, now: str = "") -> None:
    """Marks for this word are answered. Who marked it hears it again, except for own work.

    `now`: the word that replaced it.
    """
    marks = ", ".join("?" * len(kinds))
    for issue in ctx.tx.rows(
        f"SELECT * FROM issue WHERE word_id = ? AND state = 'open' AND kind IN ({marks})",
        word,
        *kinds,
    ):
        own = issue["account_id"] == ctx.account["id"]
        state = "closed" if own else "replaced"
        ctx.tx.set("issue", {"id": issue["id"]}, state=state, word_id=now or word)


class SetWord(Op):
    """Correct a word: change its text, or connect the concept to the word with the new text."""

    op: Literal["set_word"]
    concept: Id
    word: Id
    text: ShortText
    old: str
    scope: Literal["all", "concept"] = "all"
    existing: Id = ""
    reviewer = True

    def locales(self, ctx: Context) -> set[str]:
        return _word_locale(ctx, self.word)

    def apply(self, ctx: Context) -> Row:
        row = ctx.word(self.word)
        expect(self, "text", row["text"], self.old)
        text = _clean_text(self.text)
        uses = [u["concept_id"] for u in ctx.concepts_of(self.word)]
        if self.concept not in uses:
            raise OpError("not_found", "the concept does not use this word", "concept")
        concepts = uses if self.scope == "all" else [self.concept]
        same = _same_text(ctx, row["locale"], text, besides=self.word)
        target = self.word
        if text != row["text"]:
            in_place = concepts == uses and (not same or self.existing == "new")
            if in_place:
                ctx.tx.set("word", {"id": self.word}, text=text)
            else:
                target = _find_or_create(ctx, row["locale"], text, self.existing)
                for concept in concepts:
                    _relink(ctx, concept, self.word, target)
        _resolve(ctx, self.word, "text", "concept", "unclear", now=target)
        if ctx.knows(row["locale"]):
            for concept in concepts:
                ctx.check("word", word_value(text), concept_id=concept, word_id=target)
        audio = ctx.word(target)["audio"]
        connected = target != self.word and bool(same)
        return {"word": target, "connected": connected, "audio": audio}


class UpdateWord(Op):
    """IPA, or the texts for the voice."""

    op: Literal["update_word"]
    word: Id
    field: Literal["ipa", "tts_text", "tts_is_ssml", "audio_source"]
    value: Text | bool
    old: str | bool
    reviewer = True

    def locales(self, ctx: Context) -> set[str]:
        # The texts for the voice are for who makes the audio with it: admins and agents.
        # The source of an existing recording is public, and only admins correct it.
        voice = self.field in ("tts_text", "tts_is_ssml") and ctx.has_limited_key
        allowed = self.field == "ipa" or voice
        return _word_locale(ctx, self.word) if allowed else set()

    def apply(self, ctx: Context) -> Row:
        row = ctx.word(self.word)
        if self.field == "tts_is_ssml":
            expect(self, self.field, bool(row[self.field]), bool(self.old))
            ctx.tx.set("word", {"id": self.word}, tts_is_ssml=int(bool(self.value)))
            return {}
        expect(self, self.field, row[self.field], self.old)
        if self.field != "ipa":
            ctx.tx.set(
                "word", {"id": self.word}, **{self.field: _clean(str(self.value))}
            )
            return {}
        ipa = clean_ipa(str(self.value))
        ctx.tx.set(
            "word", {"id": self.word}, ipa=ipa, ipa_for=row["text"] if ipa else ""
        )
        if ipa and ctx.knows(row["locale"]):
            ctx.check("ipa", ipa_value(row["text"], ipa), word_id=self.word)
        return {"ipa": ipa}


def _keep_audio(ctx: Context, upload: str, locale: str, label: str) -> str:
    """Gives the uploaded recording its name."""
    if not ctx.media.has_upload(upload):
        raise OpError("not_found", "the recording is gone, send it again", "upload")
    name = ctx.media.new_name(ctx.tx.conn, locale, label)
    if not ctx.dry_run:
        ctx.media.keep(upload, name)
    ctx.tx.conn.execute("INSERT INTO media VALUES (?, ?)", (name, upload))
    return name


def _audio_source(ctx: Context, given: str) -> str:
    """Only `al-tools` says where a recording is from. A reviewer sends their own."""
    given = _clean(given)
    if ctx.has_limited_key and not given:
        # It would say that the admin recorded it.
        raise OpError("empty", "say where the recording is from", "source")
    # The source is public. The name of the account is not.
    who = ctx.account["credit_name"] or "a volunteer"
    may_say = ctx.is_admin or ctx.by_agent
    return (given if may_say else "") or f"Recording: {who} (CC BY-SA 4.0)"


class SetAudio(Op):
    """Use an uploaded recording. An empty upload removes the audio."""

    op: Literal["set_audio"]
    word: Id
    upload: Annotated[str, StringConstraints(pattern=r"^([0-9a-f]{64})?$")]
    old: str
    source: ShortText = ""
    reviewer = True

    def locales(self, ctx: Context) -> set[str]:
        return _word_locale(ctx, self.word)

    def apply(self, ctx: Context) -> Row:
        row = ctx.word(self.word)
        expect(self, "audio", row["audio"], self.old)
        if not self.upload:
            key = {"id": self.word}
            ctx.tx.set("word", key, audio="", audio_for="", audio_source="")
            return {"audio": ""}
        uses = ctx.concepts_of(self.word)
        label = ctx.concept(uses[0]["concept_id"])["label"] if uses else self.word
        name = _keep_audio(ctx, self.upload, row["locale"], label)
        ctx.tx.set(
            "word",
            {"id": self.word},
            audio=name,
            audio_for=row["text"],
            audio_source=_audio_source(ctx, self.source),
        )
        _resolve(ctx, self.word, "audio", "unclear")
        if ctx.knows(row["locale"]):
            ctx.check("audio", audio_value(row["text"], name), word_id=self.word)
        return {"audio": name}


class AddWord(Op):
    """Connect a word to a concept. An existing word with this text is used."""

    op: Literal["add_word"]
    concept: Id
    locale: Locale
    text: ShortText
    role: Role = "extra"
    existing: Id = ""

    def apply(self, ctx: Context) -> Row:
        ctx.concept(self.concept)
        text = _clean_text(self.text)
        word = _find_or_create(ctx, self.locale, text, self.existing)
        if ctx.tx.get("concept_word", concept_id=self.concept, word_id=word):
            raise OpError("exists", "the concept has this word already", "text")
        role = self.role if ctx.words_of(self.concept, self.locale) else MAIN
        with _guids_follow_words(ctx, [self.concept]):
            _link(ctx, self.concept, word, role)
        if ctx.knows(self.locale):
            ctx.check("word", word_value(text), concept_id=self.concept, word_id=word)
        return {"word": word}


class SetRole(Op):
    """Main, extra or rare word. An empty role removes the word from the concept."""

    op: Literal["set_role"]
    concept: Id
    word: Id
    role: Role | Literal[""]
    old: Role

    def apply(self, ctx: Context) -> Row:
        key = {"concept_id": self.concept, "word_id": self.word}
        expect(self, "role", ctx.row("concept_word", "word", **key)["role"], self.old)
        locale = ctx.word(self.word)["locale"]
        if self.role == MAIN:
            with _guids_follow_words(ctx, [self.concept]):
                _link(ctx, self.concept, self.word, MAIN)
            return {}
        others = [w for w in ctx.words_of(self.concept, locale) if w["id"] != self.word]
        if self.old == MAIN and others:
            raise OpError(
                "needs_main", "select another main word for this concept first", "role"
            )
        if self.role:
            if self.old == MAIN:
                raise OpError(
                    "needs_main", "the only word must be the main word", "role"
                )
            ctx.tx.set("concept_word", key, role=self.role)
        else:
            ctx.tx.delete("concept_word", **key)
        return {}


class DeleteWord(Op):
    """Only for words that no concept uses."""

    op: Literal["delete_word"]
    word: Id

    def apply(self, ctx: Context) -> Row:
        ctx.word(self.word)
        if ctx.concepts_of(self.word):
            raise OpError("in_use", "a concept uses this word", "word")
        ctx.tx.delete("checked", word_id=self.word)
        ctx.tx.delete("issue", word_id=self.word)
        ctx.tx.delete("word", id=self.word)
        return {}


# ---------------------------------------------------------------- Concepts


class CreateConcept(Op):
    """Reviewers need a word in one of their languages. The other words are not checked."""

    op: Literal["create_concept"]
    label: ShortText
    clarification: Text = ""
    priority: Literal["", "1", "2", "3"] = ""
    lists: list[Id] = []
    words: dict[Locale, ShortText] = {}
    explanations: dict[Locale, ShortText] = {}
    reviewer = True

    def locales(self, ctx: Context) -> set[str]:
        return set(self.words)

    def apply(self, ctx: Context) -> Row:
        id_ = ctx.new_id("concept")
        label = _free_label(ctx, self.label)
        ctx.tx.set(
            "concept",
            {"id": id_},
            label=label,
            clarification=_clean(self.clarification),
            priority=self.priority,
        )
        for list_ in self.lists:
            ctx.row("list", "lists", id=list_)
            _add_to_list(ctx, list_, id_)
        words = {}
        for locale, value in self.words.items():
            text = _clean_text(value, "words")
            words[locale] = _find_or_create(ctx, locale, text, "")
            _link(ctx, id_, words[locale], MAIN)
            if ctx.knows(locale):
                about = {"concept_id": id_, "word_id": words[locale]}
                ctx.check("word", word_value(text), **about)
        for locale, value in self.explanations.items():
            key = {"concept_id": id_, "locale": locale}
            ctx.tx.set("concept_locale", key, explanation=_clean(value))
        return {"concept": id_, "words": words}


def _add_to_list(ctx: Context, list_: str, concept: str) -> None:
    if not ctx.tx.get("list_concept", list_id=list_, concept_id=concept):
        ctx.tx.set("list_concept", {"list_id": list_, "concept_id": concept})


def _free_label(ctx: Context, value: str, besides: str = "") -> str:
    label = _clean_text(value, "label")
    other = ctx.tx.get("concept", label=label)
    if other and other["id"] != besides:
        raise OpError("exists", "another concept has this name", "label")
    return label


class UpdateConcept(Op):
    op: Literal["update_concept"]
    concept: Id
    field: Literal["label", "clarification", "picture", "picture_source", "priority"]
    value: Text
    old: str

    def apply(self, ctx: Context) -> Row:
        expect(self, self.field, ctx.concept(self.concept)[self.field], self.old)
        value = _clean(self.value)
        if self.field == "label":
            value = _free_label(ctx, value, besides=self.concept)
            _rename_examples(ctx, self.old, value)
        if (
            self.field == "picture"
            and value
            and not re.fullmatch(r"[\w-][\w.-]*", value)
        ):
            raise OpError("invalid", "this is not a file name", "value")
        if self.field == "priority" and value not in ("", *PRIORITIES):
            raise OpError("invalid", "the priority is 1, 2, 3 or empty", "value")
        ctx.tx.set("concept", {"id": self.concept}, **{self.field: value})
        return {}


def _delete_concept(ctx: Context, id_: str) -> None:
    for table in ("checked", "issue", "hint", "deck_concept", "list_concept"):
        ctx.tx.delete(table, concept_id=id_)
    ctx.tx.delete("concept_locale", concept_id=id_)
    ctx.tx.delete("concept_word", concept_id=id_)
    ctx.tx.delete("concept", id=id_)


class DeleteConcept(Op):
    op: Literal["delete_concept"]
    concept: Id

    def apply(self, ctx: Context) -> Row:
        label = ctx.concept(self.concept)["label"]
        if used := _notes_with_example(ctx, label):
            notes = ", ".join(sorted({r["note_id"] for r in used}))
            message = f"letters or sounds use it as an example: {notes}"
            raise OpError("in_use", message, "concept")
        _delete_concept(ctx, self.concept)
        return {}


class SplitConcept(Op):
    """Make a second concept with the same words. `new_only` go to the new concept only,
    `old_only` stay at the old one only. All other words belong to both."""

    op: Literal["split_concept"]
    concept: Id
    label: ShortText
    clarification: Text = ""
    explanations: dict[Locale, ShortText] = {}
    new_only: list[Id] = []
    old_only: list[Id] = []

    def apply(self, ctx: Context) -> Row:
        old = ctx.concept(self.concept)
        links = ctx.tx.rows(
            "SELECT * FROM concept_word WHERE concept_id = ?", self.concept
        )
        moved, kept = set(self.new_only), set(self.old_only)
        if moved & kept or (moved | kept) - {x["word_id"] for x in links}:
            raise OpError("invalid", "these words are not of this concept", "new_only")
        created = CreateConcept(
            op="create_concept",
            label=self.label,
            clarification=self.clarification,
            priority=old["priority"],
            explanations=self.explanations,
            lists=[
                x["list_id"]
                for x in ctx.tx.rows(
                    "SELECT list_id FROM list_concept WHERE concept_id = ?",
                    self.concept,
                )
            ],
        ).apply(ctx)
        new = created["concept"]
        with _guids_follow_words(ctx, [self.concept, new]):
            for x in links:
                if x["word_id"] not in kept:
                    key = {"concept_id": new, "word_id": x["word_id"]}
                    ctx.tx.set("concept_word", key, role=x["role"])
                if x["word_id"] in moved:
                    ctx.tx.delete(
                        "concept_word", concept_id=self.concept, word_id=x["word_id"]
                    )
            for x in ctx.tx.rows(
                "SELECT * FROM concept_locale WHERE concept_id = ? AND no_own_word",
                self.concept,
            ):
                key = {"concept_id": new, "locale": x["locale"]}
                ctx.tx.set("concept_locale", key, no_own_word=1)
            for concept in (self.concept, new):
                _ensure_main_words(ctx, concept)
        return {"concept": new, "label": old["label"]}


def _ensure_main_words(ctx: Context, concept: str) -> None:
    """After words moved: the first extra word becomes the main word."""
    locales = ctx.tx.rows(
        "SELECT DISTINCT w.locale FROM concept_word cw JOIN word w ON w.id = cw.word_id "
        "WHERE cw.concept_id = ?",
        concept,
    )
    for row in locales:
        words = ctx.words_of(concept, row["locale"])
        if words[0]["role"] != MAIN:
            best = next((w for w in words if w["role"] == EXTRA), words[0])
            _link(ctx, concept, best["id"], MAIN)


class MergeConcepts(Op):
    """`other` goes into `concept`. Its other main words become extra words."""

    op: Literal["merge_concepts"]
    concept: Id
    other: Id

    def apply(self, ctx: Context) -> Row:
        label, other = (ctx.concept(c)["label"] for c in (self.concept, self.other))
        if self.concept == self.other:
            raise OpError("invalid", "a concept cannot merge with itself", "other")
        _rename_examples(ctx, other, label)
        with _guids_follow_words(ctx, [self.concept, self.other]):
            for x in ctx.tx.rows(
                "SELECT cw.*, w.locale FROM concept_word cw JOIN word w ON w.id = cw.word_id "
                "WHERE cw.concept_id = ? ORDER BY cw.word_id",
                self.other,
            ):
                key = {"concept_id": self.concept, "word_id": x["word_id"]}
                if ctx.tx.get("concept_word", **key):
                    continue
                has_words = ctx.words_of(self.concept, x["locale"])
                role = EXTRA if x["role"] == MAIN and has_words else x["role"]
                ctx.tx.set("concept_word", key, role=role)
            for x in ctx.tx.rows(
                "SELECT * FROM concept_locale WHERE concept_id = ?", self.other
            ):
                key = {"concept_id": self.concept, "locale": x["locale"]}
                current = ctx.tx.get("concept_locale", **key)
                if x["explanation"] and not (current and current["explanation"]):
                    ctx.tx.set("concept_locale", key, explanation=x["explanation"])
            for x in ctx.tx.rows(
                "SELECT * FROM deck_concept WHERE concept_id = ? AND notes <> ''",
                self.other,
            ):
                key = {"deck_id": x["deck_id"], "concept_id": self.concept}
                current = ctx.tx.get("deck_concept", **key)
                notes = [n for n in (current and current["notes"], x["notes"]) if n]
                ctx.tx.set("deck_concept", key, notes="\n".join(dict.fromkeys(notes)))
            for x in ctx.tx.rows(
                "SELECT * FROM list_concept WHERE concept_id = ?", self.other
            ):
                _add_to_list(ctx, x["list_id"], self.concept)
            _ensure_main_words(ctx, self.concept)
            _delete_concept(ctx, self.other)
        return {}


class SetExplanation(Op):
    """The hint of a concept for all decks from this source language."""

    op: Literal["set_explanation"]
    concept: Id
    locale: Locale
    value: ShortText
    old: str
    reviewer = True

    def locales(self, ctx: Context) -> set[str]:
        """The language, and the languages that people learn from it."""
        out = {self.locale}
        for deck in ctx.data.decks.values():
            if deck.source_locale == self.locale:
                out.add(deck.target_locale)
        return out

    def apply(self, ctx: Context) -> Row:
        ctx.concept(self.concept)
        key = {"concept_id": self.concept, "locale": self.locale}
        row = ctx.tx.get("concept_locale", **key)
        expect(self, "explanation", row["explanation"] if row else "", self.old)
        ctx.tx.set("concept_locale", key, explanation=_clean(self.value))
        return {}


class SetNoOwnWord(Op):
    op: Literal["set_no_own_word"]
    concept: Id
    locale: Locale
    value: bool
    old: bool

    def apply(self, ctx: Context) -> Row:
        ctx.concept(self.concept)
        key = {"concept_id": self.concept, "locale": self.locale}
        row = ctx.tx.get("concept_locale", **key)
        expect(self, "no_own_word", bool(row and row["no_own_word"]), self.old)
        ctx.tx.set("concept_locale", key, no_own_word=int(self.value))
        return {}


# ---------------------------------------------------------------- Decks


class SetHint(Op):
    """A hint only for one card of one deck: added to the explanation, or instead of it."""

    op: Literal["set_hint"]
    deck: Id
    concept: Id
    word: Id = ""
    card: Card
    addition: ShortText = ""
    replacement: ShortText = ""
    old_addition: str = ""
    old_replacement: str = ""
    reviewer = True

    def locales(self, ctx: Context) -> set[str]:
        return _deck_locales(ctx, self.deck)

    def apply(self, ctx: Context) -> Row:
        ctx.concept(self.concept)
        key = {
            "deck_id": self.deck,
            "concept_id": self.concept,
            "word_id": self.word,
            "card": self.card,
        }
        row = ctx.tx.get("hint", **key) or {"addition": "", "replacement": ""}
        expect(self, "addition", row["addition"], self.old_addition)
        expect(self, "replacement", row["replacement"], self.old_replacement)
        values = {
            "addition": _clean(self.addition),
            "replacement": _clean(self.replacement),
        }
        if any(values.values()):
            ctx.tx.set("hint", key, **values)
        else:
            ctx.tx.delete("hint", **key)
        return {}


class SetNotes(Op):
    op: Literal["set_notes"]
    deck: Id
    concept: Id
    value: Text
    old: str
    reviewer = True

    def locales(self, ctx: Context) -> set[str]:
        return _deck_locales(ctx, self.deck)

    def apply(self, ctx: Context) -> Row:
        ctx.concept(self.concept)
        key = {"deck_id": self.deck, "concept_id": self.concept}
        row = ctx.tx.get("deck_concept", **key)
        expect(self, "notes", row["notes"] if row else "", self.old)
        ctx.tx.set("deck_concept", key, notes=_clean(self.value))
        return {}


class Exclude(Op):
    """Leave a concept out of a deck. An empty reason takes it in again."""

    op: Literal["exclude"]
    deck: Id
    concept: Id
    reason: ShortText
    old: str

    def apply(self, ctx: Context) -> Row:
        ctx.deck(self.deck)
        ctx.concept(self.concept)
        key = {"deck_id": self.deck, "concept_id": self.concept}
        row = ctx.tx.get("deck_concept", **key)
        expect(self, "reason", row["excluded_reason"] if row else "", self.old)
        ctx.tx.set("deck_concept", key, excluded_reason=_clean(self.reason))
        return {}


class KeepSeparate(Op):
    op: Literal["keep_separate"]
    deck: Id
    concept: Id
    value: bool
    old: bool

    def apply(self, ctx: Context) -> Row:
        ctx.deck(self.deck)
        ctx.concept(self.concept)
        key = {"deck_id": self.deck, "concept_id": self.concept}
        row = ctx.tx.get("deck_concept", **key)
        expect(self, "keep_separate", bool(row and row["keep_separate"]), self.old)
        ctx.tx.set("deck_concept", key, keep_separate=int(self.value))
        return {}


class SwapGuids(Op):
    """Two notes of a deck change their GUIDs, and with them the progress of the learners.

    To repair what was split before the GUIDs went with the words.
    """

    op: Literal["swap_guids"]
    deck: Id
    note: Id  # as in the address of a card: "c0527" or "c0527-w15403"
    other: Id

    def apply(self, ctx: Context) -> Row:
        ctx.deck(self.deck)
        first, second = (
            ctx.row("note", field, deck_id=self.deck, concept_id=concept, word_id=word)
            for field, id_ in (("note", self.note), ("other", self.other))
            for concept, _, word in [id_.partition("-")]
        )
        _put_note(ctx, first["guid"], second["concept_id"], second["word_id"])
        _put_note(ctx, second["guid"], first["concept_id"], first["word_id"])
        return {}


class CreateList(Op):
    op: Literal["create_list"]
    id: Annotated[str, StringConstraints(pattern=r"^[a-z0-9_]{1,60}$")]
    name: ShortText

    def apply(self, ctx: Context) -> Row:
        if ctx.tx.get("list", id=self.id):
            raise OpError("exists", "there is a list with this ID", "id")
        ctx.tx.set("list", {"id": self.id}, name=_clean_text(self.name, "name"))
        return {}


class SetInList(Op):
    op: Literal["set_in_list"]
    list: Id
    concept: Id
    value: bool

    def apply(self, ctx: Context) -> Row:
        ctx.row("list", "list", id=self.list)
        ctx.concept(self.concept)
        if self.value:
            _add_to_list(ctx, self.list, self.concept)
        else:
            ctx.tx.delete("list_concept", list_id=self.list, concept_id=self.concept)
        return {}


def _free_deck_id(ctx: Context, id_: str) -> None:
    if ctx.tx.get("deck", id=id_) or ctx.tx.get("sentence_deck", id=id_):
        raise OpError("exists", "there is a deck with this ID", "id")


class CreateDeck(Op):
    """The ID is the one in decks.yaml, for example en_to_es_625."""

    op: Literal["create_deck"]
    id: Annotated[str, StringConstraints(pattern=r"^[a-z0-9_]{1,60}$")]
    list: Id
    source_locale: Locale
    target_locale: Locale
    builds_on: Id = ""

    def apply(self, ctx: Context) -> Row:
        _free_deck_id(ctx, self.id)
        ctx.row("list", "list", id=self.list)
        if self.source_locale == self.target_locale:
            raise OpError("invalid", "the languages are the same", "target_locale")
        if self.list == deck_creator.WORD_LIST:
            # `al-tools pull` makes the files of these decks. It must not fail later.
            languages = self.source_locale, self.target_locale
            if problem := deck_creator.problem_of(self.id, *languages):
                raise OpError("invalid", problem)
        if self.builds_on:
            base = ctx.row("deck", "builds_on", id=self.builds_on)
            same = (base["source_locale"], base["target_locale"])
            if same != (self.source_locale, self.target_locale):
                raise OpError("invalid", "that deck has other languages", "builds_on")
        ctx.tx.set(
            "deck",
            {"id": self.id},
            list_id=self.list,
            source_locale=self.source_locale,
            target_locale=self.target_locale,
            builds_on=self.builds_on,
        )
        return {}


# ---------------------------------------------------------------- Decks made of sentences


class CreateSentenceDeck(Op):
    """The ID is the one in decks.yaml. The two languages can be the same."""

    op: Literal["create_sentence_deck"]
    id: Annotated[str, StringConstraints(pattern=r"^[a-z0-9_]{1,60}$")]
    kind: Literal["word", "gap", "letter", "sound", "pair"]
    name: ShortText
    source_locale: Locale
    target_locale: Locale

    def apply(self, ctx: Context) -> Row:
        _free_deck_id(ctx, self.id)
        if self.kind == "letter" and self.target_locale not in alphabet.FONTS:
            message = "add the script of this language to al_tools/alphabet.py first"
            raise OpError("invalid", message, "target_locale")
        ctx.tx.set(
            "sentence_deck",
            {"id": self.id},
            kind=self.kind,
            name=_clean_text(self.name, "name"),
            source_locale=self.source_locale,
            target_locale=self.target_locale,
        )
        return {}


def _clean_field(ctx: Context, kind: str, name: str, value: str) -> str:
    text = _clean(value)
    if name.startswith("ipa") and kind != "letter":  # a sign can have no sound: –
        return clean_ipa(text)
    if name in sentences.EXAMPLES.get(kind, ()) and text and "|" not in text:
        if not ctx.tx.get("concept", label=text):
            raise OpError("invalid", f"there is no concept “{text}”", name)
    return text


def _check_fields(kind: str, fields: dict[str, str]) -> None:
    name, error = sentences.note_error(kind, fields)
    if error:
        raise OpError("invalid", error, name)


def _notes_with_example(ctx: Context, label: str) -> list[Row]:
    """Letters and sounds use the names of concepts."""
    return [
        r
        for r in ctx.tx.rows(
            "SELECT f.note_id, f.name, d.kind FROM sentence_field f "
            "JOIN sentence_note n ON n.id = f.note_id "
            "JOIN sentence_deck d ON d.id = n.deck_id WHERE f.value = ?",
            label,
        )
        if r["name"] in sentences.EXAMPLES.get(r["kind"], ())
    ]


def _rename_examples(ctx: Context, old: str, new: str) -> None:
    for r in _notes_with_example(ctx, old):
        key = {"note_id": r["note_id"], "name": r["name"]}
        ctx.tx.set("sentence_field", key, value=new)


class CreateSentenceNote(Op):
    """`fields`: see `al_tools.sentences.KINDS`."""

    op: Literal["create_sentence_note"]
    deck: Id
    fields: dict[Id, Text]
    reviewer = True

    def locales(self, ctx: Context) -> set[str]:
        ctx.sentence_deck(self.deck)
        return _deck_locales(ctx, self.deck)

    def apply(self, ctx: Context) -> Row:
        kind = ctx.sentence_deck(self.deck)["kind"]
        cleaned = {k: _clean_field(ctx, kind, k, v) for k, v in self.fields.items()}
        fields = {k: v for k, v in cleaned.items() if v}
        _check_fields(kind, fields)
        id_ = ctx.new_id("sentence_note")
        last = ctx.tx.rows(
            "SELECT coalesce(max(position), 0) AS p FROM sentence_note WHERE deck_id = ?",
            self.deck,
        )[0]["p"]
        ctx.tx.set(
            "sentence_note",
            {"id": id_},
            deck_id=self.deck,
            guid=new_guid(),
            position=last + 1,
        )
        for name, value in fields.items():
            ctx.tx.set("sentence_field", {"note_id": id_, "name": name}, value=value)
        return {"note": id_}


class SetSentenceField(Op):
    op: Literal["set_sentence_field"]
    note: Id
    field: Id
    value: Text
    old: str
    reviewer = True

    def locales(self, ctx: Context) -> set[str]:
        return _deck_locales(ctx, ctx.sentence_note(self.note)["deck_id"])

    def apply(self, ctx: Context) -> Row:
        deck = ctx.sentence_deck(ctx.sentence_note(self.note)["deck_id"])
        fields = ctx.sentence_fields(self.note)
        value = _clean_field(ctx, deck["kind"], self.field, self.value)
        if error := sentences.field_error(deck["kind"], self.field, value):
            raise OpError("invalid", error, self.field)
        expect(self, self.field, fields.get(self.field, ""), self.old)
        _check_fields(deck["kind"], {**fields, self.field: value})
        key = {"note_id": self.note, "name": self.field}
        ctx.tx.set("sentence_field", key, value=value)
        return {"value": value}


class SetSentenceAudio(Op):
    """Use an uploaded recording. An empty upload removes the audio.

    `slot`: which recording of the note, see `al_tools.sentences.recordings`.
    """

    op: Literal["set_sentence_audio"]
    note: Id
    slot: Id = ""
    upload: Annotated[str, StringConstraints(pattern=r"^([0-9a-f]{64})?$")]
    old: str
    source: ShortText = ""
    reviewer = True

    def locales(self, ctx: Context) -> set[str]:
        deck = ctx.sentence_deck(ctx.sentence_note(self.note)["deck_id"])
        return {deck["target_locale"]}

    def apply(self, ctx: Context) -> Row:
        row = ctx.sentence_note(self.note)
        deck = ctx.sentence_deck(row["deck_id"])
        table, key = "sentence_note", {"id": self.note}
        if self.slot:
            table, key = "sentence_audio", {"note_id": self.note, "slot": self.slot}
            row = ctx.tx.get(table, **key) or {"audio": ""}
        expect(self, "audio", row["audio"], self.old)
        if not self.upload:
            if row["audio"]:
                ctx.tx.set(table, key, audio="", audio_for="", audio_source="")
            return {"audio": ""}
        fields = ctx.sentence_fields(self.note)
        text = sentences.spoken(deck["kind"], fields, self.slot)
        if not text:
            raise OpError("invalid", "there is no text for this recording", "slot")
        name = _keep_audio(ctx, self.upload, deck["target_locale"], text)
        ctx.tx.set(
            table,
            key,
            audio=name,
            audio_for=text,
            audio_source=_audio_source(ctx, self.source),
        )
        for issue in ctx.tx.rows(
            "SELECT id FROM issue WHERE concept_id = ? AND kind = 'audio' "
            "AND state = 'open'",
            self.note,
        ):
            ctx.tx.set("issue", {"id": issue["id"]}, state="closed")
        return {"audio": name}


class DeleteSentenceNote(Op):
    op: Literal["delete_sentence_note"]
    note: Id

    def apply(self, ctx: Context) -> Row:
        ctx.sentence_note(self.note)
        for table in ("checked", "issue"):
            ctx.tx.delete(table, concept_id=self.note)
        ctx.tx.delete("sentence_field", note_id=self.note)
        ctx.tx.delete("sentence_audio", note_id=self.note)
        ctx.tx.delete("sentence_note", id=self.note)
        return {}


class MoveNote(Op):
    """Change the order of learning. `after`: the note before it, empty for the first place."""

    op: Literal["move_note"]
    note: Id
    after: Id = ""

    def apply(self, ctx: Context) -> Row:
        deck = ctx.sentence_note(self.note)["deck_id"]
        others = ctx.tx.rows(
            "SELECT id, position FROM sentence_note WHERE deck_id = ? AND id <> ? "
            "ORDER BY position, id",
            deck,
            self.note,
        )
        ids = [r["id"] for r in others]
        if self.after and self.after not in ids:
            raise OpError("not_found", "the note is in another deck", "after")
        place = ids.index(self.after) + 1 if self.after else 0
        before = others[place - 1]["position"] if place else None
        behind = others[place]["position"] if place < len(others) else None
        if before is None:
            position = (behind or 1) - 1
        else:
            position = before + 1 if behind is None else (before + behind) / 2
        ctx.tx.set("sentence_note", {"id": self.note}, position=position)
        return {}


# ---------------------------------------------------------------- Review


class Confirm(Op):
    """This person checked it. `value` is what they saw or heard.

    `still_right`: the text changed, but the audio or IPA is right for the new text too.
    """

    op: Literal["confirm"]
    aspect: Literal["word", "audio", "ipa", "card"]
    concept: Id = ""
    word: Id = ""
    deck: Id = ""
    value: str
    still_right: bool = False
    reviewer = True

    def locales(self, ctx: Context) -> set[str]:
        if self.aspect == "card":
            return _deck_locales(ctx, self.deck)
        return _word_locale(ctx, self.word)

    def apply(self, ctx: Context) -> Row:
        if ctx.by_agent:
            raise OpError("not_for_agents", "only a person can check something")
        if self.aspect == "card":
            self._card(ctx)
            return {}
        row = ctx.word(self.word)
        text = row["text"]
        if self.aspect == "word":
            key = {"concept_id": self.concept, "word_id": self.word}
            ctx.row("concept_word", "concept", **key)
            expect(self, "text", word_value(text), self.value)
            ctx.check("word", self.value, **key)
            kinds = ("text", "concept", "unclear")
        else:
            current = row[self.aspect]
            if not current:
                raise OpError("empty", "there is nothing to check", self.aspect)
            make = audio_value if self.aspect == "audio" else ipa_value
            expect(self, self.aspect, make(text, current), self.value)
            if row[f"{self.aspect}_for"] != text:
                if not self.still_right:
                    raise OpError(
                        "out_of_date", "it belongs to the old text", self.aspect
                    )
                ctx.tx.set("word", {"id": self.word}, **{f"{self.aspect}_for": text})
            ctx.check(self.aspect, self.value, word_id=self.word)
            kinds = (self.aspect,)
        for issue in ctx.tx.rows(
            "SELECT * FROM issue WHERE word_id = ? AND account_id = ? "
            "AND state <> 'closed'",
            self.word,
            ctx.account["id"],
        ):
            if issue["kind"] in kinds:
                ctx.tx.set("issue", {"id": issue["id"]}, state="closed")
        return {}

    def _card(self, ctx: Context) -> None:
        if ctx.tx.get("sentence_deck", id=self.deck):
            self._sentence(ctx)
            return
        ctx.deck(self.deck)
        ctx.concept(self.concept)
        notes = {n.key: n.content for n in ctx.notes_of(self.deck)}
        expect(self, "card", notes.get((self.concept, self.word)), self.value)
        ctx.check(
            "card",
            self.value,
            concept_id=self.concept,
            word_id=self.word,
            deck_id=self.deck,
        )

    def _sentence(self, ctx: Context) -> None:
        """`concept` is the note."""
        row = ctx.sentence_note(self.concept)
        if row["deck_id"] != self.deck:
            raise OpError("not_found", "the note is in another deck", "concept")
        if ctx.sentence_deck(self.deck)["kind"] in sentences.CARD_TYPES:
            fields = ctx.sentence_fields(row["id"])
            note = SentenceNote(row["id"], row["guid"], fields, row["audio"])
            content = sentences.content(note)
        else:  # it depends on the words and on the other notes
            content = ctx.own_contents(self.deck).get(self.concept, "")
        expect(self, "card", content, self.value)
        ctx.check("card", self.value, concept_id=self.concept, deck_id=self.deck)


class OpenIssue(Op):
    """A mark or a comment. Everybody can comment on everything they see.

    `concept` can also be a note of a deck with its own notes.
    """

    op: Literal["open_issue"]
    kind: Literal["text", "audio", "concept", "unclear", "comment"]
    concept: Id = ""
    word: Id = ""
    deck: Id = ""
    text: Text = ""
    reviewer = True

    def locales(self, ctx: Context) -> set[str]:
        return set(ctx.account["locales"])

    def apply(self, ctx: Context) -> Row:
        if self.concept and not ctx.tx.get("sentence_note", id=self.concept):
            ctx.concept(self.concept)
        if self.word:
            ctx.word(self.word)
        if self.deck and not ctx.tx.get("sentence_deck", id=self.deck):
            ctx.deck(self.deck)
        if not (self.concept or self.word or self.deck):
            raise OpError("invalid", "say what the comment is about", "concept")
        text = _clean(self.text)
        if self.kind == "comment" and not text:
            raise OpError("empty", "the comment is empty", "text")
        about = {
            "account_id": ctx.account["id"],
            "kind": self.kind,
            "concept_id": self.concept,
            "word_id": self.word,
            "deck_id": self.deck,
        }
        if self.kind != "comment":
            # The same mark again: the replaced word is wrong too.
            where = " AND ".join(f"{k} = ?" for k in about)
            for issue in ctx.tx.rows(
                f"SELECT * FROM issue WHERE {where} AND state <> 'closed'",
                *about.values(),
            ):
                values = {"state": "open", "at": ctx.now}
                if text:
                    values["text"] = text
                ctx.tx.set("issue", {"id": issue["id"]}, **values)
                return {"issue": issue["id"]}
        id_ = secrets.token_hex(8)
        ctx.tx.set("issue", {"id": id_}, **about, text=text, state="open", at=ctx.now)
        return {"issue": id_}


class CloseIssue(Op):
    op: Literal["close_issue"]
    issue: Id
    reviewer = True

    def locales(self, ctx: Context) -> set[str]:
        """Reviewers close only their own. For a limited API key, these are of the admin."""
        if ctx.has_limited_key:
            return set()
        own = ctx.row("issue", "issue", id=self.issue)["account_id"]
        return set(ctx.account["locales"]) if own == ctx.account["id"] else set()

    def apply(self, ctx: Context) -> Row:
        ctx.row("issue", "issue", id=self.issue)
        ctx.tx.set("issue", {"id": self.issue}, state="closed")
        return {}


ALL_OPS: tuple[type[Op], ...] = (
    SetWord,
    UpdateWord,
    SetAudio,
    AddWord,
    SetRole,
    DeleteWord,
    CreateConcept,
    UpdateConcept,
    DeleteConcept,
    SplitConcept,
    MergeConcepts,
    SetExplanation,
    SetNoOwnWord,
    SetHint,
    SetNotes,
    Exclude,
    KeepSeparate,
    SwapGuids,
    CreateList,
    SetInList,
    CreateDeck,
    CreateSentenceDeck,
    CreateSentenceNote,
    SetSentenceField,
    SetSentenceAudio,
    DeleteSentenceNote,
    MoveNote,
    Confirm,
    OpenIssue,
    CloseIssue,
)
AnyOp = Annotated[Union[ALL_OPS], Field(discriminator="op")]  # type: ignore[valid-type]


def check_rights(op: Op, ctx: Context) -> None:
    """The only place that decides who may do what."""
    if ctx.is_admin:
        return
    if not type(op).reviewer:
        raise OpError("forbidden", "only admins can do this")
    if not op.locales(ctx) & set(ctx.account["locales"]):
        raise OpError("forbidden", "this is not one of your languages")
