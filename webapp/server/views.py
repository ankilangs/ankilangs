"""What the pages of the app show. Only reads."""

import json
import re
from collections import defaultdict
from collections.abc import Iterable
from datetime import datetime, timedelta
from pathlib import Path
from typing import Any

import yaml

from al_tools import data_files, sentences
from al_tools.cards import (
    has_several_words,
    hint_problems,
    included_concepts,
    note_fields,
)
from al_tools.i18n import get_card_type_name, get_language_name
from al_tools.model import (
    MAIN,
    RARE,
    RTL_LOCALES,
    Check,
    Concept,
    Data,
    SentenceDeck,
    SentenceNote,
    Word,
)
from webapp.server import db
from webapp.server.db import Row
from webapp.server.store import Store

HISTORY_LENGTH = 200


def language(locale: str) -> Row:
    try:
        name = get_language_name("en_us", locale)
    except (KeyError, ValueError):
        name = locale
    code, _, region = locale.partition("_")
    # `ar_xa` is a voice name of Google, not a region.
    tag = code if region == "xa" else f"{code}-{region.upper()}"
    return {"locale": locale, "name": name, "rtl": locale in RTL_LOCALES, "tag": tag}


def _deck(data: Data, deck: Any) -> Row:
    """`kind` is "concepts", or the kind of a deck with its own notes."""
    if isinstance(deck, SentenceDeck):
        return {
            "id": deck.id,
            "kind": deck.kind,
            "list": "",
            "list_name": deck.name,
            "source": deck.source_locale,
            "target": deck.target_locale,
            "builds_on": "",
        }
    return {
        "id": deck.id,
        "kind": "concepts",
        "list": deck.list,
        "list_name": data.lists[deck.list].name,
        "source": deck.source_locale,
        "target": deck.target_locale,
        "builds_on": deck.builds_on,
    }


def overview(store: Store) -> Row:
    """Languages, decks and lists: the same for everybody."""
    data = store.data
    return {
        "languages": [language(x) for x in data.locales],
        "decks": [
            _deck(data, d)
            for d in (
                *data.decks.values(),
                *data.sentence_decks.values(),
            )
        ],
        "lists": [
            {"id": x.id, "name": x.name, "count": len(x.concepts)}
            for x in data.lists.values()
        ],
    }


def _word(word: Word) -> Row:
    """Empty and default values are left out: a review page must stay small."""
    row = {
        "id": word.id,
        "text": word.text,
        "ipa": word.ipa,
        "audio": word.audio,
        "ipa_old": word.ipa_outdated,
        "audio_old": word.audio_outdated,
    }
    return {k: v for k, v in row.items() if v}


# ---------------------------------------------------------------- Checks


def _checks(store: Store) -> dict[str, list[Row]]:
    with store.lock:
        return db.word_checks(store.conn, store.data)


def _people(word: Word, concepts: list[str], checks: list[Row]) -> set[str]:
    """The accounts that checked the text for all these concepts, and the audio."""
    wanted = [("word", c) for c in concepts] + [("audio", "")] * bool(word.audio)
    found: dict[tuple[str, str], set[str]] = defaultdict(set)
    for c in checks:
        if c["valid"]:
            found[c["aspect"], c["concept_id"]].add(c["account_id"])
    return set.intersection(*(found[w] for w in wanted))


def _changed(word: Word, concepts: list[str], checks: list[Row]) -> list[str]:
    """What is different since somebody checked the word. Empty: nobody ever did."""
    seen: dict[tuple[str, str], bool] = {}  # is one of the checks valid?
    for c in checks:
        key = c["aspect"], c["concept_id"]
        seen[key] = seen.get(key, False) or c["valid"]
    texts = [seen.get(("word", c)) for c in concepts]
    out = []
    if False in texts:
        out.append("text")
    elif True in texts and None in texts:
        out.append("meaning")
    if all(texts) and word.audio and not seen.get(("audio", "")):
        out.append("audio")
    if word.valid_ipa and seen.get(("ipa", "")) is False:
        out.append("ipa")
    return out


# ---------------------------------------------------------------- Language review


