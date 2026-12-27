"""The decks for the sounds of a language and their IPA symbols.

The example words are names of concepts, so text, IPA and recording come from there, and a better
recording also gets into this deck.
"""

import re
from dataclasses import dataclass

from al_tools.i18n import get_card_type_name, get_language_name, get_ui_string
from al_tools.markup import to_html
from al_tools.model import Data, SentenceNote

TEMPLATES = ("Symbol", "Listening", "Reading")
KNOWN_SOUND = "3"  # priority of sounds that the learner can already say


@dataclass(frozen=True)
class Example:
    text: str
    ipa: str
    audio: str  # file name
    source: str


Examples = dict[str, Example]  # by name of the concept


def labels(source_locale: str, target_locale: str) -> dict[str, str]:
    language = get_language_name(source_locale, target_locale)
    return {
        t: f"{language} | {get_card_type_name(source_locale, f'ipa_{t.lower()}')}"
        for t in TEMPLATES
    }


def examples_from_data(data: Data, locale: str) -> Examples:
    out = {}
    for concept in data.concepts.values():
        if word := data.main_word(concept.id, locale):
            out[concept.label] = Example(
                word.text, word.valid_ipa, word.audio, word.audio_source
            )
    return out


def mark(ipa: str, symbol: str, html: str) -> str:
    """The IPA as HTML, with `html` in the place of the symbol: `/lə vɛ̃/` and /ɛ̃/.

    Only the last word counts, not the article before it. A vowel with a tilde is another sound than
    the one without.
    """
    article, space, word = ipa.rpartition(" ")
    pattern = re.escape(symbol) + "(?!\u0303)"
    parts = re.split(pattern, word)
    if len(parts) != 2:
        raise ValueError(f"/{symbol}/ must be once in {ipa}")
    return to_html(article + space + parts[0]) + html + to_html(parts[1])


def sound_fields(
    source_locale: str, note: SentenceNote, examples: Examples
) -> list[str]:
    row, sources = note.fields, []
    symbol, known = row["symbol"], row["priority"] == KNOWN_SOUND
    fields = [to_html(symbol), f"[sound:{note.audio}]" if note.audio else ""]
    fields.append(to_html(row["sound"]))
    spellings = f"<b>{to_html(row['spellings'])}</b>"
    fields.append(get_ui_string(source_locale, "usual_spellings", spellings))
    fields.append(to_html(row.get("tip", "")))
    for number in "123":
        key = row[f"word_{number}"]
        word = examples.get(key)
        if word is None or not word.ipa or not word.audio:
            raise ValueError(f"{key!r} is not a word with IPA and audio")
        ipa = mark(word.ipa, symbol, f"<b>{to_html(symbol)}</b>")
        fields += [to_html(word.text), ipa, f"[sound:{word.audio}]"]
        if number == "1":
            # It is no exercise to hear a sound that English also has.
            question = mark(word.ipa, symbol, '<span class="gap">?</span>')
            fields.append("" if known else question)
        sources.append(word.source)
    if note.audio:
        sources.append(note.audio_source)
    fields.append("Audio:<br>" + "<br><br>".join(map(to_html, dict.fromkeys(sources))))
    return fields
