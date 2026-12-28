"""The files of decks that are new in the app."""

import json
from pathlib import Path

import pytest

from al_tools import i18n
from al_tools.content import (
    WEBSITE_LANGUAGES,
    ContentGenerator,
    generate_deck_overview_page,
)
from al_tools.deck_creator import add_new_decks, problem_of
from al_tools.i18n import get_apkg_filename
from al_tools.registry import DeckRegistry

OLD = "# a comment\ndecks:\n  old:\n    name: Old\n"
OLD += "".join(
    f"    {key}: x\n"
    for key in (
        "tag_name description_file content_dir version deck_type "
        "source_locale target_locale"
    ).split()
)


@pytest.fixture
def folder(tmp_path, monkeypatch) -> Path:
    monkeypatch.chdir(tmp_path)
    Path("decks.yaml").write_text(OLD)
    return tmp_path


def _in_app(source: str, target: str, deck_id: str = "", list_: str = "625_words"):
    codes = [x.split("_")[0] for x in (source, target)]
    path = Path("src/data/decks") / f"{deck_id or '_to_'.join(codes) + '_625'}.json"
    path.parent.mkdir(parents=True, exist_ok=True)
    languages = {"source_locale": source, "target_locale": target}
    path.write_text(json.dumps({"list": list_, **languages, "notes": {}}))


def test_a_new_deck_gets_its_files_in_the_language_of_the_learner(folder):
    _in_app("fr_fr", "nl_nl")
    assert add_new_decks() == ["fr_to_nl_625"]

    assert Path("decks.yaml").read_text().startswith(OLD)
    deck = DeckRegistry().get("fr_to_nl_625")
    assert deck.name == "Néerlandais (FR à NL) | 625 mots | AnkiLangs.org"
    content = Path(deck.content_dir)
    text = (content / "description.md").read_text()
    assert "mots importants en néerlandais" in text
    assert "développement" in (content / "changelog.md").read_text()
    in_anki = Path(deck.description_file).read_text()
    assert in_anki.startswith(text.strip()) and "0.1.0-dev" in in_anki


def test_the_next_night_gives_the_same_files(folder):
    """The pull request must not change each night, and never get other IDs for Anki."""
    _in_app("es_es", "it_it")
    add_new_decks()
    first = Path("decks.yaml").read_text()
    assert add_new_decks() == []
    assert Path("decks.yaml").read_text() == first

    Path("decks.yaml").write_text(OLD)
    description = Path("src/deck_content/es_to_it_625/description.md")
    description.write_text("Edited by a person\n")
    assert add_new_decks() == ["es_to_it_625"]
    assert Path("decks.yaml").read_text() == first
    assert description.read_text() == "Edited by a person\n"


def test_ids_for_anki_are_unique(folder):
    _in_app("es_es", "it_it")
    _in_app("es_es", "fr_fr")
    add_new_decks()
    decks = [d for d in DeckRegistry() if d.deck_id != "old"]
    ids = [
        x
        for d in decks
        for x in (d.crowdanki_uuid, d.note_model_uuid, d.small_note_model_uuid)
    ]
    assert len(set(ids)) == 6


def test_decks_of_other_lists_are_made_by_hand(folder):
    _in_app("es_es", "it_it", "es_to_it_phrases", "phrases")
    assert add_new_decks() == []


ROOT = Path(__file__).parent.parent
LOCALES = sorted(p.stem for p in (ROOT / "src/data/words").glob("*.json"))


@pytest.mark.parametrize("source", LOCALES)
def test_learners_can_speak_every_language_of_the_app(folder, source, monkeypatch):
    # Without a call of Git for each deck
    monkeypatch.setattr(DeckRegistry, "get_latest_release_version", lambda *_: None)
    Path("decks.yaml").write_text(OLD.replace("locale: x", "locale: en_us"))
    targets = [x for x in LOCALES if x != source]
    for target in targets:
        _in_app(source, target)
    assert len(add_new_decks()) == len(targets)
    for deck in DeckRegistry():
        if deck.deck_id != "old":
            title = deck.name.removesuffix(" | AnkiLangs.org")
            assert title in ContentGenerator(deck).generate_website_page()
            args = (source, deck.target_locale, "625", "1.0.0")
            assert get_apkg_filename(*args).isascii()
    for locale in WEBSITE_LANGUAGES:
        assert generate_deck_overview_page(DeckRegistry(), locale)


def test_a_language_without_texts_is_in_english(folder, monkeypatch):
    """Somebody can add a language to the app before its texts are translated."""
    i18n.reload_translations()
    for texts in (i18n._language_names, i18n._ui_strings, i18n._card_types):
        monkeypatch.delitem(texts, "it_it")
    _in_app("it_it", "es_es")
    assert add_new_decks() == ["it_to_es_625"]
    assert DeckRegistry().get("it_to_es_625").name.startswith("Spanish (IT to ES)")


def test_translations_are_complete():
    """What English has for 625-word decks, the other languages have too."""
    i18n.reload_translations()
    other = ("shape_", "overview_", "usual_spellings", "alphabet", "phrases", "ipa")
    needed = {k for k in i18n._ui_strings["en_us"] if not k.startswith(other)}
    for locale, texts in i18n._ui_strings.items():
        assert needed - {"unreleased"} <= set(texts), locale
    cards = {"listening", "pronunciation", "reading", "spelling"}
    for texts, keys in ((i18n._language_names, LOCALES), (i18n._card_types, cards)):
        assert set(texts) == set(i18n._ui_strings)
        for locale, names in texts.items():
            assert set(keys) <= set(names), locale


def test_what_cannot_be_made():
    assert problem_of("es_to_nl_625", "es_es", "nl_nl") == ""
    assert problem_of("it_to_es_625", "it_it", "es_es") == ""
    assert "language_names" in problem_of("xx_to_es_625", "xx_xx", "es_es")
    assert "language_names" in problem_of("es_to_xx_625", "es_es", "xx_xx")
    assert "es_to_nl_625" in problem_of("nl", "es_es", "nl_nl")


def test_file_names_of_releases_have_no_accents():
    name = get_apkg_filename("de_de", "fr_fr", "625", "1.0.0")
    assert name == "Franzosisch.DE.zu.FR.-.625.Worter.-.AnkiLangs.org.-.v1.0.0.apkg"
