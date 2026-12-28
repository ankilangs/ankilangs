# From CSV files to the web app

The CSV files, `data.db` and the Excel reviews are gone (2026-12-26). `src/data` now has a copy of the data of the web app. What is left:

1. [x] Host the app and fill it from `main` ([webapp-hosting.md](webapp-hosting.md)). Until then, change data with the app on
   your own computer ([development.md](development.md#data-from-the-web-app)). Bring all changes to Git before you fill the hosted app.
2. [ ] Test it on phones, with the list in [webapp-hosting.md](webapp-hosting.md#before-reviewers-use-it).
3. [x] In the settings of the repository, set the variable `AL_APP_IS_SOURCE` to `true`. The workflow "Data From The Web App"
   then updates one pull request with new data each night. Also allow this: Actions, General, "Allow GitHub Actions to create
   and approve pull requests". Merge the pull request when you want, at the latest before a release.
4. [ ] First review with one real reviewer. Then invite the others.
5. [ ] In the app: `medicine` gets "drug" as an extra word, and `to call` is split (#127).
6. [ ] Host the app before the next release of any deck: the cards have links to it. For the published decks, learners need
   the [one-time steps](../website/content/one-time-update.md). Copy them into the text on AnkiWeb.
7. [ ] With the next release of each deck: copy its "Old notes" from [concept-model-differences.md](concept-model-differences.md)
   into the release notes.

The last version with CSV files is the tag `app/v0.1.0`.
