# ADR-007: Concepts, Words and Card Rules

## Status
In use (2026-12-26, gender and number forms: 2026-12-29). Extends the storage part of [ADR-003](adr-003-sentences.md).

## Context

Today a `key` is already a concept (`old [opposite of "new"]`), but each concept has exactly one text per
language, and its name is an English word. Words and concepts do not match one to one:

- 212 of 629 concepts share a word with another concept in at least one language.
- In 40 cases, both sides of the card are the same for two concepts: `Himmel` / `cielo` for "sky" and
  "heaven" (#75).
- 42 texts hold several words (`el barco; el buque`). The learner cannot learn them separately.
- The 1,917 hints are written per deck, but only 478 are different per concept and source language.

## What a concept is

**A concept is a cluster of things, real or imaginary, that people by convention group together and label.** It is not a word, and
it is not a dictionary entry.

- **Nature does not make the groups.** No law of nature separates a chair from a table. There are objects between the two, and
  people do not agree about them. We group them anyway, to talk to each other.
- **The borders are not sharp, and that is normal.** "Blue" goes over into green and purple step by step, but most people understand it.
  This is also true for abstract things, such as love.
- **A word points to one or more concepts.** The love of a parent and the love of a couple are two concepts. Some languages have a word
  for each. English uses "love" for both. That English has one word does not make them one concept.
- **So a concept does not belong to a language.** Its English name in the app is only a label for us. Never decide from the English
  word, or from the words of any one language, how many concepts there are.

**The test: do the words point to different things?** Things are also people, groups, relations, situations and who speaks.

| Words | Do they point to different things? | Concepts |
|---|---|---|
| `el profesor`, `la profesora` | Yes: a man, a woman | 2 |
| `ellos`, `ellas` | Yes: a group with a man in it, a group of women | 2 |
| `Obrigado.`, `Obrigada.` | Yes: a man thanks, a woman thanks | 2 |
| `die Fahrkarte`, `die Eintrittskarte` | Yes: for travel, for an event | 2 |
| Arabic ـكَ, ـكِ ("your"), Portuguese `deles`, `delas` ("their") | Yes: the owner is a man, a woman | 2. German `dein`, `deine` belong to both |
| `la tarde`, `la noche` for "the evening" | Yes: still light, already dark | 2 |
| `mein`, `meine` | Only to different classes of nouns, not of objects | 1, with an extra word |
| "to mix", "to stir" | A little: to stir is one way to mix | 1, with an extra word |

**The number of concepts is always a tradeoff.** We could find a difference in almost each pair. We split if the difference helps the learner,
and put the words together if it is too small to be useful. The last two rows are such decisions, not laws.

**Help for the decision:** keep the thing, and use another noun for it. If the form changes, it follows the noun, and a split does not help.
The same car is `mein Wagen` or `meine Karre`. But a woman says `Obrigada.`, whatever she gives thanks for.

This is near to ideas of Ludwig Wittgenstein (*Philosophical Investigations*): the things that we call "games" have no single common
property, only "family resemblances" (§ 66–67), and a concept with "blurred edges" is still useful (§ 71). What a word means depends on how
people use it (§ 43). In psychology, the prototype theory of Eleanor Rosch is similar: a kitchen chair is a better example of a chair than a
beanbag.

## Decision

**The data connects words to concepts, not words to words. A concept is what a person wants to say, and languages have words or phrases for it.** "Tengo frío" and "Mir
ist kalt" are one concept, although no word matches.

- **Concept:** neutral ID, English working name (only in the app), picture.
- **Word:** a text with its sound in one language, with IPA and audio. It exists once, also if it has several
  concepts. A phrase or sentence is a word in this sense. A text
  never holds two words (`el actor / la actriz`).
- **Link:** one main word per concept and language, and any number of extra words.
- **Explanation:** one short text per concept and language ("unit of length"). It is the source of the hints.
- **Deck:** one list of concepts and two languages. Hints and duplicates are calculated only inside a deck.

**Two concepts can exist without two entries in our data: split one only if a deck needs the difference.** Categories are never exactly equal: an armchair is a
chair, but in German a "Sessel" and not a "Stuhl". A beginner needs only chair → Stuhl. A later deck adds
"armchair", and only there the difference matters. So the level of the learner needs no feature.

**Gender and number forms (#59): a different meaning gives two concepts. A different grammar form of the same meaning
gives one concept with several words.**

- **It is a different meaning if the words point to different people.** "Male teacher" and "female teacher" are two concepts. So are
  a mixed group and a group of women (`ellos`, `ellas`), and a man and a woman who speak (`Obrigado.`, `Obrigada.`).
- **It is only grammar if the form follows another word of the sentence.** Here the difference is too small to be useful for a learner. `mein`, `meine` are one concept: `mein` is the main word,
  `meine` an extra word.
- If a usual word for a woman exists (`de lerares`), the second concept gets it. If one word is usual for both (`läraren`, `legen`), both
  concepts use it, and then the deck has one note. Its hint says only what both have in common.

### Card rules

**Pronunciation and Spelling cards belong to the concept. Reading and Listening cards belong to the word.**

| Case | Example | Result |
|---|---|---|
| Two concepts, same words in both languages | `Himmel` ↔ `cielo` | One note, no hint |
| Two concepts, one language has two words | the sky, heaven ↔ `el cielo` | Two notes, hints where the word is unclear |
| Two concepts, same text in the source language | the teacher ↔ `el profesor`, `la profesora` | Two notes with a Pronunciation hint. The answer also shows the explanation ("female") |
| Extra word in the target language | the ship ↔ `el barco`, `el buque` | Full note for `el barco`. Its answer says "Also correct: el buque". Small note (Reading, Listening) for `el buque` |
| Rare extra word | an admin switches the test of `el buque` off | Full note only. It still says "Also correct: el buque" |
| No own word in both languages | "you two" (Arabic) in EN → ES | Not in the deck (#97) |

- **Speaking:** each word of the concept is a correct answer.
- **Reading and Listening:** one word of the target language at a time, never two together. The second word would
  give too much context.
- **Source language:** the learner knows it, so all words of the concept are shown together, except rare ones
  ("big / large" → `groß`). In the other direction, `big` and `large` each have their own Reading and Listening
  cards.
- An admin can override the result for one deck: exclude a concept, or keep two notes separate.

### Hints

- The app calculates which cards need a hint: another note of the deck has the same question.
- The hint is the explanation in the source language. People can add text for one deck ("body part" + "below
  the ankle"), replace it, or add a hint where the app sees no need.
- **A deck can build on another deck** with the same languages. Its hints then also consider the words of that
  deck, which does not change. Example: `la carta` is "the letter" in the first deck, without a hint. A later
  deck adds "the menu", also `la carta`, with the hint "in a restaurant". No hint means: the word from the basic
  deck.
- Listening also counts words that sound the same. This finds 21 cards without a hint today, for example
  `la mère` / `la mer`.

### Limits from Anki

- **Never change a GUID, and do not add, remove, rename or move fields or card templates of a published note type.** Otherwise
  updates create duplicates or are ignored (tested in Ultimate History, `docs/deck-updates.md`). New HTML or CSS is no problem.
- **One exception, with the next release of each deck:** the new field `ID`, for the link to the app. Learners follow
  [special steps](../website/content/one-time-update.md) one time (decision 60 in [webapp-decisions.md](webapp-decisions.md)).
- **A GUID cannot move to another note type.** Anki ignores the update, or mixes up the cards (tested with `check-apkg`). So main and extra words
  have one note type. Its field `Extra Word` hides the cards Pronunciation and Spelling.
- **A GUID belongs to a word with a meaning in a deck** (decision 71 in [webapp-decisions.md](webapp-decisions.md)).
- An update cannot delete notes. Learners keep the merged notes (22 in the 12 published 625-word decks). The
  release notes list them.

## Alternatives Considered

- **Word pairs per deck,** as most dictionaries: simple, but each of the 22 decks repeats the same decisions,
  and a new language starts from zero.
- **All words of a concept on one card** (today): the learner sees `el barco; el buque` only together, and the
  Spelling card is unclear.
- **Extra words only shown, never tested:** fewer cards, but learners must understand the word that a speaker
  selects.
- **All combinations of words as cards:** many similar cards with little use.
- **Hints calculated across all decks:** beginners get hints about words that they never saw, and old cards change
  with each new deck.
- **Existing concept lists** as the base (below): thousands of concepts with English definitions for research.
  Too fine for beginners. A link to them can be added later.

## Known approaches

- [Interlingual Index](https://aclanthology.org/2016.gwc-1.9): a flat list of concepts that connects wordnets.
- [Concepticon](https://concepticon.clld.org/about) and [CLICS](https://arxiv.org/html/2503.11377v2): concept
  sets for word lists. One word for several concepts is called "colexification".
- [Wikidata lexemes](https://www.wikidata.org/wiki/Wikidata:Lexicographical_data/Documentation): the sense of
  a word can point to a concept.

## Consequences

- A correction of a word or an explanation improves all decks that use it.
- A new deck between two existing languages needs mainly a review of its cards.
- A split affects all languages, so only admins do it.
- About 260 texts with two words are split (#59). A new one goes on the to-do list of the app.
- Solves #15 (partly), #20, #56, #57, #75, #97. Decides #58 and #59.
