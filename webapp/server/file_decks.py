"""Decks made from files in Git: letters, sounds, minimal pairs.

The app shows them, and people can check them and comment on them. Only a change of the files edits them.
"""

import hashlib
import json
import re
from dataclasses import dataclass, field
from pathlib import Path

from al_tools.build import FILE_DECK_TYPES, file_content
from al_tools.model import Data
from al_tools.registry import Deck, DeckRegistry
from webapp.server.db import Row

NOT_CHECKED = "Source & License"  # a field that is no content


@dataclass
class FileNote:
    id: str
    title: str
    subtitle: str
    fields: list[str]
    cards: list[str]
    texts: int  # how many texts a card shows, another one from day to day
    content: str


@dataclass
class FileDeck:
    deck: Deck
    model: Row = field(default_factory=dict)
    notes: dict[str, FileNote] = field(default_factory=dict)
    error: str = ""


class FileDecks:
    def __init__(self, source_dir: Path, decks_file: Path) -> None:
        self.source_dir = source_dir
        decks = DeckRegistry(decks_file).all() if decks_file.is_file() else []
        self.decks = {d.deck_id: d for d in decks if d.deck_type in FILE_DECK_TYPES}

    def load(self, deck_id: str, data: Data) -> FileDeck:
        """The examples come from the words of the app, so the notes change with them."""
        deck = self.decks[deck_id]

        def has_audio(name: str) -> bool:
            return name in data.media or self.audio(name) is not None

        folder = self.source_dir / "data"
        try:
            (model,), notes, _ = file_content(
                deck, data, folder, self.source_dir, has_audio
            )
        except ValueError as e:
            # For example, a corrected word has a letter that comes too early.
            return FileDeck(deck, error=str(e))
        names = [f["name"] for f in model["flds"]]
        found = [_note(deck, model, names, n.guid, n.fields) for n in notes]
        return FileDeck(deck, _model(model, names), {n.id: n for n in found})

    def audio(self, name: str) -> Path | None:
        """Only these decks have audio that is not in the app."""
        return next(self.source_dir.glob(f"media/audio/*/{name}"), None)

    def font(self, name: str) -> Path | None:
        return next(self.source_dir.glob(f"note_models/*/fonts/{name}"), None)


def _without_scripts(html: str) -> str:
    """They do not run in the preview. The page shows the changing texts itself."""
    return re.sub(r"<script>.*?</script>", "", html, flags=re.DOTALL)


def _model(model: Row, names: list[str]) -> Row:
    return {
        "css": model["css"],
        "fields": names,
        "templates": {
            t["name"]: {
                "front": _without_scripts(t["qfmt"]),
                "back": _without_scripts(t["afmt"]),
            }
            for t in model["tmpls"]
        },
    }


def _note(
    deck: Deck, model: Row, names: list[str], guid: str, fields: list[str]
) -> FileNote:
    values = dict(zip(names, fields, strict=True))
    needs = {ord_: wanted for ord_, _, wanted in model["req"]}
    cards = [
        t["name"]
        for t in model["tmpls"]
        if t["ord"] not in needs or any(fields[i] for i in needs[t["ord"]])
    ]
    title, subtitle = fields[0], ""
    if deck.deck_type == "alphabet":
        subtitle = values["Romanization"]
    elif deck.deck_type == "ipa":
        title = f"/{title}/"
    else:
        title = f"{values['Text1']} / {values['Text2']}"
    shapes = [v for k, v in values.items() if k.startswith("Shape ") and v]
    seen = {k: v for k, v in values.items() if v and k != NOT_CHECKED}
    dumped = json.dumps(seen, ensure_ascii=False, sort_keys=True)
    return FileNote(
        id="f" + hashlib.sha256((guid or title).encode()).hexdigest()[:12],
        title=title,
        subtitle=subtitle,
        fields=fields,
        cards=cards,
        texts=len(shapes) if values.get("Ask Shapes") else 1,
        content=hashlib.sha256(dumped.encode()).hexdigest()[:16],
    )
