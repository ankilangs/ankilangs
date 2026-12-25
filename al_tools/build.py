"""Builds the decks from the data (`al-tools build`)."""

import csv
import sqlite3
from pathlib import Path

import yaml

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
from al_tools.i18n import get_card_type_name, get_language_name
from al_tools.registry import Deck, DeckRegistry

CARD_TYPES = ("Pronunciation", "Spelling", "Listening", "Reading")


def card_labels(source_locale: str, target_locale: str) -> dict[str, str]:
    language = get_language_name(source_locale, target_locale)
    return {
        card: f"{language} | {get_card_type_name(source_locale, card.lower())}"
        for card in CARD_TYPES
    }


def _media_of_folders(*folders: Path) -> dict[str, Path]:
    return {
        f.name: f
        for folder in folders
        if folder.is_dir()
        for f in folder.iterdir()
        if f.is_file() and not f.name.startswith(".")
    }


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
               tp.listening_hint, p.picture_source, tgt.audio_source
        FROM translation_pair tp
        JOIN base_language src ON src.key = tp.key AND src.locale = tp.source_locale
        JOIN base_language tgt ON tgt.key = tp.key AND tgt.locale = tp.target_locale
        LEFT JOIN pictures p ON p.key = tp.key
        WHERE tp.source_locale = ? AND tp.target_locale = ?
        ORDER BY tp.key COLLATE NOCASE
        """,
        (deck.source_locale, deck.target_locale),
    )
    tag = f"AnkiLangs::{deck.target_locale.split('_')[0].upper()}"
    return [
        CrowdAnkiNote(
            guid=guid,
            fields=[*(f or "" for f in fields), _format_source(picture, audio)],
            note_model_uuid=deck.note_model_uuid,
            tags=[tag],
        )
        for guid, *fields, picture, audio in rows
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
) -> None:
    """Build decks from the CSV data. New entries get a GUID, which is saved in the CSV files."""
    _ensure_db_exists(db_path, data_dir)
    _check_db_freshness(db_path, data_dir)
    ensure_base_language_entries_exist(db_path, data_dir)
    ensure_translation_pairs_exist(db_path, data_dir)

    conn = sqlite3.connect(db_path)
    try:
        if created := _ensure_guids(conn):
            print(f"Created {created} GUIDs")
            sqlite2csv(db_path, data_dir, force=True)
        settings = yaml.safe_load((source_dir / "headers/default.yaml").read_text())
        for deck in DeckRegistry(registry_path).all():
            if deck_ids and deck.deck_id not in deck_ids:
                continue
            labels = None
            if deck.deck_type == "minimal_pairs":
                notes = _minimal_pairs_notes(data_dir, deck)
                templates = source_dir / "note_models/minimal_pairs"
            else:
                notes = _vocabulary_notes(conn, deck)
                templates = source_dir / "note_models/vocabulary"
                labels = card_labels(deck.source_locale, deck.target_locale)
            model = load_note_model(
                templates, deck.note_model_uuid, deck.note_model_name, labels
            )
            media = _media_of_folders(
                source_dir / "media/audio" / _locale_to_directory(deck.target_locale),
                source_dir / "media/imgs",
            )
            content = deck_json(
                uuid=deck.crowdanki_uuid,
                name=deck.crowdanki_name,
                description=Path(deck.description_file).read_text(encoding="utf-8"),
                settings=settings,
                note_models=[model],
                notes=notes,
                media_files=media,
            )
            folder = output_dir / deck.tag_name
            write_deck(folder, content, media)
            print(f"Built {folder} ({len(notes)} notes)")
    finally:
        conn.close()
