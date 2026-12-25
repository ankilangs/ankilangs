"""Create new 625 word deck from templates."""

import uuid
from pathlib import Path

import yaml

from al_tools.content import ContentGenerator
from al_tools.i18n import (
    get_supported_locales,
    get_card_type_locales,
    get_language_name,
    get_ui_string,
)
from al_tools.registry import Deck


class DeckCreator:
    """Creates a new 625 word deck from templates."""

    def __init__(
        self, source_locale: str, target_locale: str, version: str = "0.1.0-dev"
    ):
        """Initialize deck creator.

        Args:
            source_locale: Source language locale (e.g., "en_us")
            target_locale: Target language locale (e.g., "es_es")
            version: Initial version (default: "0.1.0-dev")
        """
        self.source_locale = source_locale
        self.target_locale = target_locale
        self.version = version

        # Validate locales
        self._validate_locales()

        # Generate identifiers
        self.source_code = source_locale.split("_")[0]
        self.target_code = target_locale.split("_")[0]
        self.deck_id = f"{self.source_code}_to_{self.target_code}"
        self.csv_deck_id = f"{source_locale}-to-{target_locale}"

        # Get language names
        self.source_lang_name = get_language_name(source_locale, source_locale)
        self.target_lang_name_in_source = get_language_name(
            source_locale, target_locale
        )
        self.target_lang_name_in_target = get_language_name(
            target_locale, target_locale
        )

        # Get UI strings
        self.to_word = get_ui_string(source_locale, "to")
        self.words_word = get_ui_string(source_locale, "words")

        # Generate UUIDs
        self.note_model_uuid = str(uuid.uuid4())
        self.small_note_model_uuid = str(uuid.uuid4())
        self.deck_uuid = str(uuid.uuid4())

        # Set up paths
        self.template_dir = Path(__file__).parent / "templates" / "625_deck"
        self.deck_content_dir = Path("src/deck_content") / f"{self.deck_id}_625"

    def _validate_locales(self):
        """Validate that both locales exist in i18n data."""
        supported_locales = get_supported_locales()
        card_type_locales = get_card_type_locales()

        if self.source_locale not in supported_locales:
            raise ValueError(
                f"Source locale '{self.source_locale}' not found in i18n data. "
                f"Supported locales: {', '.join(supported_locales)}"
            )

        if self.target_locale not in supported_locales:
            raise ValueError(
                f"Target locale '{self.target_locale}' not found in i18n data. "
                f"Supported locales: {', '.join(supported_locales)}"
            )

        if self.source_locale not in card_type_locales:
            raise ValueError(
                f"Source locale '{self.source_locale}' not found in card types data. "
                f"Supported locales: {', '.join(card_type_locales)}"
            )

    def _render_template(self, template_path: Path) -> str:
        """Render a template file with variable substitution.

        Args:
            template_path: Path to template file

        Returns:
            Rendered template content
        """
        content = template_path.read_text()

        replacements = {
            "{DECK_ID}": self.deck_id,
            "{SOURCE_LANG_NAME}": self.source_lang_name,
            "{TARGET_LANG_NAME}": self.target_lang_name_in_target,
            "{TARGET_LANG_NAME_IN_SOURCE}": self.target_lang_name_in_source,
            "{VERSION}": self.version,
        }

        for key, value in replacements.items():
            content = content.replace(key, value)

        return content

    def _build_deck_object(self) -> Deck:
        """Build a Deck object from the creator's state."""
        deck_name = f"{self.target_lang_name_in_source} ({self.source_code.upper()} {self.to_word} {self.target_code.upper()}) | 625 {self.words_word.capitalize()} | AnkiLangs.org"
        return Deck(
            deck_id=f"{self.deck_id}_625",
            name=deck_name,
            tag_name=f"{self.source_code.upper()}_to_{self.target_code.upper()}_625_Words",
            description_file=f"src/headers/description_{self.deck_id}-625_words.html",
            content_dir=str(self.deck_content_dir),
            version=self.version,
            ankiweb_id=None,
            deck_type="625",
            source_locale=self.source_locale,
            target_locale=self.target_locale,
            crowdanki_uuid=self.deck_uuid,
            note_model_uuid=self.note_model_uuid,
            small_note_model_uuid=self.small_note_model_uuid,
            note_model_name=f"{self.source_code.upper()} to {self.target_code.upper()} | Basic | AnkiLangs.org",
        )

    def create_description_file(self):
        """Create deck description HTML file using ContentGenerator."""
        deck = self._build_deck_object()
        generator = ContentGenerator(deck)
        content = generator.generate_description_file_content(self.version)
        description_path = Path(deck.description_file)
        description_path.write_text(content)

        print(f"✓ Created description file: {description_path}")

    def create_csv_file(self):
        """Create empty CSV file with proper headers."""
        csv_path = Path("src/data") / f"625_words-from-{self.csv_deck_id}.csv"
        headers = "key,guid,pronunciation hint,spelling hint,reading hint,listening hint,notes\n"
        csv_path.write_text(headers)

        print(f"✓ Created CSV file: {csv_path}")

    def create_deck_content(self):
        """Create deck content directory with description and changelog."""
        self.deck_content_dir.mkdir(parents=True, exist_ok=True)

        # Create screenshots directory
        (self.deck_content_dir / "screenshots").mkdir(exist_ok=True)

        # Create description.md
        desc_template = self.template_dir / "description.md"
        desc_content = self._render_template(desc_template)
        (self.deck_content_dir / "description.md").write_text(desc_content)

        # Create changelog.md
        changelog_template = self.template_dir / "changelog.md"
        changelog_content = self._render_template(changelog_template)
        (self.deck_content_dir / "changelog.md").write_text(changelog_content)

        print(f"✓ Created deck content directory: {self.deck_content_dir}")

    def update_decks_registry(self):
        """Update the decks.yaml registry file."""
        decks_path = Path("decks.yaml")

        with decks_path.open("r") as f:
            registry = yaml.safe_load(f)

        deck = self._build_deck_object()
        deck_entry = {
            deck.deck_id: {
                "name": deck.name,
                "tag_name": deck.tag_name,
                "description_file": deck.description_file,
                "content_dir": deck.content_dir,
                "version": deck.version,
                "ankiweb_id": deck.ankiweb_id,
                "deck_type": deck.deck_type,
                "source_locale": deck.source_locale,
                "target_locale": deck.target_locale,
                "crowdanki_uuid": deck.crowdanki_uuid,
                "note_model_uuid": deck.note_model_uuid,
                "note_model_name": deck.note_model_name,
                "small_note_model_uuid": deck.small_note_model_uuid,
            }
        }

        # Add to registry if not exists
        if deck.deck_id not in registry["decks"]:
            registry["decks"].update(deck_entry)

            # Write back to file
            with decks_path.open("w") as f:
                yaml.dump(
                    registry,
                    f,
                    default_flow_style=False,
                    sort_keys=False,
                    allow_unicode=True,
                )

            print(f"✓ Updated decks registry: {decks_path}")
        else:
            print(f"⚠ Deck '{deck.deck_id}' already exists in decks registry")

    def create_deck(self):
        """Create all files for a new 625 word deck."""
        print(
            f"\nCreating deck: {self.source_code.upper()} → {self.target_code.upper()}"
        )
        print(f"Source locale: {self.source_locale}")
        print(f"Target locale: {self.target_locale}")
        print(f"Deck ID: {self.deck_id}")
        print()

        self.create_csv_file()
        self.create_deck_content()
        self.create_description_file()
        self.update_decks_registry()

        print("\n✓ Deck creation complete!")
        print("\nNext steps:")
        print(
            f"1. Add vocabulary data to: src/data/625_words-from-{self.csv_deck_id}.csv"
        )
        print("2. Import CSV to SQLite: just csv2sqlite")
        print("3. Build the decks: just build")


def create_625_deck(source_locale: str, target_locale: str, version: str = "0.1.0-dev"):
    """Create a new 625 word deck.

    Args:
        source_locale: Source language locale (e.g., "en_us")
        target_locale: Target language locale (e.g., "es_es")
        version: Initial version (default: "0.1.0-dev")
    """
    creator = DeckCreator(source_locale, target_locale, version)
    creator.create_deck()
