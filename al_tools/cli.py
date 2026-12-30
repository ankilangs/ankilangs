import argparse
import contextlib
import io
import tempfile
from pathlib import Path

from al_tools.registry import Deck, DeckRegistry
from al_tools.content import (
    WEBSITE_LANGUAGES,
    ContentGenerator,
    generate_deck_overview_page,
    website_file,
)
from al_tools.deck_creator import WORD_LIST, add_new_decks, deck_id_of
from al_tools import data_files, guids
from al_tools.app_client import (
    SOURCE,
    AppClient,
    AppError,
    create_deck,
    format_problems,
    make_audio,
    marked_locales,
    pull,
)
from al_tools.build import build_decks
from al_tools.model import Data
from al_tools.prototypes import build_prototypes
from al_tools.screenshots import make_screenshots
from al_tools.i18n import get_apkg_filename, get_language_name
from al_tools.sentences import missing_audio
from al_tools.tts import (
    GEMINI,
    GEMINI_VOICES,
    synthesize,
    synthesize_with_gemini,
    voices_of,
)

WEBSITE_DECKS = Path("website/content/decks")


def cli():
    """Command line interface for the al_tools package."""
    parser = argparse.ArgumentParser()
    parser.set_defaults(command=None)

    subparsers = parser.add_subparsers(dest="command")

    audio_parser = subparsers.add_parser(
        "audio",
        description="Make the audio that the web app needs (missing, out of date, or marked by a reviewer) with a voice of Google, and send it to the app. Needs AL_API_KEY.",
        help="Generate audio files with voices of Google",
    )
    audio_parser.add_argument(
        "-l",
        "--locale",
        type=str,
        help="Locale (e.g., en_us, ES_ES - case insensitive). Only --marked works without it",
    )
    audio_parser.add_argument(
        "--data-dir", type=str, default="src/data", help="Data folder"
    )
    audio_parser.add_argument(
        "--seed",
        type=str,
        default="42",
        help="Random seed for voice selection: integer for reproducibility (default: 42), or 'random' for non-deterministic",
    )
    audio_parser.add_argument(
        "--limit",
        type=int,
        default=None,
        help="Maximum number of audio files to generate (to limit API costs)",
    )
    audio_parser.add_argument(
        "--word",
        action="append",
        default=[],
        dest="words",
        metavar="TEXT",
        help='Only this word, e.g. --word "der Hund". Can be repeated',
    )
    audio_parser.add_argument(
        "--marked",
        action="store_true",
        help="Only audio that a reviewer marked as wrong. Without --locale: in all languages",
    )
    audio_parser.add_argument(
        "--force",
        action="store_true",
        help="Replace the audio of each --word, also if the app does not need new audio",
    )
    audio_parser.add_argument(
        "--gemini",
        action="store_true",
        help=f"Use the model {GEMINI} instead of Cloud Text-to-Speech",
    )
    audio_parser.add_argument(
        "--delay",
        type=float,
        default=1.0,
        help="Delay in seconds between TTS requests to avoid rate limiting (default: 1.0, accepts decimals like 0.5 or 1.5)",
    )

    prototype_parser = subparsers.add_parser(
        "prototype",
        help="Build the prototypes of new kinds of decks",
        description="Build the decks in prototypes/, to try new kinds of cards. They are never published.",
    )
    prototype_parser.add_argument("names", nargs="*", help="Default: all")
    prototype_parser.add_argument("--source-dir", type=str, default="src")
    prototype_parser.add_argument(
        "--output", type=str, default="build/prototypes", help="Output folder"
    )
    prototype_parser.add_argument(
        "--apkg",
        action="store_true",
        help="Also make .apkg files and a preview page (needs: uv run --group anki)",
    )

    screenshots_parser = subparsers.add_parser(
        "screenshots",
        help="Make the screenshots of a deck for the website and AnkiWeb",
        description="Make the screenshots of a deck from build/ (needs: uv run --group anki, and Chromium or Chrome).",
    )
    screenshots_parser.add_argument("deck_ids", nargs="+")
    screenshots_parser.add_argument(
        "--search", default="the_dog.mp3", help="Anki search for the note to show"
    )
    screenshots_parser.add_argument("--browser", default="chromium")

    build_parser = subparsers.add_parser(
        "build",
        help="Build the decks",
        description="Build the decks in the CrowdAnki format from the data and the shared templates.",
    )
    build_parser.add_argument(
        "deck_ids", nargs="*", help="Decks to build, e.g. en_to_es_625 (default: all)"
    )
    build_parser.add_argument(
        "-o", "--output", type=str, default="build", help="Output folder"
    )
    build_parser.add_argument(
        "--data-dir", type=str, default="src/data", help="Data folder"
    )

    release_parser = subparsers.add_parser(
        "release",
        help="Release management commands",
        description="Manage deck releases and versioning. Use --list to show all registered decks with their current versions, latest release versions, and AnkiWeb upload status.",
    )
    release_parser.add_argument("deck_id", nargs="?", help="Deck ID to release")
    release_parser.add_argument(
        "--version", type=str, help="Target version (e.g., 1.0.0)"
    )
    release_parser.add_argument(
        "--dry-run", action="store_true", help="Validate without making changes"
    )
    release_parser.add_argument(
        "--finalize",
        type=str,
        metavar="APKG_PATH",
        help="Finalize release with .apkg file",
    )
    release_parser.add_argument(
        "--list", action="store_true", help="List all decks and their status"
    )
    release_parser.add_argument(
        "--registry",
        type=str,
        default="decks.yaml",
        help="Path to deck registry file",
    )

    generate_website_parser = subparsers.add_parser(
        "generate-website",
        help="Generate website pages from source content",
        description="Generate Hugo-compatible markdown pages for the AnkiLangs website. Reads deck metadata and content from the registry and creates formatted documentation pages with screenshots. Use --all to generate pages for all decks or --deck to generate a specific deck's page.",
    )
    generate_website_parser.add_argument(
        "--deck", type=str, help="Generate page for specific deck"
    )
    generate_website_parser.add_argument(
        "--all", action="store_true", help="Generate pages for all decks"
    )
    generate_website_parser.add_argument(
        "--registry",
        type=str,
        default="decks.yaml",
        help="Path to deck registry file",
    )
    generate_website_parser.add_argument(
        "--output-dir",
        type=str,
        default="website/content/decks",
        help="Output directory for generated pages",
    )

    generate_ankiweb_parser = subparsers.add_parser(
        "generate-ankiweb",
        help="Generate AnkiWeb description for a deck",
        description="Generate a formatted AnkiWeb description for a specific deck. Creates HTML-formatted text suitable for pasting into AnkiWeb's deck description field. Optionally copies the output to the clipboard using xclip.",
    )
    generate_ankiweb_parser.add_argument(
        "deck_id", type=str, help="Deck ID to generate description for"
    )
    generate_ankiweb_parser.add_argument(
        "--registry",
        type=str,
        default="decks.yaml",
        help="Path to deck registry file",
    )
    generate_ankiweb_parser.add_argument(
        "--output-dir",
        type=str,
        default="build",
        help="Output directory for generated description",
    )
    generate_ankiweb_parser.add_argument(
        "--clipboard",
        action="store_true",
        help="Copy generated description to clipboard",
    )

    create_deck_parser = subparsers.add_parser(
        "create-deck",
        help="Create a new 625-word deck in the web app, then pull",
        description="The same as the button in the web app, and then `al-tools pull`. Needs AL_API_KEY of an admin.",
    )
    create_deck_parser.add_argument(
        "source_locale", type=str, help="Source locale (e.g., en_us, de_de, es_es)"
    )
    create_deck_parser.add_argument(
        "target_locale", type=str, help="Target locale (e.g., en_us, de_de, es_es)"
    )

    apkg_parser = subparsers.add_parser(
        "check-apkg",
        help="Test an exported .apkg with a new user and with users of old releases",
        description="Needs the anki library: uv run --group anki al-tools check-apkg ...",
    )
    apkg_parser.add_argument("deck_json", type=str, help="deck.json of the release")
    apkg_parser.add_argument(
        "new", type=str, help="New .apkg, or - to make one from the first old file"
    )
    apkg_parser.add_argument("old", type=str, nargs="+", help="Published .apkg files")

    guids_parser = subparsers.add_parser(
        "check-guids",
        help="Compare the decks with the last release: who loses progress?",
        description="Lists the cards of learners that a release would change to another word, merge or leave behind.",
    )
    guids_parser.add_argument("deck_ids", nargs="*", help="Deck IDs. Default: all")
    guids_parser.add_argument(
        "--fix",
        action="store_true",
        help="Give the old GUID back to the old word, in the app (AL_API_KEY of an admin)",
    )

    pull_parser = subparsers.add_parser(
        "pull",
        help="Get the newest data and audio from the web app",
        description="Makes src/data and src/media/audio equal to the web app. "
        "Adds the texts, the website page and the entry in decks.yaml for each new 625-word deck. "
        "AL_APP_URL: another address of the app.",
    )
    pull_parser.add_argument("--source-dir", type=str, default="src")

    args = parser.parse_args()

    if args.command == "audio":
        if args.force and not args.words:
            audio_parser.error("--force needs --word")
        if args.force and args.marked:
            audio_parser.error("--force and --marked do not go together")
        if not args.locale and not args.marked:
            audio_parser.error("--locale is missing")
        make_audio_for_app(
            (args.locale or "").lower(),
            args.limit,
            args.delay,
            args.seed,
            args.words,
            args.gemini,
            args.force,
            args.marked,
        )
    elif args.command == "screenshots":
        registry = DeckRegistry()
        for deck_id in args.deck_ids:
            deck = registry.get(deck_id)
            file = Path("build") / deck.tag_name / "deck.json"
            out = Path(deck.content_dir) / "screenshots"
            try:
                count = make_screenshots(file, args.search, out, args.browser)
            except ValueError as e:
                raise SystemExit(f"❌ {e}") from e
            print(f"{out}: {count} images")

    elif args.command == "prototype":
        try:
            made = build_prototypes(
                Path("prototypes"),
                Path(args.source_dir),
                Path(args.output),
                args.names,
                args.apkg,
            )
        except ValueError as e:
            raise SystemExit(f"❌ {e}") from e
        for path in made:
            print(path)
    elif args.command == "build":
        build_decks(
            Path(args.data_dir),
            output_dir=Path(args.output),
            deck_ids=args.deck_ids or None,
        )
    elif args.command == "pull":
        try:
            pull_all(AppClient.from_env(), Path(args.source_dir))
        except (AppError, ValueError) as e:
            raise SystemExit(f"❌ {e}") from e
    elif args.command == "check-guids":
        for deck in DeckRegistry().all():
            if not args.deck_ids or deck.deck_id in args.deck_ids:
                check_guids(deck, fix=args.fix)
    elif args.command == "check-apkg":
        from al_tools.check_apkg import check_apkg

        ok = check_apkg(
            Path(args.deck_json),
            None if args.new == "-" else Path(args.new),
            [Path(f) for f in args.old],
        )
        raise SystemExit(not ok)
    elif args.command == "release":
        if args.list:
            registry = DeckRegistry(Path(args.registry))
            print_deck_list(registry)
        elif args.deck_id and args.finalize:
            registry = DeckRegistry(Path(args.registry))
            finalize_release(registry, args.deck_id, Path(args.finalize))
        elif args.deck_id:
            if not args.version:
                print("Error: --version is required when releasing a deck")
                release_parser.print_help()
                return

            registry = DeckRegistry(Path(args.registry))
            run_release(
                registry,
                args.deck_id,
                args.version,
                dry_run=args.dry_run,
            )
        else:
            release_parser.print_help()
    elif args.command == "generate-website":
        registry = DeckRegistry(Path(args.registry))
        output_dir = Path(args.output_dir)

        if args.all:
            generate_all_website_pages(registry, output_dir)
        elif args.deck:
            generate_website_page_for_deck(registry, args.deck, output_dir)
        else:
            generate_website_parser.print_help()
    elif args.command == "generate-ankiweb":
        registry = DeckRegistry(Path(args.registry))
        output_dir = Path(args.output_dir)
        generate_ankiweb_description(
            registry, args.deck_id, output_dir, clipboard=args.clipboard
        )
    elif args.command == "create-deck":
        source, target = args.source_locale, args.target_locale
        deck_id = deck_id_of(source, target)
        try:
            app = AppClient.from_env()
            create_deck(app, deck_id, source, target, WORD_LIST)
            pull_all(app, Path("src"))
        except (AppError, ValueError) as e:
            raise SystemExit(f"❌ {e}") from e
    else:
        parser.print_help()


