"""Audio files: from any recording to an MP3 like the others, and where they are."""

import hashlib
import re
import sqlite3
import subprocess
import threading
import time
from pathlib import Path

from al_tools.filenames import create_mp3_filename

MAX_UPLOAD_BYTES = 10_000_000
MAX_INPUT_SECONDS = 30
MAX_SECONDS = 10  # after the silence is gone
MIN_SECONDS = 0.15
FFMPEG_SECONDS = 20
UPLOAD_DAYS = 14

# The files from Google have this loudness.
MEAN_VOLUME_DB = -18.5
PEAK = 0.9
# Quieter than this is noise, not a voice.
SILENCE_DB = -45.0
MIN_PEAK_DB = -38.0
MAX_GAIN_DB = 30.0

_CUT = (
    "silenceremove=start_periods=1:start_silence=0.05:start_threshold={db}dB"
    ":detection=peak"
)
CUT_SILENCE = f"highpass=f=60,{_CUT},areverse,{_CUT},areverse"


class AudioError(Exception):
    def __init__(self, code: str, message: str) -> None:
        super().__init__(message)
        self.code, self.message = code, message


def _ffmpeg(data: bytes, *args: str) -> subprocess.CompletedProcess[bytes]:
    # The input is not trusted: only a pipe, so a playlist cannot open other files.
    command = ["ffmpeg", "-hide_banner", "-nostdin", "-protocol_whitelist", "pipe"]
    command += ["-threads", "1", "-t", str(MAX_INPUT_SECONDS), "-i", "pipe:0"]
    try:
        return subprocess.run(
            [*command, "-map", "0:a:0", "-map_metadata", "-1", *args],
            input=data,
            capture_output=True,
            timeout=FFMPEG_SECONDS,
        )
    except subprocess.TimeoutExpired as e:
        raise AudioError("invalid_audio", "This file takes too long to read.") from e


def _number(pattern: str, text: str) -> float | None:
    found = re.findall(pattern, text)
    return float(found[-1]) if found else None


def normalize(data: bytes) -> bytes:
    """Cut the silence at both ends, set the loudness, and make a mono MP3."""
    if not data:
        raise AudioError("invalid_audio", "The recording is empty.")
    raw = _ffmpeg(data, "-ac", "1", "-ar", "24000", "-f", "wav", "pipe:1")
    if raw.returncode or len(raw.stdout) < 100:
        raise AudioError("invalid_audio", "This is not an audio file that we can read.")
    peak = _volume(raw.stdout, "max_volume")
    if peak is None or peak < MIN_PEAK_DB:
        raise AudioError("silent", "There is only silence. Is the microphone on?")
    # Compared with the voice, so that a quiet recording with noise is cut too.
    cut = CUT_SILENCE.format(db=max(SILENCE_DB, peak - 35))
    voice = _ffmpeg(raw.stdout, "-af", cut, "-f", "wav", "pipe:1").stdout
    seconds = max(0, len(voice) - 78) / 2 / 24000
    if seconds < MIN_SECONDS:
        raise AudioError("silent", "The recording is too short. Speak after the tap.")
    if seconds > MAX_SECONDS:
        raise AudioError("too_long", f"Longer than {MAX_SECONDS} seconds.")
    mean = _volume(voice, "mean_volume")
    assert mean is not None
    gain = min(MEAN_VOLUME_DB - mean, MAX_GAIN_DB)
    result = _ffmpeg(
        voice,
        "-af",
        f"volume={gain:.1f}dB,alimiter=limit={PEAK}:level=disabled",
        *("-codec:a", "libmp3lame", "-b:a", "64k", "-ar", "24000", "-ac", "1"),
        *("-fflags", "+bitexact", "-flags:a", "+bitexact", "-f", "mp3", "pipe:1"),
    )
    if result.returncode or not result.stdout:
        raise AudioError("invalid_audio", "The recording could not be converted.")
    return result.stdout


def _volume(wav: bytes, name: str) -> float | None:
    out = _ffmpeg(wav, "-af", "volumedetect", "-f", "null", "-").stderr
    return _number(rf"{name}: (-?[\d.]+) dB", out.decode(errors="replace"))


class MediaStore:
    """`audio/` has the files of the words. They are never changed or deleted.

    `uploads/` has recordings that no set of changes uses yet, by SHA-256.
    """

    def __init__(self, folder: Path) -> None:
        self.audio = folder / "audio"
        self.uploads = folder / "uploads"
        self.images = folder / "images"
        for path in (self.audio, self.uploads, self.images):
            path.mkdir(parents=True, exist_ok=True)
        # ffmpeg needs a whole core. More at once would make the app slow for everybody.
        self._slots = threading.BoundedSemaphore(2)

    def upload(self, data: bytes) -> str:
        with self._slots:
            mp3 = normalize(data)
        return self.stage(mp3)

    def stage(self, mp3: bytes) -> str:
        self._clean_uploads()
        name = hashlib.sha256(mp3).hexdigest()
        _write(self.uploads / f"{name}.mp3", mp3)
        return name

    def _clean_uploads(self) -> None:
        limit = time.time() - UPLOAD_DAYS * 86400
        for path in self.uploads.glob("*.mp3"):
            if path.stat().st_mtime < limit:
                path.unlink(missing_ok=True)

    def upload_path(self, sha256: str) -> Path:
        return self.uploads / f"{sha256}.mp3"

    def has_upload(self, sha256: str) -> bool:
        return self.upload_path(sha256).is_file()

    def new_name(self, conn: sqlite3.Connection, locale: str, label: str) -> str:
        """A name that was never used (ADR-002)."""
        # A label like "½" has no letter for the name.
        safe = label if re.search(r"[A-Za-z0-9]", label) else "word"
        name, n = create_mp3_filename(safe, prefix=f"al_{locale}_"), 1
        base = name.removesuffix(".mp3")
        while (self.audio / name).exists() or conn.execute(
            "SELECT 1 FROM media WHERE name = ?", (name,)
        ).fetchone():
            n += 1
            name = f"{base}_{n}.mp3"
        return name

    def keep(self, sha256: str, name: str) -> None:
        _write(self.audio / name, self.upload_path(sha256).read_bytes())


def _write(path: Path, data: bytes) -> None:
    part = path.with_suffix(".part")
    part.write_bytes(data)
    part.replace(path)
