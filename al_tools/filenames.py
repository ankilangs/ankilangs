"""Names of the audio files and their folders (ADR-002)."""

import re
import unicodedata


def _remove_diacritics(s: str) -> str:
    # Convert fancy characters to their most basic form and then split up all
    # combining parts.
    decomposed = unicodedata.normalize("NFKD", s)

    # Keep only the base characters, except if the combining ones are their own
    # letters (Mc) (which do not occur in European languages).
    return "".join(x for x in decomposed if unicodedata.category(x) not in ["Mn", "Me"])


def locale_folder(locale: str) -> str:
    """The folder in src/media/audio: es_es → es_ES"""
    language, _, region = locale.partition("_")
    return f"{language}_{region.upper()}"


def create_mp3_filename(text: str, prefix: str = "") -> str:
    """
    Create a valid filename for the given text.
    """
    clean_name = text

    clean_name = _remove_diacritics(clean_name)
    clean_name = clean_name.lower()
    clean_name = re.sub(r"[^a-z0-9]+", "_", clean_name)
    clean_name = clean_name.strip("_")

    if not clean_name:
        raise ValueError(f"Invalid text '{text}'")
    return f"{prefix}{clean_name}.mp3"