def pull_all(app: AppClient, source_dir: Path) -> None:
    """The newest data, and the files of decks that are new in the app."""
    pulled = pull(app, source_dir)
    for path in [*pulled.data, *pulled.audio]:
        print(f"Changed: {path}")
    for path in pulled.removed:
        print(f"Removed: {path}")
    added = add_new_decks(source_dir)
    for deck_id in added:
        print(f"New deck: {deck_id}")
        generate_website_page_for_deck(DeckRegistry(), deck_id, WEBSITE_DECKS)
    if not pulled.anything and not added:
        print("Nothing new")


def make_audio_for_app(
    locale: str,
    limit: int | None,
    delay: float,
    seed: str,
    words: list[str],
    gemini: bool,
    force: bool,
    marked: bool,
) -> int:
    """Without `locale`: all languages with marked audio."""
    if gemini:
        from google import genai

        client = genai.Client(enterprise=True, location="global")
        speak, source = synthesize_with_gemini, f"Google {GEMINI}\nVoice: "
    else:
        from google.cloud import texttospeech

        client = texttospeech.TextToSpeechClient()
        speak, source = synthesize, SOURCE

    def make(app: AppClient, locale: str) -> int:
        return make_audio(
            app,
            locale,
            GEMINI_VOICES if gemini else voices_of(locale),
            lambda text, ssml, voice: speak(client, locale, text, ssml, voice),
            limit if limit is None else limit - count,
            delay,
            seed if seed == "random" else int(seed),
            words,
            source,
            force,
            marked,
        )

    count, errors = 0, []
    try:
        app = AppClient.from_env()
        locales = [locale] if locale else marked_locales(app)
    except AppError as e:
        raise SystemExit(f"❌ {e}") from e
    for each in locales:
        if limit is not None and count >= limit:
            break
        if not locale:
            print(f"{each}:")
        try:
            count += make(app, each)
        except (AppError, ValueError) as e:
            errors.append(f"❌ {each}: {e}")  # the other languages can still work
    if count or not errors:
        print(f"Made {count} audio files. A reviewer can check them in the app now.")
    if errors:
        raise SystemExit("\n".join(errors))
    return count


