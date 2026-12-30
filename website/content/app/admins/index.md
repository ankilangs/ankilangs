---
title: "For Admins"
description: "Invite reviewers, read their changes and comments, and find open work on app.ankilangs.org."
weight: 60
bookHidden: true
aliases:
  - /audio/
---

# For Admins

Admins manage the reviewers and decide what reviewers cannot decide. The pages for admins are only in English.

To run the app on your own server, read [Host the web app](https://github.com/ankilangs/ankilangs/blob/main/docs/webapp-hosting.md).

## Invite a reviewer

![The form to invite a reviewer](invite.png)

1. Open **Accounts** and click **Invite a reviewer**.
2. Write the name, and select the languages that this person **knows very well**. They can change and confirm all words in these languages.
3. Click **Create the login link** and copy it. The app does not show it again.
4. Send it to the person, and only to them. It works for 14 days.

Many people do not know what the app is for, and think of Anki. So send some words with the link, for example:

> Hello! Here is your link to check the Spanish words of AnkiLangs: *link*
>
> This is not for learning: you listen to words that you know, and tap the ones that are wrong. Learners then get better cards in Anki. More about it:
> https://ankilangs.org/app/

The link is lost or too old? **New login link** makes another one. **Cancel access** signs the person out on all devices, and their changes stay.

## Read the changes

![The list of changes](changes.png)

**Changes** shows who changed what. A correction of a reviewer counts as checked at once, so this is the second look at it. Play new recordings, and compare the old text with the new one.

- **Undo** takes back one change.
- Click the name of a person to see only their changes. There, **Undo all** takes back all of them.
- Changes of one person without a long pause are together. Their checks are one line, so that you see the corrections. Click the line to open it.
- The lists at the top show only one language, only corrections, only marks and comments, or only the work of agents.
- With shortcuts: `J` and `K` move, `Space` plays the audio, `O` opens the card, `X` undoes the change after a question, and `C` marks everything up to here as read.
- **Mark all as read** hides the changes that you have seen. Nothing is deleted.

## Find open work

![The table with the to-do list for comments](todo.png)

The filter in the **Table** has to-do lists. The most important ones:

| List | What to do |
|---|---|
| Comments | A reviewer wrote something. Read it in the panel of the concept, and close it |
| Audio marked by a reviewer, Audio out of date, Audio missing | [Make new audio](https://github.com/ankilangs/ankilangs/blob/main/docs/audio.md), or record it |
| Text marked by a reviewer | Correct the text, or ask the reviewer |
| Hints missing | Two cards have the same question. Write a hint |
| Words missing | A language has no word for a concept yet |

**Next** goes to the next open word in the list.

## Change a concept

Click the name of a concept in the first column. The panel shows its words in all languages, the hints and the decks. You can also:

- **Split** it, if it has two meanings that need two cards
- **Merge** it with another one, if both mean the same

Learners keep their progress in both cases.

## Make a new deck

1. Open **Decks** and click **New deck**.
2. Select the language that the learners speak, and the language that they learn.
3. Click **Create the deck**. It has the 625 words, with all words and audio that the app has already.

The next pull request with new data has the files of the deck and its page on the website. Read the texts before you merge it.

## Read the feedback

**Feedback** has the messages of people without an account. Correct the card, answer if they left an address, and delete the message.

## Make an API key

`al-tools` needs a key to send audio to the app. You make it on your profile: click the icon at the top right. See [Make audio with al-tools](https://github.com/ankilangs/ankilangs/blob/main/docs/audio.md).

For an agent with a small task, make a key with the role **Reviewer**, only the necessary languages and an end date. It cannot do the work of an admin.
