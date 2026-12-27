"""The decks for the script of a language.

The notes are in the order of learning. The example words are names of concepts, or
`word|/IPA/|meaning` if no such word has the letter.

Word 1 is a card of its own, "Read this word". It has only letters that the learner knows already.
The app shows a problem and the build stops if a change of the order breaks this.
"""

import re
import unicodedata
from dataclasses import dataclass

from al_tools.i18n import get_card_type_name, get_language_name, get_ui_string
from al_tools.ipa import Examples
from al_tools.markup import to_html
from al_tools.model import Recording, SentenceDeck, SentenceNote

MAX_SHAPES = 4  # each has a card template
TEMPLATES = ("Letter", "Writing", "Reading", "Listening")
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
class Shape:
    """Another shape of a letter, for example inside of a word."""

    text: str
    place: str  # the text `shape_…` in ui_strings.csv
    ask: bool = True  # if it has its own card


@dataclass(frozen=True)
class Word:
    text: str
    ipa: str
    audio: str
    source: str
    meaning: str


def labels(source_locale: str, target_locale: str) -> dict[str, str]:
    language = get_language_name(source_locale, target_locale)
    names = {t: t for t in TEMPLATES}
    names |= {f"Shape {n + 1}": "Shape" for n in range(MAX_SHAPES)}
    return {
        t: f"{language} | {get_card_type_name(source_locale, f'alphabet_{n.lower()}')}"
        for t, n in names.items()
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


def shapes(letter: str) -> list[Shape]:
    """The other shapes of a letter, up to `MAX_SHAPES`. Each script has its own rule here.

    The number can differ from letter to letter. Now only Arabic has some.
    """
    if letter in JOINED_ON_BOTH_SIDES:
        return [
            Shape(letter + LINE, "start"),
            Shape(LINE + letter + LINE, "middle"),
            Shape(LINE + letter, "end"),
        ]
    if letter == "لا" or letter in JOINED_TO_THE_LETTER_BEFORE:
        # Only a short line more: too easy for a card
        return [Shape(LINE + letter, "joined", ask=False)]
    return []


def _shape_fields(letter: str, source_locale: str) -> list[str]:
    """The shapes with their places, which of them have a card, and what to write."""
    found = shapes(letter)
    empty = [""] * (MAX_SHAPES - len(found))
    places = [get_ui_string(source_locale, f"shape_{s.place}") for s in found]
    fields = []
    for shape, place in zip(found, places, strict=True):
        fields += [shape.text, place]
    fields += [*empty, *empty]
    fields += [*("1" if s.ask else "" for s in found), *empty]
    alone = get_ui_string(source_locale, "shape_alone")
    return [*fields, " · ".join([alone, *places]) if found else ""]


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
    if not letter:
        return ""
    if letter.endswith(VIRAMA) and len(letters(letter)) > 1:
        return letter + CIRCLE
    return (
        CIRCLE + letter if unicodedata.category(letter[0]).startswith("M") else letter
    )


def mark(text: str, letter: str) -> str:
    """HTML that marks the syllable with the letter. A part of a syllable cannot have its own color."""
    text = to_html(_split(text))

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


def own_word(cell: str) -> tuple[str, str, str] | None:
    parts = [p.strip() for p in cell.split("|")]
    return (parts[0], parts[1], parts[2]) if len(parts) == 3 and all(parts) else None


# ---------------------------------------------------------------- Notes


def _sound(name: str) -> str:
    return f"[sound:{name}]" if name else ""


class Letters:
    """Makes the fields of the notes, one after the other in the order of the deck."""

    def __init__(self, deck: SentenceDeck, words: Examples, meanings: Examples) -> None:
        self.deck, self.words, self.meanings = deck, words, meanings
        self.order = [n.fields.get("letter", "") for n in deck.notes.values()]
        self.numbers = {id_: i for i, id_ in enumerate(deck.notes)}
        self.read: dict[str, str] = {}  # word 1 of which note

    def _word(self, cell: str, own_audio: Recording) -> Word:
        if own := own_word(cell):
            source = own_audio.audio_source if own_audio.audio else ""
            text, ipa, meaning = own
            return Word(text, ipa, own_audio.audio, source, meaning)
        word, meaning = self.words.get(cell), self.meanings.get(cell)
        if word is None or meaning is None or not word.ipa:
            raise ValueError(f"{cell!r} is not a word with IPA")
        return Word(word.text, word.ipa, word.audio, word.source, meaning.text)

    def fields(self, note: SentenceNote) -> list[str]:
        """Raises `ValueError` if a word does not fit."""
        row, locale = note.fields, self.deck.target_locale
        letter, number = row["letter"], self.numbers[note.id]
        names = [n for n in ("word_1", "word_2", "word_3") if row.get(n)]
        found = [self._word(row[n], note.recording(n)) for n in names]
        audio = _sound(note.audio)
        write = "" if row["romanization"] == "–" else row["romanization"]
        fields = [to_html(show(letter)), audio]
        fields += [
            to_html(row.get(name, ""))
            for name in ("romanization", "ipa", "group", "sound", "tip", "hint")
        ]
        shapes_ = _shape_fields(letter, self.deck.source_locale)
        fields += [*map(to_html, shapes_), "", to_html(write)]

        reading = ""
        if row.get("word_1") and number >= NO_READING[locale]:
            reading = found[0].text
            known = self.order[: number + 1]
            if new := unknown_letters(reading, known, self.order):
                raise ValueError(f"{reading} has {' '.join(new)}, too early")
            if self.read.setdefault(reading, note.id) != note.id:
                raise ValueError(f"{reading} is word 1 of two letters")
        fields.append(to_html(reading))
        for word in found:
            fields += [mark(word.text, letter)]
            fields += [to_html(romanize(word.ipa, locale, word.text))]
            fields += [to_html(word.ipa), _sound(word.audio), to_html(word.meaning)]
        fields += [""] * (5 * (3 - len(found)))

        if row.get("listen_for"):
            word = self._word(row.get("listen_to", ""), note.recording("listen_to"))
            found.append(word)
            fields += _listening(row["listen_for"], word)
            romanized = romanize(word.ipa, locale, word.text)
            fields += [to_html(f"{romanized}: {word.meaning}")]
        else:
            fields += [""] * 5
        sources = [w.source for w in found]
        if audio:
            sources.append(note.audio_source)
        shown = dict.fromkeys(to_html(s) for s in sources if s)
        fields.append("Audio:<br>" + "<br><br>".join(shown) if shown else "")
        return fields


def _listening(listen_for: str, word: Word) -> list[str]:
    """The word has one of two letters that sound similar. Which one do you hear?"""
    pair = listen_for.split()
    heard = [p for p in pair if _has(word.text, p)]
    if len(pair) != 2 or len(heard) != 1 or not word.audio:
        raise ValueError(f"{word.text} needs audio and one of {listen_for}")
    options = " &nbsp;or&nbsp; ".join(to_html(show(p)) for p in pair)
    return [
        _sound(word.audio),
        options,
        to_html(show(heard[0])),
        mark(word.text, heard[0]),
    ]
