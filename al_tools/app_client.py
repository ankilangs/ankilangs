"""`al-tools` and the web app: get the data for Git, make missing audio, show the open problems."""

import hashlib
import json
import os
import random
import re
import secrets
import time
import urllib.error
import urllib.parse
import urllib.request
from collections.abc import Callable, Sequence
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

from al_tools import data_files, sentences
from al_tools.filenames import locale_folder

DEFAULT_URL = "https://app.ankilangs.org"
TIMEOUT_S = 60

# method, path, body, content type → status, body
Send = Callable[[str, str, bytes | None, str], tuple[int, bytes]]


class AppError(Exception):
    """The app said no, or there is no answer. The message is for the person."""


def http(url: str, api_key: str = "") -> Send:
    parts = urllib.parse.urlsplit(url)
    is_local = parts.hostname in ("localhost", "127.0.0.1", "::1")
    if api_key and parts.scheme != "https" and not is_local:
        raise AppError(
            "AL_APP_URL must start with https://, or others can read the key"
        )

    def send(
        method: str, path: str, body: bytes | None, content_type: str
    ) -> tuple[int, bytes]:
        headers = {"User-Agent": "al-tools"}
        if body is not None:
            headers["Content-Type"] = content_type
        request = urllib.request.Request(url + path, body, headers, method=method)
        if api_key:
            # Not to another server after a redirect.
            request.add_unredirected_header("Authorization", f"Bearer {api_key}")
        try:
            with urllib.request.urlopen(request, timeout=TIMEOUT_S) as answer:
                return answer.status, answer.read()
        except urllib.error.HTTPError as e:
            return e.code, e.read()
        except OSError as e:
            raise AppError(f"No answer from {url}: {e}") from e

    return send


class AppClient:
    def __init__(self, send: Send) -> None:
        self._send = send

    @staticmethod
    def from_env() -> "AppClient":
        url = os.environ.get("AL_APP_URL", DEFAULT_URL).rstrip("/")
        return AppClient(http(url, os.environ.get("AL_API_KEY", "")))

    def _answer(
        self,
        method: str,
        path: str,
        body: bytes | None = None,
        kind: str = "application/json",
    ) -> bytes:
        status, answer = self._send(method, path, body, kind)
        if status == 401:
            raise AppError(
                "Set AL_API_KEY. You get a key on your profile in the app. Is it too old? A key can have an end."
            )
        if status >= 400:
            try:
                text = "; ".join(e["message"] for e in json.loads(answer)["errors"])
            except (ValueError, KeyError, TypeError):
                text = "no details"
            raise AppError(f"{method} {path}: {status}, {text}")
        return answer

    def get(self, path: str) -> Any:
        return json.loads(self._answer("GET", path))

    def file(self, path: str) -> bytes:
        return self._answer("GET", path)

    def upload(self, audio: bytes) -> str:
        answer = self._answer("POST", "/api/audio", audio, "audio/mpeg")
        return json.loads(answer)["upload"]

    def change(self, title: str, *ops: dict[str, Any]) -> Any:
        body = {"id": secrets.token_hex(12), "title": title, "ops": ops}
        return json.loads(
            self._answer("POST", "/api/changes", json.dumps(body).encode())
        )


# ---------------------------------------------------------------- Pull


@dataclass
class Pulled:
    data: list[str] = field(default_factory=list)  # paths that changed
    audio: list[str] = field(default_factory=list)
    removed: list[str] = field(default_factory=list)

    @property
    def anything(self) -> bool:
        return bool(self.data or self.audio or self.removed)


