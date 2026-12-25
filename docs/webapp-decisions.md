# Decisions During the Implementation of the Web App

Choices that [design-webapp.md](design-webapp.md) and the requirements left open, made while building. Each one can
change later. "Cost to change" says how much work that is.

## Decks and templates

### 1. File names of releases stay without accents

`language_names.csv` had "Franzosisch", "Aleman" and "Ingles", because the names were also used for file names. The
cards need "Französisch". Now the CSV file has the correct names and `get_apkg_filename` removes the accents. The card
labels and the file names of releases do not change.

*Cost to change:* small.

### 2. `just build` still uses the CSV files

The new card rules are ready (`al-tools build --concepts <folder>`), but they are not used for the normal build until
you accept [the report of differences](concept-model-differences.md) and change over. After that, `src/data/concepts.json`
exists and `al-tools build` uses the JSON files by itself.

*Cost to change:* none.

### 3. Notes of a merged group

ADR-007 says which concepts become one note, but not what happens with their other content. Now:

- The picture comes from the first concept that has one, and notes of all concepts are together.
- If a third note asks the same question, the hint has all explanations ("nature; religion").
- The old hints of merged notes are dropped, because the second card is gone.

*Cost to change:* small, only `al_tools/cards.py`.

### 4. A learner with two notes for the same text but different sounds

Persian `نه` ("nine", "no"): only the Reading card gets a hint, because the two words sound different. If one of the
two IPAs is missing or out of date, the Listening card gets a hint too. A hint too much is better than a card that
nobody can answer.

### 5. English hints in decks for speakers of another language

27 hints of DE → LA and one of ES → DE are in English. The import does not take them as German or Spanish explanation.
If a correct explanation exists, it replaces them. Otherwise the English hint stays on the card, and the to-do list
"hints that differ from the explanation" shows it.

### 6. The second note type is only in decks that need it

Its name is "EN to ES | Extra word | AnkiLangs.org". Without extra words, learners do not get an empty note type.

### 7. Two cards with the same question *and* the same hint are a serious problem too

The requirements name only cards without a hint. The same hint on both cards does not help either.

### 8. All text is Unicode NFC

Anki stores all fields as NFC. Four Portuguese IPAs were not. With one form everywhere, "this text already exists" finds
each word.
