"""Speech from Google Cloud, with a fake client."""

import base64
import json
import threading
from http.server import BaseHTTPRequestHandler, HTTPServer

import pytest
from google import genai
from google.oauth2.credentials import Credentials

from al_tools.tts import synthesize, synthesize_with_gemini, voices_of
from tests.fakes import FakeTextToSpeechClient


def _call(locale: str, text: str, is_ssml: bool = False) -> dict:
    client = FakeTextToSpeechClient(b"mp3")
    assert synthesize(client, locale, text, is_ssml, "A") == b"mp3"
    (call,) = client.calls
    return call


def test_text_and_ssml():
    assert _call("es_es", "el gato")["input"].text == "el gato"
    ssml = "<speak>el gato</speak>"
    assert _call("es_es", ssml, True)["input"].ssml == ssml


def test_language_and_model():
    spanish, albanian = _call("es_es", "x")["voice"], _call("sq_al", "x")["voice"]
    assert (spanish.language_code, spanish.name) == ("es-ES", "A")
    assert not spanish.model_name and albanian.model_name


def test_language_without_voices():
    with pytest.raises(ValueError, match="no voices for la_la"):
        voices_of("la_la")


@pytest.fixture
def gemini():
    """The real SDK with a fake server. Gives the client, what it sent, and the parts of the answer."""
    sent, parts = [], []

    class Handler(BaseHTTPRequestHandler):
        def do_POST(self):
            sent.append(
                json.loads(self.rfile.read(int(self.headers["Content-Length"])))
            )
            body = json.dumps({"candidates": [{"content": {"parts": parts}}]}).encode()
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)

        def log_message(self, *_):
            pass

    server = HTTPServer(("127.0.0.1", 0), Handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    client = genai.Client(
        enterprise=True,
        project="test",
        location="global",
        credentials=Credentials("token"),
        http_options={"base_url": f"http://127.0.0.1:{server.server_port}"},
    )
    yield client, sent, parts
    server.shutdown()
    server.server_close()


def test_gemini_makes_mp3_in_the_right_language(gemini):
    client, sent, parts = gemini
    data = base64.b64encode(b"mp3").decode()
    parts.append({"inlineData": {"mimeType": "audio/mp3", "data": data}})
    assert synthesize_with_gemini(client, "de_de", "April", False, "Aoede") == b"mp3"
    (body,) = sent
    style = "native speaker of German as spoken in Germany"
    assert body["contents"][0]["parts"] == [
        {"text": "April", "speechMetadata": {"style": style}}
    ]
    config = body["generationConfig"]
    assert config["responseFormat"] == [{"audio": {"mimeType": "AUDIO_MP3"}}]
    assert config["speechConfig"] == {"voiceConfig": {"voice": "Aoede"}}


def test_gemini_without_audio_or_with_ssml(gemini):
    client, sent, _ = gemini
    with pytest.raises(ValueError, match="no audio for: April"):
        synthesize_with_gemini(client, "de_de", "April", False, "Aoede")
    with pytest.raises(ValueError, match="no language for la_la"):
        synthesize_with_gemini(client, "la_la", "x", False, "Aoede")
    with pytest.raises(ValueError, match="SSML"):
        synthesize_with_gemini(client, "de_de", "<speak>x</speak>", True, "Aoede")
    assert len(sent) == 1
