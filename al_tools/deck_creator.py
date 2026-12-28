"""The files in Git for a new 625-word deck. The deck itself is made in the web app."""

import json
import uuid
from dataclasses import asdict
from pathlib import Path

import yaml

from al_tools.content import ContentGenerator
from al_tools.i18n import (
    get_language_name,
    get_locales_with_ui_string,
    get_ui_string,
)
from al_tools.registry import Deck, DeckRegistry

WORD_LIST = "625_words"
FIRST_VERSION = "0.1.0-dev"
# In these languages, the name of a language has a small letter inside of a sentence.
_SMALL_LETTER = {"es_es", "fr_fr"}


def deck_id_of(source_locale: str, target_locale: str) -> str:
    source, target = (x.split("_")[0] for x in (source_locale, target_locale))
    return f"{source}_to_{target}_625"


def source_locales() -> list[str]:
    """The languages of learners that have the texts for a new deck."""
    return get_locales_with_ui_string("new_deck_description")


def problem_of(deck_id: str, source_locale: str, target_locale: str) -> str:
    """Why these files cannot be made, or an empty text."""
    if source_locale not in source_locales():
        return f"there are no texts for learners who speak {source_locale}"
    if not _has_name(source_locale, target_locale):
        return f"{target_locale} has no name in src/data/i18n/language_names.csv"
    if deck_id != (expected := deck_id_of(source_locale, target_locale)):
        return f"the ID must be {expected}"
    return ""


def _has_name(source_locale: str, target_locale: str) -> bool:
    try:
        return bool(get_language_name(source_locale, target_locale))
    except KeyError:
        return False


def _uuid(deck_id: str, what: str) -> str:
    """Always the same, because the nightly job makes the files again until somebody merges them."""
    return str(
        uuid.uuid5(uuid.NAMESPACE_URL, f"https://ankilangs.org/{deck_id}#{what}")
    )


def new_deck(source_locale: str, target_locale: str) -> Deck:
    deck_id = deck_id_of(source_locale, target_locale)
    source, target = (x.split("_")[0].upper() for x in (source_locale, target_locale))
    language = get_language_name(source_locale, target_locale)
    to, words = (get_ui_string(source_locale, x) for x in ("to", "words"))
    return Deck(
        deck_id=deck_id,
        name=f"{language} ({source} {to} {target}) | 625 {words} | AnkiLangs.org",
        tag_name=f"{source}_to_{target}_625_Words",
        description_file=f"src/headers/description_{deck_id.removesuffix('_625')}-625_words.html",
        content_dir=f"src/deck_content/{deck_id}",
        version=FIRST_VERSION,
        ankiweb_id=None,
        deck_type="625",
        source_locale=source_locale,
        target_locale=target_locale,
        crowdanki_uuid=_uuid(deck_id, "deck"),
        note_model_uuid=_uuid(deck_id, "note-model"),
        note_model_name=f"{source} to {target} | Basic | AnkiLangs.org",
        small_note_model_uuid=_uuid(deck_id, "small-note-model"),
    )


def add_new_decks(source_dir: Path = Path("src")) -> list[str]:
    """Files for each 625-word deck of the app that `decks.yaml` does not have. Returns the IDs.

    Texts that exist already stay.
    """
    registry = DeckRegistry()
    added = []
    for path in sorted((source_dir / "data/decks").glob("*.json")):
        data = json.loads(path.read_text("utf-8"))
        if registry.get(path.stem) or data["list"] != WORD_LIST:
            continue
        source, target = data["source_locale"], data["target_locale"]
        if problem := problem_of(path.stem, source, target):
            raise ValueError(f"{path.stem}: {problem}")
        deck = new_deck(source, target)
        _write_texts(deck)
        _add_to_registry(deck, registry.registry_path)
        added.append(deck.deck_id)
    return added


def _write_texts(deck: Deck) -> None:
    locale = deck.source_locale
    language = get_language_name(locale, deck.target_locale)
    if locale in _SMALL_LETTER:
        language = language[0].lower() + language[1:]
    description = get_ui_string(locale, "new_deck_description", language)
    unfinished = get_ui_string(locale, "new_deck_unfinished")
    change = get_ui_string(locale, "new_deck_change")

    folder = Path(deck.content_dir)
    _write_new(folder / "description.md", f"{description}\n\n{unfinished}\n")
    _write_new(folder / "changelog.md", f"## {deck.version}\n\n- {change}\n")
    in_anki = ContentGenerator(deck).generate_description_file_content(deck.version)
    _write_new(Path(deck.description_file), in_anki)


def _write_new(path: Path, text: str) -> None:
    if not path.exists():
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(text, encoding="utf-8")


def _add_to_registry(deck: Deck, path: Path) -> None:
    """At the end of the file. The other lines stay as they are."""
    entry = asdict(deck)
    del entry["deck_id"], entry["crowdanki_name"]
    text = yaml.dump(
        {"decks": {deck.deck_id: entry}},
        sort_keys=False,
        allow_unicode=True,
        width=1000,
    )
    with path.open("a", encoding="utf-8") as f:
        f.write(text.removeprefix("decks:\n"))
