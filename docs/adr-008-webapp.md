# ADR-008: Hosted Web App with SQLite as the Source

## Status
Decided (2026-12-25), not built. When the app is in use, it replaces [ADR-001](adr-001-sqlite-cache.md) and the
CSV and Excel parts of [ADR-004](adr-004-replace-brainbrew.md). Until then, both are valid.

Requirements: [requirements-webapp.md](requirements-webapp.md). Details: [design-webapp.md](design-webapp.md).

## Context

- Nine languages wait for a review by a native speaker. Reviewers get an Excel file and an MP3 by e-mail, and
  the maintainer imports the result.
- Audio is often wrong when the text is right: one Portuguese review changed 4 texts and 15 audio files.
- Edits need SQL, an export to more than 40 CSV files, and a build.
- Ultimate History has a similar app. Its ADR 005 plans one JSON file per note in Git as the source, with
  drafts that an editor accepts.

## Decision

- **A hosted app for reviewers first,** at `app.ankilangs.org`. The maintainer uses the same app.
- **A SQLite database on the server is the source.** A copy goes to Git as JSON files, in one direction. Nobody
  edits these files.
- **A daily GitHub job gets the copy** from the public export of the app and commits it. The server has no
  write access to GitHub. The copy has no e-mail addresses, accounts or comments.
- **Corrections of reviewers apply immediately,** with rights per language, a history and undo. Learners get
  nothing before a release.
- **Accounts** with login links that an admin copies, e-mail links, or a password. An e-mail address is
  optional. Admins sign in with GitHub.
- **No AI or voice service in the app.** Agents work through the API, with the accounts of the maintainer.
- **Same stack as Ultimate History** (FastAPI, React, TypeScript, one Docker image, same server), with copied
  code in this repository.
- **brain-brew goes.** Our own code writes `deck.json`, from one shared set of templates (#105).

### Where we differ from Ultimate History, and why

| Ultimate History | Here | Reason |
|---|---|---|
| Files in Git are the source | SQLite | Status of text, IPA and audio for 11,322 entries: hundreds of small changes per hour. Several people edit at the same time, without merges |
| An editor accepts each draft | Corrections apply immediately | The maintainer can check a historical fact, but not a Kannada word |
| GitHub login | Login links and accounts | Reviewers send Excel files by e-mail. Many have no GitHub account |
| All data in the browser | Only the languages in use | Phones with slow connections |
| Note page, graph, timeline | Listening screen, table | Other data, other work |

## Alternatives Considered

- **JSON files in Git as the source:** history and pull requests for free, but each confirmation is a commit or
  waits in a second place, and conflicts between the server and local edits need repair by hand.
- **SQLite with a sync in both directions:** two sources. This was the reason against SQLite in Ultimate History.
- **Better Excel workflow** ([ADR-004](adr-004-replace-brainbrew.md)): no listening mode, no recording, and the
  maintainer stays in the middle of each review.
- **Local app for the maintainer only:** no accounts and no hosting, but it does not help reviewers.
- **Shared library with Ultimate History:** the data models are too different.
- **Weblate or similar:** made for interface texts, not for audio, concepts and cards.

## Consequences

- Edits need the server. Agents use the API, with a test run before each set of changes.
- Pull requests for data are not merged any more. An admin can apply their content through the app.
- The database needs a backup. The copy in Git can restore words, links, hints and audio, but not accounts,
  comments and the history.
- Personal data (e-mail addresses, names) needs a privacy notice and deletion.
- Recordings need the license CC BY-SA 4.0, so each reviewer accepts it once.
- `build/` changes only at a release.
