# AnkiLangs web app

Design: [docs/design-webapp.md](../docs/design-webapp.md). Decisions made during the work:
[docs/webapp-decisions.md](../docs/webapp-decisions.md).

- `server/`: FastAPI and SQLite. The rules for cards and data are in `al_tools/`, shared with the deck build.
- `ui/`: React, no other libraries at runtime. `src/review` (listen, repair, confirm), `src/decks` (cards),
  `src/admin` (table, changes, accounts), `src/lib` (server, queue of changes, routes).
- `e2e_server.py`: the app with a copy of the real data in a temporary folder, for the browser tests.

## Try it

Needs `uv`, `just`, Node.js 22 or later, and `ffmpeg`.

```bash
just webapp-install webapp-build
uv run python -m webapp.server import       # data from src/ into webapp-data/
uv run python -m webapp.server local-admin  # prints a login link for you
just webapp-dev                             # http://localhost:8000
```

To work on the UI, also run `just webapp-ui` and open http://localhost:5173.

## Checks

```bash
just test          # includes the server
just webapp-check  # format, lint, types and unit tests of the UI
just webapp-e2e    # browser tests: phone and desktop
```
