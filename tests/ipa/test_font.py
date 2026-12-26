"""The IPA font in the decks has only some letters, so new signs in the data can be missing."""

import re
from pathlib import Path

from al_tools import data_files
from al_tools.csv_files import csv_rows

DATA = Path("src/data")
README = Path("src/note_models/ipa/fonts/README.md")


def _letters_of_the_font() -> set[str]:
    ranges = re.search(r"--unicodes='(.+?)'", README.read_text(encoding="utf-8"))[1]
    letters = set()
    for part in ranges.split(","):
        first, _, last = part.removeprefix("U+").partition("-")
        letters |= {chr(c) for c in range(int(first, 16), int(last or first, 16) + 1)}
    return letters


def test_font_has_all_signs_of_the_ipa():
    known = _letters_of_the_font()
    ipa = [(w.locale, w.ipa) for w in data_files.read(DATA).words.values()]
    ipa += [
        (file.name, row[column] or "")
        for file in DATA.glob("minimal_pairs-*.csv")
        for row in csv_rows(file)
        for column in row
        if column.startswith("ipa")
    ]
    assert len(ipa) > 1000
    assert {(place, c) for place, text in ipa for c in set(text) - known} == set()
