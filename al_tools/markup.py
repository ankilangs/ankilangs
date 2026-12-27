"""From the plain texts of the data to HTML for Anki.

The texts come from many people, and learners run what is in a field. So each text that gets into a
field must go through `to_html`.
"""

import html
import re

# Anki also acts on these: it plays files, runs LaTeX or speaks.
_ANKI_TAG = re.compile(r"\[(?=/?(?:sound:|latex\]|\$|anki:))", re.IGNORECASE)


def to_html(text: str) -> str:
    escaped = html.escape(text, quote=False).replace("\n", "<br>")
    return _ANKI_TAG.sub("&#91;", escaped)


def with_links(text: str) -> str:
    """Like `to_html`, and web addresses are links. A quote would end the attribute."""
    return re.sub(r"(https?://[^\s<\"]+)", r'<a href="\1">\1</a>', to_html(text))
