"""Voices and speech from Google Cloud Text-to-Speech."""

from google.cloud import texttospeech as tts

# See: https://docs.cloud.google.com/text-to-speech/docs/list-voices-and-types
_VOICE_MAP = {
    "ar_xa": [
        "ar-XA-Standard-C",
        "ar-XA-Standard-D",
    ],
    "en_gb": [
        "en-GB-Studio-B",
        "en-GB-Studio-C",
    ],
    "en_us": [
        "en-US-Studio-O",
        "en-US-Studio-Q",
    ],
    "es_es": [
        "es-ES-Studio-C",
        "es-ES-Studio-F",
    ],
    "fa_ir": [
        "Aoede",
        "Achernar",
        "Achird",
    ],
    "fr_fr": [
        "fr-FR-Studio-A",
        "fr-FR-Studio-D",
    ],
    "hi_in": [  # Hindi
        "hi-IN-Standard-A",
        "hi-IN-Standard-B",
    ],
    # No Italian studio voices exist as of Jan 2025
    "it_it": [
        "it-IT-Journey-D",
        "it-IT-Journey-F",
        "it-IT-Journey-O",
    ],
    "kn_in": [  # Kannada
        "kn-IN-Standard-A",
        "kn-IN-Standard-B",
    ],
    "nl_nl": [  # Dutch
        "nl-NL-Standard-F",
        "nl-NL-Standard-G",
    ],
    "ta_in": [  # Tamil
        "ta-IN-Standard-A",
        "ta-IN-Standard-B",
    ],
    "nb_no": [  # Norwegian
        "nb-NO-Standard-F",
        "nb-NO-Standard-G",
    ],
    "mr_in": [  # Marathi
        "mr-IN-Standard-A",
        "mr-IN-Standard-B",
    ],
    "de_de": [
        "de-DE-Studio-B",
        "de-DE-Studio-C",
    ],
    # No Portuguese studio voices exist as of Jan 2025
    "pt_pt": [
        "pt-PT-Standard-D",
        "pt-PT-Standard-F",
    ],
    "sq_al": [
        "Aoede",
        "Achernar",
        "Achird",
    ],
    "sv_se": [  # Swedish
        "sv-SE-Standard-A",
        "sv-SE-Standard-B",
    ],
    "ru_ru": [  # Russian
        "ru-RU-Standard-A",
        "ru-RU-Standard-B",
    ],
}


def voices_of(locale: str) -> list[str]:
    if locale not in _VOICE_MAP:
        raise ValueError(f"There are no voices for {locale}")
    return _VOICE_MAP[locale]


def synthesize(client, locale: str, text: str, is_ssml: bool, voice: str) -> bytes:
    """One MP3 file from Google Cloud."""
    language, region = locale.split("_")
    # Only the Gemini model has voices for these languages.
    model = {"model_name": "gemini-2.5-pro-tts"} if locale in ("sq_al", "fa_ir") else {}
    return client.synthesize_speech(
        input=tts.SynthesisInput(**({"ssml": text} if is_ssml else {"text": text})),
        voice=tts.VoiceSelectionParams(
            language_code=f"{language}-{region.upper()}", name=voice, **model
        ),
        audio_config=tts.AudioConfig(audio_encoding=tts.AudioEncoding.MP3),
    ).audio_content