def check_guids(deck: Deck, fix: bool = False) -> guids.Comparison | None:
    """Prints what the next release does to the cards of learners. None: no release yet."""
    old = guids.released_deck(deck.build_folder)
    if old is None:
        return None
    with tempfile.TemporaryDirectory(prefix="al-guids-") as folder:
        with contextlib.redirect_stdout(io.StringIO()):
            build_decks(output_dir=Path(folder), deck_ids=[deck.deck_id])
        new = guids.released_deck(Path(folder) / deck.tag_name)
    assert new is not None
    found = guids.compare(old, new)
    if text := guids.report(found):
        print(f"{deck.deck_id}\n{text}\n")
    if fix and found.moved:
        ops = [
            {
                "op": "swap_guids",
                "deck": deck.deck_id,
                "note": m.now.id,
                "other": m.other.id,
            }
            for m in found.moved
        ]
        AppClient.from_env().change(f"GUIDs go with their words: {deck.deck_id}", *ops)
        print(f"Corrected: {len(ops)}. Get the data with `make pull`.\n")
    return found


def _newest_data(deck_id: str) -> str | None:
    """Gets the data from the app and shows the problems. None: the person said no."""
    from al_tools.release import commit_all

    app = AppClient.from_env()
    print("Getting the newest data from the app...\n")
    if pull(app, Path("src")).anything:
        commit_all("chore: get the newest data from the app")
    problems = format_problems(app.get(f"/api/decks/{deck_id}/problems"))
    print(f"\n{problems}\n")
    answer = input("Release with these problems? [y/N] ").strip().lower()
    return problems if answer in ("y", "yes") else None


