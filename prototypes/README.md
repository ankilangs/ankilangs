# Prototypes of new decks

Small decks to try new kinds of cards, before a kind is built for real. **No native speaker has checked them.**

**Each of them is a real deck now** ([decision 52](../docs/webapp-decisions.md)). Correct the texts there, in the web app. The
files here are the old state and do not change the decks.

```bash
make prototypes
```

This makes `.apkg` files for Anki and `preview.html` (all cards, in the browser) in `build/prototypes/`. Learning progress
does not move to a later real deck: it gets new IDs.

| Prototype | Level | Cards | The idea to test |
|---|---|---|---|
| `en_advanced_words` | C1 | 68 | English only: "pecuniary", "peevish" and 28 more |
| `en_natural_english` | B2–C1 | 52 | English only: phrasal verbs, idioms, patterns |
| `es_in_es`, `de_in_de`, `fr_in_fr` | B1–B2 | 40 each | The same in Spanish, German, French: expressions, structures, words |
| `de_en_word_partners` | B1 | 28 | Gaps, where German misleads: "make a decision" |
| `es_grammar_gaps` | A2–B2 | 36 | Grammar as gaps in sentences, one reason per card |

First sentences for beginners ("My name is …") are not here: they are a real deck already, *Basic Phrases*.

## Why they look like this

Mostly from [Antimoon](https://www.antimoon.com/how/usingsm-makeitems.htm):

- **Sentence first.** You read and understand. No definition has to be recalled, so synonyms are no problem. The deck
  descriptions say how to grade such a card.
- **One note type for words, expressions and patterns.** "Pecuniary", "to call something off" and "used to" need the same
  things: sentences, an explanation, a gap. A separate type only for reading had no advantage: who only wants to read suspends
  `card:Word`.
- **1 to 5 sentences per note.** The card shows mostly another one from day to day, so that you learn the word and not the sentence. The
  answer shows all of them. It is one card, not five: five cards are five times the reviews, and Anki would plan each one alone.
- **No card with only a definition.** "relating to money" could be "financial" or "monetary". The card "Which word?" is a gap
  in a sentence, with the first letters. On the same day, it uses another sentence than the reading card.
- **Monolingual** explanations are easier than the word that they explain. If that is not possible, the word is too early.
- **One gap, one reason.** If another word is also correct, the answer says so.
- **Pronunciation cards only for surprises**, like "epitome" or "debris" (8 of 30 words).
- **Short.** Two short sentences are better than a long one.
- Sentences and definitions are our own, not from a dictionary.

## Add or change cards

Edit `notes.csv`. The text in braces is what the card is about: `Madrid {es} la capital de España.` The other columns are
the fields of the note type in `src/note_models/sentences/`. `Sentence 2` to `Sentence 5` can be empty.

A new deck: copy a folder and change `deck.yaml`. It needs no Python code if it uses one of the two note types.

| Prototype | Real deck |
|---|---|
| `en_advanced_words` | `en_to_en_advanced_words` |
| `en_natural_english` | `en_to_en_natural_english` |
| `es_in_es`, `de_in_de`, `fr_in_fr` | `es_to_es_sentences`, `de_to_de_sentences`, `fr_to_fr_sentences` |
| `de_en_word_partners` | `de_to_en_word_partners` |
| `es_grammar_gaps` | `en_to_es_grammar` |

## Questions for you

1. Are the first letters in the gap too much help?
2. Should the word that a sentence card is about be marked? Antimoon does not mark it, so that you look at the whole sentence.

## Before the first release of the real decks

- Native speakers check it, and sentences get audio.
- Fields and templates are final: they can never change after the first release.

## More ideas, not built

- **False friends**: "bekommen" is not "become". Two cards that show the difference.
- **Hear the difference in a sentence**: minimal pairs in context, "Is it *ship* or *sheep*?"
- **From spelling to sound**: "eau" is /o/, with the exceptions. A partner for the IPA decks.
- **Verb forms by frequency**: only the 50 most used irregular forms, each in a sentence.
- **Answer the question**: the front is a question from a conversation, you say any good answer, the back has two.
- **Formal or informal**: "Give me a hand" ↔ "Could you please assist me?"
- **Dictation**: hear a sentence, write it.
- **Numbers, dates, prices by ear**: "setenta y siete" at normal speed.
