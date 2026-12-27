"""Title, description and image of a page, for previews in chats and social networks."""

from html import escape

from webapp.server import views
from webapp.server.db import Row
from webapp.server.store import Store

NAME = "AnkiLangs Review"
TITLE = f"<title>{NAME}</title>"
DESCRIPTION = (
    "Listen, read and correct the words of the free AnkiLangs decks for Anki. "
    "You can read all cards without an account."
)
PAGES = {
    "decks": ("All decks", "Read the cards of all AnkiLangs decks."),
    "table": (
        "Table of all words",
        "Compare the words of many languages next to each other, with audio and IPA.",
    ),
    "about": ("About", "What this app is, and how you can help to correct the decks."),
    "privacy": ("Privacy", "Which data this app keeps, and why."),
}


def with_preview(html: str, path: str, public_url: str, store: Store) -> str:
    """The programs that make previews do not run the app, so the page must have it."""
    title, description = _about(path, store)
    full = f"{title} · {NAME}" if title else NAME
    tags = [f"<title>{escape(full)}</title>", _tag("name", "description", description)]
    values = {
        "og:site_name": NAME,
        "og:type": "website",
        "og:title": title or f"{NAME}: are these words right?",
        "og:description": description,
        "og:url": f"{public_url}/{path}",
        "og:image": f"{public_url}/og.png",
        "og:image:width": "1200",
        "og:image:height": "630",
        "og:image:alt": "Cards with the word “dog” in Spanish, Arabic and French",
    }
    tags += [_tag("property", key, value) for key, value in values.items()]
    tags.append(_tag("name", "twitter:card", "summary_large_image"))
    return html.replace(TITLE, "\n    ".join(tags), 1)


def _tag(kind: str, key: str, value: str) -> str:
    return f'<meta {kind}="{key}" content="{escape(value)}" />'


def _about(path: str, store: Store) -> tuple[str, str]:
    page, _, rest = path.partition("/")
    deck_id = rest.partition("/")[0]
    if page in ("decks", "n") and deck_id:
        deck = next((d for d in views.public_decks(store) if d["id"] == deck_id), None)
        if deck:
            text = f"Read the cards of this deck: {deck['notes']} notes. "
            return _name(deck), text + "Report a mistake without an account."
        return "", DESCRIPTION
    return PAGES.get(page, ("", DESCRIPTION))


def _name(deck: Row) -> str:
    """The same as `deckName` in the app."""
    if deck["kind"] != "concepts":
        return deck["list_name"].removesuffix(" | AnkiLangs.org")
    source, target = (views.language(deck[k])["name"] for k in ("source", "target"))
    return f"{source} → {target} · {deck['list_name']}"
