"""Tests for the pages that become screenshots. Anki and the browser are not part of them."""

from al_tools.screenshots import card_page


def test_page_shows_a_button_instead_of_the_code_of_anki():
    side = "<style>.card {}</style><div>le chien</div>[anki:play:a:0]"
    page = card_page(side, ".card { font-family: Verdana; }")
    assert "le chien" in page and "<svg" in page
    assert "anki:play" not in page
    assert page.count("<style>") == 1


def test_page_uses_the_font_for_ipa():
    page = card_page("", '@font-face { src: url("_GentiumPlus-Regular.ttf"); }')
    assert "_GentiumPlus" not in page and "_al_ipa_regular.woff2" in page
