# AnkiLangs - Task Runner. `make` lists the targets that have a `##` text.

.DEFAULT_GOAL := help
UI := webapp/ui
UI_PACKAGES := $(UI)/node_modules/.package-lock.json

##@ Web app

.PHONY: dev
dev: $(UI_PACKAGES) ## Run all for local tests. EMPTY=1: no data, DATA=folder: other data
	@uv run python -m webapp.dev $(if $(filter-out 0,$(EMPTY)),--empty) $(if $(DATA),--data "$(DATA)")

.PHONY: clean
clean: ## Delete the data of `make dev`, the built UI, test output and caches
	rm -rf webapp-data-dev $(UI)/dist $(UI)/test-results $(UI)/playwright-report
	rm -rf .coverage htmlcov .pytest_cache .ruff_cache
	find al_tools tests webapp -name node_modules -prune -o -type d -name __pycache__ -exec rm -rf {} +

.PHONY: webapp-install
webapp-install: $(UI_PACKAGES) ## Install the packages of the UI, if they changed

$(UI_PACKAGES): $(UI)/package-lock.json
	cd $(UI) && npm ci
	@touch $@

.PHONY: webapp-server
webapp-server: ## Only the server, on port 8000, with webapp-data/. ARGS="--port 8001"
	uv run python -m webapp.server serve $(ARGS)

.PHONY: webapp-ui
webapp-ui: $(UI_PACKAGES) ## Only the UI with live reload, on port 5173
	cd $(UI) && npm run dev

.PHONY: webapp-build
webapp-build: $(UI_PACKAGES) ## Build the UI into webapp/ui/dist, where the server finds it
	cd $(UI) && npm run build

.PHONY: webapp-check
webapp-check: $(UI_PACKAGES) ## Format, lint, type check and unit tests of the UI
	cd $(UI) && npm run format && npm run check

.PHONY: webapp-e2e
webapp-e2e: webapp-build ## Browser tests with the data in webapp/e2e_data. ARGS="--headed"
	cd $(UI) && npm run e2e -- $(ARGS)

.PHONY: e2e-data
e2e-data: ## Make webapp/e2e_data again from src/, after a change of the data format
	uv run python -m webapp.make_e2e_data

##@ Website

.PHONY: website
website: ## Show the website on port 1313. Needs Hugo (extended) and Go
	hugo server --source website

.PHONY: website-screenshots
website-screenshots: webapp-build ## New pictures of the app for the guides on the website, in all languages
	cd $(UI) && npx playwright test --config playwright.website.config.ts $(ARGS)

##@ Decks

.PHONY: build
build: ## Build all decks, or only some: DECKS="en_to_es_625"
	find src/media -name '.DS_Store' -delete
	uv run al-tools build $(DECKS)

.PHONY: pull
pull: ## Get the newest data and audio from the web app
	uv run al-tools pull

.PHONY: prototypes
prototypes: ## Build the prototypes in build/prototypes, or only some: NAMES="es_in_es"
	uv run --group anki al-tools prototype --apkg $(NAMES)

##@ Code

.PHONY: test
test: ## Run all Python tests
	uv run pytest -n auto

.PHONY: test-update-golden
test-update-golden: ## Update the golden test files
	uv run pytest --update-golden

.PHONY: check-code
check-code: ## Format and lint the Python code
	uv run ruff format .
	uv run ruff check .

##@ Help

.PHONY: help
help: ## Show this list
	@awk 'BEGIN { FS = ":.*## "; print "Usage: make <target> [NAME=value]" } \
		/^##@ / { printf "\n\033[1m%s\033[0m\n", substr($$0, 5) } \
		/^[a-z0-9-]+:.*## / { printf "  \033[36m%-20s\033[0m %s\n", $$1, $$2 }' $(MAKEFILE_LIST)