def _percentages(deck: Deck, data: Data) -> tuple[int, int]:
    """How many entries of the deck have a text, and how many have audio."""
    if sentences := data.sentence_decks.get(deck.deck_id):
        notes = sentences.notes.values()
        done = sum(not missing_audio(sentences, n) for n in notes)
        return 100, 100 * done // (len(notes) or 1)
    concepts = data.lists[data.decks[deck.deck_id].list].concepts
    words = [data.main_word(c, deck.target_locale) for c in concepts]
    total = len(words) or 1
    return (
        100 * sum(w is not None for w in words) // total,
        100 * sum(bool(w and w.audio) for w in words) // total,
    )


def print_deck_list(registry: DeckRegistry):
    """Print a table of all decks and their status."""
    decks = sorted(registry.all(), key=lambda d: d.deck_id)
    if not decks:
        print("No decks found in registry.")
        return
    data = data_files.read(Path("src/data"))
    id_width = max(len(d.deck_id) for d in decks)
    version_width = max(len(d.version) for d in decks)
    print()
    print(
        f"{'DECK':<{id_width}}  {'VERSION':<{version_width}}  {'TRANSL':<7}  {'AUDIO':<6}  {'LAST RELEASE':<13}  ANKIWEB"
    )
    print("-" * (id_width + version_width + 7 + 6 + 13 + 30))
    for deck in decks:
        last_release = registry.get_latest_release_version(deck.deck_id) or "-"
        ankiweb = f"✓ {deck.ankiweb_id}" if deck.ankiweb_id else "✗ (not uploaded)"
        text, audio = (f"{p}%" for p in _percentages(deck, data))
        print(
            f"{deck.deck_id:<{id_width}}  {deck.version:<{version_width}}  {text:<7}  {audio:<6}  {last_release:<13}  {ankiweb}"
        )
    print()


