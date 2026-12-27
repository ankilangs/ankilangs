"""The decks for the script of a language.

`src/data/alphabet/<source>-to-<target>.csv` has one row per letter, in the order of learning. The
example words are keys of the 625 words, or `word|/IPA/|meaning` if no such word has the letter.

Word 1 is a card of its own, "Read this word". It has only letters that the learner knows already.
The build stops if a change of the order breaks this.
"""

import csv
import random
import re
import time
import unicodedata
from collections.abc import Callable
from dataclasses import dataclass
from pathlib import Path

from al_tools.csv_files import csv_rows
from al_tools.crowdanki import CrowdAnkiNote, new_guid
from al_tools.i18n import get_card_type_name, get_language_name, get_ui_string
from al_tools.ipa import Examples
from al_tools.model import PRIORITIES
from al_tools.registry import Deck

FOLDER = "alphabet"
TEMPLATES = ("Letter", "Writing", "Shapes", "Reading", "Listening")
MAX_SHAPES = 4
CIRCLE = "\u25cc"  # shows where the letter is, for signs that cannot stand alone
VIRAMA, NUKTA = "\u094d", "\u093c"
NO_READING = {"hi_in": 2, "ar_xa": 3}  # the first letters are not enough for a word
FONTS = {
    "hi_in": "_al_devanagari_regular.woff2",
    "ar_xa": "_al_arabic_regular.woff2",
}

# Arabic letters have up to four shapes. The line ـ shows on which side a letter is joined.
LINE, JOINER = "\u0640", "\u200d"
MARK = "[\u064b-\u0652]"
JOINED_ON_BOTH_SIDES = set("بتثجحخسشصضطظعغفقكلمنهيئ")
JOINED_TO_THE_LETTER_BEFORE = JOINED_ON_BOTH_SIDES | set("اأإآدذرزوؤةى")

# Simple Latin letters for the IPA of the words. It has the silent "a" already right, other than a
# conversion of the letters.
ROMANIZATION = {
    "hi_in": {
        "t͡ʃ": "ch",
        "d͡ʒ": "j",
        "t̪": "t",
        "d̪": "d",
        "aː": "ā",
        "iː": "ī",
        "uː": "ū",
        "eː": "e",
        "oː": "o",
        "ɛː": "ai",
        "ɔː": "au",
        "ɔ": "ŏ",
        "ɛ": "ai",
        "ə": "a",
        "ɪ": "i",
        "ʊ": "u",
        "ʈ": "ṭ",
        "ɖ": "ḍ",
        "ɳ": "ṇ",
        "ɽ": "ṛ",
        "ɾ": "r",
        "ʃ": "sh",
        "ʋ": "v",
        "j": "y",
        "ŋ": "n",
        "ɲ": "n",
        "ɡ": "g",
        "ɣ": "g",
        "x": "kh",
        "ʰ": "h",
        "ʱ": "h",
        "\u0303": "ⁿ",
        "/": "",
    },
    "ar_xa": {
        "aː": "ā",
        "iː": "ī",
        "uː": "ū",
        "oː": "ō",
        "ðˤ": "ẓ",
        "dˤ": "ḍ",
        "tˤ": "ṭ",
        "sˤ": "ṣ",
        "θ": "th",
        "ð": "dh",
        "ʃ": "sh",
        "x": "kh",
        "ɣ": "gh",
        "ħ": "ḥ",
        "ʕ": "ʿ",
        "ʔ": "ʾ",
        "ʤ": "j",
        "j": "y",
        "/": "",
    },
}
CONSONANT = f"[क-ह]{NUKTA}?"
SYLLABLE = re.compile(
    f"(?:{CONSONANT}{VIRAMA})*{CONSONANT}[\u093e-\u094c]*[\u0901-\u0903]*"
    "|[\u0904-\u0914][\u0901-\u0903]*"
    f"|ل{MARK}*[اأإآ]{MARK}*|[ء-ي]{MARK}*"  # Arabic: one letter, but لا is one shape
)


