import pytest

from tests.webapp.conftest import Server, small_data
from webapp.server.preview import TITLE


@pytest.fixture
def page(tmp_path):
    ui = tmp_path / "ui"
    ui.mkdir()
    (ui / "index.html").write_text(f"<head>{TITLE}</head>", encoding="utf-8")
    server = Server(tmp_path, ui_dir=ui)
    data = small_data()
    data.sentence_decks["es_gaps"].name = 'Spanish | "Gaps" <b> | AnkiLangs.org'
    server.store.fill(data)
    return lambda path: server.visitor().http.get(path).text


def test_a_deck_has_its_name_and_an_absolute_image(page):
    html = page("/decks/de_es")
    assert 'property="og:title" content="German → Spanish · Words"' in html
    assert "Read the cards of this deck: 3 notes." in html
    assert '/decks/de_es" />' in html
    assert 'property="og:image" content="http' in html


def test_names_cannot_add_html(page):
    html = page("/decks/es_gaps")
    assert "Spanish | &quot;Gaps&quot; &lt;b&gt;" in html
    assert "<b>" not in html


@pytest.mark.parametrize("path", ["/", "/decks/unknown", "/review/es_es", "/n/x/y"])
def test_other_pages_have_the_general_text(page, path):
    assert "<title>AnkiLangs Review</title>" in page(path)