def review(store: Store, account: Row, locale: str, known: list[str]) -> Row:
    """All words of a language, with the concepts in languages that the reviewer knows."""
    data = store.data
    issues: dict[str, list[Row]] = defaultdict(list)
    for issue in store.rows(
        "SELECT id, kind, word_id, text, state FROM issue "
        "WHERE account_id = ? AND state <> 'closed' AND word_id <> '' "
        "AND kind <> 'comment'",
        account["id"],
    ):
        issues[issue.pop("word_id")].append(issue)
    concepts_of = data.concepts_by_word()
    checks = _checks(store)
    words, concepts = [], {}
    for word in data.words.values():
        if word.locale != locale or not concepts_of[word.id]:
            continue
        ids = concepts_of[word.id]
        row = _word(word) | {"concepts": ids}
        checked = [
            a for a in ("audio", "ipa") if Check(a, word=word.id) in data.checked
        ]
        if all(Check("word", c, word.id) in data.checked for c in ids):
            checked.append("word")
        if checked:
            row["checked"] = checked
        if changed := _changed(word, ids, checks.get(word.id, [])):
            row["changed"] = changed
        if people := _people(word, ids, checks.get(word.id, [])):
            row["people"] = len(people)
            row["mine"] = account["id"] in people
        if word.id in issues:
            row["issues"] = issues[word.id]
        if any(data.links[c][word.id] != MAIN for c in ids):
            row["extra"] = True
        words.append(row)
        for id_ in ids:
            if id_ not in concepts:
                concepts[id_] = _concept_for(data, data.concepts[id_], known)
    words.sort(key=lambda w: w["concepts"][0])
    return {
        "locale": locale,
        "words": words,
        "concepts": concepts,
        "decks": _words_of_decks(store, locale),
    }


def _words_of_decks(store: Store, locale: str) -> dict[str, list[str]]:
    """The words of this language on the cards of each deck, for the filter."""
    data, out = store.data, {}
    for deck in data.decks.values():
        if deck.target_locale == locale:
            ids = {n.word for n in store.notes(deck.id)}
        elif deck.source_locale == locale:
            concepts = {c for n in store.notes(deck.id) for c in n.concepts}
            ids = {w.id for c in concepts if (w := data.main_word(c, locale))}
        else:
            continue
        if ids:
            out[deck.id] = sorted(ids)
    return out


def _concept_for(data: Data, concept: Concept, known: Iterable[str]) -> Row:
    """The meaning, in the first known language that has a word."""
    for locale in known:
        words = [w.text for w in data.words_of(concept.id, locale)]
        if words:
            row = {"text": " / ".join(words[:3]), "locale": locale}
            hint = concept.explanations.get(locale) or concept.explanations.get("en_us")
            break
    else:
        row, hint = {"text": concept.label}, concept.explanations.get("en_us")
    if hint := hint or concept.clarification:
        row["hint"] = hint
    if concept.priority:
        row["priority"] = concept.priority
    return row


def same_text(store: Store, locale: str, text: str) -> list[Row]:
    data = store.data
    return [
        _word(w) | {"labels": [data.concepts[c].label for c in data.concepts_of(w.id)]}
        for w in data.words.values()
        if w.locale == locale and w.text == text
    ]


# ---------------------------------------------------------------- Table


def table(store: Store, locales: list[str]) -> Row:
    data = store.data
    lists_of: dict[str, list[str]] = defaultdict(list)
    for list_ in data.lists.values():
        for id_ in list_.concepts:
            lists_of[id_].append(list_.id)
    wanted = set(locales)
    checks = _checks(store)
    rows = []
    for concept in data.concepts.values():
        cells: dict[str, list[Row]] = {}
        for word_id, role in data.links[concept.id].items():
            word = data.words[word_id]
            if word.locale not in wanted:
                continue
            row = _word(word)
            if role != MAIN:
                row["role"] = role
            checked = {
                "word": Check("word", concept.id, word_id),
                "audio": Check("audio", word=word_id),
                "ipa": Check("ipa", word=word_id),
            }
            if names := [k for k, c in checked.items() if c in data.checked]:
                row["checked"] = names
            if people := _people(word, [concept.id], checks.get(word_id, [])):
                row["people"] = len(people)
            cells.setdefault(word.locale, []).append(row)
        for words in cells.values():
            words.sort(key=lambda w: (w.get("role", MAIN) != MAIN, w["id"]))
        rows.append(
            {
                "id": concept.id,
                "label": concept.label,
                "clarification": concept.clarification,
                "priority": concept.priority,
                "lists": lists_of[concept.id],
                "cells": cells,
                "explanations": {
                    k: v for k, v in concept.explanations.items() if k in wanted
                },
                "none": sorted(concept.no_own_word & wanted),
            }
        )
    rows.sort(key=lambda r: r["label"].lower())
    return {"locales": locales, "concepts": rows}