@dataclass(frozen=True)
class Word:
    text: str
    ipa: str
    audio: str
    source: str
    meaning: str


def labels(source_locale: str, target_locale: str) -> dict[str, str]:
    language = get_language_name(source_locale, target_locale)
    return {
        t: f"{language} | {get_card_type_name(source_locale, f'alphabet_{t.lower()}')}"
        for t in TEMPLATES
    }


def _split(text: str) -> str:
    """The same letter always has the same code points, for example ज़ or أ."""
    return unicodedata.normalize("NFC", text)


def letters(text: str) -> list[str]:
    return re.findall(f".{NUKTA}?", _split(text))


def _joined(text: str, start: int, end: int) -> tuple[bool, bool]:
    """If the Arabic letters from start to end are joined to the ones before and after."""
    first, last = (re.sub(MARK, "", t)[-1:] for t in (text[:start], text[start:end]))
    before = (
        first in JOINED_ON_BOTH_SIDES and text[start] in JOINED_TO_THE_LETTER_BEFORE
    )
    after = last in JOINED_ON_BOTH_SIDES and text[end : end + 1] in tuple(
        JOINED_TO_THE_LETTER_BEFORE
    )
    return before, after


def shapes(letter: str) -> list[tuple[str, str]]:
    """The other shapes of a letter in a word, with their place. Now only Arabic has some."""
    if letter in JOINED_ON_BOTH_SIDES:
        return [
            (letter + LINE, "start"),
            (LINE + letter + LINE, "middle"),
            (LINE + letter, "end"),
        ]
    if letter == "لا" or letter in JOINED_TO_THE_LETTER_BEFORE:
        return [(LINE + letter, "joined")]
    return []


def _shape_fields(letter: str, source_locale: str) -> list[str]:
    """Up to four shapes with their places, if a card asks for them, and what to write."""
    found = shapes(letter)
    fields = []
    for shape, place in found:
        fields += [shape, get_ui_string(source_locale, f"shape_{place}")]
    places = [get_ui_string(source_locale, "shape_alone"), *fields[1::2]]
    fields += [""] * (2 * (MAX_SHAPES - len(found)))
    # A single other shape has only a short line more: too easy for a card
    ask = "1" if len(found) > 1 else ""
    return [*fields, ask, " · ".join(places) if found else ""]


def _has(text: str, letter: str) -> bool:
    if not re.search(MARK, letter):  # لَا has a mark between the two letters
        text = re.sub(MARK, "", _split(text))
    parts, wanted = letters(text), letters(letter)
    n = len(wanted)
    return any(parts[i : i + n] == wanted for i in range(len(parts) - n + 1))


def unknown_letters(text: str, known: list[str], all_letters: list[str]) -> list[str]:
    """What the learner did not see yet. Joined letters with an own row count as letters too."""
    singles = {_split(k) for k in known if len(letters(k)) == 1}
    rest = _split(text)
    for k in known:
        if len(letters(k)) > 1:  # learned as one shape, the parts can come later
            rest = rest.replace(_split(k), "")
    out = [p for p in letters(rest) if p not in singles and not p.isspace()]
    joined = [a for a in all_letters if len(letters(a)) > 1 and a not in known]
    return out + [j for j in joined if _has(text, j)]


def show(letter: str) -> str:
    if letter.endswith(VIRAMA) and len(letters(letter)) > 1:
        return letter + CIRCLE
    return (
        CIRCLE + letter if unicodedata.category(letter[0]).startswith("M") else letter
    )


def mark(text: str, letter: str) -> str:
    """Marks the syllable with the letter. A part of a syllable cannot have its own color."""

    text = _split(text)

    def color(match: re.Match[str]) -> str:
        if not _has(match[0], letter):
            return match[0]
        # Some browsers do not join letters across a tag. The joiner keeps their shape.
        before, after = (j * JOINER for j in _joined(text, *match.span()))
        return f"{before}<b>{before}{match[0]}{after}</b>{after}"

    marked = SYLLABLE.sub(color, text)
    if "<b>" not in marked:
        raise ValueError(f"{letter} is not in {text}")
    return unicodedata.normalize("NFC", marked)


