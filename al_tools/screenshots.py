"""Screenshots of the cards for the website and AnkiWeb, made with the Anki library and Chromium."""

import re
import subprocess
import tempfile
from pathlib import Path

CARDS = ("Pronunciation", "Listening", "Reading", "Spelling")
SIZE = "480,290"
# The size of the letters is almost the same as in Verdana, which many computers do not have.
FALLBACK = 'Verdana, "DejaVu Sans"'
IPA_FONT = Path("src/note_models/ipa/fonts/_al_ipa_regular.woff2")
# Anki shows sounds as a button. The real one is part of its program, this one looks similar.
PLAY = (
    '<svg width="40" height="40" viewBox="0 0 64 64" style="vertical-align:middle">'
    '<circle cx="32" cy="32" r="29" fill="#fff" stroke="#414141" stroke-width="2"/>'
    '<path d="M24 18 L48 32 L24 46 Z" fill="#414141"/></svg>'
)
INPUT = '<input style="width:80%;padding:6px;font-size:20px" disabled>'


def card_page(side: str, css: str) -> str:
    side = re.sub(r"<style>.*?</style>", "", side, flags=re.DOTALL)
    side = re.sub(r"\[anki:play:[qa]:\d+\]", PLAY, side)
    side = re.sub(r"\[\[type:.+?\]\]", INPUT, side)
    css = css.replace("Verdana", FALLBACK)
    css = re.sub(r'url\("_.+?"\)', f'url("{IPA_FONT.resolve().as_uri()}")', css)
    frame = "body { box-sizing: border-box; margin: 0; height: 100vh; border: 1px solid #ccc; }"
    return (
        '<!DOCTYPE html><meta charset="utf-8">'
        f"<style>{css} {frame}</style>"
        f'<body class="card">{side}</body>'
    )


def _pages(deck_file: Path, search: str, folder: Path) -> dict[str, str]:
    """File name without extension → page."""
    from al_tools.check_apkg import collection, make_apkg

    apkg = folder / "deck.apkg"
    make_apkg(deck_file, None, apkg)
    pages = {}
    with collection(apkg) as col:
        for card_id in col.find_cards(search):
            card = col.get_card(card_id)
            name, css = card.template()["name"], card.note_type()["css"]
            if name in CARDS:
                pages[f"{name.lower()}_q"] = card_page(card.question(), css)
                pages[f"{name.lower()}_a"] = card_page(card.answer(), css)
    if len(pages) != 2 * len(CARDS):
        raise ValueError(f"{deck_file.parent.name}: no note with all cards: {search}")
    return pages


def make_screenshots(deck_file: Path, search: str, out: Path, browser: str) -> int:
    """Two images per card type (question, answer), with the names that the website expects."""
    out.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as tmp:
        folder = Path(tmp)
        pages = _pages(deck_file, search, folder)
        for name, page in pages.items():
            source = folder / f"{name}.html"
            source.write_text(page, encoding="utf-8")
            command = [browser, "--headless", "--no-sandbox", "--hide-scrollbars"]
            command += [f"--window-size={SIZE}", "--force-device-scale-factor=2"]
            command += [f"--screenshot={out / name}.png", source.as_uri()]
            subprocess.run(command, check=True, capture_output=True, timeout=60)
    return len(pages)
