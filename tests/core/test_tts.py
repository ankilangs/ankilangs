"""Speech from Google Cloud, with a fake client."""

import pytest

from al_tools.tts import synthesize, voices_of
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
