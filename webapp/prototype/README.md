# PROTOTYPE: screens of the web app

Throwaway code. It answered the question "which layout?" and stays as the pattern until the real screens exist
([design-webapp.md](../../docs/design-webapp.md), steps 5 and 7). Then delete this directory.

```bash
just prototype          # http://localhost:8700
just prototype --lan    # also for a phone in the same network, with a QR code
```

`--lan` uses HTTPS with its own certificate, because a phone allows the microphone only with HTTPS. The phone
shows a warning. All devices in the network can open the prototype while it runs.

Words, IPA and audio are real (from `data.db`, read-only). Nothing is saved: a reload starts again.
The status dots in the table are invented.

Not in the prototype: to-do lists, merge concepts, comments, notes, accounts, list of changes.

## Result (2026-12-25)

| Screen | Selected | Not selected |
|---|---|---|
| Listening | **Stream:** words scroll like lyrics, tap any word, also one that is over. Pause: 1.5 s | One large word with one large button. Pages of 10 or 20 words with a confirmation for each page |
| Table of the admin | **Spreadsheet:** many concepts and languages, keyboard control. Phone: list with two languages, tap for all | One concept with all languages next to a list. One to-do after the other |

Not tested yet: a real phone, above all sound and recording on iOS Safari.