def concept_details(store: Store, id_: str) -> Row | None:
    data = store.data
    concept = data.concepts.get(id_)
    if concept is None:
        return None
    concepts_of = data.concepts_by_word()
    checks = _checks(store)
    words = []
    for word_id, role in data.links[id_].items():
        word = data.words[word_id]
        checked = {
            "word": Check("word", id_, word_id),
            "audio": Check("audio", word=word_id),
            "ipa": Check("ipa", word=word_id),
        }
        words.append(
            _word(word)
            | {
                "locale": word.locale,
                "role": role,
                "checked": [k for k, c in checked.items() if c in data.checked],
                "checks": _who(store, id_, checks.get(word_id, [])),
                "audio_source": word.audio_source,
                "tts_text": word.tts_text,
                "tts_is_ssml": word.tts_is_ssml,
                "also": [
                    {"id": c, "label": data.concepts[c].label}
                    for c in concepts_of[word_id]
                    if c != id_
                ],
            }
        )
    words.sort(key=lambda w: (w["locale"], w["role"] != MAIN, w["id"]))
    decks = []
    for deck in data.decks.values():
        if id_ in data.lists[deck.list].concepts:
            special = deck.concepts.get(id_)
            decks.append(
                _deck(data, deck)
                | {
                    "excluded": special.excluded_reason if special else "",
                    "keep_separate": bool(special and special.keep_separate),
                    "notes": special.notes if special else "",
                    "hints": _hints(data, deck.id, id_),
                }
            )
    return {
        "id": id_,
        "label": concept.label,
        "clarification": concept.clarification,
        "priority": concept.priority,
        "picture": concept.picture,
        "picture_source": concept.picture_source,
        "explanations": concept.explanations,
        "no_own_word": sorted(concept.no_own_word),
        "lists": [x.id for x in data.lists.values() if id_ in x.concepts],
        "words": words,
        "decks": decks,
        "issues": issues(store, concept=id_, words=[w["id"] for w in words]),
    }


_AUTHOR_OPS = {"set_word", "add_word", "update_word", "set_audio", "create_concept"}


def _who(store: Store, concept: str, checks: list[Row]) -> list[Row]:
    """Who checked the word, and when. `author`: only because it is their own change."""
    valid = [c for c in checks if c["valid"] and c["concept_id"] in ("", concept)]
    if not valid:
        return []
    names = {r["id"]: r["name"] for r in store.rows("SELECT id, name FROM account")}
    changes = store.rows(
        "SELECT c.account_id, c.at, c.ops FROM change c "
        "JOIN change_about x ON x.change_id = c.id WHERE x.about = ?",
        valid[0]["word_id"],
    )
    own = {
        (c["account_id"], c["at"])
        for c in changes
        if any(op.get("op") in _AUTHOR_OPS for op in json.loads(c["ops"]))
    }
    out: dict[tuple[str, str, bool], Row] = {}
    for c in sorted(valid, key=lambda c: c["at"]):
        author = (c["account_id"], c["at"]) in own
        key = c["account_id"], c["at"][:10], author
        row = {"name": names[c["account_id"]], "at": c["at"], "author": author}
        out.setdefault(key, row | {"aspects": []})["aspects"].append(c["aspect"])
    return list(out.values())


def _hints(data: Data, deck: str, *concepts: str) -> list[Row]:
    return [
        {
            "concept": concept,
            "word": word,
            "card": card,
            "addition": hint.addition,
            "replacement": hint.replacement,
        }
        for (concept, word, card), hint in data.decks[deck].hints.items()
        if concept in concepts
    ]


# ---------------------------------------------------------------- To-do lists


def todo(store: Store, locales: list[str]) -> Row:
    """Each list has entries with `concept`, and `locale`, `word`, `deck`, `text` if there are."""
    data, wanted = store.data, set(locales)
    out: dict[str, list[Row]] = {
        name: []
        for name in (
            "audio_marked",
            "text_marked",
            "audio_outdated",
            "audio_missing",
            "ipa_outdated",
            "ipa_missing",
            "word_missing",
            "hint_missing",
            "hint_same",
            "several_words",
            "comments",
            "hint_differs",
        )
    }
    concepts_of = data.concepts_by_word()
    own_notes = _own_notes(store)  # their page has its own list

    def add(name: str, concept: str, **more: str) -> None:
        out[name].append({"concept": concept, **more})

    for issue in issues(store):
        if issue["concept_id"] in own_notes:
            continue
        names = {"audio": "audio_marked"}
        names |= {"text": "text_marked", "unclear": "text_marked"}
        name = names.get(issue["kind"], "comments")
        about = concepts_of.get(issue["word_id"]) or [issue["concept_id"]]
        concept = issue["concept_id"] or about[0]
        if issue["locale"] and issue["locale"] not in wanted:
            continue
        if issue["state"] == "open" and concept:
            text = issue["text"] or f"marked by {issue['name']}"
            add(
                name,
                concept,
                word=issue["word_id"],
                locale=issue["locale"],
                text=text,
                issue=issue["id"],
            )
    with_audio = {w.locale for w in data.words.values() if w.audio}
    for word in data.words.values():
        if word.locale not in wanted or not concepts_of[word.id]:
            continue
        at = {"word": word.id, "locale": word.locale}
        concept = concepts_of[word.id][0]
        if word.audio_outdated:
            add("audio_outdated", concept, **at, text=f"says: {word.audio_for}")
        elif not word.audio and word.locale in with_audio:
            add("audio_missing", concept, **at)
        if word.ipa_outdated:
            add("ipa_outdated", concept, **at, text=f"for: {word.ipa_for}")
        elif not word.ipa:
            add("ipa_missing", concept, **at)
        if has_several_words(word.text):
            add("several_words", concept, **at, text=word.text)
    needed: dict[tuple[str, str], None] = {}
    for deck in data.decks.values():
        if not wanted & {deck.source_locale, deck.target_locale}:
            continue
        for id_ in included_concepts(data, deck):
            for locale in {deck.source_locale, deck.target_locale} & wanted:
                none = data.concepts[id_].no_own_word
                if not data.main_word(id_, locale) and locale not in none:
                    needed[id_, locale] = None
        for problem in hint_problems(data, store.notes(deck.id)):
            add(problem.kind, problem.concept, deck=deck.id, text=problem.text)
        for (id_, word_id, card), hint in deck.hints.items():
            explanation = data.concepts[id_].explanations.get(deck.source_locale, "")
            if hint.replacement and hint.replacement != explanation:
                text = f"{card}: {hint.replacement!r} instead of {explanation!r}"
                add("hint_differs", id_, deck=deck.id, word=word_id, text=text)
    for id_, locale in needed:
        add("word_missing", id_, locale=locale)
    return out


