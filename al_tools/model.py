"""The language data: concepts, words and decks (ADR-007).

Plain objects without any I/O. The CSV files, the JSON files and the database of the web app are
all converted to and from `Data`.
"""

from dataclasses import dataclass, field

MAIN, EXTRA, RARE = "main", "extra", "rare"
ROLES = (MAIN, EXTRA, RARE)
PRONUNCIATION, SPELLING = "Pronunciation", "Spelling"
LISTENING, READING = "Listening", "Reading"
CARDS = (PRONUNCIATION, SPELLING, LISTENING, READING)

# How soon a beginner needs a word. The value is the end of the tag in Anki.
PRIORITIES = {"1": "1_Essential", "2": "2_Useful", "3": "3_Later"}

RTL_LOCALES = {"ar_xa", "fa_ir"}


@dataclass
class Concept:
    id: str
    label: str
    clarification: str = ""
    picture: str = ""  # file name
    picture_source: str = ""
    priority: str = ""  # one of PRIORITIES, for all languages
    explanations: dict[str, str] = field(default_factory=dict)  # by locale
    no_own_word: set[str] = field(default_factory=set)  # locales


@dataclass
class Word:
    id: str
    locale: str
    text: str
    ipa: str = ""
    ipa_for: str = ""  # the text that the IPA belongs to
    audio: str = ""  # file name
    audio_for: str = ""  # the text that the audio says
    audio_source: str = ""
    tts_text: str = ""
    tts_is_ssml: bool = False

    @property
    def ipa_outdated(self) -> bool:
        return bool(self.ipa) and self.ipa_for != self.text

    @property
    def audio_outdated(self) -> bool:
        return bool(self.audio) and self.audio_for != self.text

    @property
    def valid_ipa(self) -> str:
        return "" if self.ipa_outdated else self.ipa


@dataclass
class Hint:
    addition: str = ""
    replacement: str = ""


@dataclass
class DeckConcept:
    """What is special for one concept in one deck."""

    excluded_reason: str = ""
    keep_separate: bool = False
    notes: str = ""

    def __bool__(self) -> bool:
        return bool(self.excluded_reason or self.keep_separate or self.notes)


@dataclass
class DeckData:
    id: str
    list: str
    source_locale: str
    target_locale: str
    builds_on: str = ""
    concepts: dict[str, DeckConcept] = field(default_factory=dict)
    # Keys are (concept, word). The word is "" for a full note.
    guids: dict[tuple[str, str], str] = field(default_factory=dict)
    hints: dict[tuple[str, str, str], Hint] = field(default_factory=dict)  # + card


@dataclass
class ConceptList:
    id: str
    name: str
    concepts: list[str] = field(default_factory=list)


@dataclass
class Recording:
    audio: str = ""  # file name
    audio_for: str = ""  # the text that the audio says
    audio_source: str = ""


@dataclass
class SentenceNote:
    """One note of a deck with its own notes. What each field means: `al_tools.sentences`."""

    id: str
    guid: str
    fields: dict[str, str] = field(default_factory=dict)  # only those with a text
    audio: str = ""  # file name
    audio_for: str = ""  # the text that the audio says
    audio_source: str = ""
    # If the note has several, for example both words of a pair. By name of the field.
    more_audio: dict[str, Recording] = field(default_factory=dict)

    def recording(self, slot: str = "") -> Recording:
        if slot:
            return self.more_audio.get(slot, Recording())
        return Recording(self.audio, self.audio_for, self.audio_source)


@dataclass
class SentenceDeck:
    """A deck with its own notes: sentences, letters, sounds or pairs of words.

    The notes are in the order of learning. Letters and sounds use words of concepts as examples.
    """

    id: str
    kind: str  # one of `sentences.KINDS`
    name: str
    source_locale: str
    target_locale: str
    notes: dict[str, SentenceNote] = field(default_factory=dict)


@dataclass(frozen=True)
class Check:
    """Somebody checked this, and it has not changed since."""

    aspect: str  # word, audio, ipa, card
    concept: str = ""  # or the note of a sentence deck
    word: str = ""
    deck: str = ""


@dataclass
class Data:
    concepts: dict[str, Concept] = field(default_factory=dict)
    words: dict[str, Word] = field(default_factory=dict)
    links: dict[str, dict[str, str]] = field(
        default_factory=dict
    )  # concept, word: role
    lists: dict[str, ConceptList] = field(default_factory=dict)
    decks: dict[str, DeckData] = field(default_factory=dict)
    sentence_decks: dict[str, SentenceDeck] = field(default_factory=dict)
    media: dict[str, str] = field(default_factory=dict)  # audio file: SHA-256
    checked: set[Check] = field(default_factory=set)
    _index: dict[tuple[str, str], list[tuple[str, Word]]] | None = field(
        default=None, repr=False, compare=False
    )

    def freeze(self) -> None:
        """Makes `words_of` fast. After this, words and links must not change any more."""
        self._index = None
        index: dict[tuple[str, str], list[tuple[str, Word]]] = {}
        for concept, links in self.links.items():
            for locale in {self.words[id_].locale for id_ in links}:
                words = self.words_of(concept, locale)
                index[concept, locale] = [(links[w.id], w) for w in words]
        self._index = index

    def words_of(self, concept: str, locale: str, *roles: str) -> list[Word]:
        """Words of a concept in one language: first the main word, then by ID."""
        if self._index is not None:
            known = self._index.get((concept, locale), [])
            return [w for role, w in known if not roles or role in roles]
        found = [
            (ROLES.index(role), id_)
            for id_, role in self.links.get(concept, {}).items()
            if self.words[id_].locale == locale and (not roles or role in roles)
        ]
        return [self.words[id_] for _, id_ in sorted(found)]

    def main_word(self, concept: str, locale: str) -> Word | None:
        return next(iter(self.words_of(concept, locale, MAIN)), None)

    def concepts_of(self, word: str) -> list[str]:
        return sorted(c for c, words in self.links.items() if word in words)

    def concepts_by_word(self) -> dict[str, list[str]]:
        """Like `concepts_of` for all words, faster than one call for each."""
        out: dict[str, list[str]] = {id_: [] for id_ in self.words}
        for concept in sorted(self.links):
            for word in self.links[concept]:
                out[word].append(concept)
        return out

    @property
    def locales(self) -> list[str]:
        return sorted({w.locale for w in self.words.values()})
