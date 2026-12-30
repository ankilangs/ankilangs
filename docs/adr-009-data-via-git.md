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
| changed | changed, other value | Conflict: keep the app, and list it |

- **The comparison is per field** (text, IPA, hint), not per file or word.
- **A conflict never stops the rest.** The app wins, and the value from Git becomes a comment on the word, so that a reviewer decides.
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

### 4. Random IDs for new items

Today a new ID is the highest number plus one. Two instances both make `c0949` for different concepts.

- **New items:** the prefix, one letter, and 6 random characters from `a-z2-9` without `l` and `o`: `cx7k2m9q`, `wq4hn83t`.
  1,000 new items have a chance of about 1 in 50,000 for a double. The server also refuses an ID that exists.
- **Old IDs stay.** They are in the links on the cards.
- **The letter comes first,** so that new IDs sort after the old ones. The oldest concept still gives the GUID when two share a card.
- **What must change:** `new_id` (`ops.py`), the number of the next sentence (`db.py`), and `GLOB 's[0-9]*'` for notes of sentences
  (`views.py`), because these expect digits.

This is cheap now, and expensive when a second instance has data. It does not need the rest of this ADR.

### 5. IDs and GUIDs come with the data

An operation that makes a concept, word or note can include its ID and GUID. Only admins may do this, and the server refuses values that exist.
Otherwise learners lose their progress, as `es_to_nl_625` showed (#148).

### 6. Recordings and pictures

`push` first sends the files that the app does not have (`POST /api/audio`, the name is the hash), then the operations. The credit of a recording comes
with it. Without a credit, the file is refused.

## Not chosen

- **Git as the source, the app writes commits:** each correction needs a merge, and two reviewers often change the same file.
- **Import into the database without the API:** no undo, no rights, no history.
- **UUIDs:** too long for the links on the cards, and hard to read in a diff.
- **Names of the people in Git:** private, and nobody needs them for a merge.

## Order of work

1. Random IDs
2. Number of people in `checked` (format of the data, `al-tools pull`, import)
3. ID and GUID in operations
4. `al-tools push` with texts, then with media
5. CI permits pull requests with data, and an admin sends them after the merge
6. `push` from upstream to an own instance

## Open Questions

1. A conflict becomes a comment on the word. Is this too much noise if there are hundreds? Alternative: only a list in the terminal.
2. Who sends a merged pull request to the app: an admin by hand (proposed), or a GitHub job with a key?
