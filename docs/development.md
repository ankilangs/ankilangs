# Development Documentation

This documentation is for developers who want to make complex changes to AnkiLangs. For simple contributions like fixing translations, see [CONTRIBUTING.md](../CONTRIBUTING.md) instead.

## Table of Contents

- [Setup](#setup)
  - [Linux](#linux-setup)
  - [macOS](#macos-setup)
  - [Windows (WSL)](#windows-wsl-setup)
- [Project Structure](#project-structure)
- [Data from the Web App](#data-from-the-web-app)
- [Code Quality](#code-quality)
- [Testing](#testing)
- [Learning Hints](#learning-hints)

## Setup

### Prerequisites

All platforms require:
- **Python 3.10+** - Programming language
- **uv** - Fast Python package installer and project manager
- **Anki** - Flashcard application (for testing decks)
- **CrowdAnki add-on** - Anki add-on for importing/exporting decks
- **Make** (optional) - Task runner for simplified commands
- **ffmpeg** (optional) - Required only for the web app and its tests

### Linux Setup

#### Ubuntu/Debian

```bash
# Install system dependencies
sudo apt update
sudo apt install python3 python3-pip git ffmpeg make

# Install uv (Python package manager)
curl -LsSf https://astral.sh/uv/install.sh | sh

# Install Anki
# Download from https://apps.ankiweb.net/#download

# Clone repository
git clone https://github.com/ankilangs/ankilangs
cd ankilangs/

# Install Python dependencies. Done automatically by uv when running commands or run:
uv sync
```

#### Other Distros

Follow analogous instructions to the ones for Ubuntu/Debian above.


### macOS Setup

```bash
# Install Homebrew (if not already installed)
/bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"

# Install system dependencies
brew install python git ffmpeg make

# Install uv
curl -LsSf https://astral.sh/uv/install.sh | sh

# Install Anki
# Download from https://apps.ankiweb.net/#download
# Or use Homebrew:
brew install --cask anki

# Clone repository
git clone https://github.com/ankilangs/ankilangs
cd ankilangs/

# Note: On macOS, you may need to delete .DS_Store files before building:
find src/media -name '.DS_Store' -delete
```

### Windows (WSL) Setup

**Recommended:** Use Windows Subsystem for Linux (WSL) for the best development experience on Windows.

#### Install WSL

1. Open PowerShell as Administrator and run:
   ```powershell
   wsl --install
   ```

2. Restart your computer when prompted

3. After restart, Ubuntu will open automatically. Create a username and password.

#### Setup Within WSL

Once inside WSL (Ubuntu), follow the Linux setup instructions from above:

#### Install Anki on Windows

Download and install Anki for Windows from https://apps.ankiweb.net/#download

**Note:** Anki runs on Windows, but development tools run in WSL. You'll build decks in WSL and import them into Anki on Windows.

### Install CrowdAnki Add-on

Regardless of your platform:

1. Open Anki
2. Go to **Tools → Add-ons → Get Add-ons**
3. Enter code: `1788670778`
4. Click **OK** and restart Anki

Documentation: https://docs.ankiweb.net/addons.html

## Project Structure

```
ankilangs/
├── src/                        # Source files (edit these)
│   ├── data/                   # Copy of the data of the web app, and small CSV files
│   │   ├── concepts.json            # Concepts and lists (from the app)
│   │   ├── words/, decks/           # Words per language, hints and GUIDs per deck (from the app)
│   │   ├── sentences/               # Decks with own notes: sentences, letters, sounds, pairs (from the app)
│   │   └── i18n/                    # Edit here: names of languages and card types
│   │
│   ├── note_models/            # Anki note type definitions (YAML + HTML)
│   │   ├── vocabulary/              # One set of templates for all 625-word decks
│   │   ├── sentences/               # Words with sentences, and sentences with a gap
│   │   └── minimal_pairs/
│   │
│   ├── headers/                # Deck descriptions and metadata
│   │   ├── description_en_to_es.md  # Deck description (appears in Anki)
│   │   └── ...
│   │
│   ├── deck_content/           # Additional deck content
│   │   ├── EN_to_ES_625_Words/      # Changelogs, screenshots per deck
│   │   └── ...
│   │
│   └── media/                  # Media files
│       ├── audio/              # Audio recordings by language
│       │   ├── en_US/          # English audio files
│       │   ├── es_ES/          # Spanish audio files
│       │   └── ...
│       └── images/             # Shared images
│
├── build/                      # Generated Anki decks
│   └── EN_to_ES_625_Words/     # Built deck ready for Anki import
│
├── al_tools/                   # Python CLI tools
│   ├── cli.py                  # Main CLI entry point
│   ├── build.py                # Data and templates → decks
│   └── ...
│
├── tests/                      # Test suite
│   ├── core/                   # Core functionality tests
│   └── content/                # Content validation tests
│
├── docs/                       # Documentation
│   ├── development.md          # This file
│   ├── learning-hints.md       # Learning hints guide
│   └── adr-*.md                # Architecture decision records
│
├── website/                    # AnkiLangs.org website (Hugo)
│
├── webapp/                     # Web app: the place to edit words, hints and audio
├── pyproject.toml              # Python project configuration
├── uv.lock                     # Locked dependency versions
├── Makefile                    # Task runner commands
└── README.md                   # Project overview
```

### Key Directories Explained

**`src/data/`** - `concepts.json`, `credits.json`, `words/`, `decks/` and `sentences/` are a copy of the data of the web app. **Never edit them:** the next
`make pull` replaces them. Change the data in the app.

**`src/note_models/`** - Defines how Anki cards look and behave. All 625-word decks share one set of HTML templates and one CSS file. `%LABEL%` is replaced by the language and the card type ("Spanish | Reading"), from `src/data/i18n/`. The names and IDs of the published note types are in `decks.yaml`. Never change them, or the fields and card templates: Anki would then ignore updates.

**`src/media/`** - All audio files and images. Audio files are named systematically (e.g., `al_es_es_the_house.mp3` for Spanish "la casa").

**`build/`** - Generated output. After running build commands, this contains importable Anki decks (via the CrowdAnki plugin).

**`al_tools/`** - Command-line tools for data manipulation, validation, audio generation, and more. Invoked via `uv run al-tools <command>`.

## Data from the Web App

People change words, IPA, hints and audio only in the [web app](../webapp/README.md). Git has a copy:

```
web app ── make pull ──► src/data (JSON), src/media/audio
                                   │  + note models, decks.yaml, small CSV files
                                   ▼  make build
                         build/<deck>/ (CrowdAnki format)
                                   │  CrowdAnki add-on
                                   ▼
                              Anki → .apkg
```

- `make pull` makes `src/data` (JSON) and `src/media/audio` equal to the app. `AL_APP_URL` is another address of the app.
- [Step by step](audio.md), with the setup of Google Cloud. `uv run al-tools audio -l es_es` makes the audio that the app needs (missing, out of date, or marked by a reviewer) and
  sends it to the app. It needs a key in `AL_API_KEY`, from your profile in the app, and a Google Cloud account with
  [authentication](https://cloud.google.com/docs/authentication/set-up-adc-local-dev-environment).
  - `--marked` makes only audio that a reviewer marked as wrong. Without `-l`, it does all languages, each with its own voices.
  - `--word "der Hund"` makes only this word. It must be missing, out of date or marked in the app.
    With `--force`, `al-tools` replaces its audio in each case, with another voice. Reviewers must then check it again.
  - `--gemini` uses Gemini 3.8. The Google Cloud project needs the Agent Platform API (`aiplatform.googleapis.com`), and your
    account the role `roles/aiplatform.user`. It cannot read SSML.
- `make build DECKS=en_to_es_625` builds one deck. `build/` in Git changes only at a release. To test all decks, use
  `uv run al-tools build --output /tmp/build`.
- `al-tools release` gets the newest data, shows the open problems of the deck and asks if you want to release it. The
  problems are saved in the release commit.
- A scheduled job updates one pull request with new data each night, when the repository variable `AL_APP_IS_SOURCE` is `true`.

Use the hosted app, [app.ankilangs.org](https://app.ankilangs.org): it is the default, you do not have to set `AL_APP_URL`.
You can also [run the app on your computer](../webapp/README.md#local-app-with-real-data), to try changes without risk. Only
the hosted app is the source: changes in a local app do not reach it, and the next pull from the hosted app replaces them in
Git.

### Import into Anki

1. Open Anki
2. Go to **File → CrowdAnki: Import from disk**
3. Select a directory from `build/` (e.g., `build/EN_to_ES_625_Words`)
4. Review the deck like any other Anki deck

## Code Quality

This project uses [Ruff](https://docs.astral.sh/ruff/) for linting and formatting Python code.

### Run Code Checks

Before committing code:

```bash
make check-code  # Format + lint
make test        # Run tests
```

## Testing

Run the test suite:

```bash
uv run pytest
# Or: make test
```

### Writing Tests

Follow these guidelines when writing or modifying tests. See [ADR-005](adr-005-testing-strategy.md) for the full rationale.

**Test observable behavior through the public interface.** Call the same functions that users/callers use (e.g., `build_decks()`, `pull()`). Assert on observable outputs — files on disk, database state, return values — not on how the code internally arrived there. Tests that rely on implementation details break on every refactor.

**Do not test private functions.** Functions prefixed with `_` are implementation details tested implicitly through the public functions that use them. Only test a private function directly when there is genuinely no practical way to cover the behavior through the public interface.

**Prefer testing at the highest practical level.** When possible, exercise a meaningful workflow end-to-end rather than testing small pieces in isolation. For example, test `pull` with the real server rather than its helpers.

**Minimize mocking.** Use real SQLite databases, real filesystems (`tmp_path`), and real CSV parsing — they're fast and deterministic. For external services (Google Cloud TTS, subprocess calls to git/gh), use simple fakes or dependency injection rather than `unittest.mock.patch` on internal functions. Fakes for external boundaries live in `tests/fakes.py`.

**Use `testdata_dir` and `golden_dir` fixtures** (from `tests/conftest.py`):
- **`testdata_dir`**: Checked-in **input** files for a test. Use when input data is easier to maintain as files than inline strings (e.g., CSV files, YAML configs).
- **`golden_dir`**: Checked-in **expected output** files. Use for complex or multi-line output that would clutter the test. Auto-updatable with `--update-golden`.

Both fixtures resolve to a directory scoped to the current test function (e.g., `tests/release/testdata/test_validate_release/test_valid_release_passes/`).

### Update Golden Files

If you intentionally change test output:

```bash
make test-update-golden
```

## Learning Hints

Learning hints disambiguate words with multiple meanings (e.g., "light" = brightness vs. weight). There are four hint types: pronunciation, reading, spelling, and listening.

**For complete documentation with examples**, see [docs/learning-hints.md](learning-hints.md).

### Quick Example

English "race" has two meanings:
- Race (competition) → German "das Rennen"
- Race (ethnicity) → German "die Rasse"

Add the hint "competition" in the app: open the card in the deck review, or the concept in the table. The to-do lists of the app show words
that need a hint.

## Creating New Decks

To create a new 625-word deck, an admin clicks "New deck" on the page "Decks" of the web app. The rest is in the next pull request with new
data, or in `make pull`:

- The words that exist already, with a GUID for each note
- The description and the changelog, in the language of the learner. The texts are in `src/data/i18n/ui_strings.csv` (`new_deck_…`)
- The entry in `decks.yaml`, with IDs for the deck and its note types
- The page on the website, and the lists of decks

Read the texts, then merge. After that, add missing words and hints in the app. `uv run al-tools create-deck es_es nl_nl` does the same from the
command line, with `AL_API_KEY` of an admin.

Learners can speak any language of the app. Texts that `src/data/i18n/` does not have in their language are in English. A computer made most translations
there, so ask a person who knows the language to read them before the first release.

Never add a deck only in Git: `make pull` stops if the app does not have a deck of `src/data`. `python -m webapp.server add-decks` adds it to
the app with the same GUIDs. To remove a deck, delete it in Git first.

To create a deck of sounds, letters or pairs for another language: as an admin, send `create_sentence_deck` to the app
(`AppClient.change`) with the kind `sound`, `letter` or `pair`, then add the notes on the page of the deck. Then `make pull`, and add
a deck with `deck_type: ipa`, `alphabet` or `minimal_pairs` and new IDs to `decks.yaml`.

- Another source language: translate `ipa`, `usual_spellings` and the `ipa_…` or `alphabet_…` card types in `src/data/i18n/`.
- Letters: in `al_tools/alphabet.py`, add the language to `ROMANIZATION`, the font to `FONTS` and the number of letters before the first word to
  `NO_READING`. Other scripts than Devanagari and Arabic also need a rule in `SYLLABLE`. Put the font into `src/note_models/alphabet/fonts/`.

For guides, translations and pictures of the app on the website, see [website/README.md](../website/README.md).

To make the screenshots of a deck for the website and AnkiWeb (needs Chromium or Chrome, and fonts for the language):

```bash
uv run --group anki al-tools screenshots en_to_es_625
```

To create a deck made of sentences (words in context, or grammar with gaps): as an admin, send `create_sentence_deck` to the app
(`AppClient.change`), then add the notes on the page of the deck, or with `create_sentence_note`. Then `make pull`, and add a deck with
`deck_type: sentences`, the same ID, name and languages, and new IDs for Anki to `decks.yaml`. A new source language also needs the
`sentence_…` card types in `src/data/i18n/`.

To try a new *kind* of deck, use [prototypes/](../prototypes/README.md).

A new language for the phrases: add its words in the app and make the deck there with the list `phrases`. Then add a deck with
`deck_type: phrases`, the same ID and new IDs for Anki to `decks.yaml`.

## Commit Message Conventions

This project follows [Conventional Commits](https://www.conventionalcommits.org/):

```
<type>[optional scope]: <description>

[optional body]

[optional footer]
```

### Types

- `feat:` - New feature
- `fix:` - Bug fix
- `refactor:` - Code change that neither fixes a bug nor adds a feature
- `docs:` - Documentation changes
- `test:` - Adding or updating tests
- `chore:` - Maintenance tasks, dependency updates
- `style:` - Code style changes (formatting)

### Examples

```
feat: add pronunciation hints for Spanish bank/bench ambiguity
```

```
fix: correct IPA transcription for German "ich"
```

```
docs: explain the release checklist
```

## Task Runner (Make)

View all commands:

```bash
make
```

**Note:** Make is optional. All commands can be run directly with `uv run`.

## Release Process

Releases are mostly automated using `al-tools release` commands.

### Prerequisites

- Deck must be registered in `decks.yaml`
- Clean working directory (no uncommitted changes)
- `gh` CLI tool installed and authenticated (for finalization)

### Before a release

- [ ] A person who speaks the language checked the finished deck, not only the new words.
- [ ] You read all changes in this language since the last release (in the app: page "Changes"). A correction by a reviewer
      counts as checked at once, so this is the second look.
- [ ] All words have audio: `uv run al-tools audio -l <locale>` makes only what is missing.
- [ ] The first line of the changelog says if the update replaces all notes. Learners then lose their own tags, also "marked".
- [ ] `uv run al-tools check-guids <deck>`: no card of a learner asks another word now. Copy its searches into the release notes. `release` runs it again.
- [ ] If notes were merged: the searches for the old notes are in the release notes. They are under "Old notes" in
      [concept-model-differences.md](concept-model-differences.md). Learners can delete these notes.

### Steps

1. **Update changelog** with new version entry:
   ```bash
   vim src/deck_content/en_to_es_625/changelog.md
   ```

   Add entry like:
   ```markdown
   ## 1.0.0 - 2026-02-10

   - Complete audio and IPA for all words
   - Complete hints for ambiguous words
   ```

2. Update description if necessary e.g. `src/deck_content/en_to_es_625/description.md`

3. Commit

4. **Run release automation** (validates, updates versions, creates commits/tag):
   ```bash
   al-tools release en_to_es_625 --version 1.0.0
   ```

   The command will print next steps (Anki export instructions and finalize command).

5. **Finalize release** (creates GitHub release, generates AnkiWeb description):
   ```bash
   al-tools release en_to_es_625 --finalize ~/Downloads/Spanish.EN.to.ES.-.625.Words.-.AnkiLangs.org.-.v1.0.0.apkg
   ```

   The command will print next steps and AnkiWeb publication info (title, tags, description) for easy copy-paste.

### Dry Run

Validate without making changes:

```bash
al-tools release en_to_es_625 --version 1.0.0 --dry-run
```

## Tips & Tricks

### Listen to Changed Audio Files

```bash
# Files from specific commit
cvlc `git diff --name-only --diff-filter=d c6d7af^ src/media/audio/`

# Uncommitted changes
cvlc `git diff --name-only --diff-filter=d src/media/audio/`
```

Requires VLC (tested on Linux).

## Large Changes

For significant structural changes, please [open an issue](https://github.com/ankilangs/ankilangs/issues/new/choose) first to discuss. This avoids wasted effort if the approach doesn't fit the project.

## Further Reading

- [ADR-001: SQLite Cache](adr-001-sqlite-cache.md) - Replaced by ADR-008
- [ADR-002: Audio Filenames](adr-002-audio-filenames.md) - Audio file naming conventions
- [ADR-003: Sentences](adr-003-sentences.md) - Sentences for vocabulary reinforcement
- [ADR-004: Replace BrainBrew](adr-004-replace-brainbrew.md) - Our own writer for the CrowdAnki format
- [ADR-005: Testing Strategy](adr-005-testing-strategy.md) - Testing strategy
- [ADR-006: I18n CSV](adr-006-i18n-csv.md) - CSV-based internationalization
- [ADR-007: Concept Model](adr-007-concept-model.md) - **What a concept is** (read this before you change concepts), words and card rules
- [ADR-008: Web App](adr-008-webapp.md) - Hosted app with SQLite as the source
- [Web App Requirements](requirements-webapp.md) and [Design](design-webapp.md) - What it does, and why
- [Host the Web App](webapp-hosting.md) and [what is left of the change from CSV files](changeover.md)
- [Learning Hints Guide](learning-hints.md) - Complete guide to using hints
