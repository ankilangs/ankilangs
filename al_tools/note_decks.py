"""The Anki notes of decks with their own notes: sentences, letters, sounds and pairs.

The web app and `al-tools build` both use this, so the preview shows what Anki shows.
"""

import hashlib
import json
import re
from collections.abc import Callable
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

from al_tools import alphabet, ipa, sentences
from al_tools.crowdanki import load_note_model
from al_tools.model import PRIORITIES, RTL_LOCALES, Data, SentenceDeck

Model = dict[str, Any]
FOLDERS = {
    "word": "sentences/word",
    "gap": "sentences/gap",
    "letter": "alphabet",
    "sound": "ipa",
    "pair": "minimal_pairs",
}
SOURCE_FIELD = "Source & License"  # a new recording gets a new name, that is enough
IPA_FONT = "note_models/ipa/fonts/_al_ipa_regular.woff2"


@dataclass
class Rendered:
    fields: list[str] = field(default_factory=list)  # empty after an error
    error: str = ""
    cards: list[str] = field(default_factory=list)
    texts: int = 1  # how many texts a card shows, another one from day to day
    content: str = ""  # hash of what a learner sees

    @property
    def media(self) -> set[str]:
        return set(re.findall(r"\[sound:(.+?)\]", "".join(self.fields)))


def note_model(
    source_dir: Path, deck: SentenceDeck, uuid: str = "", name: str = ""
) -> Model:
    root = source_dir / "note_models"
    locales = (deck.source_locale, deck.target_locale)
    labels: dict[str, str] | None = None
    css = None
    if deck.kind in sentences.CARD_TYPES:
        labels = sentences.labels(deck)
        styles = (root / "vocabulary/style.css", root / "sentences/style.css")
        css = "".join(s.read_text(encoding="utf-8") for s in styles)
    elif deck.kind == "letter":
        labels = alphabet.labels(*locales)
    elif deck.kind == "sound":
        labels = ipa.labels(*locales)
    folder = root / FOLDERS[deck.kind]
    model = load_note_model(
        folder, uuid, name, labels, css=css, rotate=root / "rotate.js"
    )
    if deck.kind == "letter":
        direction = "rtl" if deck.target_locale in RTL_LOCALES else "ltr"
        style = model["css"].replace("%SCRIPT_FONT%", alphabet.FONTS[locales[1]])
        model["css"] = style.replace("%DIRECTION%", direction)
    return model


def fonts(source_dir: Path, deck: SentenceDeck) -> dict[str, Path]:
    root = source_dir / "note_models"
    if deck.kind == "letter":
        names = (alphabet.FONTS[deck.target_locale], "_al_alphabet_latin.woff2")
        files = [root / "alphabet/fonts" / n for n in names]
    elif deck.kind == "sound":
        files = list((root / "ipa/fonts").glob("_*.woff2"))
    else:
        files = [source_dir / IPA_FONT]
    return {f.name: f for f in files}


def tags(kind: str, fields: dict[str, str]) -> list[str]:
    own = fields.get("tags", "").split()
    if kind == "pair":
        return own
    out = [f"AnkiLangs::{t}" for t in own]
    if kind == "letter":
        group = fields["group"].replace(" ", "_").capitalize()
        out.append(f"AnkiLangs::Alphabet::{group}")
    if priority := fields.get("priority"):
        out.append(f"AnkiLangs::Priority::{PRIORITIES[priority]}")
    return out


def _hash(value: Any) -> str:
    text = json.dumps(value, ensure_ascii=False, sort_keys=True)
    return hashlib.sha256(text.encode()).hexdigest()[:16]


def render(data: Data, deck: SentenceDeck, model: Model) -> dict[str, Rendered]:
    """All notes, in their order. The letters depend on the letters before."""
    names = [f["name"] for f in model["flds"]]
    make = _maker(data, deck, names)
    out = {}
    for id_, note in deck.notes.items():
        try:
            if error := " ".join(sentences.note_error(deck.kind, note.fields)).strip():
                raise ValueError(error)
            fields = make(id_)
        except ValueError as e:
            out[id_] = Rendered(error=str(e))
            continue
        done = out[id_] = Rendered(fields)
        if deck.kind in sentences.CARD_TYPES:
            done.cards = sentences.cards(deck.kind, note.fields)
            done.texts = len(sentences.sentences_of(note.fields)) or 1
            done.content = sentences.content(note)
            continue
        values = dict(zip(names, fields, strict=True))
        done.cards = _cards(model, fields)
        if values.get("Ask Shapes"):
            shapes = [v for k, v in values.items() if k.startswith("Shape ") and v]
            done.texts = len(shapes)
        done.content = _hash(
            {k: v for k, v in values.items() if v and k != SOURCE_FIELD}
        )
    return out


def _cards(model: Model, fields: list[str]) -> list[str]:
    needs = {ord_: wanted for ord_, _, wanted in model["req"]}
    return [
        t["name"]
        for t in model["tmpls"]
        if t["ord"] not in needs or any(fields[i] for i in needs[t["ord"]])
    ]


def _maker(
    data: Data, deck: SentenceDeck, names: list[str]
) -> Callable[[str], list[str]]:
    notes = deck.notes
    if deck.kind == "letter":
        letters = alphabet.Letters(
            deck,
            ipa.examples_from_data(data, deck.target_locale),
            ipa.examples_from_data(data, deck.source_locale),
        )
        return lambda id_: letters.fields(notes[id_])
    if deck.kind == "sound":
        words = ipa.examples_from_data(data, deck.target_locale)
        return lambda id_: ipa.sound_fields(deck.source_locale, notes[id_], words)
    if deck.kind == "pair":
        return lambda id_: sentences.pair_fields(notes[id_])

    def sentence(id_: str) -> list[str]:
        fields = sentences.anki_fields(deck, notes[id_])
        return [fields[n] for n in names]

    return sentence