def _audio_files(files: data_files.Files) -> dict[str, str]:
    """Path below src/media/audio: SHA-256"""
    out = {}
    for path, content in files.items():
        folder, _, name = path.removesuffix(".json").partition("/")
        if folder == "words":
            locale, words = name, content
        elif folder == "sentences":
            locale = content["target_locale"]
            words = {
                (id_, slot): recording
                for id_, note in content["notes"].items()
                for slot, recording in {"": note, **note.get("more_audio", {})}.items()
            }
        else:
            continue
        if not re.fullmatch(r"[a-z]{2,3}_[a-z]{2,4}", locale):  # it is a folder
            raise AppError(f"This is not a language: {locale!r}")
        for word in words.values():
            if name := word.get("audio"):
                if not re.fullmatch(r"[\w-][\w. -]*", name):
                    raise AppError(f"This is not a file name: {name!r}")
                out[f"{locale_folder(locale)}/{name}"] = word.get("sha256", "")
    return out


def _saved_files(data_dir: Path) -> data_files.Files:
    return {
        path.relative_to(data_dir).as_posix(): json.loads(path.read_text("utf-8"))
        for folder in ("words", "sentences")
        for path in data_dir.glob(f"{folder}/*.json")
    }


def _hash(content: bytes) -> str:
    return hashlib.sha256(content).hexdigest()


def pull(app: AppClient, source_dir: Path) -> Pulled:
    """Makes `src/data` and `src/media/audio` equal to the app.

    Audio comes first and the data last: after an error in the middle, the old data still fits.
    """
    data_dir, audio_dir = source_dir / "data", source_dir / "media/audio"
    texts = app.get("/api/export")["files"]
    if bad := [p for p in texts if not re.fullmatch(r"(\w+/)?\w+\.json", p)]:
        raise AppError(f"This is not a data file: {bad[0]!r}")
    files = {path: json.loads(text) for path, text in texts.items()}
    if not files.get(data_files.CONCEPTS_FILE, {}).get("concepts"):
        raise AppError("The app has no concepts. Nothing was changed.")
    old_decks = {
        f"{folder}/{p.name}"
        for folder in ("decks", "sentences")
        for p in data_dir.glob(f"{folder}/*.json")
    }
    if missing := sorted(old_decks - files.keys()):
        raise AppError(
            f"The app does not have {', '.join(missing)}. Nothing was changed. To add them with "
            "the same GUIDs, on the server: python -m webapp.server add-decks. "
            "To remove a deck, delete its files in Git first."
        )
    result = Pulled()
    wanted, before = _audio_files(files), _audio_files(_saved_files(data_dir))
    for path, sha256 in sorted(wanted.items()):
        target = audio_dir / path
        if target.is_file() and _hash(target.read_bytes()) == sha256:
            continue
        content = app.file(f"/media/audio/{urllib.parse.quote(target.name)}")
        if _hash(content) != sha256:
            raise AppError(f"{path}: the file is not complete, try again")
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(content)
        result.audio.append(path)
    result.data = data_files.write(data_dir, files)
    # Only files that the data had before: the folders also have audio of other decks.
    for path in sorted(before.keys() - wanted.keys()):
        (audio_dir / path).unlink(missing_ok=True)
        result.removed.append(path)
    return result


# ---------------------------------------------------------------- Audio

# text or SSML, is it SSML, voice → MP3
Speak = Callable[[str, bool, str], bytes]
SOURCE = "Google Cloud TTS\nVoice: "


def marked_locales(app: AppClient) -> list[str]:
    """The languages with audio that a reviewer marked as wrong. Only those of the API key."""
    session = app.get("/api/session")
    locales = [x["locale"] for x in session["languages"]]
    account = session["account"]
    if account and account["role"] != "admin":
        locales = [x for x in locales if x in account["locales"]]
    return [
        locale
        for locale in locales
        if any(w["reason"] == "marked" for w in app.get(f"/api/audio/needed/{locale}"))
    ]


