"""Prototypes of new kinds of decks, to try them in Anki before anything is decided.

`prototypes/` has a folder per deck (deck.yaml, notes.csv) and the note types. They are not in
decks.yaml: they have no release, no website page, and are not in the review app. Their IDs are made
from the names, so a real deck gets new ones.

Text between braces is what a card asks for: `Madrid {es} la capital.`
"""

import base64
import html
import re
import uuid
from pathlib import Path
from typing import Any

import yaml

from al_tools.crowdanki import CrowdAnkiNote, deck_json, load_note_model, write_deck
from al_tools.import_csv import csv_rows

SOUND = re.compile(r"\[sound:(.+?)\]")
MEDIA = re.compile(r'\[sound:(.+?)\]|<audio[^>]* src="(.+?)"')
ASKED = re.compile(r"\{(.+?)\}")
Vocabulary = dict[str, dict[str, str]]  # text, ipa, audio by key


def names(root: Path) -> list[str]:
    return sorted(p.parent.name for p in root.glob("*/deck.yaml"))


def _uuid(*parts: str) -> str:
    return str(uuid.uuid5(uuid.NAMESPACE_URL, "/".join(("ankilangs", *parts))))


def read_vocabulary(data_dir: Path, locale: str) -> Vocabulary:
    """The 625 words of one language."""
    short = locale.split("_")[0]
    return {
        row["key"]: {
            "text": row[f"text:{short}"],
            "ipa": row[f"ipa:{short}"],
            "audio": row[f"audio:{short}"],
        }
        for row in csv_rows(data_dir / f"625_words-base-{locale}.csv")
    }


def show(sentence: str) -> str:
    return ASKED.sub(r"<b>\1</b>", sentence)


def gap(sentence: str, first_letter: bool = False) -> str:
    """With the first letter, a synonym is not a possible answer."""

    def hide(match: re.Match[str]) -> str:
        start = match[1][0] if first_letter else ""
        return f'<span class="gap">{start}…</span>'

    return ASKED.sub(hide, sentence)


def ipa_gap(ipa: str, symbol: str) -> str:
    """`/lə vɛ̃/` without /ɛ̃/. Only the last word counts, not the article before it.

    A vowel with a tilde is another sound than the one without.
    """
    article, space, word = ipa.rpartition(" ")
    pattern = re.escape(symbol) + "(?!\u0303)"
    if len(re.findall(pattern, word)) != 1:
        raise ValueError(f"{symbol!r} must be once in {word}")
    return article + space + re.sub(pattern, '<span class="gap">?</span>', word)


def _look_up(words: Vocabulary, key: str) -> dict[str, str]:
    if key not in words:
        raise ValueError(f"{key!r} is not one of the 625 words")
    return words[key]


def _word_table(row: dict[str, str], source: Vocabulary, target: Vocabulary) -> str:
    """Anki plays each [sound:] of a card one after the other. These players wait for a tap."""
    cells = []
    for key in row["Words"].split(";"):
        word, meaning = _look_up(target, key), _look_up(source, key)["text"]
        file = SOUND.search(word["audio"])
        player = (
            f'<audio controls preload="none" src="{file[1]}"></audio>' if file else ""
        )
        cells.append(
            f"<tr><td>{word['text']}</td><td>{meaning}</td><td>{player}</td></tr>"
        )
    return f'<table class="words">{"".join(cells)}</table>'


def _fields(
    note_type: str, row: dict[str, str], source: Vocabulary, target: Vocabulary
) -> dict[str, str]:
    """The columns of the file, and what can be made from them."""
    fields = {k: show(v) for k, v in row.items()}
    if note_type == "word":
        fields["Gap"] = gap(row["Sentence 2"], first_letter=True)
    elif note_type == "gap":
        fields["Gap"] = gap(row["Sentence"])
    elif note_type == "sentence" and row.get("Words"):
        fields["Words"] = _word_table(row, source, target)
    elif note_type == "sound":
        for i in "123":
            word = _look_up(target, row[f"Word {i}"])
            fields |= {f"Word {i}": word["text"], f"IPA {i}": word["ipa"]}
            fields |= {f"Audio {i}": word["audio"]}
            fields[f"Gap {i}"] = ipa_gap(word["ipa"], row["Symbol"])
    return fields


