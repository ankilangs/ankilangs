"""Builds the decks from the data (`al-tools build`)."""

import csv
import sqlite3
from pathlib import Path
from typing import Any

import yaml

from al_tools import data_files
from al_tools.cards import SMALL_NOTE_CARDS, deck_notes, note_fields
from al_tools.core import (
    _check_db_freshness,
    _ensure_db_exists,
    _format_source,
    _locale_to_directory,
    ensure_base_language_entries_exist,
    ensure_translation_pairs_exist,
    sqlite2csv,
)
from al_tools.crowdanki import (
    CrowdAnkiNote,
    deck_json,
    load_note_model,
    new_guid,
    write_deck,
)
from al_tools import alphabet, ipa
from al_tools.i18n import get_card_type_name, get_language_name
from al_tools.model import PRIORITIES, RTL_LOCALES, Data
from al_tools.phrases import ensure_guids, import_phrases, phrase_decks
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
    audio = source_dir / "media/audio" / _locale_to_directory(deck.target_locale)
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


def _open_csv_data(db_path: Path, data_dir: Path) -> sqlite3.Connection:
    _ensure_db_exists(db_path, data_dir)
    _check_db_freshness(db_path, data_dir)
    ensure_base_language_entries_exist(db_path, data_dir)
    ensure_translation_pairs_exist(db_path, data_dir)
    conn = sqlite3.connect(db_path)
    if created := _ensure_guids(conn):
        print(f"Created {created} GUIDs")
        sqlite2csv(db_path, data_dir, force=True)
    return conn


def _folder_media(deck: Deck, source_dir: Path) -> dict[str, Path]:
    return _media_of_folders(
        source_dir / "media/audio" / _locale_to_directory(deck.target_locale),
        source_dir / "media/imgs",
    ) | _ipa_font(source_dir)


def _from_csv(conn: sqlite3.Connection, deck: Deck, source_dir: Path) -> Content:
    model = load_note_model(
        source_dir / "note_models/vocabulary",
        deck.note_model_uuid,
        deck.note_model_name,
        card_labels(deck.source_locale, deck.target_locale),
    )
    return [model], _vocabulary_notes(conn, deck), _folder_media(deck, source_dir)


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
    audio = source_dir / "media/audio" / _locale_to_directory(deck.target_locale)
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
    audio = source_dir / "media/audio" / _locale_to_directory(deck.target_locale)
    notes, files = alphabet.alphabet_notes(
        data_dir, deck, words, meanings, audio, _tags(deck, "")
    )
    font = alphabet.FONTS[deck.target_locale]
    direction = "rtl" if deck.target_locale in RTL_LOCALES else "ltr"
    css = model["css"].replace("%SCRIPT_FONT%", font)
    model["css"] = css.replace("%DIRECTION%", direction)
    fonts = {f: folder / "fonts" / f for f in (font, "_al_alphabet_latin.woff2")}
    return [model], notes, {f: audio / f for f in files} | fonts


def _ensure_guids(conn: sqlite3.Connection) -> int:
    missing = conn.execute(
        "SELECT rowid FROM translation_pair WHERE guid IS NULL OR guid = ''"
    ).fetchall()
    conn.executemany(
        "UPDATE translation_pair SET guid = ? WHERE rowid = ?",
        [(new_guid(), rowid) for (rowid,) in missing],
    )
    conn.commit()
    return len(missing)


