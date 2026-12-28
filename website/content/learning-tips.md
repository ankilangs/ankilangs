---
title: "Learning Tips"
description: "Tips to learn a language with Anki: study habits, deck options and the four kinds of cards."
weight: 30
aliases:
  - /docs/learning-tips/
---

# Learning Tips

## Study Tips

- **Study consistently**: Daily practice is more effective than long, infrequent sessions
- **Speak out loud**: For pronunciation cards, always speak the answer aloud
- **Use the audio**: Listen carefully to native pronunciation on all audio-enabled cards
- **Don't rush**: Take time to recall the answer before revealing it
- **Be honest**: Mark cards as "Again" if you couldn't recall the answer quickly


## Adjusting Deck Options

Avoid learning too many new cards per day because it might quickly become overwhelming.
The default value of **New cards/day** of 20 is a good start.

We strongly encourage you to activate **burying** to make your learning most efficient.
Otherwise you may for example be asked to do _Reading_ for a word that you just
completed _Pronunciation_ for, which makes it too easy. This would hurt your long term
progress since a few weeks later you no longer have the _Pronunciation_ context
and will fail. Also in real-life situations when you need to read a word you lack
that context.

![The options for burying in the deck options of Anki](../screenshots/options_burying.png)

Enabling **FSRS** (Free Spaced Repetition Scheduler) is also a good idea because
it calculates more optimal review intervals.

Consider not imposing any particular order on the cards since you are trying to
learn for the real world where you also need to remember words in isolation.
Set **New card gather order** to "Deck, then random notes" and
**New card sort order** to "Random".

See [Anki's documentation](https://docs.ankiweb.net/) for detailed settings guidance.


## Learn the Most Important Words First

In the 625-word decks, each word has a tag that says how soon a beginner needs it:

| Tag | Meaning | Words |
|---|---|---|
| `AnkiLangs::Priority::1_Essential` | To introduce yourself, ask, eat, buy and find your way | about 165 |
| `AnkiLangs::Priority::2_Useful` | Everyday life | about 290 |
| `AnkiLangs::Priority::3_Later` | You can learn them last | about 175 |

**How to learn the essential words first:**

1. Click "Browse" and search for `tag:AnkiLangs::Priority::1* is:new`
2. Select all cards (Ctrl+A / Cmd+A)
3. Choose "Reposition..." in the menu "Cards". Start position: 0, step: 1, and tick "Shift position of existing cards"
4. In the deck options, set **New card gather order** to "Ascending position". Keep **New card sort order** on "Random"

You can do the same with `2*` later. If you do not want to learn a group at all, search for example for
`tag:AnkiLangs::Priority::3*` and suspend the cards (see [below](#how-to-skip-spelling-or-reading)).

**Note**: If you add your own tags to our notes, a deck update removes them. Use flags instead (Ctrl+1 to Ctrl+7).


## Card Types

Most AnkiLangs decks use four complementary card types to help you master vocabulary:

The examples are for a person who speaks English and learns Spanish:

| Card | You see or hear | You |
|---|---|---|
| **Pronunciation** | see "the eye" | say "el ojo" aloud |
| **Listening** | hear "el ojo", without text | remember "the eye" |
| **Reading** | see "el ojo" | remember "the eye" |
| **Spelling** | see "the eye" and hear "el ojo" | spell e-l-SPACE-o-j-o, on paper, in your head or on the whiteboard of the Anki mobile apps |


## How to Skip Spelling or Reading

Not everyone wants to practice all four card types. You can suspend card types you're not interested in. This may be the case if you mostly care about speaking and understanding the spoken language (not reading or spelling) or if the alphabet of the target language is unfamiliar. You can always learn those things later!

**How to suspend card types:**

1. Open your deck in Anki
2. Click "Browse" to open the card browser
3. Select the deck in the left sidebar
4. Filter by card type (e.g., search for `card:Spelling` or `card:Reading`)
5. Select all cards (Ctrl+A / Cmd+A)
6. Right-click and choose "Toggle Suspend" or press Ctrl+J / Cmd+J

![Anki card browser showing filtered Spelling cards selected with right-click context menu displaying the Toggle Suspend option](../screenshots/suspend_card_types.png)

**Note**: You can always unsuspend cards later if you change your mind. Suspended cards don't affect your progress on other card types.