def generate_website_page_for_deck(
    registry: DeckRegistry, deck_id: str, output_dir: Path
):
    """Generate website page for a specific deck and update the overview page."""
    deck = registry.get(deck_id)
    if not deck:
        print(f"Error: Deck '{deck_id}' not found in registry")
        return

    generator = ContentGenerator(deck)
    page_content = generator.generate_website_page()

    # Create output directory for deck
    deck_output_dir = output_dir / deck.website_slug
    deck_output_dir.mkdir(parents=True, exist_ok=True)

    # Write page content
    output_file = deck_output_dir / website_file(deck.source_locale)
    output_file.write_text(page_content)

    # Copy screenshots if they exist
    screenshot_src = Path(deck.content_dir) / "screenshots"
    screenshot_dst = deck_output_dir / "screenshots"

    if screenshot_src.exists():
        # Remove existing screenshots directory if it exists
        import shutil

        if screenshot_dst.exists():
            shutil.rmtree(screenshot_dst)

        # Copy all screenshots
        shutil.copytree(screenshot_src, screenshot_dst)

        print(f"✓ Generated {output_file}")
        print(f"✓ Copied screenshots to {screenshot_dst}")
    else:
        print(f"✓ Generated {output_file}")
        print(f"⚠ No screenshots found in {screenshot_src}")

    _write_overview_pages(registry, output_dir)


def _write_overview_pages(registry: DeckRegistry, output_dir: Path):
    """The list of all decks, in each language of the website."""
    output_dir.mkdir(parents=True, exist_ok=True)
    for locale in WEBSITE_LANGUAGES:
        overview_file = output_dir / website_file(locale)
        overview_file.write_text(generate_deck_overview_page(registry, locale))
        print(f"✓ Generated overview page: {overview_file}")


def generate_all_website_pages(registry: DeckRegistry, output_dir: Path):
    """Generate website pages for all decks."""
    decks = sorted(registry.all(), key=lambda d: d.deck_id)

    if not decks:
        print("No decks found in registry.")
        return

    # Each one also updates the overview pages
    for deck in decks:
        generate_website_page_for_deck(registry, deck.deck_id, output_dir)

    print(f"\n✓ Generated {len(decks)} deck pages + overview pages")


def generate_ankiweb_description(
    registry: DeckRegistry, deck_id: str, output_dir: Path, clipboard: bool = False
):
    """Generate AnkiWeb description for a deck."""
    deck = registry.get(deck_id)
    if not deck:
        print(f"Error: Deck '{deck_id}' not found in registry")
        return

    generator = ContentGenerator(deck)
    description = generator.generate_ankiweb_description()

    # Create output directory
    output_dir.mkdir(parents=True, exist_ok=True)

    # Write description
    output_file = output_dir / f"ankiweb_description_{deck_id}.md"
    output_file.write_text(description)

    print(f"✓ Written to: {output_file}")

    # Copy to clipboard if requested
    if clipboard:
        try:
            import subprocess

            subprocess.run(
                ["xclip", "-selection", "clipboard"],
                input=description.encode(),
                check=True,
            )
            print("✓ Copied to clipboard")
        except (subprocess.CalledProcessError, FileNotFoundError):
            print("⚠ Could not copy to clipboard (xclip not available)")