def romanize(ipa: str, locale: str, text: str = "") -> str:
    table = ROMANIZATION[locale]
    pattern = "|".join(map(re.escape, sorted(table, key=len, reverse=True)))
    ipa = unicodedata.normalize("NFD", ipa).replace("\u0303ː", "ː\u0303")
    if locale == "ar_xa":
        ipa = ipa.removeprefix("/ʔ")  # every word that starts with a vowel has it
        if text.startswith("ال"):  # the article: al-bayt, an-nār
            ipa = re.sub("^/?(a.ˤ?)", r"\1-", ipa)
    return re.sub(pattern, lambda m: table[m[0]], ipa)


def _path(data_dir: Path, source: str, target: str) -> Path:
    return data_dir / FOLDER / f"{source}-to-{target}.csv"


def _write(path: Path, rows: list[dict[str, str]]) -> None:
    with open(path, "w", encoding="utf-8", newline="") as f:
        writer = csv.DictWriter(f, list(rows[0]), lineterminator="\n")
        writer.writeheader()
        writer.writerows(rows)


def ensure_guids(data_dir: Path, deck: Deck) -> int:
    """New letters get a GUID, which must stay the same forever."""
    path = _path(data_dir, deck.source_locale, deck.target_locale)
    rows = csv_rows(path)
    new = [r for r in rows if not r["guid"]]
    for row in new:
        row["guid"] = new_guid()
    if new:
        _write(path, rows)
    return len(new)


# ---------------------------------------------------------------- Audio


def _codes(text: str) -> str:
    return "_".join(f"{ord(c):04x}" for c in _split(text))


def audio_name(locale: str, kind: str, text: str) -> str:
    """File names have no letters of the script: some programs cannot read them."""
    return f"al_{locale}_{kind}_{_codes(text)}.mp3"


def _own_word(cell: str) -> tuple[str, str, str] | None:
    if "|" not in cell:
        return None
    text, ipa, meaning = cell.split("|")
    return text, ipa, meaning


def make_alphabet_audio(
    data_dir: Path,
    locale: str,
    audio_folder: Path,
    voices: list[str],
    speak: Callable[[str, bool, str], bytes],
    limit: int | None = None,
    delay: float = 1.0,
    seed: int | str = 42,
) -> int:
    """Makes the missing audio of the letters and of the words that only this deck has."""
    rng = random.Random(None if seed == "random" else seed)
    needed: dict[str, str] = {}
    for path in sorted((data_dir / FOLDER).glob(f"*-to-{locale}.csv")):
        for row in csv_rows(path):
            if row["say"]:
                needed[audio_name(locale, "letter", row["say"])] = row["say"]
            for number in "123":
                if own := _own_word(row[f"word {number}"]):
                    needed[audio_name(locale, "alphabet", own[0])] = own[0]
    missing = [(n, t) for n, t in needed.items() if not (audio_folder / n).is_file()]
    missing = missing[:limit]
    audio_folder.mkdir(parents=True, exist_ok=True)
    for count, (name, text) in enumerate(missing, 1):
        print(f"{count} of {len(missing)}: {text}")
        (audio_folder / name).write_bytes(speak(text, False, rng.choice(voices)))
        if count < len(missing):
            time.sleep(delay)
    return len(missing)


def alphabet_status(data_dir: Path, source: str, target: str, audio: Path) -> int:
    """Percentage of the letters with audio."""
    rows = [r for r in csv_rows(_path(data_dir, source, target)) if r["say"]]
    names = [audio_name(target, "letter", r["say"]) for r in rows]
    return 100 * sum((audio / n).is_file() for n in names) // (len(names) or 1)


# ---------------------------------------------------------------- Notes


