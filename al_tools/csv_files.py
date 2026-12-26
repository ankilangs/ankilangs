"""The small CSV files of decks that are not in the web app."""

import csv
import io
import unicodedata
from pathlib import Path


def csv_rows(path: Path) -> list[dict[str, str]]:
    """Rows as Unicode NFC, like Anki: the same letter then always has the same code."""
    text = unicodedata.normalize("NFC", path.read_text(encoding="utf-8"))
    return list(csv.DictReader(io.StringIO(text, newline="")))