def run_release(
    registry: DeckRegistry,
    deck_id: str,
    target_version: str,
    dry_run: bool = False,
):
    """Run a deck release with validation.

    Args:
        registry: Deck registry
        deck_id: ID of deck to release
        target_version: Target version (e.g., "1.0.0")
        dry_run: If True, only validate without making changes
    """
    import subprocess
    from al_tools.release import (
        validate_release,
        regenerate_description_file,
        update_decks_yaml_version,
        create_release_commit,
        create_git_tag,
    )

    # Get the deck
    deck = registry.get(deck_id)
    if not deck:
        print(f"❌ Error: Deck '{deck_id}' not found in registry")
        return

    print(f"\n{'=' * 70}")
    print(f"Release: {deck.name}")
    print(f"Current version: {deck.version}")
    print(f"Target version:  {target_version}")
    if dry_run:
        print("Mode: DRY RUN (no changes will be made)")
    print(f"{'=' * 70}\n")

    # Validate the release
    print("[1/7] Validating release...\n")
    result = validate_release(deck, target_version)

    # Print validation results
    print(result.format())
    print()

    if not result.is_valid:
        print("❌ Release validation failed. Please fix the errors above.")
        return

    if dry_run:
        print("\n✓ Validation passed. Here's what would be done:\n")
        print("  1. Run pre-release checks (make check-code)")
        print(f"  2. Update versions to {target_version}")
        print(f"     • {deck.description_file} (full regeneration)")
        print("     • decks.yaml")
        print(f"  3. Run build (make build DECKS={deck_id})")
        print("  4. Generate website page")
        print(
            f"  5. Create release commit: 'release: {deck.tag_name} {target_version}'"
        )
        print(f"  6. Create git tag: {deck.tag_name}/{target_version}")
        print()
        print("Run without --dry-run to perform the release.")
        return

    # Perform the release
    try:
        problems = _newest_data(deck_id)
        if problems is None:
            print("❌ Aborted.")
            return

        print("Comparing with the cards of the last release...\n")
        compared = check_guids(deck)
        if compared and compared.moved:
            print("❌ Learners would lose progress. Correct this first.")
            return
        answer = input("Release with these changes for learners? [y/N] ")
        if answer.strip().lower() not in ("y", "yes"):
            print("❌ Aborted.")
            return

        # Step 2: Run pre-release checks
        print("[2/7] Running pre-release checks...\n")
        print("  • Running code checks...")
        result = subprocess.run(
            ["make", "check-code"],
            capture_output=True,
            text=True,
            check=False,
        )
        if result.returncode != 0:
            print(f"❌ Code checks failed:\n{result.stderr}")
            return
        print("  ✓ Code checks passed")
        print()

        # Step 3: Update versions to release version
        print(f"[3/7] Updating versions to {target_version}...\n")

        description_path = Path(deck.description_file)
        print(f"  • Regenerating {description_path}...")
        regenerate_description_file(deck, target_version)
        print(f"    ✓ Regenerated with version {target_version}")

        registry_path = registry.registry_path
        print(f"  • Updating {registry_path}...")
        update_decks_yaml_version(registry_path, deck_id, target_version)
        print(f"    ✓ Updated to {target_version}")
        print()

        # Step 4: Build
        print("[4/7] Running build...\n")
        # `build/` of a deck changes only when it is released.
        command = ["make", "build", f"DECKS={deck_id}"]
        print(f"  • Running {' '.join(command)}...")
        result = subprocess.run(
            command,
            capture_output=True,
            text=True,
            check=False,
        )
        if result.returncode != 0:
            print(f"❌ Build failed:\n{result.stdout}\n{result.stderr}")
            return
        print("  ✓ Build completed")
        print()

        # Step 5: Generate website page (reload registry to pick up updated version)
        print("[5/7] Generating website page...\n")
        registry = DeckRegistry(registry_path)
        website_output_dir = WEBSITE_DECKS
        generate_website_page_for_deck(registry, deck_id, website_output_dir)
        print()

        # Step 6: Create release commit
        print("[6/7] Creating release commit...\n")
        create_release_commit(deck, target_version, problems)
        print()

        # Step 7: Create git tag
        print("[7/7] Creating git tag...\n")
        create_git_tag(deck, target_version)
        print()

        print("=" * 70)
        print("✓ Release complete!")
        print("=" * 70)
        print()
        apkg_name = get_apkg_filename(
            source_locale=deck.source_locale,
            target_locale=deck.target_locale,
            deck_type=deck.deck_type,
            version=target_version,
            name=deck.name,
        )

        print("Next steps:")
        print()
        print("  1. Import deck into Anki:")
        print(f"     File → CrowdAnki: Import from disk → build/{deck.tag_name}")
        print()
        print("  2. Check deck in Anki:")
        print("     Tools → Check Media")
        print("     Tools → Empty Cards")
        print()
        print("  3. Sync with AnkiWeb")
        print()
        print("  4. Export as .apkg:")
        print("     File → Export")
        print("     Export format: Anki Deck Package")
        print(f"     Include: {deck.name}")
        print("     ☐ Include scheduling information")
        print("     ☐ Include deck presets")
        print("     ☑ Include media")
        print("     ☐ Support older Anki versions (slower/larger files)")
        print(f"     Save as: {apkg_name}")
        print()
        print("  5. Finalize the release:")
        print(f"     uv run al-tools release {deck_id} --finalize <path-to-apkg>")
        print()

    except Exception as e:
        print(f"\n❌ Error during release: {e}")
        import traceback

        traceback.print_exc()
        return


