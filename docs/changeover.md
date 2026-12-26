# Change day: from CSV files to the web app

Until this day, the CSV files are the source of the data, and the web app only has a copy for tests. After it, people
change data only in the app. Do all steps on one day, and merge or close open pull requests with data before.

1. [ ] The app runs and is tested on phones ([webapp-hosting.md](webapp-hosting.md)).
2. [ ] Read [concept-model-differences.md](concept-model-differences.md): these cards change with the new rules. Decks get
   the change with their next release. Its "Old notes" have a search for each note that learners can delete: copy them
   into the release notes.
3. [ ] Import all open Excel reviews (`al-tools import-review`), commit.
4. [ ] Empty the database of the app (stop it, delete `ankilangs.sqlite*` in the volume) and import `main` again.
       **This deletes everything that people entered in the app before,** also accounts.
5. [ ] Remove the old source and get the new one:
   ```bash
   git rm -r src/data/625_words-*.csv src/data/phrases && rm -f data.db
   ```
   ```bash
   just pull
   ```
   ```bash
   uv run al-tools build --output /tmp/build
   ```
   Keep `src/data/i18n/`, `src/data/ipa/`, `src/data/alphabet/` and `src/data/minimal_pairs-*.csv`: they are not in the app.
6. [ ] Remove what nobody needs any more: `csv2sqlite`, `sqlite2csv`, `check`, `export-review`, `import-review`,
       `import-csv`, `report-differences`, `phrases.py` and the CSV part of `audio`, `build` and `create-deck` in `al_tools/`, with their
       tests, the recipes in the `Justfile`, and the job `check-data` in CI.
7. [ ] Documents: in `CONTRIBUTING.md`, replace the CSV, audio and Excel parts with a link to the app. In
       `development.md`, replace "Data Flow", "Working with the Data" and "Systematic Deck Review" with
       "[Data from the web app](development.md#data-from-the-web-app)". Do the same in `.claude/CLAUDE.md`.
8. [ ] Set the repository variable `AL_APP_IS_SOURCE` to `true`. The workflow "Data From The Web App" now updates
       one pull request with new data each night. Allow this in the settings of the repository: Actions, General, "Allow
       GitHub Actions to create and approve pull requests". Merge the pull request when you want, at the latest before a release.
9. [ ] First review with one real reviewer. Then invite the others.

If something is wrong, go back: revert the commit and remove the variable. `import-csv` never changes the CSV files.
