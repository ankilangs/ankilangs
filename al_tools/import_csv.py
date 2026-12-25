"""Makes the concept model from the CSV files (`al-tools import-csv`, design section 8).

Until the web app is the source, this can run many times. It never changes the CSV files.
"""

import csv
import hashlib
import io
import re
import unicodedata
from collections import Counter, defaultdict
from dataclasses import dataclass, field
from pathlib import Path

from al_tools.cards import has_several_words, make_notes
from al_tools.model import (
    CARDS,
    MAIN,
    Concept,
    ConceptList,
    Data,
    DeckConcept,
    DeckData,
    Hint,
    Word,
)

LIST_ID, LIST_NAME = "625_words", "625 words"
ENGLISH = "en_us"


@dataclass
class ImportReport:
    different_ipa: list[str] = field(default_factory=list)
    several_words: list[str] = field(default_factory=list)
    unused_audio: list[str] = field(default_factory=list)
    merged_hints: list[str] = field(default_factory=list)
    foreign_hints: list[str] = field(default_factory=list)


def csv_rows(path: Path) -> list[dict[str, str]]:
    """Rows as Unicode NFC, like Anki: the same letter then always has the same code."""
    text = unicodedata.normalize("NFC", path.read_text(encoding="utf-8"))
    return list(csv.DictReader(io.StringIO(text, newline="")))


def _plain(text: str) -> str:
    """The CSV files have HTML line breaks and links. The new data has only text."""
    text = re.sub(r"<br\s*/?>", "\n", text)
    text = re.sub(r'<a href="([^"]*)">[^<]*</a>', r"\1", text)
    if "<" in text:
        raise ValueError(f"Unexpected HTML: {text}")
    return text


def _file_name(text: str) -> str:
    found = re.search(r"\[sound:(.+?)\]|<img src=['\"](.+?)['\"]", text)
    return next((g for g in found.groups() if g), "") if found else ""


def _concept_id(number: int) -> str:
    return f"c{number:04}"


def is_gender_pair(text: str) -> bool:
    """`el actor / la actriz`, `nosotros / nosotras`."""
    parts = re.split(r"\s*[;/]\s*", text)
    if len(parts) != 2:
        return False
    first, second = parts
    if first.split()[0] in ("el", "o") and second.split()[0] in ("la", "a"):
        same_start = first.split()[-1][:3] == second.split()[-1][:3]
        return same_start
    return first[:-2] == second[:-2] and first[-2:] in ("os", "to", "do")


def import_csv(
    data_dir: Path, decks: dict[str, tuple[str, str]], audio_dir: Path | None = None
) -> tuple[Data, ImportReport]:
    """
    Args:
        decks: source and target locale by deck ID, only decks of this word list
        audio_dir: folder with a folder of audio files per language, to hash the files
    """
    data, report = Data(), ImportReport()
    ids: dict[str, str] = {}
    pictures = {r["key"]: r for r in csv_rows(data_dir / "625_words-pictures.csv")}
    for row in csv_rows(data_dir / "625_words-vocabulary.csv"):
        id_ = ids[row["key"]] = _concept_id(len(ids) + 1)
        picture = pictures.get(row["key"], {})
        data.concepts[id_] = Concept(
            id_,
            label=row["key"],
            clarification=row["clarification"],
            picture=_file_name(picture.get("picture", "")),
            picture_source=_plain(picture.get("picture source", "")),
        )
        data.links[id_] = {}
    data.lists[LIST_ID] = ConceptList(LIST_ID, LIST_NAME, list(ids.values()))
    _import_words(data, report, data_dir, ids)
    old_hints = _import_decks(data, data_dir, ids, decks)
    _import_hints(data, report, old_hints)
    if audio_dir:
        _hash_audio(data, audio_dir)
    return data, report


