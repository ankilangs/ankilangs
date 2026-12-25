"""The phrases decks, until their data moves to the web app (docs/changeover.md).

Three files in `src/data/phrases/`: the phrases, their text per language, and their GUID per deck.
They are not in `data.db`: they already have the shape of the new data (ADR-007), so the rules for
hints and merged notes are the same as in the web app.
"""

import csv
import random
import time
from pathlib import Path

from al_tools.app_client import SOURCE, Speak
from al_tools.crowdanki import new_guid
from al_tools.import_csv import ImportReport, csv_rows, hash_audio, import_csv
from al_tools.model import MAIN, Concept, ConceptList, Data, DeckConcept, DeckData, Word
from al_tools.registry import DeckRegistry

LIST_ID, LIST_NAME = "phrases", "Basic phrases"
FOLDER, CONCEPTS, WORDS, NOTES = "phrases", "phrases.csv", "words.csv", "notes.csv"
NOTE_COLUMNS = ["deck", "key", "guid", "notes"]
EXPLANATION = "explanation:"

Decks = dict[str, tuple[str, str]]  # source and target locale by deck ID


def phrase_decks(registry: DeckRegistry) -> Decks:
    return {
        d.deck_id: (d.source_locale, d.target_locale)
        for d in registry.by_type("phrases")
    }


def import_all(
    data_dir: Path, registry: DeckRegistry, audio_dir: Path | None = None
) -> tuple[Data, ImportReport]:
    """All data of the CSV files: words and phrases."""
    words = registry.by_type("625")
    data, report = import_csv(
        data_dir, {d.deck_id: (d.source_locale, d.target_locale) for d in words}
    )
    import_phrases(data, data_dir, phrase_decks(registry))
    if audio_dir:
        hash_audio(data, audio_dir)
    return data, report


def _write(path: Path, columns: list[str], rows: list[dict[str, str]]) -> None:
    with open(path, "w", encoding="utf-8", newline="") as f:
        writer = csv.DictWriter(f, columns, lineterminator="\n")
        writer.writeheader()
        writer.writerows(rows)


def import_phrases(data: Data, data_dir: Path, decks: Decks) -> None:
    """Adds the list, its concepts and words, and the decks to `data`."""
    folder = data_dir / FOLDER
    if not folder.is_dir():
        if decks:
            raise FileNotFoundError(f"No folder {folder} for {', '.join(decks)}")
        return
    ids: dict[str, str] = {}
    first = len(data.concepts) + 1
    for number, row in enumerate(csv_rows(folder / CONCEPTS), first):
        if row["key"] in ids:
            raise ValueError(f"The phrase {row['key']!r} exists twice")
        id_ = ids[row["key"]] = f"c{number:04}"
        concept = data.concepts[id_] = Concept(
            id_,
            label=row["key"],
            clarification=row["clarification"],
            priority=row["priority"],
        )
        for column, text in row.items():
            if column.startswith(EXPLANATION) and text:
                concept.explanations[column.removeprefix(EXPLANATION)] = text
        data.links[id_] = {}
    data.lists[LIST_ID] = ConceptList(LIST_ID, LIST_NAME, list(ids.values()))

    known: dict[tuple[str, str, str], Word] = {}
    for row in csv_rows(folder / WORDS):
        identity = row["locale"], row["text"], row["ipa"]
        word = known.get(identity)
        if word is None:
            word = Word(f"w{len(data.words) + 1:05}", *identity)
            word.ipa_for = word.text if word.ipa else ""
            known[identity] = data.words[word.id] = word
        if row["audio"] and not word.audio:
            word.audio, word.audio_source = row["audio"], row["audio source"]
            word.audio_for = word.text
        if row["tts text"] and not word.tts_text:
            word.tts_text = row["tts text"]
            word.tts_is_ssml = row["tts text"].startswith("<speak>")
        data.links[ids[row["key"]]][word.id] = MAIN

    for deck_id, (source, target) in decks.items():
        data.decks[deck_id] = DeckData(deck_id, LIST_ID, source, target)
    for row in csv_rows(folder / NOTES):
        deck = data.decks.get(row["deck"])
        if deck is None:
            continue
        deck.guids[ids[row["key"]], ""] = row["guid"]
        if row["notes"]:
            deck.concepts[ids[row["key"]]] = DeckConcept(notes=row["notes"])


def ensure_guids(data_dir: Path, decks: Decks) -> int:
    """New phrases get a GUID in every deck, which must stay the same forever."""
    path = data_dir / FOLDER / NOTES
    rows = csv_rows(path) if path.is_file() else []
    known = {(r["deck"], r["key"]) for r in rows}
    new = [
        {"deck": deck, "key": row["key"], "guid": new_guid(), "notes": ""}
        for deck in decks
        for row in csv_rows(data_dir / FOLDER / CONCEPTS)
        if (deck, row["key"]) not in known
    ]
    if new:
        _write(path, NOTE_COLUMNS, rows + new)
    return len(new)


def make_phrase_audio(
    data_dir: Path,
    locale: str,
    audio_folder: Path,
    voices: list[str],
    speak: Speak,
    limit: int | None = None,
    delay: float = 1.0,
    seed: int | str = 42,
) -> int:
    """Makes the missing audio. Phrases with the same text get the same file."""
    path = data_dir / FOLDER / WORDS
    if not path.is_file():
        return 0
    rng = random.Random(None if seed == "random" else seed)
    rows = csv_rows(path)
    numbers = {
        r["key"]: n for n, r in enumerate(csv_rows(data_dir / FOLDER / CONCEPTS), 1)
    }
    groups: dict[str, list[dict[str, str]]] = {}
    for row in rows:
        if row["locale"] == locale:
            groups.setdefault(row["text"], []).append(row)
    needed = [g for g in groups.values() if not all(r["audio"] for r in g)][:limit]
    audio_folder.mkdir(parents=True, exist_ok=True)
    for count, group in enumerate(needed, 1):
        done = next((r for r in group if r["audio"]), None)
        if done is None:
            done = group[0]
            voice = rng.choice(voices)
            text = done["tts text"] or done["text"]
            print(f"{count} of {len(needed)}: {done['text']}")
            content = speak(text, text.startswith("<speak>"), voice)
            name = f"al_{locale}_phrase_{numbers[done['key']]:03}.mp3"
            (audio_folder / name).write_bytes(content)
            done["audio"], done["audio source"] = name, SOURCE + voice
        for row in group:
            row["audio"], row["audio source"] = done["audio"], done["audio source"]
        _write(path, list(rows[0]), rows)  # after every file: an error loses nothing
        if count < len(needed):
            time.sleep(delay)
    return len(needed)


def phrase_status(data_dir: Path, locale: str) -> tuple[int, int]:
    """Percentage of the phrases with text, and with audio."""
    folder = data_dir / FOLDER
    if not folder.is_dir():
        return 0, 0
    total = len(csv_rows(folder / CONCEPTS)) or 1
    rows = [r for r in csv_rows(folder / WORDS) if r["locale"] == locale]
    return (
        100 * sum(bool(r["text"]) for r in rows) // total,
        100 * sum(bool(r["audio"]) for r in rows) // total,
    )
