# ankilangs.org

Website https://ankilangs.org

`make website` shows it on http://localhost:1313. A push to `main` publishes it.

## Languages

The languages are those of the web app. A translation is next to the English page: `installation.md`, `installation.de.md`.

- Write the English page first, and change its translations in the same commit. `tests/test_website.py` finds missing pages and
  names of buttons that differ from the app.
- A computer made the translations. Has a person read all pages of a language? Remove `translated` from `i18n/<language>.yaml`.
- The page of a deck is only in the language of its learner: `decks/de-to-en-625/_index.de.md`. `al-tools generate-website` makes it.
- The menu has only pages that many visitors need. `bookHidden: true` hides the others: link to them from a page that needs them.
- The menu, the first page and "Contributing" ask visitors to check the decks for the language of the page: people know that language
  very well. The page of a deck has only a link to its cards (`layouts/decks/list.html`), because its visitors want to learn.
- Links start with `/` and have no language: `[Decks](/decks)`. The build fails if the page does not exist.
- Do you move a page? Put its old address into `aliases` (English) or `old_addresses` (other languages, with the full path).

## Pictures of the app

`make website-screenshots` makes the pictures in `content/app/` again, in all languages, with the test data of the
app. It needs Docker and takes about 2 minutes. Run it when the app looks different. `webapp/ui/screenshots/` has the steps.

`![](deck.png)` shows `deck.de.png` on a German page, if that exists.

## Preview images

Chats and social networks show an image for each page. Hugo makes it: `layouts/partials/opengraph.html` writes the title on
`assets/og/base.png`. A new page needs only a `title` and a `description`.

To change the picture, edit `assets/og/source.html` and take a screenshot of it with 1200×630 pixels:

- `source.html` → `assets/og/base.png`
- `source.html#app` → `webapp/ui/public/og.png`, for the web app

The font is a part of Noto Sans Bold (SIL Open Font License 1.1).