def _word(cell: str, locale: str, words: Examples, meanings: Examples) -> Word:
    if own := _own_word(cell):
        text, ipa, meaning = own
        return Word(text, ipa, audio_name(locale, "alphabet", text), "", meaning)
    word = words.get(cell)
    if word is None or not word.ipa:
        raise ValueError(f"{cell!r} is not a word with IPA")
    return Word(word.text, word.ipa, word.audio, word.source, meanings[cell].text)


def _sound(name: str, has_audio: Callable[[str], bool]) -> str:
    return f"[sound:{name}]" if name and has_audio(name) else ""


def _listening(row: dict[str, str], word: Word, audio: str) -> list[str]:
    """The word has one of two letters that sound similar. Which one do you hear?"""
    pair = row["listen for"].split()
    heard = [p for p in pair if _has(word.text, p)]
    if len(pair) != 2 or len(heard) != 1 or not audio:
        raise ValueError(
            f"{row['letter']}: {word.text} needs audio and one of {row['listen for']}"
        )
    options = " &nbsp;or&nbsp; ".join(show(p) for p in pair)
    return [audio, options, show(heard[0]), mark(word.text, heard[0])]


def alphabet_notes(
    data_dir: Path,
    deck: Deck,
    words: Examples,
    meanings: Examples,
    has_audio: Callable[[str], bool],
    tags: list[str],
) -> tuple[list[CrowdAnkiNote], set[str]]:
    """The notes, in the order of the file, and the names of their audio files."""
    locale = deck.target_locale
    rows = csv_rows(_path(data_dir, deck.source_locale, locale))
    order = [r["letter"] for r in rows]
    notes, media, read = [], set(), set()
    for number, row in enumerate(rows):
        letter, known = row["letter"], order[: number + 1]
        found = [
            _word(row[f"word {n}"], locale, words, meanings)
            for n in "123"
            if row[f"word {n}"]
        ]
        letter_audio = _sound(audio_name(locale, "letter", row["say"]), has_audio)
        write = "" if row["romanization"] == "–" else row["romanization"]
        fields = [show(letter), letter_audio, row["romanization"], row["ipa"]]
        fields += [row["group"], row["sound"], row["tip"], row["hint"]]
        fields += [*_shape_fields(letter, deck.source_locale), "", write]

        reading = ""
        if found and number >= NO_READING[locale]:
            word = found[0]
            if new := unknown_letters(word.text, known, order):
                raise ValueError(
                    f"{letter}: {word.text} has {' '.join(new)}, too early"
                )
            if word.text in read:
                raise ValueError(f"{letter}: {word.text} is word 1 of two letters")
            read.add(word.text)
            reading = word.text
        fields.append(reading)
        for word in found:
            fields += [mark(word.text, letter)]
            fields += [romanize(word.ipa, locale, word.text), word.ipa]
            fields += [_sound(word.audio, has_audio), word.meaning]
        fields += [""] * (5 * (3 - len(found)))

        if row["listen for"]:
            word = _word(row["listen to"], locale, words, meanings)
            found.append(word)
            fields += _listening(row, word, _sound(word.audio, has_audio))
            fields += [f"{romanize(word.ipa, locale, word.text)}: {word.meaning}"]
        else:
            fields += [""] * 5
        sources = dict.fromkeys(w.source for w in found if w.source)
        if letter_audio:
            sources["Google Cloud TTS"] = None
        fields.append("Audio:<br>" + "<br><br>".join(sources) if sources else "")
        media |= set(re.findall(r"\[sound:(.+?)\]", "".join(fields)))
        priority = f"AnkiLangs::Priority::{PRIORITIES[row['priority']]}"
        kind = f"AnkiLangs::Alphabet::{row['group'].replace(' ', '_').capitalize()}"
        notes.append(
            CrowdAnkiNote(
                row["guid"], fields, deck.note_model_uuid, [*tags, kind, priority]
            )
        )
    return notes, media