def _vocabulary_notes(conn: sqlite3.Connection, deck: Deck) -> list[CrowdAnkiNote]:
    rows = conn.execute(
        """
        SELECT tp.guid, src.text, tgt.text, tgt.ipa, tgt.audio, p.picture, tp.notes,
               tp.pronunciation_hint, tp.spelling_hint, tp.reading_hint,
               tp.listening_hint, p.picture_source, tgt.audio_source, v.priority
        FROM translation_pair tp
        JOIN base_language src ON src.key = tp.key AND src.locale = tp.source_locale
        JOIN base_language tgt ON tgt.key = tp.key AND tgt.locale = tp.target_locale
        LEFT JOIN pictures p ON p.key = tp.key
        JOIN vocabulary v ON v.key = tp.key
        WHERE tp.source_locale = ? AND tp.target_locale = ?
        ORDER BY tp.key COLLATE NOCASE
        """,
        (deck.source_locale, deck.target_locale),
    )
    return [
        CrowdAnkiNote(
            guid=guid,
            fields=[*(f or "" for f in fields), _format_source(picture, audio)],
            note_model_uuid=deck.note_model_uuid,
            tags=_tags(deck, priority or ""),
        )
        for guid, *fields, picture, audio, priority in rows
    ]


def _minimal_pairs_notes(data_dir: Path, deck: Deck) -> list[CrowdAnkiNote]:
    name = f"minimal_pairs-from-{deck.source_locale}_to_{deck.target_locale}.csv"
    with open(data_dir / name, encoding="utf-8", newline="") as f:
        rows = list(csv.DictReader(f))
    fields = [f"{c}{i}" for i in (1, 2) for c in ("text", "audio", "ipa", "meaning")]
    return [
        CrowdAnkiNote(
            guid=row["guid"],
            fields=[row[f] for f in fields],
            note_model_uuid=deck.note_model_uuid,
            tags=row["tags"].split(),
        )
        for row in rows
    ]


def build_decks(
    db_path: Path,
    data_dir: Path = Path("src/data"),
    source_dir: Path = Path("src"),
    output_dir: Path = Path("build"),
    registry_path: Path = Path("decks.yaml"),
    deck_ids: list[str] | None = None,
    data: Data | None = None,
) -> None:
    """Build decks.

    The source is `data`, or the JSON files if they exist, or the CSV files. With CSV files, new
    entries get a GUID, which is saved in them.
    """
    decks = [
        d
        for d in DeckRegistry(registry_path).all()
        if not deck_ids or d.deck_id in deck_ids
    ]
    if data is None and data_files.exists(data_dir):
        data = data_files.read(data_dir)
    conn = None
    phrases = Data()
    if data is None:
        conn = _open_csv_data(db_path, data_dir)
        pairs = phrase_decks(DeckRegistry(registry_path))
        if pairs and (created := ensure_guids(data_dir, pairs)):
            print(f"Created {created} GUIDs for phrases")
        import_phrases(phrases, data_dir, pairs)
    settings = yaml.safe_load((source_dir / "headers/default.yaml").read_text())
    try:
        for deck in decks:
            if deck.deck_type == "minimal_pairs":
                content = _minimal_pairs(deck, data_dir, source_dir)
            elif deck.deck_type in ("ipa", "alphabet"):
                target, source = (
                    ipa.examples_from_data(data, locale)
                    if data is not None
                    else ipa.examples_from_csv(data_dir, locale)
                    for locale in (deck.target_locale, deck.source_locale)
                )
                if deck.deck_type == "ipa":
                    content = _ipa(deck, data_dir, source_dir, target)
                else:
                    content = _alphabet(deck, data_dir, source_dir, target, source)
            elif data is not None:
                content = _from_concepts(data, deck, source_dir)
            elif deck.deck_type == "phrases":
                content = _from_concepts(phrases, deck, source_dir)
            else:
                assert conn is not None
                content = _from_csv(conn, deck, source_dir)
            models, notes, media = content
            folder = output_dir / deck.tag_name
            description = Path(deck.description_file).read_text(encoding="utf-8")
            deck_content = deck_json(
                uuid=deck.crowdanki_uuid,
                name=deck.crowdanki_name,
                description=description,
                settings=settings,
                note_models=models,
                notes=notes,
                media_files=media,
            )
            write_deck(folder, deck_content, media)
            print(f"Built {folder} ({len(notes)} notes)")
    finally:
        if conn is not None:
            conn.close()
