# Decisions During the Implementation of the Web App

Choices that [design-webapp.md](design-webapp.md) and the requirements left open, made while building. Each one can
change later. "Cost to change" says how much work that is.

## Decks and templates

### 1. File names of releases stay without accents

`language_names.csv` had "Franzosisch", "Aleman" and "Ingles", because the names were also used for file names. The
cards need "Französisch". Now the CSV file has the correct names and `get_apkg_filename` removes the accents. The card
labels and the file names of releases do not change.

*Cost to change:* small.

### 2. The CSV files are gone before the app is hosted

Decided by the maintainer (2026-12-26). `make build` uses the JSON files and the new card rules. The
[report of differences](concept-model-differences.md) shows what changed. Until the app is hosted, data is changed with the app on
a computer.

*Cost to change:* revert one commit.

### 3. Notes of a merged group

ADR-007 says which concepts become one note, but not what happens with their other content. Now:

- The picture comes from the first concept that has one, and notes of all concepts are together.
- If a third note asks the same question, the hint has all explanations ("nature; religion").
- The old hints of merged notes are dropped, because the second card is gone.
- Learners keep the old second note. The [report](concept-model-differences.md) has an Anki search for each one, for the release
  notes. It uses the text and "any hint", because Anki cannot search for GUIDs. Tested with the Anki library.

*Cost to change:* small, only `al_tools/cards.py`.

### 4. A learner with two notes for the same text but different sounds

Persian `نه` ("nine", "no"): only the Reading card gets a hint, because the two words sound different. If one of the
two IPAs is missing or out of date, the Listening card gets a hint too. A hint too much is better than a card that
nobody can answer.

### 5. English hints in decks for speakers of another language

27 hints of DE → LA and one of ES → DE are in English. The import does not take them as German or Spanish explanation.
If a correct explanation exists, it replaces them. Otherwise the English hint stays on the card, and the to-do list
"hints that differ from the explanation" shows it.

### 6. One note type for main and extra words

A second note type for extra words was planned, but never released. Replaced on 2026-12-30: with it, a GUID could not go with its word when an extra word
becomes the main word. The field `Extra Word` comes in the same release as the field `ID` (decision 60), so learners do the special steps only once.

### 7. Two cards with the same question *and* the same hint are a serious problem too

The requirements name only cards without a hint. The same hint on both cards does not help either.

### 8. All text is Unicode NFC

Anki stores all fields as NFC. Four Portuguese IPAs were not. With one form everywhere, "this text already exists" finds
each word.

## Server

### 9. A login link works on several devices, for 14 days

A reviewer may open it on the phone and later on the computer. A one-time link would fail there, and also if the person
opens it first in the browser of the chat app. The token is after the `#`, so it is never in a log and chat previews
do not even send it. Links from an e-mail work only once, for 2 hours. If a link gets into wrong hands: "Cancel access"
and "Undo all changes". **Confirmed by the maintainer**, with one more step before each release: read all changes.

*Cost to change:* one line in `accounts.py`.

### 10. E-mail address and password need a mail server

An address counts only after a click in an e-mail. Otherwise a typo could give somebody else access. Without `AL_SMTP_HOST`
the app does not show these fields, and reviewers use login links only.

### 11. Admins are in the settings of the server, not in the app

`AL_ADMINS` has GitHub names. An admin who is removed there loses access at once. Admins cannot make other admins in the
app, and an API key can neither manage accounts nor make keys.

An API key belongs to an admin and stops with them. It has all their rights for the data, or only those of a reviewer of some languages, for an
agent with a small task. The changes have the name of the admin in both cases. So a limited key cannot undo changes or close comments: it could
do that to the own work of the admin. It must say where a recording is from. It can change the texts for
the voice, which human reviewers cannot: a wrong stress is a typical small task for an agent, and only the next recording changes.

GitHub gives the old name of a person to anybody. So the first login saves the number of the GitHub account, and the same name
with another number is refused. An admin with a new name keeps the account: change the name in `AL_ADMINS`.

### 12. The work of a reviewer in their language counts as checked

If Ana (Spanish) corrects a word, the new text is checked. A new recording by her is checked too. Work of agents, and of
admins in languages that are not on their own list, is not checked. Admins can set their own languages.

