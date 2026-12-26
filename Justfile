# AnkiLangs - Task Runner

default:
    @just --list

# Run all tests
test:
    uv run pytest -n auto

# Update golden test files
test-update-golden:
    uv run pytest --update-golden

# Check code (format + lint)
check-code:
    uv run ruff format .
    uv run ruff check .

# Build all decks, or only some: just build en_to_es_625
build *decks:
    find src/media -name '.DS_Store' -delete
    uv run al-tools build {{decks}}

# Build the prototypes of new kinds of decks, as .apkg and preview.html in build/prototypes
prototypes *names:
    uv run --group anki al-tools prototype --apkg {{names}}

# Get the newest data and audio from the web app
pull:
    uv run al-tools pull

# Install the packages of the web app UI
webapp-install:
    cd webapp/ui && npm ci

# Web app for development: server on port 8000. In a second terminal: just webapp-ui
webapp-dev *args:
    uv run python -m webapp.server serve {{args}}

# The UI with live reload on http://localhost:5173
webapp-ui:
    cd webapp/ui && npm run dev

# Build the UI into webapp/ui/dist, where the server finds it
webapp-build:
    cd webapp/ui && npm run build

# Format, lint, type check and unit tests of the UI
webapp-check:
    cd webapp/ui && npm run format && npm run check

# Browser tests with a copy of the real data
webapp-e2e *args: webapp-build
    cd webapp/ui && npm run e2e -- {{args}}

alias b := build
alias c := check-code
alias t := test
