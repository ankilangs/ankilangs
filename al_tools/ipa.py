"""The decks for the sounds of a language and their IPA symbols.

`src/data/ipa/<source>-to-<target>.csv` has one row per sound. The example words are keys of the 625
words, so text, IPA and recording come from there, and a better recording also gets into this deck.
"""

import csv
import re
from dataclasses import dataclass
from pathlib import Path

from al_tools.crowdanki import CrowdAnkiNote, new_guid
from al_tools.i18n import get_card_type_name, get_language_name, get_ui_string
from al_tools.import_csv import csv_rows
from al_tools.model import PRIORITIES, Data
from al_tools.registry import Deck

TEMPLATES = ("Symbol", "Listening", "Reading")
KNOWN_SOUND = "3"  # priority of sounds that the learner can already say


@dataclass(frozen=True)
class Example:
    text: str
    ipa: str
    audio: str  # file name
    source: str


Examples = dict[str, Example]  # by key of the 625 words


def labels(source_locale: str, target_locale: str) -> dict[str, str]:
    language = get_language_name(source_locale, target_locale)
    return {
        t: f"{language} | {get_card_type_name(source_locale, f'ipa_{t.lower()}')}"
        for t in TEMPLATES
    }


def examples_from_csv(data_dir: Path, locale: str) -> Examples:
    short = locale.split("_")[0]
    return {
        row["key"]: Example(
            row[f"text:{short}"],
            row[f"ipa:{short}"],
            row[f"audio:{short}"].removeprefix("[sound:").removesuffix("]"),
            row[f"audio source:{short}"],
        )
        for row in csv_rows(data_dir / f"625_words-base-{locale}.csv")
    }


def examples_from_data(data: Data, locale: str) -> Examples:
    out = {}
    for concept in data.concepts.values():
        if word := data.main_word(concept.id, locale):
            source = word.audio_source.replace("\n", "<br>")
            out[concept.label] = Example(word.text, word.valid_ipa, word.audio, source)
    return out


def mark(ipa: str, symbol: str, html: str) -> str:
    """Puts `html` in the place of the symbol: `/lə vɛ̃/` and /ɛ̃/.

    Only the last word counts, not the article before it. A vowel with a tilde is another sound than
    the one without.
    """
    article, space, word = ipa.rpartition(" ")
    pattern = re.escape(symbol) + "(?!\u0303)"
    if len(re.findall(pattern, word)) != 1:
        raise ValueError(f"/{symbol}/ must be once in {ipa}")
    return article + space + re.sub(pattern, html, word)


def _path(data_dir: Path, deck: Deck) -> Path:
    return data_dir / "ipa" / f"{deck.source_locale}-to-{deck.target_locale}.csv"


def ensure_guids(data_dir: Path, deck: Deck) -> int:
    """New sounds get a GUID, which must stay the same forever."""
    path = _path(data_dir, deck)
    rows = csv_rows(path)
    new = [r for r in rows if not r["guid"]]
    for row in new:
        row["guid"] = new_guid()
    if new:
        with open(path, "w", encoding="utf-8", newline="") as f:
            writer = csv.DictWriter(f, list(rows[0]), lineterminator="\n")
            writer.writeheader()
            writer.writerows(rows)
    return len(new)


def ipa_notes(
    data_dir: Path, deck: Deck, examples: Examples, tags: list[str]
) -> tuple[list[CrowdAnkiNote], set[str]]:
    """The notes, in the order of the file, and the names of their audio files."""
    notes, media = [], set()
    for row in csv_rows(_path(data_dir, deck)):
        symbol, sources = row["symbol"], []
        known = row["priority"] == KNOWN_SOUND
        fields = [symbol, "", row["sound"]]
        spellings = f"<b>{row['spellings']}</b>"
        fields.append(get_ui_string(deck.source_locale, "usual_spellings", spellings))
        fields.append(row["tip"])
        for number in "123":
            key = row[f"word {number}"]
            word = examples.get(key)
            if word is None or not word.ipa or not word.audio:
                raise ValueError(
                    f"{deck.deck_id}, /{symbol}/: {key!r} is not a word with IPA and audio"
                )
            ipa = mark(word.ipa, symbol, f"<b>{symbol}</b>")
            fields += [word.text, ipa, f"[sound:{word.audio}]"]
            if number == "1":
                # It is no exercise to hear a sound that English also has.
                question = mark(word.ipa, symbol, '<span class="gap">?</span>')
                fields.append("" if known else question)
            media.add(word.audio)
            sources.append(word.source)
        fields.append("Audio:<br>" + "<br><br>".join(dict.fromkeys(sources)))
        priority = f"AnkiLangs::Priority::{PRIORITIES[row['priority']]}"
        notes.append(
            CrowdAnkiNote(row["guid"], fields, deck.note_model_uuid, [*tags, priority])
        )
    return notes, media