### 13. Words are never deleted automatically

If no concept uses a word any more, it stays in the database, with audio and GUID. If somebody connects it again,
learners keep their progress. An admin can delete it.

### 14. A corrected text keeps the word

`el gato` → `la gata` changes the word for all its concepts. If the new text exists already, the concept is connected to
that word. If the reviewer says "only here", there is a new word for this concept. If several words have the new text
(same text, different sound), the app asks which one.

### 15. Undo is a change like the others

It is in the history, and can be undone. "Undo all changes of a person" skips values that somebody else changed later, and
lists them. Undo of one change does nothing if there is such a value. New GUIDs stay after an undo, because a learner
may have the note already.

### 16. After each set of changes: exactly one main word per concept and language

The server checks this after each set of changes, so an agent cannot make cards with two main words.

### 17. Old audio files stay on the server

A new recording gets a new name (`_2`), so that Anki updates it, and undo works. Only files that a card uses are in the
copy for Git and in the decks.

### 18. Loudness −18.5 dB, cut at both ends

This is the average of the Google files. Recordings that are almost silent, shorter than 0.15 s or longer than 10 s (after the cut)
are refused with a reason.

### 19. The copy in Git has a file `credits.json`

It has the credit names per language of people who checked or corrected words, for the deck pages. Only the name that the
person entered for this. It disappears if they delete their account with the name.

## Review UI

### 20. Marked words stay on the device until the reviewer says what is wrong

The mark alone does not tell the admin much, and most marks are repaired some minutes later. They survive a reload. With
one tap below "Tell the admin", they go to the server and appear in the to-do list. A comment is optional and has its own button, so that it
slows down nobody.

### 21. The confirmation is one tap at the end, sent in groups of 40

"You did not mark the other words. Are they right?" If somebody changed a word while the reviewer was listening, only
that word is not confirmed. It comes back in the next review.

### 22. A word without audio is shown for 2 seconds

So the review does not stop, and missing audio is visible. Such a word can be marked like the others.

### 23. IPA is only confirmed if the person ticks it

"I can read IPA" in the profile only shows this extra tick at the end. To hear a word does not mean that somebody read
its IPA.

### 24. A hint is for all decks from this language, if the card rules need it

The standard choice writes the explanation of the concept (one text, used in all decks from English, for example). "Only
for this card" writes a special hint. If the rules do not need a hint on this card, only the special hint is possible.

### 25. Reviewers propose to split or merge with a comment

Split and merge have effects in all languages, so only admins do them. A form for the proposal would need the same
explanation as the action. A comment is enough for the few cases.

### 26. The cards in the app use the real templates

A small renderer (`webapp/ui/src/decks/template.ts`) supports only what our templates use: fields and sections. The style
of the cards is separate from the style of the page. Type-in-the-answer and other Anki features are not supported.

## Table and admin pages

### 27. A split makes a new concept only

The prototype could also put words into an existing concept. For that, use "Add a word" at the other concept, and remove
the word here. A split that also changes a third concept is hard to understand and to undo.

### 28. The split asks for the hints at once

If a word belongs to both concepts, two cards ask the same question. So the dialog has fields for the two hints, instead
of a serious problem that appears later in the to-do list.

### 29. The key U takes back only changes of this visit to the table

Older changes, and changes of other people, are on the page "Changes", where the old and new values are visible.

### 30. An edited row stays visible

If a filter or a search is active and the edited word does not match any more, its row stays until the filter changes. So
a mistake is easy to see and to correct.

### 31. To clear a cell does nothing

To remove a word from a concept, use the panel of the concept. An empty cell is too often an accident.

## `al-tools`, hosting

### 32. Marked audio gets another voice

A reviewer did not like the first voice, so `al-tools audio` chooses one of the others for this word. If all voices are
wrong, only a recording or another TTS text helps.

### 33. New decks start in the app, and the pull makes their files

An admin makes the deck with a button. `al-tools pull` then adds the entry in `decks.yaml`, the texts and the website page. So the daily
pull request has the complete deck, and nobody needs an API key.

