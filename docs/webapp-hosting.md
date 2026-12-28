# Host the web app

For the person who runs https://app.ankilangs.org. You need a server with Docker and Traefik (with HTTPS).

## Start

1. **Image:** the workflow "Web App Image" publishes `ghcr.io/ankilangs/ankilangs-app` for each [release](#release).
   After the first run, make the package public in GitHub, or log in with `docker login ghcr.io` on the server.
2. **GitHub login:** make an [OAuth app](https://github.com/settings/developers) with the callback URL
   `https://app.ankilangs.org/auth/callback`.
3. **Settings:** copy [compose.yaml](../webapp/deploy/compose.yaml) and
   [app.env.example](../webapp/deploy/app.env.example) (as `app.env`) to the server and fill in the values. Without
   `AL_OPERATOR` and `AL_CONTACT`, the server does not start: they are in the privacy notice.
4. **Traefik:** the names of the network, entry point and certificate resolver can be different on your server. Set
   `TRAEFIK_NETWORK`, `TRAEFIK_ENTRYPOINT`, `TRAEFIK_CERTRESOLVER` and `AL_HOST` in a file `.env` next to `compose.yaml`.
5. ```bash
   docker compose up -d
   ```
6. Fill the empty database from a copy of the repository on the server:
   ```bash
   docker compose run --rm -v /path/to/ankilangs:/repo:ro app python -m webapp.server import --source /repo/src
   ```
   ```bash
   docker compose restart app
   ```

Then sign in with GitHub and make accounts for the reviewers on the page "Accounts".

## Update

```bash
docker compose pull && docker compose up -d
```

`latest` is the newest release. To use another version, set `AL_IMAGE=ghcr.io/ankilangs/ankilangs-app:0.1.0` in `.env`.
A new version can change the database, and an old version refuses to open it: to go back, also restore a backup.

## Release

The app has its own versions, with tags like `app/v0.1.0`.

1. In [webapp/CHANGELOG.md](../webapp/CHANGELOG.md), read "Unreleased" and compare it with the commits. Add a section
   "Update from ..." if the person who hosts the app must do something.
2. Rename "Unreleased" to `0.1.0 - 2026-01-31` (version and date). Do not add a new "Unreleased": the changelog of a
   release shows only releases. Commit this as `chore(webapp): release 0.1.0`.
3. In a second commit, add an empty "Unreleased" at the top again, for the next changes.
4. Push both commits to `main`. Then push the tag, on the release commit and not on the second one:
   ```bash
   git tag app/v0.1.0 <release commit> && git push origin app/v0.1.0
   ```

The workflow "Web App Image" then publishes the images `0.1.0` and `latest`, and makes the GitHub release with the text of
the changelog. If the changelog has no text for this version, it publishes nothing.

Changes on `main` without a release are in the image `main`, for tests.

## Backup and restore

There are two copies. Together they have everything:

| What | Where | Content |
|---|---|---|
| Each day, 14 days | `/data/backups` on the server | The whole database, also accounts, open problems and the list of changes |
| Each day, forever | Git, `src/data` and `src/media/audio` | Words, cards and audio, without private data |

`/data/backups` is on the same disk. Copy the volume `ankilangs_data` to another place with your normal backup.

To restore, stop the app, put a file from `backups` in the place of `ankilangs.sqlite`, delete `ankilangs.sqlite-wal` and
`ankilangs.sqlite-shm`, and start again. If the server is lost, start with an empty database and do step 6 again.

## Before reviewers use it

Not yet tested on real phones. Test on an iPhone (Safari) and on an Android phone (Chrome):

- [ ] The words continue to play while the screen is on, and after a pause.
- [ ] The first tap on "play" makes sound, also with the mute switch of the iPhone.
- [ ] Record a word, listen to it, send it. The microphone question appears once.
- [ ] Bluetooth headphones: the beginning of the word is not cut off, also after a recording.
- [ ] Airplane mode in the middle of a review: changes are sent later, nothing is lost.
- [ ] A login link opens from the mail or chat app, and the person is still signed in on the next day.
