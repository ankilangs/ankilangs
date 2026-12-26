"""Builds the decks from the data (`al-tools build`)."""

from pathlib import Path
from typing import Any

import yaml

from al_tools import data_files
from al_tools.cards import SMALL_NOTE_CARDS, deck_notes, note_fields
from al_tools.crowdanki import (
    CrowdAnkiNote,
    deck_json,
    load_note_model,
    write_deck,
)
from al_tools import alphabet, ipa, sentences
from al_tools.csv_files import csv_rows
from al_tools.filenames import locale_folder
from al_tools.i18n import get_card_type_name, get_language_name
from al_tools.model import PRIORITIES, RTL_LOCALES, Data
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


def _media_of_folders(*folders: Path) -> dict[str, Path]:
    return {
        f.name: f
        for folder in folders
        if folder.is_dir()
        for f in folder.iterdir()
        if f.is_file() and not f.name.startswith(".")
    }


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


def _folder_media(deck: Deck, source_dir: Path) -> dict[str, Path]:
    return _media_of_folders(
        source_dir / "media/audio" / locale_folder(deck.target_locale),
        source_dir / "media/imgs",
    ) | _ipa_font(source_dir)


def _minimal_pairs(deck: Deck, data_dir: Path, source_dir: Path) -> Content:
    folder = source_dir / "note_models/minimal_pairs"
    model = load_note_model(folder, deck.note_model_uuid, deck.note_model_name)
    notes = _minimal_pairs_notes(data_dir, deck)
    return [model], notes, _folder_media(deck, source_dir)


def _ipa(
    deck: Deck, data_dir: Path, source_dir: Path, examples: ipa.Examples
) -> Content:
    if created := ipa.ensure_guids(data_dir, deck):
        print(f"Created {created} GUIDs for {deck.deck_id}")
    model = load_note_model(
        source_dir / "note_models/ipa",
        deck.note_model_uuid,
        deck.note_model_name,
        ipa.labels(deck.source_locale, deck.target_locale),
    )
    notes, files = ipa.ipa_notes(data_dir, deck, examples, _tags(deck, ""))
    audio = source_dir / "media/audio" / locale_folder(deck.target_locale)
    fonts = (source_dir / "note_models/ipa/fonts").glob("_*.woff2")
    media = {f: audio / f for f in files} | {f.name: f for f in fonts}
    return [model], notes, media


def _alphabet(
    deck: Deck,
    data_dir: Path,
    source_dir: Path,
    words: ipa.Examples,
    meanings: ipa.Examples,
) -> Content:
    if created := alphabet.ensure_guids(data_dir, deck):
        print(f"Created {created} GUIDs for {deck.deck_id}")
    folder = source_dir / "note_models/alphabet"
    model = load_note_model(
        folder,
        deck.note_model_uuid,
        deck.note_model_name,
        alphabet.labels(deck.source_locale, deck.target_locale),
    )
    audio = source_dir / "media/audio" / locale_folder(deck.target_locale)
    notes, files = alphabet.alphabet_notes(
        data_dir, deck, words, meanings, audio, _tags(deck, "")
    )
    font = alphabet.FONTS[deck.target_locale]
    direction = "rtl" if deck.target_locale in RTL_LOCALES else "ltr"
    css = model["css"].replace("%SCRIPT_FONT%", font)
    model["css"] = css.replace("%DIRECTION%", direction)
    fonts = {f: folder / "fonts" / f for f in (font, "_al_alphabet_latin.woff2")}
    return [model], notes, {f: audio / f for f in files} | fonts


def _minimal_pairs_notes(data_dir: Path, deck: Deck) -> list[CrowdAnkiNote]:
    name = f"minimal_pairs-from-{deck.source_locale}_to_{deck.target_locale}.csv"
    fields = [f"{c}{i}" for i in (1, 2) for c in ("text", "audio", "ipa", "meaning")]
    return [
        CrowdAnkiNote(
            guid=row["guid"],
            fields=[row[f] for f in fields],
            note_model_uuid=deck.note_model_uuid,
            tags=row["tags"].split(),
        )
        for row in csv_rows(data_dir / name)
    ]


def _sentences(data: Data, deck: Deck, source_dir: Path) -> Content:
    content = data.sentence_decks[deck.deck_id]
    folder = source_dir / "note_models/sentences"
    style = (source_dir / "note_models/vocabulary/style.css", folder / "style.css")
    model = load_note_model(
        folder / content.kind,
        deck.note_model_uuid,
        deck.note_model_name,
        sentences.labels(content),
        css="".join(s.read_text(encoding="utf-8") for s in style),
        rotate=source_dir / "note_models/rotate.js",
    )
    columns = [f["name"] for f in model["flds"]]
    notes = []
    for note in content.notes.values():
        if error := " ".join(sentences.note_error(content.kind, note.fields)).strip():
            raise ValueError(f"{deck.deck_id} {note.id}: {error}")
        fields = sentences.anki_fields(content, note)
        tags = [f"AnkiLangs::{t}" for t in note.fields.get("tags", "").split()]
        notes.append(
            CrowdAnkiNote(
                guid=note.guid,
                fields=[fields[c] for c in columns],
                note_model_uuid=deck.note_model_uuid,
                tags=_tags(deck, "") + tags,
            )
        )
    audio = source_dir / "media/audio" / locale_folder(deck.target_locale)
    media = {n.audio: audio / n.audio for n in content.notes.values() if n.audio}
    return [model], notes, media | _ipa_font(source_dir)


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
        if deck.deck_type == "minimal_pairs":
            content = _minimal_pairs(deck, data_dir, source_dir)
        elif deck.deck_type == "ipa":
            examples = ipa.examples_from_data(data, deck.target_locale)
            content = _ipa(deck, data_dir, source_dir, examples)
        elif deck.deck_type == "alphabet":
            words, meanings = (
                ipa.examples_from_data(data, locale)
                for locale in (deck.target_locale, deck.source_locale)
            )
            content = _alphabet(deck, data_dir, source_dir, words, meanings)
        elif deck.deck_type == "sentences":
            content = _sentences(data, deck, source_dir)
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