# ---------------------------------------------------------------- Decks


def note_model(source_dir: Path, store: Store, deck_id: str) -> Row:
    """The real templates, so that the preview looks like Anki."""
    deck = store.data.decks[deck_id]
    folder = source_dir / "note_models/vocabulary"
    model = yaml.safe_load((folder / "note_model.yaml").read_text())
    name = get_language_name(deck.source_locale, deck.target_locale)
    templates = {}
    for template in model["templates"]:
        card = template["name"]
        label = f"{name} | {get_card_type_name(deck.source_locale, card.lower())}"
        text = (folder / template["file"]).read_text().replace("%LABEL%", label)
        front, _, back = text.partition("\n--\n")
        templates[card] = {"front": front.strip(), "back": back.strip()}
    return {
        "css": (folder / "style.css").read_text(),
        "fields": [f["name"] for f in model["fields"]],
        "templates": templates,
    }


def _sentence_notes(data: Data) -> dict[str, tuple[SentenceDeck, SentenceNote]]:
    return {
        n.id: (deck, n)
        for deck in data.sentence_decks.values()
        for n in deck.notes.values()
    }


def _own_notes(store: Store) -> dict[str, tuple[str, str, str]]:
    """The notes that are no concepts: deck, language and title."""
    out = {
        id_: (deck.id, deck.target_locale, sentences.title(deck.kind, n.fields))
        for id_, (deck, n) in _sentence_notes(store.data).items()
    }
    return out


def _issues_of_notes(store: Store, account: Row | None) -> dict[str, list[Row]]:
    """Reviewers see only their own comments, and visitors none."""
    out: dict[str, list[Row]] = defaultdict(list)
    if account is None:
        return out
    for issue in issues(store):
        if account["role"] == "admin" or issue["account_id"] == account["id"]:
            out[issue["concept_id"]].append(
                {k: issue[k] for k in ("id", "kind", "text", "name", "at")}
            )
    return out


def own_cards(store: Store, deck_id: str, account: Row | None) -> Row:
    """All notes of a deck with its own notes, with the real templates."""
    data = store.data
    deck, own = data.sentence_decks[deck_id], store.own_deck(deck_id)
    problems: dict[str, list[Row]] = defaultdict(list)
    for p in store.problems(deck_id) if account else ():
        problems[p.concept].append({"level": p.level, "kind": p.kind, "text": p.text})
    issues_of = _issues_of_notes(store, account)
    notes = []
    for note in deck.notes.values():
        done, outdated = own.notes[note.id], sentences.outdated_audio(deck, note)
        romanization = note.fields.get("romanization", "")
        notes.append(
            {
                "id": note.id,
                "title": sentences.title(deck.kind, note.fields),
                "subtitle": romanization,
                "values": note.fields,
                "fields": done.fields,
                "sentences": done.texts,
                "cards": done.cards,
                "recordings": [
                    {
                        "slot": slot,
                        "text": text,
                        "audio": note.recording(slot).audio,
                        "old": slot in outdated,
                    }
                    for slot, text in sentences.recordings(
                        deck.kind, note.fields
                    ).items()
                ],
                "content": done.content,
                "checked": Check("card", note.id, deck=deck_id) in data.checked,
                "problems": problems[note.id],
                "issues": issues_of[note.id],
            }
        )
    return {
        "deck": _deck(data, deck),
        "model": _shown_model(own.model),
        "names": list(sentences.KINDS[deck.kind]),
        "required": list(sentences.REQUIRED[deck.kind]),
        "examples": _examples(data, deck),
        "notes": notes,
    }


def _examples(data: Data, deck: SentenceDeck) -> list[Row]:
    """The words that a letter or a sound can use, for the form."""
    if deck.kind not in sentences.EXAMPLES:
        return []
    return [
        {"label": c.label, "text": word.text, "ipa": word.valid_ipa}
        for c in data.concepts.values()
        if (word := data.main_word(c.id, deck.target_locale)) and word.valid_ipa
    ]


