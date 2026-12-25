# Requirements: Web App for Review and Editing

**Status:** Agreed (2026-12-25), not built.
Why: [ADR-007](adr-007-concept-model.md) (concepts), [ADR-008](adr-008-webapp.md) (app and storage).
How: [design-webapp.md](design-webapp.md).

## Goal

Native speakers review a language quickly, on a phone or a computer, without Git, Excel or a setup.
The maintainer edits all data in one place. The app replaces the CSV files as the source of the data.

## Users

| User | Signs in with | May do |
|---|---|---|
| Reviewer | Login link, password or e-mail link | For their languages: edit words, IPA and audio, and the hints and notes of all decks with this language. Comment on everything else that they see |
| Admin | GitHub | Everything. Only admins split and merge concepts, manage accounts and release decks |
| Agent | API key of an admin | The same as the admin, through the API |

There is no access without an account in version 1.

## Core user flow

### 1. Start a review

1. The admin enters a name and languages, copies the login link and sends it, for example by chat.
2. The reviewer opens the link and taps "Start". At the first visit they select the languages that they
   know, enter the name for the credits, say if they can read IPA, and accept CC BY-SA 4.0.
3. The first word plays. An e-mail address or a password is optional, for people who want to come back.

### 2. Language review: is this the correct word, IPA and audio for the concept?

**Listen.** Layout: [prototype](../webapp/prototype/README.md), "Stream".

- The app plays one word after the other. The words scroll like song lyrics, with the current word large in
  the middle. Each line shows the word and the concept in a language that the reviewer knows. The progress
  is at the top.
- A tap on a word marks it as wrong, also if it is already over. The audio continues. A second tap removes
  the mark.
- On a keyboard, one key marks the current word, and "back" moves the mark one word back.
- If the reviewer scrolls, the list stops following the audio. One button goes back to the current word.
- Pause, repeat, speed and the length of the pause are settings of the reviewer (start: normal speed,
  1.5 seconds).
- The order starts with words that nobody checked. "All words" is an option.

**Repair.** The marked words come one after the other. The reviewer says what is wrong:

- Text: correct it.
- Audio: record it, upload a file, or leave it to the admin.
- The word does not fit the concept: comment.

**Confirm.** One click at the end: "180 words heard, 6 marked: confirm the other 174?"

**Hear again.** Words that the admin replaced come back to the reviewer who marked them. The admin can copy
a link to this list.

### 3. Deck review: are the cards clear?

- The reviewer sees the finished cards, first those where a word has more than one concept.
- They edit hints and notes. For a hint the app asks: for all decks from this source language (default), or
  only for this deck?
- If they correct a word, the app shows which other decks change.
- They can propose to split or merge concepts. An admin decides.

### 4. Work of the admin

- **Table of concepts and languages** as a spreadsheet, with search, filters and keyboard control. The admin
  selects the languages. One key opens a concept with all its languages. On a phone: a list of concepts with
  two selected languages, a tap opens all. Layout: [prototype](../webapp/prototype/README.md), "Spreadsheet".
- Add, edit, split and merge concepts. Connect words to concepts.
- **To-do lists** as filters of the table: audio marked or out of date, IPA missing or out of date, words
  missing, hints missing, texts that hold several words, open comments, hints that differ from the explanation.
- **Changes:** all changes with name and time. Undo one change, or all changes of one person.
- **Accounts:** create, change rights, copy a login link, cancel access, delete. The list shows the last
  visit.

### 5. Work of an agent

An agent reads a to-do list and sends sets of changes through the API: test run first, then apply. Its
content is "not checked". Audio comes from `al-tools audio`, which runs with the account of the admin and
sends the files to the app.

### 6. Release

`al-tools release` gets the newest data, shows all problems of the deck and asks for a confirmation. Nothing
blocks a release. The release records the problems that were open.

- **Serious:** audio out of date, a concept without a word that is not excluded, two cards with the same
  question and no hint.
- **To know:** words nobody checked, IPA missing or out of date, open comments, a language without audio.

