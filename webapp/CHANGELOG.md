# Changelog of the web app

For users and for the person who hosts the app. Each change that they can notice adds a line to "Unreleased".
A [release](../docs/webapp-hosting.md#release) copies its section to GitHub. Use full URLs, because relative links do not work there.

## Unreleased

### New

- On a computer, you can change the size of the cards of a deck with the slider "Card size", for example so that all four fit on the screen. You can
  also drag the right border of the list on the left. A double click resets it. The browser remembers both sizes.
- "Redo" brings back what you took back with "Undo": with the button in the message, or with `Y`.
- `Ctrl+Z` is undo, and `Ctrl+Shift+Z` or `Ctrl+Y` is redo, also if the shortcuts are off. `U` still works. In a text field, they are for the text.
- Decks with words in sentences: a note can have a hint, for the case that the meaning is not enough to find the word. The card "Word" shows it.

### Changed

- After undo and redo, the message says exactly what happened, for example: “el barco” is not marked as wrong any more.
- The last step of the review stays short after many corrections: it shows the newest five, and "Show all" shows the others.
- "Nothing, it is right" is smaller, and not directly below the kinds of mistakes.
- The card "Word" of these decks shows only "…" for the missing words. The first letters made it too easy.
- "What is wrong?" in the review needs fewer clicks. One tap on the sound, the meaning or "I do not know" sends the word to the admin, and the next
  word comes. "With a comment" next to it opens a form, and `Enter` sends it. To record a word is its own button.
- After a corrected text, the review does not ask about the audio any more: the admin makes new audio. In the form you can say that the audio is
  right for the new text, or record the word.
- The review has a button "Undo" for the marks, and names under all its buttons. You can also undo "Nothing, it is right", "Remove the marks",
  "Yes, confirm" and "No, don't confirm" at once.
- Pages have only two widths: one for text, and one for lists and two columns. The last step of the review does not change its width any more.
- On a computer, the login, the first visit, the start of the review, "What is wrong?", the last step and the profile use the width of the screen.
- The list of decks says "Learn Spanish" and not only "Spanish" above the decks for people who learn Spanish.
- For admins: the pages "Feedback" and "Accounts" are dense lists with filters at the top, like the page "Changes". One click deletes a single message.
- The app says that a word "is associated with" concepts, and not that it "has" them.
- On a computer, the list of keyboard shortcuts is wider, with two columns.
- Decks with sentences and letters: if a card shows another text from day to day, you see all its versions at once, in one frame. Before, you had to
  select a day.
- The dropdowns and their open lists look like the rest of the app. The usual keys and screen readers work. A phone can show its own list.
- The start page of the review says in full sentences how the review works. A (?) next to it explains more.
- More (?) with a short explanation where it is not clear what happens: which words to select, late taps on ✗, the audio after a corrected text, and
  the question at the end if the other words are right.

### Fixed

- The numbers of the steps in the review are in the middle of their circles, and "Choose the words" is in the middle of its box. The (?) next to
  a title is not too low any more.
- The button "To the current word" in the review does not cover the text below the list any more. It goes away when the current word is in view
  again, and then the list follows the words again.
- In the review, the message "Marked: …" with the button "No, the one before" goes away after 5 seconds.
- Words in Arabic and Persian are above their IPA in the review, and at the left of their column in lists. They were at the right, next to the meaning.
- The last step of the review has space between its parts again, and both answers have the same size.
- `Esc` on an open (?) closes only the explanation, and not also the form below it.
- In the review, `←` and the button "Back" always go to the word before. For 5 seconds after a mark, they moved the mark to another word. To move
  it, use the button "No, the one before" in the message.

## 0.7.0 - 2026-12-30

### New

- The review says why a word that somebody checked before comes back: "text changed", "new meaning", "audio not checked, text is checked" or "new IPA".
- "Choose the words" can show only words where only the audio is not checked, words with an IPA that nobody checked, or words that one other person checked. The last one
  is for a second check.
- The table has the filters "Checked by only one person" and "IPA not checked". The green dot says how many people checked a word. Admins see on
  the page of a concept who checked a word and when, and what is only the own change of a person.
- "Choose the words" can show only words with audio, or only words without. The start page says how many words have no audio, and can leave them out.

### Changed

- The page "Changes" is a dense table. What one person did without a pause of 30 minutes is one group, and its checks are one line, so that they
  do not hide the corrections. It has filters for the language, the kind of change, and people or agents. "Older" and "Newer" turn the page.
- Shortcuts on the page "Changes": `J` and `K` move, `O` opens, `Space` plays, `X` undoes after a question, `C` marks as read up to here.
- The review shows its three steps: listen, say what is wrong, confirm the rest. If you marked words, the button "Stop" is now "Stop and correct
  3 words", so that you know what comes next.
- After a split, a merge or with another main word, learners keep the progress of each word. Before, the progress could go to another word. For
  the person who hosts the app: see "Update from 0.6.0". It corrects 10 cards in 8 decks of ankilangs.org.
- New concepts, words and notes have longer IDs, for example `c3mq7x2k9abd` and not `c0950`, so that two apps never use the same one. IDs that
  exist do not change. An update needs no steps.
- If a checked IPA changes, people who can read IPA get the word again. Before, nobody did.
- Cards of a deck: `Space` plays only the audio of this card, and `G` plays it again. "Play all" is gone, because it went to the next card before you could check everything.
- New switch "Play automatically": you hear the audio when you go to a card. It is off until you switch it on.
- Messages have a fixed place at the bottom and do not cover the words any more. "Undo" stays there until your next change. On other pages,
  messages have an X. Errors stay until you close them.
- The key `U` takes back your last change on all pages where you check words or cards. Press it again for the change before. After a check of a
  card, you can undo it too.
- "It is clear" and "It is right" are now "Mark as correct".
- "Leave it to the admin" asks for a note about what is wrong. The note is optional.
- The page after the review lists the marked words with what happened to them, and you can undo each one.

### Fixed

- Words without audio say "no audio" in the review, and their row is aligned with the others. Before, the silence looked like a fault of the app.
- After the review, the app said "0 marked" for words that you had marked and then corrected or sent to the admin. No mark was lost.
- The message about the last marked word stayed after "Stop". Its button could then move the mark to a different word.
- The answer of a card showed the same hint two times, for example on the Pronunciation card of "How are you?".

### Update from 0.6.0

- The database does not change. No new settings.
- Run `al-tools check-guids --fix` once after the update, from a copy of the repository with the newest data (`make pull`). It needs `AL_API_KEY` of an admin. Then run `make pull` again.

## 0.6.0 - 2026-12-29

### Changed

- If two cards have the same question, "the teacher" for `el profesor` and `la profesora`, the answer now says which one it is: "male".
- The to-do list "Several words in one text" also shows texts with two genders (`el actor / la actriz`) and without spaces (`ai/ajo`).
- One card for two meanings, such as "they" for a mixed group and a group of women: the hint says only what the meanings have in common.
- Because of this, some cards have a new answer or hint. If somebody checked them before, they need a new check.
- The profile is wider on a desktop.
- Admins can select all languages with one click, for a new account or API key. In the table, you can go back to one language with one click.

### Fixed

- On the profile, an API key with many languages was cut off on the right.

## 0.5.0 - 2026-12-29

### New

- Admins can make a new deck for any two languages: "New deck" on the page "Decks". The next pull request with new data has its texts and its page
  on the website.
- `python -m webapp.server add-decks` also adds missing decks of words, with their GUIDs.
- `/decks?language=es` shows visitors without an account only the decks to learn Spanish. The website links to it.
- "Play all" on the page of a deck plays the audio of all cards in order, from the selected card. The button next to it changes speed and
  pause, also for the listening page. The shortcuts are Space, + and −.
- **API keys with limited rights**, for example for an agent with a small task. An admin selects what a new key can do: all that an admin can do,
  or only what a reviewer of some languages can do, with `al-tools audio` and the text for the voice for these languages. A key can also end
  after some days. Existing keys do not change.

### Changed

- Admins find their API keys on their profile, and not on the page "Accounts" any more.
- **A keyboard shortcut now does the same on all pages.** Space always plays or pauses. New keys: H shows or hides the answers (was Space),
  J goes to the next mark in the table (was M), G repeats a word (was R). When you say what is wrong with a word: A is the sound (was S), C is
  "nothing, it is right" (was N).
- Actions that are not frequent have no shortcut any more: settings, a new word or concept, the languages of the table, and to upload a file.
  The Tab key reaches them.
- The Tab key also reaches the buttons with the IPA characters. The arrows move between them.

### Update from 0.4.0

- **Make a backup first.** The database changes from version 8 to 9, and 0.4.0 cannot open it after that.
- No new settings.

## 0.4.0 - 2026-12-28

### New

- The first page of a new reviewer says that the app is not for learning. It links to the new
  [guide with pictures](https://ankilangs.org/app/), and so do "Help" and "About".
- The sign-in page tells people without an account how to get one, and has a form to write to the admins.
- Admins can mark changes as read on the page "Changes". It then shows only newer changes. Nothing is deleted.
- In the table, you can mark a word: "Text is right", "Audio is right" or "Something is wrong". You do not need the review for that.
- The page "Help" shows the version of the app at the bottom.
- If keyboard shortcuts are off, the key "?" shows for 5 seconds how to switch them on.

### Changed

- The comments of reviewers on a concept show the language, the date and what is wrong, and have a button to play the audio.
- Reviewers confirm that they have the right to share their corrections and recordings. The app asks everybody once, also
  those who accepted the license before. Until then, it takes no changes from them. The database gets a new column at the start.
- Up to three messages show at the same time, so a new message does not hide "Undo" of the one before.
- The help explains better why a phrase such as "good morning" is one concept.
- After listening, two buttons have clearer names: "No, don't confirm" and "Continue with review".
- A recording shows the name of the reviewer only if they entered a name for the credits. If not, it is from "a volunteer".

### Update from 0.3.0

- **Make a backup first.** The database changes from version 7 to 8, and 0.3.0 cannot open it after that.
- No new settings.
- Reviewers must confirm their rights once before they can continue. You can tell them before the update.

## 0.3.0 - 2026-12-27

### New

- Reviewers can suggest and correct words in the table. Visitors can report a mistake there.
- Visitors can read the table and use shortcuts. The page "About" explains the app.
- Reviewers can dismiss words that they heard, and choose what they hear. The IPA is visible until a person switches it off.
- The list of changes shows what a person checked: the words, their audio and the comments.
- The help shows concepts as pictures, and the app explains the languages of a reviewer.
- Links to the app have a preview in chats and social networks.

### Fixed

- A deck shows all its cards at first, and opens at the first card that is not checked.
- A new reviewer sees the start page before words play.
- A second tap on (?) closes the help text.
- Long names of decks fit on a phone, and a button next to a field stays on one line.

## 0.2.0 - 2026-12-27

### New

- Everybody can read the decks and send feedback without an account. Admins read and delete the messages on a page.
- Review and edit decks of sentences, letters, sounds and minimal pairs. A letter has a card for each of its shapes.
- The app is in English, German, Spanish and French.
- Reviewers can add words in a deck.
- Optional e-mails tell the admins about the work of reviewers and about feedback.
- Help pages, a search for decks, and better pages on a computer.
- Keyboard shortcuts are off until a person or an admin switches them on.

### Security and privacy

- A new password signs out all other devices.
- Another person who takes the old GitHub name of an admin gets no access.
- Deleting an account does not change the credits and history of others.
- The log has no IP addresses, and other users of the server cannot read the database.

### Update from 0.1.0

- **Make a backup first.** The database changes from version 2 to 7, and 0.1.0 cannot open it after that.
- **New names of settings:** `AL_SMTP_HOST`, `AL_SMTP_SECURITY`, `AL_SMTP_PORT`, `AL_SMTP_USER` and `AL_SMTP_PASSWORD` replace `AL_SMTP_URL`. The new `AL_MAIL_TO` switches on the e-mails to the admins. See `app.env.example`.
- **New decks:** `python -m webapp.server add-decks --source /repo/src` adds the decks of sentences, letters, sounds and pairs. Then restart the app.
- **The 218 new basic words are not added to an old database.** If yours has no work to keep, start with an empty database and import the data again. Do not use `make pull` with an old database: it would remove these words from Git.

## 0.1.0 - 2026-12-26

- First version.
