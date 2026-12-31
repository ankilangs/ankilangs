# Design: Web App for Review and Editing

**Status:** Draft for the implementation (2026-12-25).
What: [requirements-webapp.md](requirements-webapp.md). Why: [ADR-007](adr-007-concept-model.md),
[ADR-008](adr-008-webapp.md). If they disagree, the ADRs and requirements win.

`UH` is [Ultimate History](https://github.com/omarkohl/ultimate-history), another project of the maintainer. "Copy
from UH" means: take the code and adapt it.

## 1. Overview

```
 Reviewer, admin (browser)     Agent, al-tools
            │  HTTP/JSON              │  HTTP/JSON, API key
        ┌───▼─────────────────────────▼───┐
        │ FastAPI app, one process        │  app.ankilangs.org, Docker, behind Traefik
        │ SQLite + audio files (/data)    │  daily backup
        └───────────────┬─────────────────┘
                        │ GET /api/export (public data only)
        ┌───────────────▼─────────────────┐
        │ GitHub job, daily or by hand    │  checks, updates one pull request
        └───────────────┬─────────────────┘
          src/data/*.json, src/media/
                        │ al-tools build (local)
          build/<deck>/deck.json → CrowdAnki → .apkg → al-tools release
```

- **One pure Python module makes notes from data** (card rules, hints, problems). The app uses it for the
  preview and the problem lists, `al-tools` for the build. No I/O in it.
- **Code:** `webapp/server` (Python), `webapp/ui` (React, TypeScript, Vite).

## 2. Data model

```sql
concept(id TEXT PRIMARY KEY,            -- "c0001", never used again
        label TEXT UNIQUE NOT NULL,     -- English working name, only in the app
        clarification TEXT, picture TEXT, picture_source TEXT)

word(id TEXT PRIMARY KEY, locale TEXT NOT NULL, text TEXT NOT NULL,
     ipa TEXT, ipa_for TEXT,            -- the text that this IPA belongs to
     audio TEXT, audio_for TEXT,        -- file name, and the text that it says
     audio_source TEXT, tts_text TEXT, tts_is_ssml BOOLEAN)

concept_word(concept_id, word_id, role TEXT)   -- 'main' (one per concept and locale), 'extra', 'rare'
concept_locale(concept_id, locale, explanation TEXT, no_own_word BOOLEAN)

list(id, name)                          -- "625 words"
list_concept(list_id, concept_id)
deck(id, list_id, source_locale, target_locale,           -- id as in decks.yaml, e.g. en_to_es_625
     builds_on TEXT NULL)                                 -- deck with the same languages, used by the hints
deck_concept(deck_id, concept_id, excluded_reason TEXT, keep_separate BOOLEAN, notes TEXT)

note(guid TEXT PRIMARY KEY, deck_id, concept_id, word_id)  -- word_id only for small notes. `~…`: not in use now
hint(deck_id, concept_id, word_id, card TEXT, addition TEXT, replacement TEXT)

-- Decks with their own notes: sentences, letters, sounds, pairs. In `checked`, `issue`: concept_id is the ID of the note.
sentence_deck(id, kind, name, source_locale, target_locale)   -- kind: word, gap, letter, sound, pair
sentence_note(id TEXT PRIMARY KEY,                            -- "s0001", never used again
              deck_id, guid, audio, audio_for, audio_source, position)
sentence_audio(note_id, slot, audio, audio_for, audio_source)  -- more recordings, e.g. word 2 of a pair
sentence_field(note_id, name, value)                          -- names: al_tools/sentences.py

checked(account_id, aspect TEXT, concept_id, word_id, deck_id, value TEXT, at TEXT)
feedback(id, at, deck_id, note_id, text, contact)      -- messages of visitors, deleted when done
issue(id, account_id, kind TEXT, concept_id, word_id, deck_id, text TEXT, state TEXT)

account(id, name, email UNIQUE NULL, password_hash NULL, role, locales, known_locales, can_read_ipa,
        license_accepted_at, rights_confirmed_at, settings, last_visit)
credential(token_hash PRIMARY KEY, account_id, kind TEXT, expires_at, role, locales)   -- link, session, api key (role: its rights)
change(id TEXT PRIMARY KEY, account_id, at TEXT, title TEXT, ops JSON, inverse JSON)
```

- **"Out of date" is calculated, not stored:** `ipa_for <> text`, `audio_for <> text`. "Still right" sets the
  field to the new text.
- **"Checked" is calculated too:** `checked.value` is the content that the person checked (text, hash of the
  audio file, IPA, content of the card). It is valid while it is equal to the current content. An undo makes it
  valid again. Aspects: `word` (right word for this concept), `audio`, `ipa`, `card`.
- **`issue`** has comments and marks: `text`, `audio`, `concept`, `comment`. States: `open`, `replaced` ("hear
  again"), `closed`.
- **GUIDs go with the word** after a split, a merge or with another main word (decision 71).
- **GUIDs stay forever,** also for a note that is merged into another. If the notes separate again, the old GUID
  comes back.
- **All texts are plain text.** `al_tools/markup.py` escapes them for Anki and the preview. (No text, hint or note has HTML today.)
- Names, versions and AnkiWeb IDs of the decks stay in `decks.yaml`.

## 3. Card rules

Input: one deck with list L, source language S, target language T.

1. Take the concepts of L. Leave out the excluded ones, and those with `no_own_word` in S and T.
2. Group concepts with the same main word in S and the same main word in T, except `keep_separate`.
3. Each group is one **full note**: the GUID that is released, or else the one of the concept with the lowest ID.
   - `Source Text`: main word of S, then its `extra` words ("big / large"), not the `rare` ones.
   - `Target Text`: only the main word of T. All its other words are in `Notes` ("Also correct: …", translated
     for S).
4. Each `extra` word of T is one **small note** with its own GUID. Same words in S and T: one note.
5. **Hint needed,** compared with this deck and the decks that it builds on:
   - Pronunciation: another full note has the same main word in S.
   - Reading: another note has the same word in T.
   - Listening: another note has the same word or the same IPA in T.
   - Spelling: never by rule.
   - If a note of another concept has the same `Source Text`, `Notes` starts with the explanation: the answer says which one it is.
     A card whose hint already says this hides it (class `not-<card>`, `style.css`).
6. **Hint text:** `replacement`, or the explanation in S plus `addition`. If the rule needs no hint, only
   `addition` or `replacement` is shown. For a note with several concepts, the explanation is the part that they have in common.
7. **Problems** of the deck, as in the requirements (§6 Release).

A small note has the same note type. Its field `Extra Word` hides Pronunciation and Spelling.

All 22 template sets are equal except for the label (`Spanish | Reading`), so one set in `src/note_models/` with
placeholders replaces them. The strings come from the i18n files. IDs and names of the published note types stay.

## 4. API

Copy from UH: sets of changes, test run, inverse, error format, version check, `/openapi.json`.

```
POST   /api/changes                {id, title, dry_run, ops: [...]} → result or all errors
POST   /api/changes/{id}/undo      also: undo all changes of an account
GET    /api/changes?account=&word=&concept=
GET    /api/changes/groups?locale=&kind=&by=&after=&before=   the same in groups: one person, no pause over 30 minutes
GET    /api/review/{locale}?known=en_us       concepts, words, status, position
GET    /api/concepts?locales=&filter=         table and to-do lists
GET    /api/decks/{id}/cards, /api/decks/{id}/problems
POST   /api/audio                  recording or file → normalized MP3 to listen to, then used in a change
GET    /api/decks/{id}/notes/{note}  one note, for the links on the cards of learners (/n/<deck>/<note>)
POST   /api/feedback               public: a message for the admins, who read it with GET
POST   /api/feedback/delete        admins: delete many messages
GET    /api/export                 public: JSON, and names and hashes of the audio files
       /api/session, /api/accounts, /api/issues, /media/{file}
```

- **Ops:** create, update, delete for concept and word; `set_word`, `set_explanation`, `set_hint`, `set_notes`,
  `set_audio`, `confirm`, `split_concept`, `merge_concepts`, `exclude`, `open_issue`, `close_issue`.
  For decks made of sentences: `create_sentence_deck`, `create_sentence_note`, `set_sentence_field`,
  `set_sentence_audio`, `delete_sentence_note`.
- **All ops or none.** The change `id` comes from the client, so sending it again after a bad connection is safe.
- **Each op has the old value.** If it is not the current value, the server answers with a conflict and the
  current value.
- **Undo** of an old change fails for a field that somebody changed later. The app lists these fields.
- **Rights are checked in one place** for each op: role, languages of the word or deck. New ops are closed for
  reviewers by default.

## 5. UI

- Optimistic: the screen changes at once. Changes wait in a queue in the browser (IndexedDB) until the server
  accepts them.
- Copy from UH: key table, command palette (`Ctrl+K`), help (`?`), undo (`u`), card preview.
- Shortcuts are off by default (decision 54). `useKeys` checks this, and `<Key>` shows a key on a button. For the
  meaning of each key, see [Keyboard shortcuts](#keyboard-shortcuts).
- Messages: on pages where people do the same thing many times, `<MessageLine>` has a fixed place and covers nothing, so "Undo" can stay. Other
  pages show the message at the bottom. Errors stay until the person closes them (`ui/toast.tsx`).
- Sizes that a person chooses (`ui/layout.tsx`): the width of each list on the left (`<SideHandle>`), and the size of the cards. They stay in the
  browser and not in the account, because each screen needs other sizes.
- Pages have two widths, set at the top of `style.css`: `--w-text` for one column to read from top to bottom, and `--w-page` for lists and for two
  columns. All steps of a review with two columns use the second, so the content does not jump. Cards and the table use the full screen.
- Help: the page `/help`, and `<HelpTip>`, a (?) with a short text next to what it explains.
- Listening screen (stream): tap or click marks a word. `X` wrong, `←` back (it never changes a mark), `Space` pause,
  `G` again. `X` in the first 0.4 s of a word counts for the word before. The next words load in advance.
- Table (spreadsheet): draw only the visible rows. A move of the cursor redraws two cells, so it stays under 50 ms
  with 18 languages.
- **Test early on real phones,** above all iOS Safari: automatic play after the first tap, screen stays on
  (Wake Lock), recording (MediaRecorder), sound with a locked screen.

### Keyboard shortcuts

**Consistency is important: a key does the same on all pages.** People learn the keys once, and a key with another meaning
can change data by mistake.

`KEYS` in `webapp/ui/src/ui/keys.ts` is the list of all actions with their keys. `useKeys({ play: … })` and `<Key action="play" />` take an
action, not a key, so a page cannot have its own keys. A test refuses a key with two actions.

| Key | Meaning | Where |
|---|---|---|
| `Space` | Play or pause, or stop a recording | Listen, cards (only this card), table, correction |
| `G` | Again, the same sound from the start | Listen, cards |
| `+` `−` | Faster, slower | Listen, cards |
| `→` `J`, `←` `K` | Next, back | Listen, cards, changes. In the table, the arrows move, and `J` goes to the next mark of the to-do list |
| `C` | It is right, go on | Cards, correction ("nothing is wrong"). Changes: this and all older ones are read |
| `X` | Something is wrong | Listen, table. Changes: undo this one, after a question |
| `T` `A` `I` `M` | A part of the word: text, audio, IPA, meaning | Table: the text or audio is right, edit the IPA. Correction: text and IPA open the form, audio and meaning go to the admin at once |
| `H` | Show or hide the answers | Cards |
| `R` `Enter` | Record, use it | Everywhere with a recorder |
| `E` | Edit | Cards with their own notes |
| `O` | Open the concept or card | Table, changes |
| `U` `Ctrl+Z` | Undo your last change on this page. Again: the one before | Listen, cards, correction, table, changes |
| `Y` `Ctrl+Shift+Z` `Ctrl+Y` | Redo what you took back | The same |
| `/` | Search | Decks, cards, table |
| `?` `Ctrl+K` `Esc` | List of the keys, go to a page (admins), close | Everywhere |

`Esc` and the keys with `Ctrl` for undo and redo work also if the shortcuts are off: they are usual, and nobody presses them by accident.

For a new shortcut:

1. Do people do it often? If not, it gets no key: too many keys are hard to learn. The `Tab` key reaches it.
2. Does the action exist? Use it. If not, add it to `KEYS` with a free key.
3. Add it to the list that people see (`ui/Shortcuts.tsx`), to this table, and if it is important to the guide `website/content/app/table/`.

**`Tab` always works, also without shortcuts.** It reaches everything that a click can do, and `Space` or `Enter` then press the selected
button, not the shortcut. A browser test goes through the pages with `Tab`.

The newest open part of a page gets a key first: with an open recorder on a card, `Space` stops the recording. The usual keys of a
spreadsheet (arrows, `Enter`, `Tab`) are not shortcuts and only for the table (`useGridKeys`).

## 6. Audio

- `ffmpeg` on the server: cut silence at both ends, equal loudness, mono MP3. Limits for size, length and time,
  because the input is not trusted.
- File names follow [ADR-002](adr-002-audio-filenames.md): `al_{locale}_{label}.mp3`, with `_2` if the name
  exists. A name never changes, also if the label does.
- `al-tools audio` reads the list "audio missing or out of date" from the API, uses `tts_text` if there is one,
  and sends the files back.

## 7. Export and Git

```
src/data/concepts.json            concepts, lists, explanations
src/data/words/<locale>.json      words with IPA, audio, status
src/data/decks/<deck>.json        GUIDs, hints, notes, exclusions
src/data/sentences/<deck>.json    decks made of sentences: texts, GUIDs, status
src/media/audio/<locale>/         MP3 files
```

- Fixed order and format, so that a Git diff shows only real changes.
- The GitHub job runs `al-tools pull`, then the data checks, then commits. A push with the token of the job
  starts no other workflow, so the checks must run in the job.
- The CI job that compares `build/` with the source must go: `build/` changes only at a release.
- `i18n/*.csv` stay as files and are edited in Git. The code reads
  them directly ([ADR-006](adr-006-i18n-csv.md)).

## 8. Move the data

Done on 2026-12-26. The import made the new data from the CSV files:

| CSV files | New |
|---|---|
| 629 keys | 629 concepts in the list "625 words", key = label |
| 11,322 texts | About 11,000 words: same language, text and IPA → one word, first audio file stays |
| 11 texts with different IPA (`نه`, `die Erde`) | Separate words, on a list for the admin. Most are only two spellings of the same IPA |
| 1,917 hints | Most frequent text per concept and source language = explanation. Others = `replacement` |
| Hint where the rule needs none | `replacement`, so that learners see no change |
| 45 cards that need a pronunciation or reading hint and have none | To-do list |
| 77 TTS overrides | 25. The other 52 are equal to the text |
| 13,838 GUIDs | All stay |
| Texts with several words | Stay one word and go on a to-do list. An admin splits them (#59) |

## 9. Security

- Sessions in `HttpOnly`, `Secure`, `SameSite=Lax` cookies. Tokens are stored only as hashes, passwords with
  Argon2.
- Login links open a page with a button. Only the click uses the token.
- Optional e-mail to the admins about the work of reviewers (`notify.py`, decision 57).
- Limits for logins, e-mails and uploads. The same answer for known and unknown e-mail addresses.
- Reject other origins and hosts, security headers, container without root (copy from UH).
- Tests list all write routes and ops and check that a reviewer of another language cannot use them.

## 10. Tests

Rules of [ADR-005](adr-005-testing-strategy.md): public interface, real SQLite, no mocks inside.

- **Card rules:** one test per row of the tables in ADR-007.
- **Decks:** the output of our writer is equal to the output of brain-brew (step 1). After step 2, a report
  explains each difference with a rule.
- **Release file:** copy `check-apkg` from UH. It tests an update from the published version and that no
  learning progress is lost, also with the field for extra words.
- **Export and import:** a database restored from the export makes the same decks.
- **E2E (few):** login link → listen → mark → record → confirm, on a phone-size screen.

## 11. Steps

**Status:** built, except step 6. Its instructions are in [webapp-hosting.md](webapp-hosting.md) and
[changeover.md](changeover.md). Decisions during the work: [webapp-decisions.md](webapp-decisions.md).

Each step is usable alone. The work of reviewers continues with Excel until step 6.

1. **Own deck writer.** `deck.json` from today's data for all 23 decks, one shared template set. Remove
   brain-brew, `recipes/` and `src/data/generated/`. *Done when:* same content as before (#105).
2. **Concept model.** Schema, `import-csv`, card rules, hints, field for extra words. *Done when:* the report of
   differences is accepted and a test update of a published deck keeps the learning progress.
3. **Prototypes** of the listening screen and the table. *Decided:* stream and spreadsheet.
   *Open:* test on real phones ([list](webapp-hosting.md#before-reviewers-use-it)).
4. **Server.** Changes, undo, accounts, rights, audio, export, GitHub job.
5. **Review UI.** Listen, repair, confirm, hear again, deck review.
6. **Host it and change over.** Last import, remove the CSV files and `data.db`, update `CONTRIBUTING.md`,
   `development.md` and `CLAUDE.md`. First review with one real reviewer, then the other languages.
7. **UI of the admin.** Table, split and merge, to-do lists, changes, accounts. Until then: the API and a small
   command for login links.
