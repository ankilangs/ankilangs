# AnkiLangs - Task Runner

default:
    @just --list

# Ensure data.db exists (created from CSV if missing, preserves existing)
ensure-db:
    @[ -f data.db ] || just csv2sqlite

# Run all tests
test: ensure-db
    uv run pytest -n auto

# Update golden test files
test-update-golden:
    uv run pytest --update-golden

# Check code (format + lint)
check-code:
    uv run ruff format .
    uv run ruff check .

# Check data for ambiguous words missing hints
check-data:
    uv run al-tools check

# Run all checks (code + data)
check: check-code check-data

# Import CSV files to SQLite database
csv2sqlite input="src/data" db="data.db":
    uv run al-tools csv2sqlite -i {{input}} -d {{db}}

# Export SQLite database to CSV files
sqlite2csv db="data.db" output="src/data":
    uv run al-tools sqlite2csv -d {{db}} -o {{output}}

# Build all decks, or only some: just build en_to_es_625
build *decks:
    @[ -f src/data/concepts.json ] || just sqlite2csv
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
alias c := check
alias c2q := csv2sqlite
alias q2c := sqlite2csv
alias t := test
