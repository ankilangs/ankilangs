# ADR-009: Data via Git, and between Instances

## Status
Proposed (2026-12-30). Design for [#159](https://github.com/ankilangs/ankilangs/issues/159).

## Context

The web app is the source of the data, and Git has a copy ([ADR-008](adr-008-webapp.md)). CI refuses pull requests that change the copy.
Two groups need more: contributors who work with files, and people who host their own app and want new data without losing their edits.

## Decision

### 1. One tool for both: compare three versions, send operations

`al-tools push` compares **base** (the last common state), **Git** (new) and **app** (now), and sends the difference to
`POST /api/changes`. There is no second way to write to the database.

| Base → Git | Base → app | Result |
|---|---|---|
| changed | same | Send it |
| same | changed | Keep the app |
| changed | changed, same value | Nothing to do |
| changed | changed, other value | Conflict: an admin decides |

- **The comparison is per field** (text, IPA, hint), not per file or word.
- **A conflict is saved in the app, with all three values.** It is its own kind of open work, not a comment, and it has its own to-do list. An
  admin takes the value of the app, the value of Git, or writes another one. Many conflicts can get the same answer at once.
- **A conflict does not stop the rest.** Until an admin decides, the app keeps its value, and a release says that conflicts are open.
- **In the end, Git and the app agree.** The decision is a normal change, so the next data pull brings it to Git. Base moves on for each decided
  field, so the same conflict never comes back.
- **An own instance can decide to stay different.** This is also a decision: the app asks again only if upstream changes the field again.
- **`--dry-run` is the default.** `--send` writes.
- **Base** is the commit of the last data pull that both sides have. A person with their own app keeps it in a file next to the database.
- A deletion in Git is only listed. A person deletes in the app.

### 2. Changes from Git are not checked

- As for agents. The person who sends them did not necessarily read each word.
- They are one group in "Changes", with the filter "Only agents". "Undo" works as for all others.
- A check that Git says is there does not count in another app, except if the text is the same and the data comes from the app itself.

### 3. Git says how many people checked, not who or when

Today Git has `checked: true`. For a second review, one check and three checks are different, also in another instance.
New: `checked: 2`, the number of people whose check is still valid. No names and no dates: the data is public, and reviewers did not agree to
that. An own correction counts as one.

### 4. IDs of new items: time and chance (in use since 2026-12-30)

A new ID was the highest number plus one. Two instances both made `c0949` for different concepts.

- **New items:** the prefix, 7 characters for the time in seconds, and 4 random ones: `c3mq7x2k9abd`. Two instances get the same ID only if they
  make an item in the same second, and then with a chance of 1 in a million. See `webapp/server/ids.py`.
- **The time is first because the lowest ID gives the GUID** when two concepts share a card. With only random characters, a new concept could
  sort before an old one. The card would get another GUID, and learners would lose their progress.
- **Old IDs stay.** They are in the links on the cards, and sort before all new ones.

### 5. IDs and GUIDs come with the data

An operation that makes a concept, word or note can include its ID and GUID. Only admins may do this, and the server refuses values that exist.
Otherwise learners lose their progress, as `es_to_nl_625` showed (#148).

### 6. Recordings and pictures

`push` first sends the files that the app does not have (`POST /api/audio`, the name is the hash), then the operations. The credit of a recording comes
with it. Without a credit, the file is refused.

## Not chosen

- **Git as the source, the app writes commits:** each correction needs a merge, and two reviewers often change the same file.
- **Import into the database without the API:** no undo, no rights, no history.
- **UUIDs:** version 4 has no order (see 4). Version 7 has one, but 36 characters are too long for the links on the cards and hard to read in a diff.
- **Names of the people in Git:** private, and nobody needs them for a merge.

## Order of work

1. IDs with time and chance: done
2. Number of people in `checked` (format of the data, `al-tools pull`, import)
3. ID and GUID in operations
4. Conflicts: table, to-do list, and the page to decide
5. `al-tools push` with texts, then with media
6. CI permits pull requests with data. After the merge, an admin runs `al-tools push` by hand: other people sent only about 6 pull requests with
   data in 14 months. If this grows, a GitHub job with a limited key can do it
7. `push` from upstream to an own instance