def _shown_model(model: Row) -> Row:
    """Scripts do not run in the preview. The page shows the changing texts itself."""

    def clean(html: str) -> str:
        return re.sub(r"<script>.*?</script>", "", html, flags=re.DOTALL).strip()

    return {
        "css": model["css"],
        "fields": [f["name"] for f in model["flds"]],
        "templates": {
            t["name"]: {"front": clean(t["qfmt"]), "back": clean(t["afmt"])}
            for t in model["tmpls"]
        },
    }


def deck_cards(
    store: Store, source_dir: Path, deck_id: str, account: Row | None
) -> Row:
    data = store.data
    deck = data.decks[deck_id]
    problems: dict[str, list[Row]] = defaultdict(list)
    for p in store.problems(deck_id) if account else ():
        problems[p.word or p.concept].append(
            {"level": p.level, "kind": p.kind, "text": p.text}
        )
    notes = []
    for note in store.notes(deck_id):
        same = {
            card: [
                {
                    "concept": o.concept,
                    "source": o.source_text,
                    "target": o.target_text,
                    "deck": o.deck,
                }
                for o in others
            ]
            for card, others in note.same_question.items()
        }
        source = data.main_word(note.concept, deck.source_locale)
        notes.append(
            {
                "id": note.link_id,
                "concept": note.concept,
                "concepts": note.concepts,
                "word": note.word if note.small else "",
                "target_word": note.word,
                "source_word": source.id if source else "",
                "small": note.small,
                "source_text": note.source_text,
                "target_text": note.target_text,
                "audio": note.audio,
                "cards": list(note.cards),
                "fields": note_fields(note),
                "explanation": note.explanation,
                "explanations": {
                    c: data.concepts[c].explanations.get(deck.source_locale, "")
                    for c in note.concepts
                },
                "hints": note.hints,
                "own_hints": _hints(data, deck_id, note.concept),
                "notes": {
                    c: deck.concepts[c].notes if c in deck.concepts else ""
                    for c in note.concepts
                },
                "same": same,
                "content": note.content,
                "checked": Check("card", *note.key, deck_id) in data.checked,
                "several": len(note.concepts) > 1 or bool(note.same_question),
                "problems": problems.get(note.concept, [])
                + problems.get(note.word, []),
            }
        )
    return {
        "deck": _deck(data, deck),
        "model": note_model(source_dir, store, deck_id),
        "notes": notes,
    }


def cards(store: Store, source_dir: Path, deck_id: str, account: Row | None) -> Row:
    """Visitors (no account) get no comments and no problems, which also take the most time."""
    if deck_id in store.data.sentence_decks:
        return own_cards(store, deck_id, account)
    return deck_cards(store, source_dir, deck_id, account)


def _note_of(page: Row, note_id: str) -> Row | None:
    """Also the note that a concept was joined with, for links on old cards."""
    concept, _, word = note_id.partition("-")
    tests = (
        lambda n: n["id"] == note_id,
        lambda n: word and n["target_word"] == word and concept in n["concepts"],
        lambda n: concept in n["concepts"],
    )
    own = page["deck"]["kind"] != "concepts"
    for test in tests[:1] if own else tests:
        if found := next(filter(test, page["notes"]), None):
            return found
    return None


def one_note(
    store: Store, source_dir: Path, deck_id: str, note_id: str, account: Row | None
) -> Row:
    """Like the cards of a deck, with one note or none. For the links on the cards."""
    page = cards(store, source_dir, deck_id, account)
    note = _note_of(page, note_id)
    return page | {"notes": [note] if note else [], "examples": []}


def with_titles(store: Store, messages: list[Row]) -> list[Row]:
    """The messages of visitors, with the texts of their notes. Gone notes have no title."""
    data = store.data
    decks = {m["deck_id"] for m in messages if m["note_id"]}
    pages = {
        d: cards(store, store.source_dir, d, None)
        for d in decks & {*data.decks, *data.sentence_decks}
    }
    for m in messages:
        page = pages.get(m["deck_id"]) if m["note_id"] else None
        note = _note_of(page, m["note_id"]) if page else None
        m["title"] = _title(note) if note else ""
        if m["note_id"] and not m["deck_id"]:
            m["title"] = _title_in_table(data, m["note_id"])
    return messages


def _title_in_table(data: Data, note_id: str) -> str:
    """A message about the table has the concept, and the word if there is one."""
    concept_id, _, word_id = note_id.partition("-")
    concept, word = data.concepts.get(concept_id), data.words.get(word_id)
    if concept is None:
        return ""
    if word is None:
        return concept.label
    return f"{concept.label}: {word.text} ({language(word.locale)['name']})"


def _title(note: Row) -> str:
    return note.get("title") or f"{note['source_text']} ↔ {note['target_text']}"


def deck_problems(store: Store, deck_id: str) -> list[Row]:
    return [dict(vars(p)) for p in store.problems(deck_id)]


def public_decks(store: Store) -> list[Row]:
    """Fast: many visitors must not slow down the reviewers."""
    data = store.data
    return [
        *(
            _deck(data, d) | {"notes": len(store.notes(d.id))}
            for d in data.decks.values()
        ),
        *(
            _deck(data, d) | {"notes": len(d.notes)}
            for d in data.sentence_decks.values()
        ),
    ]


