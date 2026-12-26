# Prototypes of new decks

Small decks to try new kinds of cards, before a kind is built for real. They are not published, not on the website and not
in the review app. **No native speaker has checked them.**

```bash
just prototypes
```

This makes `.apkg` files for Anki and `preview.html` (all cards, in the browser) in `build/prototypes/`. Learning progress
does not move to a later real deck: it gets new IDs.

| Prototype | Level | Cards | The idea to test |
|---|---|---|---|
| `en_natural_english` | B2–C1 | 26 | Sentence cards only: phrasal verbs, idioms, patterns |
| `en_advanced_words` | C1 | 68 | Monolingual: "pecuniary", "peevish" and 28 more |
| `de_en_word_partners` | B1 | 28 | Gaps, where German misleads: "make a decision" |
| `es_grammar_gaps` | A2–B2 | 36 | Grammar as gaps in sentences, one reason per card |
| `es_sentences` | A1–A2 | 30 | Sentences from the 625 words, and at most one new thing |
| `fr_ipa` | all | 66 | Say, hear and read IPA. Has audio today: words and recordings come from the 625 words |

## Why they look like this

Mostly from [Antimoon](https://www.antimoon.com/how/usingsm-makeitems.htm):

- **Sentence first.** You read and understand. No definition has to be recalled, so synonyms are no problem. The deck
  descriptions say how to grade such a card.
- **No card with only a definition.** "relating to money" could be "financial" or "monetary". The card "Which word?" is a gap
  in a second sentence, with the first letter.
- **One gap, one reason.** If another word is also correct, the answer says so.
- **Pronunciation cards only for surprises**, like "epitome" or "debris" (8 of 30 words).
- **Short.** Two short sentences are better than a long one.
- Sentences and definitions are our own, not from a dictionary.

## Add or change cards

Edit `notes.csv`. The text in braces is what the card is about: `Madrid {es} la capital de España.` The other columns are
the fields of the note type in `note_types/`. `Word 1` to `Word 3` (`fr_ipa`) and `Words` (`es_sentences`) are keys of the 625
words. The build stops if a key does not exist.

A new deck: copy a folder and change `deck.yaml`. It needs no Python code if it uses one of the four note types.

## Questions for you

1. Which kinds should become real decks? My order: `fr_ipa` (cheap for all languages with IPA and audio), `es_sentences`
   (continues the 625 words), `es_grammar_gaps`.
2. Is the first letter in "Which word?" too much help?
3. Should the word that a sentence card is about be marked? Antimoon does not mark it, so that you look at the whole sentence.
4. Single words in `es_sentences` play only after a tap. The sentences need their own audio.

## Before one of them becomes a real deck

- Native speakers check it, and sentences get audio.
- The review app and `src/data/` need the new shapes: a gap, a rule, a link from a sentence to its words
  ([ADR-003](../docs/adr-003-sentences.md)). Now only the prototypes know them.
- Fields and templates are final: they can never change after the first release.

## More ideas, not built

- **False friends**: "bekommen" is not "become". Two cards that show the difference.
- **Hear the difference in a sentence**: minimal pairs in context, "Is it *ship* or *sheep*?"
- **Verb forms by frequency**: only the 50 most used irregular forms, each in a sentence.
- **Answer the question**: the front is a question from a conversation, you say any good answer, the back has two.
- **Formal or informal**: "Give me a hand" ↔ "Could you please assist me?"
- **Dictation**: hear a sentence, write it.
- **Numbers, dates, prices by ear**: "setenta y siete" at normal speed.
