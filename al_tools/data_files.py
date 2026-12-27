"""The JSON files in src/data: a copy of the public data of the web app (design section 7).

One line per concept, word and note, in a fixed order, so that a Git diff shows only real changes.
"""

import json
from pathlib import Path
from typing import Any

from al_tools.model import (
    ROLES,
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
from al_tools.sentences import KINDS, outdated_audio, spoken

Files = dict[str, Any]  # path below src/data: content
CONCEPTS_FILE = "concepts.json"
FOLDERS = ("words", "decks", "sentences")
CONTAINERS = ("concepts", "lists", "notes")


def _filled(**values: Any) -> dict[str, Any]:
    return {k: v for k, v in values.items() if v}


def to_files(data: Data) -> Files:
    files: Files = {
        CONCEPTS_FILE: {
            "concepts": {
                c.id: _filled(
                    label=c.label,
                    clarification=c.clarification,
                    picture=c.picture,
                    picture_source=c.picture_source,
                    priority=c.priority,
                    explanations=dict(sorted(c.explanations.items())),
                    no_own_word=sorted(c.no_own_word),
                )
                for _, c in sorted(data.concepts.items())
            },
            "lists": {
                x.id: {"name": x.name, "concepts": sorted(x.concepts)}
                for _, x in sorted(data.lists.items())
            },
        }
    }
    concepts = data.concepts_by_word()
    for locale in data.locales:
        words = files[f"words/{locale}.json"] = {}
        for id_, w in sorted(data.words.items()):
            if w.locale != locale:
                continue
            roles = {
                role: [c for c in concepts[id_] if data.links[c][id_] == role]
                for role in ROLES
            }
            checked = [
                a for a in ("audio", "ipa") if Check(a, word=id_) in data.checked
            ]
            checked += [
                c for c in concepts[id_] if Check("word", c, id_) in data.checked
            ]
            words[id_] = _filled(
                text=w.text,
                **roles,
                ipa=w.ipa,
                ipa_for=w.ipa_for if w.ipa_outdated else "",
                audio=w.audio,
                audio_for=w.audio_for if w.audio_outdated else "",
                audio_source=w.audio_source,
                sha256=data.media.get(w.audio, ""),
                tts_text=w.tts_text,
                tts_is_ssml=w.tts_is_ssml,
                checked=checked,
            )
    for id_, deck in sorted(data.decks.items()):
        files[f"decks/{id_}.json"] = _deck(data, deck)
    for id_, sentences in sorted(data.sentence_decks.items()):
        files[f"sentences/{id_}.json"] = _sentence_deck(data, sentences)
    return files


def _recording(data: Data, r: Recording, outdated: bool) -> dict[str, Any]:
    return _filled(
        audio=r.audio,
        audio_for=r.audio_for if outdated else "",
        audio_source=r.audio_source,
        sha256=data.media.get(r.audio, ""),
    )


def _sentence_deck(data: Data, deck: SentenceDeck) -> dict[str, Any]:
    return {
        "kind": deck.kind,
        "name": deck.name,
        "source_locale": deck.source_locale,
        "target_locale": deck.target_locale,
        "notes": {
            id_: _filled(
                guid=n.guid,
                **{k: n.fields.get(k, "") for k in KINDS[deck.kind]},
                **_recording(data, n.recording(), "" in outdated_audio(deck, n)),
                more_audio={
                    slot: _recording(data, r, slot in outdated_audio(deck, n))
                    for slot, r in sorted(n.more_audio.items())
                    if r.audio
                },
                checked=Check("card", id_, deck=deck.id) in data.checked,
            )
            for id_, n in deck.notes.items()  # the order of learning
        },
    }


def _deck(data: Data, deck: DeckData) -> dict[str, Any]:
    notes: dict[str, dict[str, Any]] = {}
    for (concept, word), guid in deck.guids.items():
        notes.setdefault(_key(concept, word), {})["guid"] = guid
    for (concept, word, card), hint in deck.hints.items():
        content = _filled(addition=hint.addition, replacement=hint.replacement)
        if content:
            entry = notes.setdefault(_key(concept, word), {})
            entry.setdefault("hints", {})[card] = content
    for concept, special in deck.concepts.items():
        if special:
            notes.setdefault(concept, {}).update(
                _filled(
                    excluded=special.excluded_reason,
                    keep_separate=special.keep_separate,
                    notes=special.notes,
                )
            )
    for check in data.checked:
        if check.aspect == "card" and check.deck == deck.id:
            notes.setdefault(_key(check.concept, check.word), {})["checked"] = True
    order = ("guid", "excluded", "keep_separate", "hints", "notes", "checked")
    return {
        **_filled(
            list=deck.list,
            source_locale=deck.source_locale,
            target_locale=deck.target_locale,
            builds_on=deck.builds_on,
        ),
        "notes": {
            key: {k: _sorted(note[k]) for k in order if k in note}
            for key, note in sorted(notes.items())
        },
    }


def _sorted(value: Any) -> Any:
    return dict(sorted(value.items())) if isinstance(value, dict) else value


def _key(concept: str, word: str) -> str:
    return f"{concept} {word}".strip()


def _concept_word(key: str) -> tuple[str, str]:
    concept, _, word = key.partition(" ")
    return concept, word


def from_files(files: Files) -> Data:
    data = Data()
    for id_, c in files[CONCEPTS_FILE]["concepts"].items():
        no_own_word = set(c.pop("no_own_word", []))
        data.concepts[id_] = Concept(id_, **c, no_own_word=no_own_word)
        data.links[id_] = {}
    for id_, x in files[CONCEPTS_FILE]["lists"].items():
        data.lists[id_] = ConceptList(id_, x["name"], x["concepts"])
    for path, content in files.items():
        folder, _, name = path.removesuffix(".json").partition("/")
        if folder == "words":
            for id_, w in content.items():
                _add_word(data, id_, name, w)
        elif folder == "decks":
            _add_deck(data, name, content)
        elif folder == "sentences":
            _add_sentence_deck(data, name, content)
    return data


def _add_sentence_deck(data: Data, id_: str, content: dict[str, Any]) -> None:
    names = ("kind", "name", "source_locale", "target_locale")
    deck = data.sentence_decks[id_] = SentenceDeck(id_, *(content[n] for n in names))
    for note_id, n in content["notes"].items():
        fields = {k: n[k] for k in KINDS[deck.kind] if k in n}
        found = {}
        for slot, r in {"": n, **n.get("more_audio", {})}.items():
            if audio := r.get("audio", ""):
                said = r.get("audio_for", spoken(deck.kind, fields, slot))
                found[slot] = Recording(audio, said, r.get("audio_source", ""))
                data.media[audio] = r.get("sha256", "")
        main = found.pop("", Recording())
        deck.notes[note_id] = SentenceNote(
            note_id, n["guid"], fields, *vars(main).values(), more_audio=found
        )
        if n.get("checked"):
            data.checked.add(Check("card", note_id, deck=id_))


def _add_word(data: Data, id_: str, locale: str, w: dict[str, Any]) -> None:
    text, ipa, audio = w["text"], w.get("ipa", ""), w.get("audio", "")
    data.words[id_] = Word(
        id_,
        locale,
        text,
        ipa=ipa,
        ipa_for=w.get("ipa_for", text) if ipa else "",
        audio=audio,
        audio_for=w.get("audio_for", text) if audio else "",
        audio_source=w.get("audio_source", ""),
        tts_text=w.get("tts_text", ""),
        tts_is_ssml=w.get("tts_is_ssml", False),
    )
    if audio:
        data.media[audio] = w.get("sha256", "")
    for role in ROLES:
        for concept in w.get(role, []):
            data.links[concept][id_] = role
    for checked in w.get("checked", []):
        aspect = checked in ("audio", "ipa")
        data.checked.add(
            Check(checked, word=id_) if aspect else Check("word", checked, id_)
        )


def _add_deck(data: Data, id_: str, content: dict[str, Any]) -> None:
    deck = data.decks[id_] = DeckData(
        id_,
        content["list"],
        content["source_locale"],
        content["target_locale"],
        content.get("builds_on", ""),
    )
    for key, note in content["notes"].items():
        concept, word = _concept_word(key)
        if "guid" in note:
            deck.guids[concept, word] = note["guid"]
        for card, hint in note.get("hints", {}).items():
            deck.hints[concept, word, card] = Hint(**hint)
        special = DeckConcept(
            note.get("excluded", ""),
            note.get("keep_separate", False),
            note.get("notes", ""),
        )
        if special:
            deck.concepts[concept] = special
        if note.get("checked"):
            data.checked.add(Check("card", concept, word, id_))


def render(content: dict[str, Any]) -> str:
    """JSON with one line per concept, word and note."""

    def block(value: dict[str, Any], pad: str) -> str:
        lines = []
        for key, item in value.items():
            nested = key in CONTAINERS and isinstance(item, dict) and item
            text = (
                block(item, pad + "  ")
                if nested
                else json.dumps(item, ensure_ascii=False)
            )
            lines.append(f"{pad}{json.dumps(key)}: {text}")
        return "{\n" + ",\n".join(lines) + "\n" + pad[2:] + "}"

    return block(content, "  ") + "\n"


def write(data_dir: Path, files: Files) -> list[str]:
    """Write the files, remove old ones. Returns the paths that changed."""
    changed = []
    for folder in FOLDERS:
        for old in (data_dir / folder).glob("*.json"):
            if f"{folder}/{old.name}" not in files:
                old.unlink()
                changed.append(f"{folder}/{old.name}")
    for path, content in files.items():
        target, text = data_dir / path, render(content)
        if not target.is_file() or target.read_text(encoding="utf-8") != text:
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_text(text, encoding="utf-8")
            changed.append(path)
    return sorted(changed)


def read(data_dir: Path) -> Data:
    paths = [Path(CONCEPTS_FILE)]
    paths += [
        p.relative_to(data_dir)
        for folder in FOLDERS
        for p in sorted((data_dir / folder).glob("*.json"))
    ]
    return from_files(
        {p.as_posix(): json.loads((data_dir / p).read_text("utf-8")) for p in paths}
    )
