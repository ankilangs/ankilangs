"""PROTOTYPE, throwaway: serves the UI prototypes with the real words and audio.

Reads data.db read-only and never writes. Edits in the browser are lost on reload.

    just prototype          this computer only
    just prototype --lan    also for a phone in the same network (HTTPS with its own certificate)
"""

import argparse
import collections
import gzip
import json
import re
import shutil
import socket
import sqlite3
import ssl
import subprocess
import tempfile
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

HERE = Path(__file__).parent
ROOT = HERE.parent.parent
TYPES = {
    ".html": "text/html; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".mp3": "audio/mpeg",
    ".jpg": "image/jpeg",
    ".ttf": "font/ttf",
}
# Only these files are served, so a path in a request is never used to open a file.
PAGES = ("index.html", "listen.html", "table.html")
CODE = ("shared.css", "listen.css", "table.css", "shared.js", "listen.js", "table.js")
FILES = {f"/{name}": HERE / name for name in PAGES + CODE} | {"/": HERE / "index.html"}
MEDIA = {
    f"/media/{p.name}": p for p in (ROOT / "src/media").rglob("*") if p.suffix in TYPES
}

BITRATES = {
    1: [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320],
    2: [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160],
}


def mp3_seconds(path: Path) -> float:
    """Length from file size and bit rate. Exact here: all files have a constant bit rate."""
    b = path.read_bytes()
    o = 0
    if b[:3] == b"ID3":
        o = 10 + (
            (b[6] & 127) << 21 | (b[7] & 127) << 14 | (b[8] & 127) << 7 | b[9] & 127
        )
    while not (b[o] == 0xFF and b[o + 1] & 0xE0 == 0xE0):
        o += 1
    version = 1 if (b[o + 1] >> 3) & 3 == 3 else 2
    return round((len(b) - o) * 8 / BITRATES[version][b[o + 2] >> 4] / 1000, 2)


def load() -> dict:
    db = sqlite3.connect(f"file:{ROOT / 'data.db'}?mode=ro", uri=True)
    names = dict(
        db.execute(
            "SELECT target_locale, name FROM i18n_language_names WHERE source_locale='en_us'"
        )
    )
    pictures = {
        k: m[1]
        for k, p in db.execute("SELECT key, picture FROM pictures")
        if (m := re.search(r'src="([^"]+)"', p or ""))
    }
    keys = [
        (k, c or "")
        for k, c in db.execute(
            "SELECT key, clarification FROM vocabulary ORDER BY key COLLATE NOCASE"
        )
    ]
    index = {k: i for i, (k, _) in enumerate(keys)}
    concepts = [{"label": k, "clar": c, "pic": pictures.get(k)} for k, c in keys]

    # Same language, text and IPA = one word with several concepts (ADR-007).
    words = collections.defaultdict(dict)
    for key, loc, text, ipa, audio in db.execute(
        "SELECT key, locale, text, ipa, audio FROM base_language ORDER BY key COLLATE NOCASE"
    ):
        m = re.search(r"\[sound:(.+?)\]", audio or "")
        w = words[loc].setdefault(
            (text, ipa),
            {"text": text, "ipa": ipa or "", "audio": m and m[1], "concepts": []},
        )
        w["concepts"].append(index[key])

    decks = set()
    explanations = collections.defaultdict(collections.Counter)
    for key, s, t, pron, read in db.execute(
        "SELECT key, source_locale, target_locale, pronunciation_hint, reading_hint FROM translation_pair"
    ):
        decks.add((s, t))
        for h in (pron, read):
            if h:
                explanations[index[key], s][h] += 1

    return {
        "locales": [
            {"id": loc, "name": names[loc], "rtl": loc in ("ar_xa", "fa_ir")}
            for loc in sorted(words, key=lambda x: names[x])
        ],
        "concepts": concepts,
        "words": {loc: list(ws.values()) for loc, ws in words.items()},
        "decks": sorted(decks),
        "explanations": [
            [c, s, counter.most_common(1)[0][0]]
            for (c, s), counter in sorted(explanations.items())
        ],
    }


