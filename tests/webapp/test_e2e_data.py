"""The fixed data of the browser tests."""

import hashlib
import json
from pathlib import Path

from al_tools import data_files

FOLDER = Path("webapp/e2e_data")


def test_data_has_the_current_format():
    """If this fails after a change of the format: `make e2e-data`."""
    root = FOLDER / "data"
    saved = {
        p.relative_to(root).as_posix(): json.loads(p.read_text("utf-8"))
        for p in root.rglob("*.json")
    }
    assert data_files.to_files(data_files.read(root)) == saved


def test_all_recordings_are_there():
    files = {p.name: p for p in (FOLDER / "media/audio").rglob("*.mp3")}
    media = data_files.read(FOLDER / "data").media
    assert files.keys() == media.keys()
    for name, sha256 in media.items():
        assert hashlib.sha256(files[name].read_bytes()).hexdigest() == sha256