def deck_list(store: Store) -> list[Row]:
    out = []
    for deck in store.data.decks.values():
        notes, problems = store.notes(deck.id), store.problems(deck.id)
        checked = store.data.checked
        out.append(
            _deck(store.data, deck)
            | {
                "notes": len(notes),
                "checked": sum(
                    Check("card", *n.key, deck.id) in checked for n in notes
                ),
                "serious": sum(p.level == "serious" for p in problems),
                "excluded": sum(
                    bool(c.excluded_reason) for c in deck.concepts.values()
                ),
            }
        )
    for sentence_deck in store.data.sentence_decks.values():
        found = store.problems(sentence_deck.id)
        count = len(sentence_deck.notes)
        out.append(
            _deck(store.data, sentence_deck)
            | {
                "notes": count,
                "checked": count - sum(p.kind == "not_checked" for p in found),
                "serious": sum(p.level == "serious" for p in found),
                "excluded": 0,
                "comments": sum(p.kind == "open_comments" for p in found),
            }
        )
    return out


# ---------------------------------------------------------------- Issues and changes


def issues(
    store: Store, concept: str = "", words: list[str] | None = None
) -> list[Row]:
    data = store.data
    rows = store.rows(
        "SELECT i.*, a.name FROM issue i JOIN account a ON a.id = i.account_id "
        "WHERE state <> 'closed' ORDER BY at DESC"
    )
    if concept:
        rows = [
            r
            for r in rows
            if r["concept_id"] == concept or r["word_id"] in (words or [])
        ]
    own_notes = _own_notes(store)
    for row in rows:
        if about := own_notes.get(row["concept_id"]):
            row["deck_id"], row["locale"], row["label"] = about
            row["word_text"] = ""
            continue
        word = data.words.get(row["word_id"])
        label = data.concepts.get(row["concept_id"])
        row["locale"] = word.locale if word else ""
        row["word_text"] = word.text if word else ""
        row["label"] = label.label if label else ""
        if not label and word:
            labels = [data.concepts[c].label for c in data.concepts_of(word.id)]
            row["label"] = ", ".join(labels)
    return rows


def changes(
    store: Store, account: str = "", about: str = "", before: int | None = None
) -> list[Row]:
    sql = (
        "SELECT c.id, c.number, c.account_id, a.name, c.by_agent, c.at, c.title, "
        "c.inverse, c.undone_by FROM change c JOIN account a ON a.id = c.account_id "
        "WHERE 1"
    )
    values: list[Any] = []
    if account:
        sql += " AND c.account_id = ?"
        values.append(account)
    if about:
        sql += " AND c.id IN (SELECT change_id FROM change_about WHERE about = ?)"
        values.append(about)
    if before:
        sql += " AND c.number < ?"
        values.append(before)
    rows = store.rows(f"{sql} ORDER BY c.number DESC LIMIT {HISTORY_LENGTH}", *values)
    return _with_contents(store, rows)


def _with_contents(store: Store, rows: list[Row]) -> list[Row]:
    all_issues = {r["id"]: r for r in store.rows("SELECT * FROM issue")}
    for row in rows:
        row["by_agent"] = bool(row["by_agent"])
        patches = json.loads(row.pop("inverse"))
        row["details"] = _details(store.data, patches)
        row["about"] = _about(store.data, patches, all_issues)
    return rows


# Somebody who did nothing for this time starts a new group. The e-mails use the same time.
PAUSE = timedelta(minutes=30)
GROUPS = 20  # per page
CHANGES = 200  # per page. A longer group is the only one on its page
LONGEST = 2000  # an agent that worked for hours

_HAS_OP = (
    "EXISTS (SELECT 1 FROM json_each(c.ops) o "
    "WHERE json_extract(o.value, '$.op') {test})"
)
KINDS = {
    "checks": "NOT " + _HAS_OP.format(test="<> 'confirm'"),
    "marks": _HAS_OP.format(test="= 'open_issue'"),
    "changes": _HAS_OP.format(test="NOT IN ('confirm', 'open_issue', 'close_issue')"),
}