- **Only admins,** because each deck becomes a public page.
- **The IDs for Anki come from the ID of the deck,** not from chance: the job makes the files again each night until somebody merges them.
- **Every pair of languages is possible.** A text that is not translated is in English: that is better than no deck.
- **The app refuses a deck whose files cannot be made,** for example if a language has no name. If not, the job would fail each night.
- **The pull stops if Git has a deck that the app does not have.** It would delete the GUIDs, and learners would lose their progress.

### 34. The daily job commits data, not `build/`, and only into a pull request

`main` is protected, so the job cannot push to it. It keeps one pull request from the branch `app-data` up to date, always one
commit on top of `main`. A person merges it when they want.

`build/` of a deck changes only at its release. So the diff of the daily commit shows only what people changed. The job
builds all decks in a temporary folder as a check.

### 35. `/api/health` answers for every host name

All other pages refuse unknown host names. The container checks its own health at `127.0.0.1`, and the answer has only
the version and the number of concepts.

### 50. The app has its own versions

A tag `app/v0.1.0` publishes the image `ghcr.io/ankilangs/ankilangs-app:0.1.0` and moves `latest`. The server uses `latest`, so a
change on `main` reaches it only with a release. Changes on `main` publish the image `main`, for tests.

People write `webapp/CHANGELOG.md` together with each change, and the tag copies its section to the GitHub release. A list of
commits is not enough: it does not say what to do for an update.

## Data

### 36. Three priorities per concept, the same in all languages

`1_Essential` (166), `2_Useful` (288), `3_Later` (175). The question for each word was: "How soon does a beginner need it to
speak, ask, eat, buy and find the way?" Word frequency in ten languages was only used to find mistakes: it is made from
news and subtitles, where "king" and "election" are more frequent than "breakfast". Of the numbers with two parts, only
"twenty-one" is useful, the others follow the same pattern.

One value for all languages means one decision for 22 decks. Admins change it in the app (panel of the concept, filter
"Priority"). Learners get it as a tag, not as an order of the cards: a tag does not change anything for people who already
learn.

**Effect on the next release:** the tag changes every note, so the update replaces all notes, and Anki removes tags that
learners added themselves, also "marked" (tested with the Anki library). Learning progress stays. Any correction of a note
already does this today, but only for that note. **Confirmed by the maintainer:** it is the first line of the changelogs.

### 37. Corrected words lose their recording until a new one exists

61 words were clearly wrong ([data-review-2026-12.md](data-review-2026-12.md)). For 44 of them, the old recording says the
wrong word. Silence is better than a wrong sound. Generate the audio before the next release of these decks.

Wrong words are replaced, not added as a second word, and the GUID stays: learners keep their progress on the card and see
the correct word.

### 38. Basic phrases: 100 sentences, seven decks

English → Spanish, French, German, Italian, Portuguese, and German → Spanish, French. Only languages where the text could
be checked well: the IPA was compared with eSpeak. No native speaker has read them, so the decks say this and stay in
development.

- **Chosen by situation**: greet, get to know somebody, understand, find the way, buy, eat, emergency. The most important
  ones (38) have the tag `1_Essential`.
- **Polite form to strangers** ("¿Puede ayudarme?"). Only "How are you?" and "What's your name?" exist in both forms.
  "Where are you from?" and "How old are you?" are informal.
- **Two forms for men and women stay on one card**, with a note who says what ("Obrigado. / Obrigada.").
- **Own note types**, not those of the 625 words: a published note type must never change because of another deck.
- **Same four card types** as for words: read, listen, say, write. Confirmed by the maintainer. The description says how to
  suspend a type.
- **File names of recordings come from the text**, not from the position: a new phrase in the middle must not change them.

### 39. The phrases are a second list in the app

They use the same rules for hints and merged notes as the 625 words.

### 40. Deck names in the app include the list

"English → Spanish · Basic phrases". Two decks had the same name otherwise.

### 51. The list has 847 words, the decks keep the name "625 Words"

218 basic words were added: verbs, question words, possessives, prepositions, conjunctions, time words, food, family and
everyday objects. "and", "where" and "to have" are more useful than much of the original list. They are in the same list, not
in a new deck, because a beginner needs them first. Names and IDs of the decks stay, the descriptions say "more than 800".

46 proposed words were left out:

