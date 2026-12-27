"""Writes decks in the format of the CrowdAnki add-on.

A caller gives the notes and the media files. This module knows only the file format, not where
the data comes from.
"""

import json
import secrets
import shutil
import string
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Iterable

import yaml

LABEL = "%LABEL%"
NUMBER = "%NUMBER%"  # for card templates that differ only in the number of a field
ROTATE, ROTATE_FILE = "%ROTATE%", "rotate.js"
LATEX_PRE = (
    "\\documentclass[12pt]{article}\n\\special{papersize=3in,5in}\n"
    "\\usepackage[utf8]{inputenc}\n\\usepackage{amssymb,amsmath}\n"
    "\\pagestyle{empty}\n\\setlength{\\parindent}{0in}\n\\begin{document}\n"
)
GUID_CHARS = string.ascii_letters + string.digits + "!#$%&()*+,-./:;<=>?@[]^_`{|}~"


@dataclass(frozen=True)
class CrowdAnkiNote:
    guid: str
    fields: list[str]
    note_model_uuid: str
    tags: list[str] = field(default_factory=list)


def new_guid() -> str:
    """A random 64-bit number in the characters that Anki uses for its GUIDs."""
    number, out = secrets.randbits(64), ""
    while number or not out:
        number, digit = divmod(number, len(GUID_CHARS))
        out = GUID_CHARS[digit] + out
    return out


def load_note_model(
    folder: Path,
    uuid: str,
    name: str,
    labels: dict[str, str] | None = None,
    only: Iterable[str] | None = None,
    css: str | None = None,
    rotate: Path | None = None,
    link: str = "",
) -> dict[str, Any]:
    """Make a note type from the shared templates.

    Args:
        labels: text for the placeholder, per card template ("Reading": "Spanish | Reading")
        only: names of the card templates to use. All by default.
        css: style, if the folder has no style.css
        rotate: the script for %ROTATE%, if it is not next to the folder
        link: HTML at the end of each answer
    """
    script = folder.parent / ROTATE_FILE if rotate is None else rotate
    config = yaml.safe_load((folder / "note_model.yaml").read_text(encoding="utf-8"))
    names = [t["name"] for t in config["templates"]]
    wanted = [n for n in names if only is None or n in set(only)]
    templates = []
    for template in config["templates"]:
        if template["name"] not in wanted:
            continue
        html = (folder / template["file"]).read_text(encoding="utf-8")
        if labels:
            html = html.replace(LABEL, labels[template["name"]])
        html = html.replace(NUMBER, str(template.get("number", "")))
        if ROTATE in html:
            code = script.read_text(encoding="utf-8")
            html = html.replace(ROTATE, f"<script>\n{code}</script>")
        question, answer = html.split("\n\n--\n\n")
        templates.append(
            {
                "afmt": answer.rstrip("\n") + link,
                "bafmt": "",
                "bfont": "",
                "bqfmt": "",
                "bsize": 0,
                "did": None,
                "name": template["name"],
                "ord": len(templates),
                "qfmt": question,
                "scratchPad": 0,
            }
        )
    return {
        "__type__": "NoteModel",
        "crowdanki_uuid": uuid,
        "css": css or (folder / "style.css").read_text(encoding="utf-8"),
        "flds": [
            {
                "font": f.get("font", "Liberation Sans"),
                "media": [],
                "name": f["name"],
                "ord": i,
                "rtl": False,
                "size": f.get("font_size", 20),
                "sticky": False,
            }
            for i, f in enumerate(config["fields"])
        ],
        "latexPost": "\\end{document}",
        "latexPre": LATEX_PRE,
        "latexsvg": False,
        "name": name,
        "req": [
            [wanted.index(names[ord_]), kind, fields]
            for ord_, kind, fields in config["req"]
            if names[ord_] in wanted
        ],
        "sortf": 0,
        "tags": [],
        "tmpls": templates,
        "type": 0,
        "vers": [],
    }


def deck_json(
    uuid: str,
    name: str,
    description: str,
    settings: dict[str, Any],
    note_models: list[dict[str, Any]],
    notes: list[CrowdAnkiNote],
    media_files: Iterable[str],
) -> dict[str, Any]:
    # Settings are the options of the deck. The order gives small diffs in Git.
    ahead = {**settings, "crowdanki_uuid": uuid, "desc": description}
    return {
        "__type__": "Deck",
        "children": [],
        **dict(sorted(ahead.items())),
        "media_files": sorted(media_files),
        "name": name,
        "note_models": note_models,
        "notes": [
            {
                "__type__": "Note",
                "data": "",
                "fields": n.fields,
                "flags": 0,
                "guid": n.guid,
                "note_model_uuid": n.note_model_uuid,
                "tags": n.tags,
            }
            for n in notes
        ],
    }


def write_deck(folder: Path, deck: dict[str, Any], media: dict[str, Path]) -> None:
    """Write deck.json and make the media folder equal to `media` (name → source file)."""
    media_dir = folder / "media"
    media_dir.mkdir(parents=True, exist_ok=True)
    for old in media_dir.iterdir():
        if old.name not in media:
            old.unlink()
    for name, source in media.items():
        target = media_dir / name
        content = source.read_bytes()
        if not target.is_file() or target.read_bytes() != content:
            shutil.copyfile(source, target)
    text = json.dumps(deck, indent=4, ensure_ascii=False)
    (folder / "deck.json").write_text(text, encoding="utf-8")
