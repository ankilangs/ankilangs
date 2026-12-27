# ankilangs.org

Website https://ankilangs.org

## Preview images

Chats and social networks show an image for each page. Hugo makes it: `layouts/partials/opengraph.html` writes the title on
`assets/og/base.png`. A new page needs only a `title` and a `description`.

To change the picture, edit `assets/og/source.html` and take a screenshot of it with 1200×630 pixels:

- `source.html` → `assets/og/base.png`
- `source.html#app` → `webapp/ui/public/og.png`, for the web app

The font is a part of Noto Sans Bold (SIL Open Font License 1.1).