- **In the list or in the basic phrases already**: hello, goodbye, please, thank you, excuse me, sorry, welcome, okay,
  inside, outside, station, home, another (→ other), false (→ wrong). "above" and "over" are one word, "every" and "each" too.
- **No clear translation without a sentence**: of, at, to, as, any, ever, just, its, such.
- **Forms of other words**: me, him, us, them, mine, these, those. "her" is in the list as the possessive.
- **Of little use for a beginner**: pause, memory, patience, truth, brush, wrist, ankle, cheek, chin, lightning, thunder,
  shadow, fog, on and off (state), several.

Some languages have no such word. Then the word is the nearest one, or the ending, and a note on the card shows it in a sentence:
Arabic and Persian possessives, Russian "to be", Hindi "to have", Tamil and Kannada endings instead of prepositions.

*Cost to change:* small, an admin takes a concept out of the list in the app.

## New kinds of decks

### 41. Prototypes live in their own folder

`prototypes/` has small decks with new note types, see [its README](../prototypes/README.md). They are not in
`decks.yaml`, so they cannot be released by accident, and the review app does not have to support shapes that may
disappear. The price: a prototype that becomes a real deck needs a place in the data model first. All seven are real decks now,
see decision 52.

### 42. French IPA: a real deck, with 36 sounds

- **All sounds** of the French words, not only the difficult ones: a gap would hurt when you use a dictionary. 14 easy sounds
  (`3_Later`) have no listening card, because to hear an English "m" is no exercise. /ŋ/ is missing: only a
  loan word ("le parking") has it.
- **Example words are references** to the 625 words. If a word gets a better recording, this deck gets it too. If a word
  changes and no longer has the sound, the build stops and says which row needs another word. That
  also stops the nightly job until somebody fixes the row.
- **An empty field `Symbol Audio`** for the sound alone. Fields cannot be added after the first release, and a good
  recording of single sounds would help later.
- **Own font in the deck** (85 KB): without it, some devices put the tilde of /ɛ̃/ on the next letter. All other decks with IPA now
  have the regular style of the same font (42 KB). Before, they named a font "Gentium", but did not contain it.
- **Not in the review app**, like the minimal pairs. The recordings are, as part of the words. (Changed: decision 53.)
- **Order**: pairs that are easy to confuse come together, vowels first.

**Before the release:** a native speaker should listen to the 108 examples. The descriptions are for American speakers.

### 52. Decks made of sentences: one real deck per prototype

The seven prototypes are now decks with the deck type `sentences`. Their notes were copied from `prototypes/` with new IDs. They have no
audio, no native speaker has checked them, and they are not released.

- **A note is a note, not a concept.** "Echar de menos" with three Spanish sentences has no translation in 18 languages, and a sentence
  with a gap has a reason that is only right for one language. So these decks have their own tables and files
  (`src/data/sentences/<deck>.json`), and do not change the table of concepts, lists or hints.
- **Two kinds:** `word` (1 to 5 sentences) and `gap` (one sentence with a reason). They are the two note types of the prototypes.
- **The two languages of a deck can be the same.**
- **The card "Word" shows only "…" for the answer.** With the first letter of each word, a synonym was not possible, but the card was too
  easy. The meaning is on the question, and a note can have a hint if that is not enough.
- **Review is per note**, not per word or audio: a person reads the cards and says "It is right". The confirmation is valid until a text
  or the audio changes. A change of the tags does not count.
- **Rights:** reviewers of one of the two languages edit texts and confirm. Reviewers of the target language also record. Only admins add
  and delete notes.
- **Comments on these notes are on the page of the deck** (filter "With comments"), not in the to-do lists of the table.
- **Audio** says the word, or the full sentence of a gap. `al-tools audio` makes it like the other audio.

*Cost to change:* fields and templates are final after the first release of each deck.

## GitHub issues

### 43. What was done for #127, #56, #57 and #58

- **`the drug` is the narcotic now** in all languages. That part needs no split.
  `medicine` gets "drug" as an extra word, and `to call` is split. Not done yet: this is work in the app.
- **Dutch "geneesmiddel" became "het medicijn"**, as a native speaker wrote in #127. Its recording already existed.
- **Hints for 19 English words with several everyday meanings** (letter, court, note, to play, …) in all decks from English. They
  only help with the Pronunciation card: without one, "the letter" could also be "la letra".