def _import_words(
    data: Data, report: ImportReport, data_dir: Path, ids: dict[str, str]
) -> None:
    overrides = {}
    if (path := data_dir / "tts_overrides.csv").is_file():
        for row in csv_rows(path):
            overrides[row["key"], row["locale"]] = row
    for path in sorted(data_dir.glob("625_words-base-*.csv")):
        locale = path.stem.split("-")[-1]
        short = locale.split("_")[0]
        known: dict[tuple[str, str], Word] = {}
        for row in csv_rows(path):
            text = row[f"text:{short}"]
            if not text:
                continue
            ipa, concept = row[f"ipa:{short}"], ids[row["key"]]
            audio = _file_name(row[f"audio:{short}"])
            word = known.get((text, ipa))
            if word is None:
                word = Word(f"w{len(data.words) + 1:05}", locale, text, ipa)
                word.ipa_for = text if ipa else ""
                if any(t == text for t, _ in known):
                    report.different_ipa.append(f"{locale}: {text}")
                known[text, ipa] = data.words[word.id] = word
                if has_several_words(text) and not is_gender_pair(text):
                    report.several_words.append(f"{locale}: {text}")
            if audio and not word.audio:
                word.audio, word.audio_for = audio, text
                word.audio_source = _plain(row[f"audio source:{short}"])
            elif audio and audio != word.audio:
                report.unused_audio.append(audio)
            override = overrides.get((row["key"], locale))
            if override and override["tts_text"] != text and not word.tts_text:
                word.tts_text = override["tts_text"]
                word.tts_is_ssml = override["is_ssml"] == "1"
            data.links[concept][word.id] = MAIN


OldHints = dict[tuple[str, str, str], str]  # deck, concept, card


def _import_decks(
    data: Data, data_dir: Path, ids: dict[str, str], decks: dict[str, tuple[str, str]]
) -> OldHints:
    hints: OldHints = {}
    for deck_id, (source, target) in decks.items():
        deck = data.decks[deck_id] = DeckData(deck_id, LIST_ID, source, target)
        for row in csv_rows(data_dir / f"625_words-from-{source}-to-{target}.csv"):
            concept = ids[row["key"]]
            if row["guid"]:
                deck.guids[concept, ""] = row["guid"]
            if row["notes"]:
                deck.concepts[concept] = DeckConcept(notes=_plain(row["notes"]))
            for card in CARDS:
                if text := _plain(row[f"{card.lower()} hint"]):
                    hints[deck_id, concept, card] = text
    return hints


def _import_hints(data: Data, report: ImportReport, old: OldHints) -> None:
    """The most frequent hint of a concept is its explanation. Others stay as replacements."""
    counts: dict[tuple[str, str], Counter[str]] = defaultdict(Counter)
    english = {t for (d, _, _), t in old.items() if _source(data, d) == ENGLISH}
    for (deck_id, concept, _), text in old.items():
        source = _source(data, deck_id)
        if source != ENGLISH and text in english:
            entry = f"{deck_id}: {data.concepts[concept].label}: {text}"
            if entry not in report.foreign_hints:
                report.foreign_hints.append(entry)
            continue
        counts[concept, source][text] += 1
    for (concept, source), texts in counts.items():
        best = min(texts, key=lambda t: (-texts[t], len(t), t))
        data.concepts[concept].explanations[source] = best

    foreign = set(report.foreign_hints)
    for deck_id, deck in data.decks.items():
        for note in make_notes(data, deck_id):
            for card in CARDS:
                texts = [
                    t for c in note.concepts if (t := old.get((deck_id, c, card), ""))
                ]
                if len(note.concepts) > 1:
                    if texts and card not in note.same_question:
                        labels = ", ".join(
                            data.concepts[c].label for c in note.concepts
                        )
                        report.merged_hints.append(f"{deck_id}: {labels} ({card})")
                    continue
                label = data.concepts[note.concept].label
                if not texts or texts[0] == note.hints.get(card, ""):
                    continue
                wrong_language = f"{deck_id}: {label}: {texts[0]}" in foreign
                if wrong_language and note.hints.get(card):
                    continue
                key = (note.concept, "", card)
                deck.hints[key] = Hint(replacement=texts[0])


def _source(data: Data, deck_id: str) -> str:
    return data.decks[deck_id].source_locale


def _hash_audio(data: Data, audio_dir: Path) -> None:
    files = {f.name: f for f in audio_dir.rglob("*.mp3")}
    for word in data.words.values():
        if not word.audio:
            continue
        if word.audio not in files:
            raise FileNotFoundError(f"No audio file {word.audio} for {word.text}")
        content = files[word.audio].read_bytes()
        data.media[word.audio] = hashlib.sha256(content).hexdigest()
