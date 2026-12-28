"""Internationalization for AnkiLangs deck content.

Loads translations from the CSV files in src/data/i18n/.
A missing translation is in English, so a deck can be for speakers of any language.
Raises KeyError if the English text is missing too.
"""

from pathlib import Path
from typing import Dict, Optional
import csv
import unicodedata

# Cache for loaded translations
_language_names: Optional[Dict[str, Dict[str, str]]] = None
_ui_strings: Optional[Dict[str, Dict[str, str]]] = None
_card_types: Optional[Dict[str, Dict[str, str]]] = None

# The CSV files, also when the code runs from another directory
_DATA_DIR = Path(__file__).parent.parent / "src/data/i18n"


def _load(name: str, columns: tuple[str, str, str]) -> Dict[str, Dict[str, str]]:
    """Load a CSV file with two key columns and one value column."""
    result: Dict[str, Dict[str, str]] = {}
    with open(_DATA_DIR / name, encoding="utf-8", newline="") as f:
        for row in csv.DictReader(f):
            first, second, value = (row[c] for c in columns)
            result.setdefault(first, {})[second] = value
    return result


def _ensure_loaded():
    """Ensure translations are loaded."""
    global _language_names, _ui_strings, _card_types

    if _language_names is None:
        _language_names = _load(
            "language_names.csv", ("source_locale", "target_locale", "name")
        )
        _ui_strings = _load("ui_strings.csv", ("locale", "key", "value"))
        _card_types = _load("card_types.csv", ("locale", "card_type", "name"))


def _text(texts: Optional[Dict[str, Dict[str, str]]], locale: str, key: str) -> str:
    assert texts is not None
    for language in (locale, "en_us"):
        if text := texts.get(language, {}).get(key):
            return text
    raise KeyError(f"No text '{key}' for '{locale}' or in English")


def reload_translations():
    """Force reload translations from the CSV files."""
    global _language_names, _ui_strings, _card_types
    _language_names = None
    _ui_strings = None
    _card_types = None
    _ensure_loaded()


def get_supported_locales() -> list[str]:
    """Get list of locales that have language name translations.

    Returns:
        List of locale codes (e.g., ["en_us", "es_es", "de_de", ...])
    """
    _ensure_loaded()
    assert _language_names is not None
    return sorted(_language_names.keys())


def get_card_type_locales() -> list[str]:
    """Get list of locales that have card type translations.

    Returns:
        List of locale codes (e.g., ["en_us", "es_es", "de_de", ...])
    """
    _ensure_loaded()
    assert _card_types is not None
    return sorted(_card_types.keys())


def get_language_name(locale: str, target_locale: str) -> str:
    """Get the name of target language in the source language.

    Args:
        locale: Source language locale (e.g., "en_us")
        target_locale: Target language locale (e.g., "es_es")

    Returns:
        Language name in source language (e.g., "Spanish" for en_us -> es_es)
    """
    _ensure_loaded()
    return _text(_language_names, locale, target_locale)


def get_ui_string(locale: str, key: str, *args) -> str:
    """Get a UI string in the specified locale.

    Args:
        locale: Language locale (e.g., "en_us")
        key: UI string key (e.g., "download_deck")
        *args: Format arguments for strings with placeholders

    Returns:
        Localized UI string
    """
    _ensure_loaded()
    string = _text(_ui_strings, locale, key)

    if args:
        return string.format(*args)

    return string


def get_card_type_name(locale: str, card_type: str) -> str:
    """Get the name of a card type in the specified locale.

    Args:
        locale: Language locale (e.g., "en_us")
        card_type: Card type key (e.g., "listening", "pronunciation")

    Returns:
        Localized card type name
    """
    _ensure_loaded()
    return _text(_card_types, locale, card_type)


def _without_accents(text: str) -> str:
    decomposed = unicodedata.normalize("NFD", text)
    return "".join(c for c in decomposed if not unicodedata.combining(c))


def _for_filename(text: str, english: str) -> str:
    """GitHub allows only simple letters. File names of published releases never had accents."""
    text = _without_accents(text)
    return text if text.isascii() else english


def get_apkg_filename(
    source_locale: str,
    target_locale: str,
    deck_type: str,
    version: str,
    name: str = "",
) -> str:
    """Generate the .apkg filename following the project convention.

    Args:
        source_locale: Source language locale (e.g., "en_us")
        target_locale: Target language locale (e.g., "es_es")
        deck_type: Deck type ("625", "phrases", "ipa", "alphabet", "sentences" or "minimal_pairs")
        version: Version string (e.g., "0.2.0")
        name: Name of the deck. Only for "sentences": there can be several for the same languages.

    Returns:
        Filename (e.g., "Spanish.EN.to.ES.-.625.Words.-.AnkiLangs.org.-.v0.2.0.apkg")
    """
    target_lang_name = _for_filename(
        get_language_name(source_locale, target_locale),
        get_language_name("en_us", target_locale),
    )
    to_word = _for_filename(get_ui_string(source_locale, "to"), "to")

    # Convert locales to uppercase for filename
    source_upper = source_locale.split("_")[0].upper()
    target_upper = target_locale.split("_")[0].upper()

    # Get deck type suffix
    if deck_type == "625":
        words = _for_filename(get_ui_string(source_locale, "words"), "Words")
        type_suffix = f"625.{words}"
    elif deck_type == "minimal_pairs":
        minimal_pairs = get_ui_string(source_locale, "minimal_pairs")
        # Capitalize each word
        minimal_pairs_title = ".".join(
            word.capitalize() for word in minimal_pairs.split()
        )
        type_suffix = minimal_pairs_title
    elif deck_type in ("phrases", "ipa", "alphabet"):
        words = get_ui_string(source_locale, deck_type).split()
        type_suffix = ".".join(word[0].upper() + word[1:] for word in words)
    elif deck_type == "sentences":
        ascii_name = _without_accents(name.split(" | ")[1])
        type_suffix = ".".join(w[0].upper() + w[1:] for w in ascii_name.split())
    else:
        type_suffix = deck_type

    languages = f"{target_lang_name}.{source_upper}.{to_word}.{target_upper}"
    if source_locale == target_locale:
        languages = target_lang_name
    filename = f"{languages}.-.{type_suffix}.-.AnkiLangs.org.-.v{version}.apkg"

    return filename
