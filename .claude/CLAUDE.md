# AnkiLangs Project Instructions

## Project Structure
- `src/data/`: `concepts.json`, `words/`, `decks/`, `sentences/`: copy of the data of the web app, never edit. `sentences/` also has the letters, sounds and pairs. `i18n/`: edit here
- `webapp/`: Web app, the source of words, hints and audio
- `src/note_models/`: Anki note types, one set of templates for all 625-word decks
- `src/media/`: Audio files and images
- `al_tools/`: Python CLI tools
- `build/`: Generated Anki decks

## Version Control
- Use `jj` (jujutsu) if available, otherwise fall back to `git`
- Commit messages follow conventional commits format (e.g., `feat:`, `fix:`, `refactor:`)

## Python Environment
- Run Python code using `uv`

## Code Verification
Before committing code, always:
1. `make check-code && make test`

With each change of the web app that users or the person who hosts it can notice, in the same commit:
1. Add a line to "Unreleased" in `webapp/CHANGELOG.md`: what is different for them, not how. Include necessary steps for an update (settings, database).

Before committing language data changes, always:
1. `uv run al-tools build --output /tmp/build` (builds all decks). `build/` changes only at a release.

## Language Data Management
**CRITICAL**: Never edit `concepts.json`, `credits.json`, `words/`, `decks/` or `sentences/` in `src/data/`. Change the data in the web app, by hand or
through its API, then `make pull`. See `docs/development.md` ("Data from the Web App"). Use the hosted app, https://app.ankilangs.org,
the default of `al-tools` and `make pull`. A local app is an option (`webapp/README.md`, "Local app with real data",
`AL_APP_URL=http://localhost:8000`). When in doubt which one to use, ask the user.

- API: `POST /api/changes` with operations (`webapp/server/ops.py`), key in `AL_API_KEY`. Use `AppClient` in `al_tools/app_client.py`.
- IPA must be enclosed in forward slashes: `/ˈɛksæmpəl/`. Every word needs text and IPA.
- Work of agents counts as not checked.

## Audio Generation

`uv run al-tools audio -l <locale>` makes the audio that the app needs (missing, out of date, marked by a reviewer) with Google Cloud
Text-to-Speech, and sends it to the app. Use `--gemini`: its voices are much better (not for SSML). `--limit N` makes only N files, `--delay N` waits N seconds between calls.

To fix the pronunciation without a change of the text, set `tts_text` of the word in the app:
- **Stress marks**: U+0301 after the stressed vowel, `замо́к` (lock) and `за́мок` (castle)
- **SSML**: set `tts_is_ssml`
- **Other spelling** that the voice says correctly

## Concepts
**A concept is a cluster of real or imaginary things that people group together by convention. It is not a word, and no language decides it,
also not English.** Words point to concepts. If two words point to different things (man/woman, mixed group/group of women, a man/a woman
who speaks, travel/event), they are two concepts, also if English has one word. Only if the form follows another word of the sentence
(`mein`/`meine`), it is one concept with an extra word. Never two words in one text (`a / b`). Read "What a concept is" in
`docs/adr-007-concept-model.md` before you split, merge or make concepts.

## Hints System
Hints disambiguate ambiguous words without revealing the translation. There are 4 card types, each with its own hint. The usual hint is the explanation of the concept, and the app shows it only on cards that need it:

**Reading hint** - User reads target word, produces source meaning
- EN→ES example: User sees "el banco" and doesn't know if it means "bank" (financial) or "bench" (sitting). Hint: `for money`

**Listening hint** - User hears target word, produces source meaning
- EN→ES example: User hears "el banco" and doesn't know if it means "bank" or "bench". Hint: `for money`

**Pronunciation hint** - User sees source word, pronounces target word
- EN→ES example: User sees "the bank" and doesn't know whether to say "el banco" (financial) or "la orilla" (river). Hint: `financial institution`

**Spelling hint** - User sees source word AND hears target word, spells target word
- Hardly ever needed: the combination of seeing meaning and hearing pronunciation removes almost all ambiguity. Only needed for target language homophones where the source language meaning is also ambiguous.

**Key insight:** Reading/Listening hints address **target language** ambiguity (what the user sees/hears). Pronunciation/Spelling hints address **source language** ambiguity (what the user must produce). These may require *different* hints for the same entry.

**Complete example - EN→ES entry for "the bank" → "el banco" (financial):**
- `pronunciation hint`: `financial institution` — EN "bank" is ambiguous (financial vs river)
- `spelling hint`: (not needed — user sees meaning and hears pronunciation)
- `reading hint`: `for money` — ES "banco" is ambiguous (bank vs bench)
- `listening hint`: `for money` — same reason

**When hints are NOT required:**
- Unambiguous words in both languages: `cat`/`gato`, `dog`/`perro`, `house`/`casa`
- When neither source nor target word has multiple common meanings

**Negative examples (DON'T do this):**
- ❌ `banco` as hint (reveals translation)
- ❌ `one meaning of bank` (too vague, useless)
- ❌ `where you put your savings` (gives away the meaning)
- ❌ `the animal` on `cat` (unnecessary, unambiguous word)
- ❌ `60 minutes` for "the hour" (too specific, essentially defines the word — use `unit of time` instead)

**Guidelines:**
- Only add hints when source OR target word has multiple distinct meanings
- Hints should help the user pick between the ambiguous meanings, NOT define the word. The right level of specificity is the minimum needed to distinguish the options (e.g., `device` vs `unit of time` for clock/hour, NOT `tells the time` vs `60 minutes`)
- Shorter is better, but hints can be longer if necessary
- The to-do lists of the app show ambiguous words without hints

## Testing Guidelines
Follow the testing guidelines in `docs/development.md`.

## Common Commands
- New 625-word deck: an admin makes it in the app ("New deck"), then `make pull` makes its files. Never only in Git
- `make build DECKS=<deck>`: Build a deck into `build/`
- `make dev`: Run the web app with test data and test users
- `make pull`: Get the newest data from the app
- `make check-code`: Format and lint code
- `make test`: Run tests
- `make test-update-golden`: Update expected test output files

## Documentation
- `docs/development.md`: Workflows and instructions for developers
- `docs/design-webapp.md`: The web app, source of the data. `docs/changeover.md`: what is left to do