- **Spanish feminine forms** in one text. #59 changed this later, see [ADR-007](adr-007-concept-model.md). German, French, Italian and Portuguese
  have them too (73 words, [data-review-2026-12.md](data-review-2026-12.md)). A reviewer checks the finished deck before its release.

### 44. Screenshots are made by a command

`uv run --group anki al-tools screenshots en_to_es_625` shows "the dog" on all cards. It uses the real templates, so the images can
be made again after each change of the design. Only for the 14 published decks with 625 words. The IPA font of the images is the one from the IPA
deck, as on the cards.

### 45. Hindi alphabet: words from the start, not the order of the alphabet

- **Order:** the traditional one (अ आ इ …, क ख ग …) begins with rare letters that sound similar. Here, the letters of frequent words come first.
  Each letter has a card with a word that contains only known letters. The build checks this.
- **Four cards:** read a letter, write it, read a word, which of two similar letters do you hear (22 letters). Writing helps to
  remember the shapes, but not everybody wants it. The description says how to suspend these cards.
- **Vowel signs and vowel letters are separate notes** (ी, ई): they look different and are used in different places.
- **Romanization** ("chhoṭā") in addition to IPA. It is made from the IPA, not from the letters, because the letters do not show where the
  short "a" is silent.
- **The whole syllable is marked**, because a part of a syllable cannot have its own color on all devices.
- **Own fonts** (90 KB): joined letters look different in each font.
- **Empty field `Drawing`** for pictures of the strokes. Fields cannot be added later.
- **Missing:** the digits ० to ९ (Hindi mostly uses 0 to 9), rare joined letters, recordings of the single letters.

**Before the release:** a native speaker should check the sounds, the tips and the 12 words that are not among the 625.

### 46. Arabic alphabet: shapes of letters, vowel marks, standard Arabic

Same card types as Hindi (decision 45), with these additions:

- **Shapes are asked in both directions.** "Which letter is this?" shows a shape from the start, middle or end of a word. Each shape is
  a card of its own (decision 59). "Write this letter" asks for all shapes together: they follow one pattern, and
  writing them takes some seconds. The 22 letters and signs with one other shape or none have no card for reading shapes: ـد is د with a line.
- **Writing comes second**, not last. Anki shows the cards of a letter on different days, so the last kind came only after some days.
- **لا is a card of its own**, because its shape does not show the two letters.
- **All words have vowel marks**, like in the 625 words. Real texts mostly leave them out. The description says so.
- **Modern Standard Arabic.** The tips mention frequent differences, for example ج as "g" in Egypt.
- **Romanization** with ʿ and ʾ and with the article: "an-nār". The ʾ at the start of a word is left out.
- **Recordings of letters say the name** ("bāʾ"), because many of them cannot be spoken alone.
- **Missing:** the digits ٠ to ٩, which many Arab countries use. They need another kind of card. Also the Persian letters, for a Persian deck.

**Before the release:** a native speaker should check the sounds, the tips and the 9 words that are not among the 625.

### 47. `al-tools pull` keeps the recordings of letters

It deletes only audio files that the data had before. The letters are not in the app.

### 48. Prototypes: one note type for words and sentences, with changing sentences

"Natural English" had its own note type, only for reading. It is now the same as for "Advanced Words". A note has 1 to 5 sentences, and
JavaScript on the card chooses one by the date. Without JavaScript, the first one is shown. Reasons: [prototypes](../prototypes/README.md).

- **One card per word, not one per sentence.** Confirmed by the maintainer: five cards would be five times the reviews.
- **The date and not chance**, because question and answer must show the same sentence, and not all Anki apps can remember something
  between the two sides.
- **If you see a card twice on one day**, the sentence is the same.

The prototype "First Sentences" is gone. The deck *Basic Phrases* is what learners need for that.

### 49. Shapes of letters in other scripts

The note type has room for four other shapes per letter, each with a name and a card. `shapes()` in `al_tools/alphabet.py` has the rule of each
script, and says for each letter how many shapes it has and which ones are worth a card. What it means:

| Script | Main shape | Other shapes |
|---|---|---|
| Arabic, Persian, Urdu | alone | start, middle, end (built for Arabic, others need their extra letters) |
| Cyrillic | capital Б | lowercase б, handwriting (т looks like m) |
| Greek | capital Σ | lowercase σ, ς at the end of a word |
| Hebrew | כ | ך at the end of a word (5 letters), handwriting |
| Devanagari (Hindi, Marathi) | स | half letter स् in joined letters. Not built: it is most of the letter without its line, and the joined letters have own cards |
| Tamil, Kannada | the letter | none, but vowel signs change the letter: own notes, like in Hindi |
| Japanese, Korean | the sign | none. Hiragana and katakana are two lists, Hangul needs cards for blocks |

A vowel letter and its sign in Hindi (ई, ी) are not shapes of one letter, but two notes, because you use them in different places.

### 53. Letters, sounds and pairs are notes in the app, like sentences

Their data was in CSV files that only a developer could edit. Now it is in the tables of the decks with sentences: a deck has a kind
(`word`, `gap`, `letter`, `sound`, `pair`), and `KINDS` in `al_tools/sentences.py` has the fields of each kind. So the form, history, undo, comments,
checks and export are the same code for all.

- **Example words are names of concepts**, as before. A new name of a concept also changes the notes that use it. A concept that is in use
  cannot be deleted.
- **A word that does not fit is a serious problem of the note**, not an error of the whole deck: a sound that is not in the word any more, or a letter
  that comes too early. The app still saves it, because a new order sometimes needs several steps. The build stops.
- **The order of the notes is the order of learning.** Admins move notes.
- **A note can have several recordings:** both words of a pair, or the own words of a letter. A sound can have a recording, but `al-tools audio` does
  not make one: a voice cannot say a single sound well.
- **Reviewers add notes**, also in decks of sentences. Only admins delete them.
- **An older database** gets these decks with `python -m webapp.server add-decks`. Until then, `make pull` stops, because it would delete
  them in Git.

### 54. Shortcuts are off until a person wants them

Many reviewers do not expect that a single key does something, and a wrong `C` confirms a card. So each person switches shortcuts on
in the dialog "Shortcuts", in the help or in the profile. The admin can do it for a person.

