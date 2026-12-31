# AnkiLangs web app

Design: [docs/design-webapp.md](../docs/design-webapp.md). Decisions made during the work:
[docs/webapp-decisions.md](../docs/webapp-decisions.md).

- `server/`: FastAPI and SQLite. The rules for cards and data are in `al_tools/`, shared with the deck build.
- `ui/`: React, no other libraries at runtime. `src/review` (listen, repair, confirm), `src/decks` (cards),
  `src/admin` (table, changes, feedback, accounts), `src/public` (pages without an account), `src/lib` (server, queue of changes, routes).
- `e2e_server.py`: the app with the fixed test data of `e2e_data/` in a temporary folder, for the browser tests.
- `make_e2e_data.py`: makes `e2e_data/` from a small part of `src/`.

## Try it

Needs `uv`, `make`, Node.js 22 or later, and `ffmpeg`.

```bash
make dev
```

This installs the UI packages, imports the data from `src/` and makes an admin, reviewers, and examples of feedback and changes. Then it starts the server and the
UI with live reload, and prints a login link for each user. Your test changes stay in `webapp-data-dev/` until `make clean`.

- `make dev EMPTY=1`: users, but no data. It has its own database.
- `make dev DATA=<folder>`: data in another folder. If it has a database, `make dev` adds no users.
- `make clean dev`: start again with the newest data from `src/`.

After a change of the Python code, stop `make dev` and start it again.

## Local app with real data

Usually, use the hosted app, [app.ankilangs.org](https://app.ankilangs.org). A local app has its own copy of the data in
`webapp-data/`, which `make clean` does not delete. Changes there do not reach the hosted app.

```bash
make webapp-build
uv run python -m webapp.server import       # only once: data from src/ into webapp-data/
uv run python -m webapp.server local-admin  # prints a login link for you
make webapp-server                          # http://localhost:8000
```

If decks of `src/data` are missing in the database: `uv run python -m webapp.server add-decks`.

## Checks

```bash
make test          # includes the server
make webapp-check  # format, lint, types and unit tests of the UI
make webapp-e2e    # browser tests: phone and desktop
```

The browser tests need Docker: the e-mails of the server go to a [Mailpit](https://mailpit.axllent.org) container, which the tests start and
remove.

They use the words in `e2e_data/`, not in `src/`, so a corrected word cannot break them. If a test needs more data, or after a
change of the data format: change the lists in `make_e2e_data.py`, run `make e2e-data` and read the diff. It also gets the newest
corrections. CI skips the browser tests for changes that touch only the data from the app.
