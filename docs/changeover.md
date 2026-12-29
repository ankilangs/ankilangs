# From CSV files to the web app

The CSV files, `data.db` and the Excel reviews are gone (2026-12-26). `src/data` now has a copy of the data of the web app. What is left:

1. [x] Host the app and fill it from `main` ([webapp-hosting.md](webapp-hosting.md)).
2. [ ] Test it on phones, with the list in [webapp-hosting.md](webapp-hosting.md#before-reviewers-use-it).
3. [x] In the settings of the repository, set the variable `AL_APP_IS_SOURCE` to `true`. The workflow "Data From The Web App"
   then updates one pull request with new data each night. Also allow this: Actions, General, "Allow GitHub Actions to create
   and approve pull requests". Merge the pull request when you want, at the latest before a release.
4. [ ] First review with one real reviewer. Then invite the others.
5. [ ] In the app: `medicine` gets "drug" as an extra word, and `to call` is split (#127).
6. [ ] Split the texts with two words (#59): `scripts/issue_59/apply.py`, then new audio, then `make pull`. After that, delete the folder.
7. [ ] Before the next release of any deck: for the published decks, learners need
   the [one-time steps](../website/content/one-time-update.md). Copy them into the text on AnkiWeb.
8. [ ] With the next release of each deck: copy its "Old notes" from [concept-model-differences.md](concept-model-differences.md)
   into the release notes.

The last version with CSV files is the tag `app/v0.1.0`.