def finalize_release(registry: DeckRegistry, deck_id: str, apkg_path: Path):
    """Finalize a release by creating GitHub release and AnkiWeb description.

    Args:
        registry: Deck registry
        deck_id: ID of deck to finalize
        apkg_path: Path to .apkg file
    """
    import subprocess

    from al_tools.release import (
        Version,
        regenerate_description_file,
        update_decks_yaml_version,
        create_post_release_commit,
    )

    # Get the deck
    deck = registry.get(deck_id)
    if not deck:
        print(f"❌ Error: Deck '{deck_id}' not found in registry")
        return

    # Find the latest tag for this deck
    latest_version = registry.get_latest_release_version(deck_id)
    if not latest_version:
        print(
            f"❌ Error: No release tag found for {deck_id}. Run 'al-tools release' first."
        )
        return

    tag_name = f"{deck.tag_name}/{latest_version}"

    print(f"\n{'=' * 70}")
    print(f"Finalize Release: {deck.name}")
    print(f"Version: {latest_version}")
    print(f"Tag: {tag_name}")
    print(f"{'=' * 70}\n")

    # Validate .apkg file
    print("[1/6] Validating .apkg file...\n")
    if not apkg_path.exists():
        print(f"❌ Error: File not found: {apkg_path}")
        return
    if not apkg_path.suffix == ".apkg":
        print(f"❌ Error: File is not an .apkg file: {apkg_path}")
        return
    print(f"  ✓ Found .apkg file: {apkg_path}")

    # Check naming convention

    expected_name = get_apkg_filename(
        source_locale=deck.source_locale,
        target_locale=deck.target_locale,
        deck_type=deck.deck_type,
        version=latest_version,
        name=deck.name,
    )
    actual_name = apkg_path.name

    if actual_name != expected_name:
        print("  ⚠ Filename does not match convention:")
        print(f"    Current:  {actual_name}")
        print(f"    Expected: {expected_name}")
        response = input("  Rename for upload? [Y/n] ").strip().lower()
        if response not in ("", "y", "yes"):
            print("❌ Aborted.")
            return
        # Copy to temp dir with correct name for upload
        import shutil
        import tempfile

        original_path = apkg_path
        tmpdir = Path(tempfile.mkdtemp(prefix="ankilangs_release_"))
        apkg_path = tmpdir / expected_name
        shutil.copy2(original_path, apkg_path)
        print(f"  ✓ Copied as: {apkg_path}")
    print()

    # Push tag if needed
    print("[2/6] Checking if tag is pushed...\n")
    try:
        result = subprocess.run(
            ["git", "ls-remote", "--tags", "origin", tag_name],
            capture_output=True,
            text=True,
            check=True,
        )
        if result.stdout.strip():
            print(f"  ✓ Tag {tag_name} already pushed")
        else:
            response = (
                input(f"  Tag {tag_name} has not been pushed. Push now? [Y/n] ")
                .strip()
                .lower()
            )
            if response in ("", "y", "yes"):
                subprocess.run(
                    ["git", "push", "origin", f"refs/tags/{tag_name}"],
                    check=True,
                )
                print(f"  ✓ Pushed tag {tag_name}")
            else:
                print(
                    "❌ Aborted. The tag must be pushed before creating a GitHub release."
                )
                return
    except subprocess.CalledProcessError as e:
        print(f"❌ Error checking/pushing tag: {e.stderr if e.stderr else e}")
        return
    print()

    # Generate release notes
    print("[3/6] Creating GitHub release...\n")

    try:
        # Generate release notes from changelog
        generator = ContentGenerator(deck)
        release_notes = generator.generate_github_release_notes(latest_version)

        # Create GitHub release
        print(f"  • Creating release {tag_name}...")
        result = subprocess.run(
            [
                "gh",
                "release",
                "create",
                tag_name,
                str(apkg_path),
                "--title",
                f"{deck.name} {latest_version}",
                "--notes",
                release_notes,
            ],
            capture_output=True,
            text=True,
            check=True,
        )
        print(f"  ✓ Release created: {result.stdout.strip()}")
        release_url = result.stdout.strip()
        print()

    except subprocess.CalledProcessError as e:
        print(f"❌ Error creating GitHub release: {e.stderr}")
        return
    except FileNotFoundError:
        print("❌ Error: gh CLI not found. Install from: https://cli.github.com/")
        return
    except Exception as e:
        print(f"❌ Error: {e}")
        return

    # Generate AnkiWeb description
    print("[4/6] Generating AnkiWeb description...\n")

    output_dir = Path("build")
    output_dir.mkdir(parents=True, exist_ok=True)

    generator = ContentGenerator(deck)
    description = generator.generate_ankiweb_description()

    output_file = output_dir / f"ankiweb_description_{deck_id}.md"
    output_file.write_text(description)

    print(f"  ✓ Written to: {output_file}")

    # Try to copy to clipboard
    try:
        subprocess.run(
            ["xclip", "-selection", "clipboard"],
            input=description.encode(),
            check=True,
        )
        print("  ✓ Copied to clipboard")
    except (subprocess.CalledProcessError, FileNotFoundError):
        print("  ⚠ Could not copy to clipboard (xclip not available)")

    print()

    # Step 5: Update versions to next dev version
    target_ver = Version.parse(latest_version)
    next_dev_version = str(target_ver.next_minor_dev())

    print(f"[5/6] Updating versions to {next_dev_version}...\n")

    description_path = Path(deck.description_file)
    print(f"  • Regenerating {description_path}...")
    regenerate_description_file(deck, next_dev_version)
    print(f"    ✓ Regenerated with version {next_dev_version}")

    registry_path = registry.registry_path
    print(f"  • Updating {registry_path}...")
    update_decks_yaml_version(registry_path, deck_id, next_dev_version)
    print(f"    ✓ Updated to {next_dev_version}")
    print()

    # Step 6: Build with dev version and create post-release commit
    print("[6/6] Building and creating post-release commit...\n")

    print("  • Running make build...")
    build_result = subprocess.run(
        ["make", "build"],
        capture_output=True,
        text=True,
        check=False,
    )
    if build_result.returncode != 0:
        print(f"❌ Build failed:\n{build_result.stdout}\n{build_result.stderr}")
        return
    print("  ✓ Build completed")

    create_post_release_commit(deck, next_dev_version)
    print()

    print("=" * 70)
    print("✓ Release finalized!")
    print("=" * 70)
    print()
    print("Next steps:")
    print()
    print("  1. Push commits to GitHub:")
    print("     jj git push")
    print()
    print(f"  2. Update AnkiWeb deck (ID: {deck.ankiweb_id}):")
    print("     • Visit: https://ankiweb.net/decks")
    print("     • Actions → Share")
    print("     • Fill out the information below")
    print()
    print(f"  3. View release: {release_url}")
    print()

    # Print AnkiWeb publication info for easy copy-paste
    target_lang_name = get_language_name("en_us", deck.target_locale).lower()
    ankiweb_title = deck.name

    print("=" * 70)
    print("AnkiWeb publication info:")
    print("=" * 70)
    print()
    print(f"Title:\n{ankiweb_title}")
    print()
    print(f"Tags:\n{target_lang_name}")
    print()
    print("Support Page:\nhttps://ankilangs.org")
    print()
    print(f"Description:\n{description}")
    print()

    # Check if ankiweb_id is set
    if not deck.ankiweb_id:
        print("⚠ AnkiWeb ID is not set for this deck.")
        print("  After uploading to AnkiWeb, add the ID to decks.yaml and run:")
        print(f"    uv run al-tools generate-website --deck {deck_id}")
        print()