- **The button "Shortcuts: off" is in the bar of every page** on a computer. A switch only in the settings would not be found.
- **The key `?` works also without shortcuts**: a short message tells how to switch them on.
- **Buttons show their key only if shortcuts are on.**
- **A key has one meaning on all pages.** So `Space` always plays, and `H` shows the answers. `Space` shows the answer in Anki, but here this is
  a setting for all cards, and to play is more frequent. See "Keyboard shortcuts" in [the design](design-webapp.md#keyboard-shortcuts).
- **`Esc`, and the arrows, `Enter` and `Tab` in the table always work**, because everybody expects them there.

### 55. The preview of a card is as wide as a phone

At most 23rem. A sentence breaks into lines as it does for most learners. The fonts are the ones of the deck.

### 56. Reviewers add words in a deck

"Add a word" in a deck makes a new concept with a word in both languages of the deck, and in English. In the table, they cannot add words,
so they look for it there. The server asks for a word in one of their languages. Only that word counts as checked.

- **The concept is in the list, so all decks with this list get it.** Until the other languages have a word, their decks show the
  problem "no word". Only an admin adds these words, with the to-do list "word missing".
- **A meaning is asked only if the word has several.** It becomes the hint and a part of the name.

### 57. E-mail to the admins: one per session of work

`AL_MAIL_TO` has the addresses. It is optional and needs `AL_SMTP_HOST`. The server sends one e-mail when no reviewer changed anything for 30
minutes, or after 24 hours if somebody works all day. An e-mail per change would be a hundred on a good day.

- **It has the changes and the text of comments,** for each person, with a link to undo. Checks are only counted.
  Only checks, the work of admins, and changes that were undone in the meantime are no reason for an e-mail.
- **The addresses are in the settings of the server,** as the list of admins. Admins sign in with GitHub and have no address in the app.
- **If the mail server does not answer,** the next e-mail has these changes too. The table `state` has the last change that was sent.

### 58. The app speaks several languages, and the English text is the key

Not all reviewers speak English. The app has English, German, Spanish and French. It takes the language of the browser, and each person can
select another one on the login page, at the first visit and in the profile.

- **`t("Go on")`**, with one file for each language in `webapp/ui/src/i18n/`. The code stays readable, no library is necessary, and a browser
  loads only its own language. If a text is missing, the app shows it in English. A test finds missing and unused texts.
- **Titles of changes, messages of the server and problems stay in English** where they are made. The history has one language for all, and the
  app translates them with the templates in `known.ts`. A test compares the templates with the code of the server.
- **Pages only for admins** (concept, accounts) are in English, and also the parts of the table that only admins see.
- **A machine translated the texts.** Each file says so. Native speakers should read them.
- **A new language:** a new file in `src/i18n/`, two lines in `lib/i18n.ts`, and the e-mails in `webapp/server/texts.py`. The first
  language from right to left also needs `dir` on the page and a check of the layout.

### 59. Each shape of a letter is a card of its own

At first, one card showed another shape from day to day. But a card has one interval: who knows عـ but not ـعـ sees the difficult shape too
late. A sentence can change, because the word to learn is the same. A shape is what you learn.

- **46 more cards in Arabic**, for 23 letters with three shapes. Easy ones soon have long intervals.
- **Any number of shapes per letter, up to four.** A new script needs only its rule in `shapes()` and the names of the places in
  `ui_strings.csv`. After the first release of a deck, the number of card templates is fixed (ADR-007).
- **Reading a word comes before the shapes.** Anki shows one new card of a letter per day, and words should not wait for three shapes.

### 60. A field `ID` and a link on each answer

Like in Ultimate History 0.5.0. Each answer ends with a link to `https://app.ankilangs.org/n/<deck>/<ID>`.

- **All note types get the field `ID`, as the last one.** A template can read the fields, but not the GUID. The ID is the one of the concept
  (`c0702`), with the word for an extra word (`c0702-w00123`), or the one of the note in decks with their own notes (`s0300`).
- **The address must work forever**, because old cards keep it. The page says so if a note is gone.
- **Learners of published decks follow [special steps](../website/content/one-time-update.md) one time**, because Anki ignores the update
  otherwise. The changelogs say this. `check-apkg` tests both: the steps, and the steps after a normal import. Tested with the published
  files of EN → ES (0.2.0, 1.0.0), DE → ES (1.0.0) and the minimal pairs (0.2.1): all notes are updated and no progress is lost.
- **Rejected:** the link in an old field like "Source & License". A normal import would then be enough, but the minimal pairs have no such field.
- **The preview in the app does not show the link**, because it leads to the same page.
- **Host the app before the first release with these links.**

### 61. Everybody can read the decks and send feedback

From Ultimate History, with other limits.

- **Public:** the decks, their cards and the audio. They are in Git and in `/api/export` anyway. Comments, names, the history and the problems
  of a note stay private.
- **Feedback is a text that only admins read,** with an optional contact. It is no comment and no change, so it is not in the history and cannot
  be undone. Admins select and delete many at once. After 12 months it is deleted automatically.
- **Limits:** one message every 10 seconds per household, because some people review a whole deck. (Ultimate History has 5 per hour.) No more
  than 2000 stored messages, so that nobody can fill the disk. IP addresses are only in memory.
- **One e-mail for many messages** to `AL_MAIL_TO`, 30 minutes after the last one, like for the changes of reviewers.
- **A link on an old card finds the note that its concept was joined with.** If there is none, the page says that the card is gone.
- **Search engines do not list the app.** The website is the better first page for learners.

### 62. Security review, December 2026

- **Each text in a field goes through `al_tools/markup.py`.** Learners run what is in a field. This also stops `[sound:…]` and `[latex]` in a
  text: Anki acts on them, and the deck build would copy the file.
- **Removal of a name changes only what this person changed,** because people select their name for the credits. It also covers sentences.
- **The server writes no access log.** It would save IP addresses, and the privacy notice says that the app does not.
- **Only proxies in private networks can give the address of a client.** Otherwise a client can send any address and avoid the limits.
- **A new password signs out all other devices.** Login links that are still valid continue to work: "Cancel access" stops them.
- **Only admins (`al-tools`) can give the source of a recording.** For reviewers, it is always their name.

### 63. The review asks, and does not force

- **"No, don't confirm"** at the end: the words stay open, and the next visit starts at the first of them. Marks can be removed too.
  Without this, people confirm words that they did not check, only to leave the page.
- **Filters** (deck, importance, search) are in a closed box, because most people take all words that nobody checked. A review with a filter
  keeps the place and the other words of the last visit.
- **The IPA is visible until somebody switches it off.** "I can read IPA" only decides who is asked to confirm it.

### 64. The table is for everybody, and visitors have settings

- **Everybody can read the table.** Admins edit it, reviewers correct the words of their languages and comment on all others, and visitors
  report mistakes to the page "Feedback". Its data is in Git and in `/api/export` anyway. The page of a concept and the to-do
  lists stay private: they have comments with names. The limit for visitors (decision 61) is also for the table.
- **Settings of visitors** (shortcuts, IPA, answers, columns) are in the local storage of the browser. The server does not get them.
- **"About" is for visitors, the help is for people with an account.**

### 65. Reviewers confirm their rights

- **A checkbox that is not selected at the start,** not only a text below a button: people can upload files that are not theirs.
- **Everybody confirms it once,** also who accepted the license before: the old text did not say it. The old date stays saved.
- **Changes on the device wait until then,** because the server would refuse them.

### 66. Checks in the table

- **Text and audio have their own button,** because nobody knows if the person played the audio. The text is checked for the concept
  of the row, not for the other concepts of the word.
- **Marks say what is wrong,** as in the review, so that `al-tools audio --marked` finds wrong audio.

### 67. "Read" on the page "Changes" is only a bookmark

- **Each admin has their own,** in their settings. It hides older changes there, and changes no data: they are still in the
  history, and undo still works.
- **It does not follow the pull request.** The app does not know what is on `main`. After the merge, the admin marks the changes as read.

### 68. One line for messages, and `U` for undo

- **Messages have a fixed place** that covers nothing: in the bar at the bottom, or in the table next to the selected word. Only the last
  one is visible. With "Undo" it stays until the next action, so nobody must hurry.
- **`U` undoes on all pages,** several steps. Problems stay until somebody closes them.

### 69. The app says why a word comes back

- **"Audio not checked, text is checked"** tells the reviewer where to look. Nothing new is saved: old checks were never deleted, and the app
  compares them with the word of today.
- **No names and no numbers in the review.** Who sees "3 people checked this" listens less well. The table shows the number, and the concept
  page shows admins the names.
- **A changed IPA brings the word back only for people who can read IPA.** The others cannot decide it.
- **A second check is offered, not demanded.** Most languages do not have a first check yet. An own correction counts as checked, but the concept page
  says that it is the person's own change.

### 70. "Changes" shows groups

- **One person without a pause of 30 minutes is one group,** the same time as for the e-mails. It is calculated, not saved.
- **Checks are one line, corrections are not.** A correction needs a second look, a check does not.
- **`X` asks before it undoes.** `U` is for the own last action, `X` for the selected change of somebody else.
- **A note for a marked word is optional.** If it were necessary, people would mark fewer words. But the app asks for it.

### 71. The progress goes with the word

Anki finds the card of a learner only by its GUID. A learner knows a word, not a concept.

- **A GUID belongs to "this word, for this meaning, in this deck".** After a split, a merge or with another main word, the GUID goes with the word.
  Before, it stayed with the concept: after the split of "to call", the card of `roepen` asked for `bellen`, with the progress of `roepen`.
- **A correction keeps the GUID,** also if the wrong word is replaced by another word. With a new GUID, the wrong card would stay in the
  collection of the learner, because an update cannot delete notes. The release notes have a search to learn these cards again.
- **If two concepts share a card, the released GUID wins.** The oldest concept decides only without a release, or if both are released. Then
  one GUID must end.
- **`al-tools check-guids` compares with the last release,** and `release` asks a person. It stops if progress goes to another word.
- **Rejected:** a separate table of cards that people maintain. It would be a second truth next to the concepts.
- **Rejected:** a new GUID for each correction, with a search to delete the old card. Who does not read the release notes keeps a wrong card.