def change_groups(
    store: Store,
    account: str = "",
    about: str = "",
    locale: str = "",
    kind: str = "",
    by: str = "",
    after: int = 0,
    before: int | None = None,
) -> Row:
    """The history, newest first: what one person did without a long pause is one group.

    `after`: only changes with a higher number. `before`: `next` of the page before.
    """
    where, values = ["c.number > ?"], [after]
    if account:
        where.append("c.account_id = ?")
        values.append(account)
    if about:
        where.append("c.id IN (SELECT change_id FROM change_about WHERE about = ?)")
        values.append(about)
    if locale:
        where.append(
            "c.id IN (SELECT x.change_id FROM change_about x "
            "LEFT JOIN word w ON w.id = x.about "
            "LEFT JOIN deck d ON d.id = x.about "
            "LEFT JOIN sentence_note n ON n.id = x.about "
            "LEFT JOIN sentence_deck s ON s.id = n.deck_id "
            "WHERE ? IN (w.locale, d.target_locale, s.target_locale))"
        )
        values.append(locale)
    if kind:
        where.append(KINDS[kind])
    if by:
        where.append("c.by_agent = ?")
        values.append(int(by == "agents"))
    rows = store.rows(
        "SELECT c.number, c.account_id, c.by_agent, c.at FROM change c "
        f"WHERE {' AND '.join(where)} ORDER BY c.number",
        *values,
    )
    groups: list[list[Row]] = []
    last: dict[tuple[str, int], list[Row]] = {}
    for row in rows:
        who = row["account_id"], row["by_agent"]
        group = last.get(who)
        if group is None or _time(row["at"]) - _time(group[-1]["at"]) > PAUSE:
            group = last[who] = []
            groups.append(group)
        group.append(row)
    groups.sort(key=lambda g: g[-1]["number"], reverse=True)
    if before:
        groups = [g for g in groups if g[-1]["number"] < before]
    page: list[list[Row]] = []
    for group in groups[:GROUPS]:
        if page and sum(map(len, page)) + len(group) > CHANGES:
            break
        page.append(group)
    out = []
    for group in page:
        numbers = [r["number"] for r in group[-LONGEST:]]
        marks = ", ".join("?" * len(numbers))
        found = store.rows(
            "SELECT c.id, c.number, c.account_id, a.name, c.by_agent, c.at, c.title, "
            f"c.inverse, c.undone_by, {KINDS['checks']} AS only_checks "
            "FROM change c JOIN account a ON a.id = c.account_id "
            f"WHERE c.number IN ({marks}) ORDER BY c.number DESC",
            *numbers,
        )
        for row in found:
            row["only_checks"] = bool(row["only_checks"])
        out.append(
            {
                "number": group[-1]["number"],
                "account_id": group[-1]["account_id"],
                "name": found[0]["name"],
                "by_agent": bool(group[-1]["by_agent"]),
                "from": group[0]["at"],
                "to": group[-1]["at"],
                "more": len(group) - len(numbers),
                "changes": _with_contents(store, found),
            }
        )
    is_last = len(page) == len(groups)
    return {"groups": out, "next": None if is_last else page[-1][-1]["number"]}


def _time(at: str) -> datetime:
    return datetime.strptime(at, "%Y-%m-%dT%H:%M:%SZ")


def _about(data: Data, patches: list[Row], all_issues: dict[str, Row]) -> list[Row]:
    """What a person checked, marked or commented. Checks of one word are one line."""
    out: dict[tuple[str, ...], Row] = {}
    sentence_notes = _sentence_notes(data)
    for patch in patches:
        if patch["after"] is None:  # an undo: its title says of what
            continue
        before, after = patch["before"] or {}, patch["after"]
        if patch["table"] == "checked":
            row, kind, aspect = patch["key"], "checked", patch["key"]["aspect"]
        elif patch["table"] == "issue":
            # After an undo, only the change itself still has it.
            row = all_issues.get(patch["key"]["id"], {}) | before | after
            kind, aspect = "closed" if after.get("state") == "closed" else "issue", ""
        else:
            continue
        concept_id, word_id = row.get("concept_id", ""), row.get("word_id", "")
        deck_id = row.get("deck_id", "")
        card = deck_id if aspect == "card" else ""
        thing = word_id or concept_id
        key = (kind, card, concept_id if card else "", thing)
        if kind != "checked":
            key += (patch["key"]["id"],)
        if key not in out:
            word, concept = data.words.get(word_id), data.concepts.get(concept_id)
            label, locale = (
                concept.label if concept else "",
                word.locale if word else "",
            )
            if word and not concept:
                found = data.concepts_of(word.id)
                label = ", ".join(data.concepts[c].label for c in found)
            if about := sentence_notes.get(concept_id):
                deck, note = about
                label = sentences.title(deck.kind, note.fields)
                locale = deck.target_locale
            out[key] = {
                "kind": kind,
                "aspects": [],
                "issue": row.get("kind", ""),
                "text": row.get("text", ""),
                "note": "-".join(x for x in (concept_id, word_id) if x),
                "label": label,
                "word": word.text if word else "",
                "audio": word.audio if word else "",
                "locale": locale,
                "deck": deck_id,
            }
        if aspect and aspect not in out[key]["aspects"]:
            out[key]["aspects"].append(aspect)
    return list(out.values())


_SHOWN = {
    "word": ("text", "ipa", "audio", "tts_text"),
    "concept": ("label", "clarification", "picture", "priority"),
    "concept_locale": ("explanation", "no_own_word"),
    "concept_word": ("role",),
    "deck_concept": ("excluded_reason", "keep_separate", "notes"),
    "hint": ("addition", "replacement"),
    "sentence_field": ("value",),
    "sentence_note": ("audio", "position"),
    "sentence_audio": ("audio",),
}
MAX_DETAILS = 60


