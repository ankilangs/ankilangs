"""The IPA font in the decks has only some letters, so new signs in the data can be missing."""

import csv
import re
from pathlib import Path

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
    patterns = ("625_words-base-*.csv", "phrases/words.csv", "minimal_pairs-*.csv")
    files = [f for p in patterns for f in DATA.glob(p)]
    known = _letters_of_the_font()
    missing = set()
    for file in files:
        with open(file, encoding="utf-8", newline="") as f:
            for row in csv.DictReader(f):
                ipa = "".join(v or "" for k, v in row.items() if k.startswith("ipa"))
                missing |= {(file.name, c) for c in set(ipa) - known}
    assert not missing