def build_prototype(root: Path, name: str, source_dir: Path, output: Path) -> Path:
    """Writes the deck in the CrowdAnki format and returns its deck.json."""
    config: dict[str, Any] = yaml.safe_load(
        (root / name / "deck.yaml").read_text(encoding="utf-8")
    )
    kind, target_locale = config["note_type"], config["target_locale"]
    styles = (
        source_dir / "note_models/vocabulary/style.css",
        root / "note_types/style.css",
    )
    model = load_note_model(
        root / "note_types" / kind,
        _uuid(name, "model"),
        config["name"],
        config["labels"],
        css="".join(s.read_text(encoding="utf-8") for s in styles),
    )
    source = target = {}
    if kind in ("sentence", "sound"):
        source = read_vocabulary(source_dir / "data", config["source_locale"])
        target = read_vocabulary(source_dir / "data", target_locale)
    columns = [f["name"] for f in model["flds"]]
    notes = []
    for row in csv_rows(root / name / "notes.csv"):
        tags = [f"AnkiLangs::{t}" for t in row.pop("tags", "").split()]
        fields = _fields(kind, row, source, target)
        if unknown := fields.keys() - set(columns):
            raise ValueError(f"{name}: no field for {', '.join(sorted(unknown))}")
        values = [fields.get(c, "") for c in columns]
        guid = _uuid(name, next(iter(row.values())))
        notes.append(CrowdAnkiNote(guid, values, model["crowdanki_uuid"], tags))
    if len({n.guid for n in notes}) < len(notes):
        raise ValueError(f"{name}: two notes start with the same text")

    language, country = target_locale.split("_")
    audio = source_dir / "media/audio" / f"{language}_{country.upper()}"
    found = (m for n in notes for m in MEDIA.finditer("".join(n.fields)))
    used = {m[1] or m[2] for m in found}
    settings = yaml.safe_load((source_dir / "headers/default.yaml").read_text())
    media = {f: audio / f for f in used}
    deck = deck_json(
        uuid=_uuid(name),
        name=config["name"],
        description=config["description"],
        settings=settings,
        note_models=[model],
        notes=notes,
        media_files=media,
    )
    write_deck(output / name, deck, media)
    return output / name / "deck.json"


def make_prototype_apkg(deck_file: Path, out: Path) -> str:
    """Makes the .apkg with the Anki library. Returns the preview: all cards as Anki shows them."""
    from al_tools.check_apkg import collection, make_apkg

    make_apkg(deck_file, None, out)
    media = deck_file.parent / "media"
    with collection(out) as col:
        cards = [col.get_card(i) for i in sorted(col.find_cards(""))]
        style = cards[0].note_type()["css"]
        parts = []
        for card in cards:
            sides = [
                (card.question(), card.question_av_tags()),
                (card.answer(), card.answer_av_tags()),
            ]
            shown = "".join(
                f'<div class="card">{_with_audio(text, tags, media)}</div>'
                for text, tags in sides
            )
            title = html.escape(card.template()["name"])
            parts.append(
                f'<section><h3>{title}</h3><div class="sides">{shown}</div></section>'
            )
        name = html.escape(col.decks.name(cards[0].did))
    return (
        f"<details><summary>{name}: {len(cards)} cards</summary>"
        f"<style>{style}</style>{''.join(parts)}</details>"
    )


def _with_audio(text: str, tags: list[Any], media: Path) -> str:
    text = re.sub(r"<style>.*?</style>", "", text, flags=re.DOTALL)

    def data(file: str) -> str:
        content = base64.b64encode((media / file).read_bytes()).decode()
        return f'src="data:audio/mpeg;base64,{content}"'

    def player(match: re.Match[str]) -> str:
        source = data(tags[int(match[1])].filename)
        return f'<audio controls preload="none" {source}></audio>'

    text = re.sub(r'src="([^":]+\.mp3)"', lambda m: data(m[1]), text)
    return re.sub(r"\[anki:play:[qa]:(\d+)\]", player, text)


PREVIEW = """<!DOCTYPE html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<title>AnkiLangs: prototypes of new decks</title>
<style>
body {{ font-family: Verdana, sans-serif; max-width: 60rem; margin: auto; padding: 1rem;
  background: #f3f7f8; color: #15262a; }}
summary {{ font-weight: bold; padding: 1rem 0; cursor: pointer; }}
section {{ margin-bottom: 1.5rem; }}
h3 {{ font-size: 0.8rem; margin: 0 0 0.3rem; color: #4d6468; }}
.sides {{ display: grid; grid-template-columns: repeat(auto-fit, minmax(17rem, 1fr)); gap: 0.5rem; }}
.sides .card {{ border: 1px solid #b6c6c9; border-radius: 8px; padding: 1em; overflow: auto; }}
audio {{ height: 2rem; width: 8rem; }}
</style>
<h1>Prototypes</h1>
<p>Each card as Anki shows it: question, then answer.</p>
{decks}
</html>
"""


def build_prototypes(
    root: Path, source_dir: Path, output: Path, only: list[str], apkg: bool
) -> list[Path]:
    known = names(root)
    if unknown := set(only) - set(known):
        raise ValueError(f"Unknown: {', '.join(unknown)}. Known: {', '.join(known)}")
    made, previews = [], []
    for name in only or known:
        file = build_prototype(root, name, source_dir, output)
        made.append(file)
        if apkg:
            out = output / f"{name}.apkg"
            previews.append(make_prototype_apkg(file, out))
            made.append(out)
    if apkg:
        page = output / "preview.html"
        page.write_text(PREVIEW.format(decks="".join(previews)), encoding="utf-8")
        made.append(page)
    return made
