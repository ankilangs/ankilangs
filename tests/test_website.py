"""The guides on the website: complete in all languages, with the names of the buttons in the app."""

import re
from pathlib import Path

import pytest

ROOT = Path(__file__).parent.parent
CONTENT = ROOT / "website" / "content"
LANGUAGES = ["de", "es", "fr"]

# Pages of decks are only in the language of the learner
GUIDES = sorted(
    p
    for p in CONTENT.rglob("*.md")
    if "." not in p.stem and CONTENT / "decks" not in p.parents
)


def _app_texts(language: str) -> dict[str, str]:
    """The texts of the app by their English text, without the plurals"""
    source = (ROOT / f"webapp/ui/src/i18n/{language}.ts").read_text(encoding="utf-8")
    pairs = re.findall(
        r'^  (?:"((?:[^"\\]|\\.)+)"|(\w+)):\s*"((?:[^"\\]|\\.)*)"', source, re.M
    )
    return {quoted or word: text for quoted, word, text in pairs}


def _bold(path: Path) -> set[str]:
    text = path.read_text(encoding="utf-8")
    return {b.rstrip(" :.") for b in re.findall(r"\*\*(.+?)\*\*", text)}


@pytest.mark.parametrize("language", LANGUAGES)
@pytest.mark.parametrize("guide", GUIDES, ids=lambda p: str(p.relative_to(CONTENT)))
def test_guide_is_translated(guide, language):
    translation = guide.with_name(f"{guide.stem}.{language}.md")
    assert translation.exists()

    # The pages of the app for admins are only in English
    if CONTENT / "app" not in guide.parents or guide.parent.name == "admins":
        return
    texts = _app_texts(language)
    names = {texts[b] for b in _bold(guide) if b in texts}
    assert names <= _bold(translation)
