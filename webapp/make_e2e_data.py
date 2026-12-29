"""`make e2e-data`: a small part of `src/` for the browser tests, in `webapp/e2e_data/`.

The tests expect exact words, and a correction by a reviewer must not break them. So this copy stays as
it is until somebody runs this again: after a change of the data format, or if a test needs more data.
Then read the diff: it also has the newest corrections, and tests can expect the old words.
"""

import shutil
import sys
from pathlib import Path

from al_tools import data_files, sentences
from al_tools.model import Data, DeckData, SentenceDeck

SOURCE = Path("src")
TARGET = Path("webapp/e2e_data")

LOCALES = {"en_us", "de_de", "es_es", "fr_fr", "it_it", "fa_ir", "ar_xa"}
# The words of the other languages have no audio here: 8 kB for each would be a lot in Git.
WITH_AUDIO = {"es_es", "ar_xa"}
DECKS = {"en_to_es_625"}
# How many notes, from the start
SENTENCE_DECKS = {
    "de_to_en_word_partners": 3,
    "en_to_ar_alphabet": 28,  # more than fit on the screen
    "en_to_de_minimal_pairs": 3,
    "en_to_en_natural_english": 3,
    "en_to_es_grammar": 5,
}
# Besides the example words of the letters
CONCEPTS = {
    *("c0001", "c0002", "c0003"),
    *("heaven", "the sky"),  # one word in Spanish
    *("the tree", "the clock", "the dog", "the lamp", "the chair"),
    "A coffee, please.",  # without audio in Spanish
}


def _examples(deck: SentenceDeck) -> set[str]:
    names = sentences.EXAMPLES.get(deck.kind, ())
    return {n.fields[x] for n in deck.notes.values() for x in names if x in n.fields}


def _small_deck(deck: DeckData, data: Data) -> DeckData:
    def kept(concept: str, word: str) -> bool:
        return concept in data.concepts and (not word or word in data.words)

    deck.concepts = {k: v for k, v in deck.concepts.items() if k in data.concepts}
    deck.guids = {k: v for k, v in deck.guids.items() if kept(*k)}
    deck.hints = {k: v for k, v in deck.hints.items() if kept(*k[:2])}
    return deck


def small(data: Data) -> Data:
    """Only what the tests need. Nobody has checked it."""
    out = Data()
    for id_, count in SENTENCE_DECKS.items():
        deck = out.sentence_decks[id_] = data.sentence_decks[id_]
        deck.notes = dict(list(deck.notes.items())[:count])
    wanted = CONCEPTS.union(*map(_examples, out.sentence_decks.values()))
    for id_, concept in data.concepts.items():
        if not {id_, concept.label} & wanted:
            continue
        out.concepts[id_] = concept
        out.links[id_] = {
            word: role
            for word, role in data.links[id_].items()
            if data.words[word].locale in LOCALES
        }
        for word in out.links[id_]:
            out.words[word] = data.words[word]
        concept.explanations = {
            k: v for k, v in concept.explanations.items() if k in LOCALES
        }
        concept.no_own_word &= LOCALES
    for word in out.words.values():
        if word.locale not in WITH_AUDIO:
            word.audio = word.audio_for = word.audio_source = ""
    for list_ in data.lists.values():
        list_.concepts = [c for c in list_.concepts if c in out.concepts]
        out.lists[list_.id] = list_
    out.decks = {id_: _small_deck(data.decks[id_], out) for id_ in DECKS}
    recordings = [w.audio for w in out.words.values()]
    for deck in out.sentence_decks.values():
        for note in deck.notes.values():
            recordings += [note.audio, *(r.audio for r in note.more_audio.values())]
    out.media = {name: data.media[name] for name in recordings if name}
    return out


def main() -> None:
    data = small(data_files.read(SOURCE / "data"))
    shutil.rmtree(TARGET, ignore_errors=True)
    data_files.write(TARGET / "data", data_files.to_files(data))
    pictures = {c.picture for c in data.concepts.values()}
    for folder, names in (("audio", data.media), ("imgs", pictures)):
        for file in sorted((SOURCE / "media" / folder).rglob("*")):
            if file.is_file() and file.name in names:
                target = TARGET / file.relative_to(SOURCE)
                target.parent.mkdir(parents=True, exist_ok=True)
                shutil.copyfile(file, target)
    print(f"{TARGET}: {len(data.concepts)} concepts, {len(data.media)} recordings")


if __name__ == "__main__":
    sys.exit(main())