## Status of a word

- Text, audio and IPA each have their own status: checked (by whom, when) or not checked.
- A change of the text makes text, audio and IPA "not checked", and audio and IPA "out of date". For a
  corrected typo, one click says that the audio or IPA is still right.
- IPA that is out of date is not on the cards. A wrong IPA is worse than none.
- Only reviewers who can read IPA are asked about it.
- A word counts as heard only if it played to the end. The audio stops when the browser tab is hidden.

## Edge cases

- **The word has several concepts:** when somebody corrects `el cielo` for "heaven", the app asks: also for
  "the sky", or only here?
- **The new text already exists** in this language: the app connects the concept to the existing word.
- **Same text, different sound:** two words. Persian `نه` is "nine" (/noh/) and "no" (/næ/).
- **Two reviewers disagree:** the last change counts and both see the history. If the word changed after the
  reviewer loaded it, the app shows the new value before it saves.
- **Bad connection:** marks, corrections and recordings stay on the device and are sent later.
- **The review stops early:** the app saves the position. Partial reviews are normal.
- **A chat app opens the login link for a preview:** this does not use it up. The link stops after 14 days,
  the device stays signed in.
- **The reviewer forwards the link:** the admin cancels the access and undoes all changes of the account.
- **An account is deleted:** e-mail address and login go. Corrections and the name for the credits stay,
  unless the person wants the name removed.
- **Bad recording** (silence, too long, wrong format): the app says so before it saves.
- **A language has no word for a concept** ("it" in Albanian): "no own word", with an optional description.
  A deck leaves the concept out only if neither language has its own word.

## Quality of the UI

- Everything works on phone and computer. The fastest way of working may need a keyboard.
- From the login link to the first word in less than 1 minute on a phone.
- One language in less than 30 minutes of listening. (With a pause of 1.5 seconds: German 25 minutes, Italian
  27 minutes.)
- Each key or tap reacts in less than 50 ms, before the server answers.
- A review loads only the languages that it needs (about 10 kB compressed for one language, without audio).
- All actions work with the keyboard and with a screen reader. Undo is always possible.
- A row of IPA characters, because keyboards do not have them.
- Arabic and Persian from right to left. All scripts of the 18 languages are readable.

## Explicit non-goals

- Editing the data files in Git. They are a copy ([ADR-008](adr-008-webapp.md)).
- Learning in the app. Anki does this.
- A complete dictionary. A concept exists only if a deck needs it.
- Automatic decisions about languages. The app shows problems, people decide.

## Later

| Topic | Why not now | What it needs |
|---|---|---|
| Suggestions from the public | An invitation is easy to make | List of suggestions with accept and reject, limits against abuse, privacy notice |
| Feedback link on the cards | Depends on the topic above | Only a template change if the link uses existing fields. A new field stops updates |
| Voice and AI services in the app (Google Cloud and others) | The admin uses their own accounts | Keys on the server, a monthly limit |
| Everyday sentences and expressions as decks ([ADR-003](adr-003-sentences.md), #102) | Words first. The model is ready | A new list, links from sentences to words per language |
| Finer distinctions for advanced learners (chair, armchair) | Needs new lists | Only content: more concepts in a later list |
| Monolingual decks | Advanced learners need other words than these 629 | Explanations in each language, a new note type |
| Release in the app | The command works | Export of the `.apkg` without Anki |
| Interface texts, deck descriptions, minimal pairs in the app | Small and stable | Forms for each. Until then: files in Git |
| Difficulty and topic tags (#101) | No use in version 1 | Tags on concepts, tags in the export |
| `pt_BR` and other variants (#103) | Test of the model, not needed for the app | A new language that starts as a copy |
| App in other languages | Reviewers so far know English | Translated interface texts |
| Usage labels (formal, regional) | Notes on the cards are enough | A field on the link between concept and word |

## Open questions

None.

**[NEEDS PROTOTYPE]:** none. Both screens are decided.
**[DEFERRED]:** see "Later".