def _all_audio(app: AppClient, locale: str) -> list[dict[str, Any]]:
    """Each word and sentence of the language, in the form of `/api/audio/needed`."""
    files = app.get("/api/export")["files"]
    data = data_files.from_files({p: json.loads(text) for p, text in files.items()})
    out = [
        {
            "word": w.id,
            "text": w.text,
            "tts_text": w.tts_text,
            "tts_is_ssml": w.tts_is_ssml,
            "audio": w.audio,
            "audio_source": w.audio_source,
            "reason": "forced",
        }
        for w in data.words.values()
        if w.locale == locale
    ]
    for deck in data.sentence_decks.values():
        if deck.target_locale != locale or deck.kind == "sound":
            continue
        for note in deck.notes.values():
            for slot, text in sentences.recordings(deck.kind, note.fields).items():
                recording = note.recording(slot)
                out.append(
                    {
                        "sentence_note": note.id,
                        "slot": slot,
                        "text": text,
                        "tts_text": "",
                        "tts_is_ssml": False,
                        "audio": recording.audio,
                        "audio_source": recording.audio_source,
                        "reason": "forced",
                    }
                )
    return out


def make_audio(
    app: AppClient,
    locale: str,
    voices: list[str],
    speak: Speak,
    limit: int | None = None,
    delay: float = 1.0,
    seed: int | str = 42,
    words: Sequence[str] = (),
    source: str = SOURCE,
    force: bool = False,
    marked: bool = False,
) -> int:
    """Makes the audio that the app needs in this language. Returns the number of files.

    `words`: only these texts. `force`: also if the app does not need new audio for them.
    `marked`: only what a reviewer marked as wrong.
    """
    if force and not words:
        raise AppError("Say which words to force.")
    rng = random.Random(None if seed == "random" else seed)
    if force:
        needed = _all_audio(app, locale)
    else:
        needed = app.get(f"/api/audio/needed/{locale}")
    if marked:
        needed = [w for w in needed if w["reason"] == "marked"]
    if others := sorted(set(words) - {w["text"] for w in needed}):
        if force:
            raise AppError(f"Not in the app: {', '.join(others)}")
        raise AppError(
            f"No new audio needed for: {', '.join(others)}. Mark the audio as wrong in the app first, or use --force."
        )
    needed = [w for w in needed if not words or w["text"] in words][:limit]
    for number, word in enumerate(needed, 1):
        # Somebody did not like it, so the same voice would not help.
        disliked = word["reason"] in ("marked", "forced")
        used = word["audio_source"] if disliked else ""
        others = [v for v in voices if not used.endswith(f": {v}")]
        voice = rng.choice(others or voices)
        text = word["tts_text"] or word["text"]
        print(f"{number} of {len(needed)}: {word['text']} ({word['reason']})")
        upload = app.upload(speak(text, bool(word["tts_is_ssml"]), voice))
        note = word.get("sentence_note")  # or a word
        about = {"note": note, "slot": word["slot"]} if note else {"word": word["word"]}
        op = {
            "op": "set_sentence_audio" if note else "set_audio",
            **about,
            "upload": upload,
            "old": word["audio"],
            "source": source + voice,
        }
        app.change(f"New audio: {word['text']}", op)
        if number < len(needed):
            time.sleep(delay)
    return len(needed)


# ---------------------------------------------------------------- New deck


def create_deck(
    app: AppClient, deck_id: str, source_locale: str, target_locale: str, list_id: str
) -> None:
    """The app then gives each note a GUID, and shows what is missing."""
    op = {
        "op": "create_deck",
        "id": deck_id,
        "list": list_id,
        "source_locale": source_locale,
        "target_locale": target_locale,
    }
    app.change(f"New deck: {deck_id}", op)


# ---------------------------------------------------------------- Release


def format_problems(problems: list[dict[str, Any]]) -> str:
    """Each serious problem, and only the number of the others."""
    serious = [p for p in problems if p["level"] == "serious"]
    lines = [f"Serious problems: {len(serious)}"]
    lines += [f"  • {p['text']}" for p in serious]
    kinds: dict[str, int] = {}
    for p in problems:
        if p["level"] != "serious":
            kinds[p["kind"]] = kinds.get(p["kind"], 0) + 1
    if kinds:
        lines.append("To know:")
        lines += [f"  • {k.replace('_', ' ')}: {n}" for k, n in sorted(kinds.items())]
    return "\n".join(lines)