def _details(data: Data, patches: list[Row]) -> list[Row]:
    """Old and new values that a person understands."""
    out: list[Row] = []
    sentence_notes = _sentence_notes(data)
    for patch in patches:
        table_, key = patch["table"], patch["key"]
        before, after = patch["before"] or {}, patch["after"] or {}
        word = data.words.get(key.get("word_id") or key.get("id", ""))
        concept = data.concepts.get(key.get("concept_id") or key.get("id", ""))
        for name in _SHOWN.get(table_, ()):
            old, new = before.get(name, ""), after.get(name, "")
            if old == new or (not old and not new):
                continue
            if len(out) >= MAX_DETAILS:
                return out
            row = {"field": name, "old": old, "new": new}
            row["concept"] = concept.id if concept else ""
            row["label"] = concept.label if concept else ""
            row["word"] = word.text if word else ""
            row["locale"] = key.get("locale") or (word.locale if word else "")
            row["deck"], row["card"] = key.get("deck_id", ""), key.get("card", "")
            if about := sentence_notes.get(key.get("note_id") or key.get("id", "")):
                deck, note = about
                row["label"] = sentences.title(deck.kind, note.fields)
                row["deck"], row["locale"] = deck.id, deck.target_locale
            if table_ == "sentence_audio":
                row["field"] = f"audio of {key['slot']}"
            if table_ == "sentence_field":
                row["field"] = key["name"]
            out.append(row)
    return out


# ---------------------------------------------------------------- Export and audio list


def export(store: Store) -> Row:
    """The copy for Git. No personal data, except the names for the credits."""
    files = {
        path: data_files.render(content)
        for path, content in data_files.to_files(store.data).items()
    }
    files["credits.json"] = data_files.render(credits(store))
    return {"files": files, "media": store.data.media}


def credits(store: Store) -> dict[str, Any]:
    """Who reviewed or changed a language, for the pages of the decks."""
    data, names = store.data, defaultdict(set)
    rows = store.rows(
        "SELECT DISTINCT a.credit_name AS name, c.word_id AS id FROM checked c "
        "JOIN account a ON a.id = c.account_id WHERE a.credit_name <> '' "
        "UNION SELECT DISTINCT a.credit_name, x.about FROM change c "
        "JOIN change_about x ON x.change_id = c.id "
        "JOIN account a ON a.id = c.account_id "
        "WHERE a.credit_name <> '' AND c.undone_by = ''"
        "UNION SELECT DISTINCT a.credit_name, c.concept_id FROM checked c "
        "JOIN account a ON a.id = c.account_id WHERE a.credit_name <> '' "
        "AND c.concept_id GLOB 's[0-9]*'"
    )
    sentence_notes = _sentence_notes(data)
    for row in rows:
        if word := data.words.get(row["id"]):
            names[word.locale].add(row["name"])
        elif about := sentence_notes.get(row["id"]):
            names[about[0].target_locale].add(row["name"])
    return {k: sorted(v, key=str.lower) for k, v in sorted(names.items())}


def audio_needed(store: Store, locale: str) -> list[Row]:
    """For `al-tools audio`: words without audio, out of date, or marked as wrong."""
    data = store.data
    marked = {
        r["word_id"] or r["concept_id"]
        for r in store.rows(
            "SELECT word_id, concept_id FROM issue WHERE kind = 'audio' AND state = 'open'"
        )
    }
    out = []
    concepts_of = data.concepts_by_word()
    for word in data.words.values():
        used = any(data.links[c][word.id] != RARE for c in concepts_of[word.id])
        if word.locale != locale or not used:
            continue
        reason = (
            "missing"
            if not word.audio
            else "marked"
            if word.id in marked
            else "out of date"
            if word.audio_outdated
            else ""
        )
        if reason:
            out.append(
                {
                    "word": word.id,
                    "text": word.text,
                    "tts_text": word.tts_text,
                    "tts_is_ssml": word.tts_is_ssml,
                    "audio": word.audio,
                    "audio_source": word.audio_source,
                    "reason": reason,
                }
            )
    for deck, note in _sentence_notes(data).values():
        if deck.target_locale != locale or deck.kind == "sound":
            continue
        missing = sentences.missing_audio(deck, note)
        outdated = sentences.outdated_audio(deck, note)
        for slot, text in sentences.recordings(deck.kind, note.fields).items():
            reason = (
                "missing"
                if slot in missing
                else "marked"
                if note.id in marked
                else "out of date"
                if slot in outdated
                else ""
            )
            if reason:
                recording = note.recording(slot)
                out.append(
                    {
                        "sentence_note": note.id,
                        "slot": slot,
                        "text": text,
                        "tts_text": "",
                        "tts_is_ssml": False,
                        "audio": recording.audio,
                        "audio_source": recording.audio_source,
                        "reason": reason,
                    }
                )
    return out
