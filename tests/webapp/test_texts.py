import re

import pytest

from webapp.server.texts import CONFIRM, IN_USE, SIGN_IN, pick_language


@pytest.mark.parametrize(
    ("selected", "accept", "expected"),
    [
        ("de", "fr-FR,fr;q=0.9", "de"),
        (None, "es-MX,es;q=0.9,en;q=0.8", "es"),
        (None, "fa-IR,fr;q=0.5", "fr"),
        ("xx", "", "en"),
    ],
)
def test_language_of_an_email(selected, accept, expected):
    assert pick_language(selected, accept) == expected


@pytest.mark.parametrize("mails", [SIGN_IN, CONFIRM, IN_USE])
def test_all_languages_have_the_same_values(mails):
    values = {lang: re.findall(r"\{\w+\}", text) for lang, (_, text) in mails.items()}
    assert set(values) == {"en", "de", "es", "fr"}
    assert all(v == values["en"] for v in values.values())
