"""Builds the decks from the data (`al-tools build`)."""

from pathlib import Path
from typing import Any

import yaml

from al_tools import data_files, note_decks, sentences
from al_tools.cards import SMALL_NOTE_CARDS, deck_notes, note_fields
from al_tools.crowdanki import (
    CrowdAnkiNote,
    deck_json,
    load_note_model,
    write_deck,
)
from al_tools.filenames import locale_folder
from al_tools.i18n import get_card_type_name, get_language_name
from al_tools.model import PRIORITIES, Data
from al_tools.registry import Deck, DeckRegistry

CARD_TYPES = ("Pronunciation", "Spelling", "Listening", "Reading")


def card_labels(source_locale: str, target_locale: str) -> dict[str, str]:
    language = get_language_name(source_locale, target_locale)
    return {
        card: f"{language} | {get_card_type_name(source_locale, card.lower())}"
        for card in CARD_TYPES
    }


def _ipa_font(source_dir: Path) -> dict[str, Path]:
    """The font that the style of the vocabulary cards uses for IPA."""
    name = "_al_ipa_regular.woff2"
    return {name: source_dir / "note_models/ipa/fonts" / name}


Content = tuple[list[dict[str, Any]], list[CrowdAnkiNote], dict[str, Path]]


def _tags(deck: Deck, priority: str) -> list[str]:
    tags = [f"AnkiLangs::{deck.target_locale.split('_')[0].upper()}"]
    if priority:
        tags.append(f"AnkiLangs::Priority::{PRIORITIES[priority]}")
    return tags


def _from_concepts(data: Data, deck: Deck, source_dir: Path) -> Content:
    notes = deck_notes(data, deck.deck_id)
    if missing := [n.target_text for n in notes if not n.guid]:
        raise ValueError(f"{deck.deck_id}: no GUID for {', '.join(missing)}")
    labels = card_labels(deck.source_locale, deck.target_locale)
    templates = source_dir / "note_models/vocabulary"
    models = [
        load_note_model(templates, deck.note_model_uuid, deck.note_model_name, labels)
    ]
    # Learners without extra words do not need to see a second note type.
    if any(n.small for n in notes):
        name = deck.small_note_model_name
        small = load_note_model(
            templates, deck.small_note_model_uuid, name, labels, SMALL_NOTE_CARDS
        )
        models.append(small)
    audio = source_dir / "media/audio" / locale_folder(deck.target_locale)
    media = {n.audio: audio / n.audio for n in notes if n.audio}
    media |= {
        n.picture: source_dir / "media/imgs" / n.picture for n in notes if n.picture
    }
    media |= _ipa_font(source_dir)
    return (
        models,
        [
            CrowdAnkiNote(
                guid=n.guid,
                fields=note_fields(n),
                note_model_uuid=(
                    deck.small_note_model_uuid if n.small else deck.note_model_uuid
                ),
                tags=_tags(deck, n.priority),
            )
            for n in notes
        ],
        media,
    )


def _own_notes(data: Data, deck: Deck, source_dir: Path) -> Content:
    content = data.sentence_decks[deck.deck_id]
    model = note_decks.note_model(
        source_dir, content, deck.note_model_uuid, deck.note_model_name
    )
    notes, files = [], set()
    for id_, done in note_decks.render(data, content, model).items():
        note = content.notes[id_]
        if done.error:
            title = sentences.title(content.kind, note.fields)
            raise ValueError(f"{deck.deck_id} {id_}, {title}: {done.error}")
        # The pairs were published without the tag of the language.
        tags = [] if content.kind == "pair" else _tags(deck, "")
        tags += note_decks.tags(content.kind, note.fields)
        notes.append(CrowdAnkiNote(note.guid, done.fields, deck.note_model_uuid, tags))
        files |= done.media
    audio = source_dir / "media/audio" / locale_folder(deck.target_locale)
    media = {f: audio / f for f in files}
    return [model], notes, media | note_decks.fonts(source_dir, content)


def build_decks(
    data_dir: Path = Path("src/data"),
    source_dir: Path = Path("src"),
    output_dir: Path = Path("build"),
    registry_path: Path = Path("decks.yaml"),
    deck_ids: list[str] | None = None,
) -> None:
    """Build all decks, or only some."""
    decks = [
        d
        for d in DeckRegistry(registry_path).all()
        if not deck_ids or d.deck_id in deck_ids
    ]
    data = data_files.read(data_dir)
    settings = yaml.safe_load((source_dir / "headers/default.yaml").read_text())
    for deck in decks:
        if deck.deck_id in data.sentence_decks:
            content = _own_notes(data, deck, source_dir)
        else:
            content = _from_concepts(data, deck, source_dir)
        models, notes, media = content
        folder = output_dir / deck.tag_name
        deck_content = deck_json(
            uuid=deck.crowdanki_uuid,
            name=deck.crowdanki_name,
            description=Path(deck.description_file).read_text(encoding="utf-8"),
            settings=settings,
            note_models=models,
            notes=notes,
            media_files=media,
        )
        write_deck(folder, deck_content, media)
        print(f"Built {folder} ({len(notes)} notes)")