def review(data: dict, locale: str, known: str) -> dict:
    """Everything for the review of one language: only the two languages that it needs."""
    known_text = {c: w["text"] for w in data["words"][known] for c in w["concepts"]}
    items = []
    for w in data["words"][locale]:
        cs = [data["concepts"][c] for c in w["concepts"]]
        items.append(
            {
                "text": w["text"],
                "ipa": w["ipa"],
                "audio": w["audio"],
                "seconds": mp3_seconds(MEDIA[f"/media/{w['audio']}"])
                if w["audio"]
                else 0,
                "known": list(dict.fromkeys(known_text[c] for c in w["concepts"])),
                "clar": [c["clar"] for c in cs if c["clar"]],
                "pic": next((c["pic"] for c in cs if c["pic"]), None),
            }
        )
    return {"locale": locale, "known": known, "items": items}


class Handler(BaseHTTPRequestHandler):
    data: dict = {}
    protocol_version = "HTTP/1.1"

    def do_GET(self):  # noqa: N802
        path = self.path.split("?")[0]
        if file := FILES.get(path) or MEDIA.get(path):
            return self.reply(file.read_bytes(), TYPES[file.suffix], path in MEDIA)
        if path == "/api/table":
            return self.json(self.data)
        if path == "/api/locales":
            return self.json(self.data["locales"])
        if m := re.fullmatch(r"/api/review/(\w+)/(\w+)", path):
            if m[1] in self.data["words"] and m[2] in self.data["words"]:
                return self.json(review(self.data, m[1], m[2]))
        self.send_error(404)

    def json(self, value):
        self.reply(json.dumps(value, ensure_ascii=False).encode(), "application/json")

    def reply(self, body: bytes, kind: str, cache: bool = False):
        self.send_response(200)
        if (
            len(body) > 1000
            and kind != "audio/mpeg"
            and "gzip" in self.headers.get("Accept-Encoding", "")
        ):
            body = gzip.compress(body, 6)
            self.send_header("Content-Encoding", "gzip")
        self.send_header("Content-Type", kind)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "max-age=3600" if cache else "no-store")
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, format, *args):
        pass


class Server(ThreadingHTTPServer):
    daemon_threads = True

    def handle_error(self, request, client_address):
        """A browser that closes a connection early is normal. Print nothing."""


def lan_address() -> str:
    """The address of this computer in the local network. Connecting UDP sends nothing."""
    with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
        s.connect(("192.0.2.1", 9))
        return s.getsockname()[0]


def certificate(ip: str) -> ssl.SSLContext:
    """A phone allows the microphone and the wake lock only with HTTPS."""
    with tempfile.TemporaryDirectory() as d:
        cert, key = f"{d}/cert.pem", f"{d}/key.pem"
        subprocess.run(
            ["openssl", "req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "30"]
            + ["-keyout", key, "-out", cert, "-subj", "/CN=AnkiLangs prototype"]
            + ["-addext", f"subjectAltName=IP:{ip}"],
            check=True,
            capture_output=True,
        )
        context = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
        context.load_cert_chain(cert, key)
        return context


def main():
    parser = argparse.ArgumentParser(
        description="UI prototypes for the AnkiLangs web app"
    )
    parser.add_argument(
        "--lan", action="store_true", help="also serve other devices in this network"
    )
    parser.add_argument("--port", type=int, default=8700)
    args = parser.parse_args()

    Handler.data = load()
    local = Server(("127.0.0.1", args.port), Handler)
    print(f"This computer:  http://localhost:{args.port}", flush=True)
    if args.lan:
        ip = lan_address()
        lan = Server(("0.0.0.0", args.port + 1), Handler)
        lan.socket = certificate(ip).wrap_socket(
            lan.socket, server_side=True, do_handshake_on_connect=False
        )
        threading.Thread(target=lan.serve_forever, daemon=True).start()
        url = f"https://{ip}:{args.port + 1}"
        print(f"Phone:          {url}")
        print(
            "The phone warns about the certificate. This is normal here: select 'Advanced', 'Continue'."
        )
        if shutil.which("qrencode"):
            subprocess.run(["qrencode", "-t", "ANSIUTF8", url], check=False)
        print("All devices in this network can open it until you stop it.", flush=True)
    print("Stop: Ctrl+C", flush=True)
    try:
        local.serve_forever()
    except KeyboardInterrupt:
        print()


if __name__ == "__main__":
    main()
