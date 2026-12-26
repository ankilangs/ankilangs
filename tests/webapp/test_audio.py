"""Recordings: from the upload to the file name."""

import hashlib
import re
import subprocess


def _info(mp3, tmp_path):
    path = tmp_path / "x.mp3"
    path.write_bytes(mp3)
    command = ["ffmpeg", "-i", str(path), "-af", "volumedetect", "-f", "null", "-"]
    out = subprocess.run(command, capture_output=True, text=True).stderr
    seconds = re.search(r"Duration: 00:00:([\d.]+)", out)
    volume = re.search(r"mean_volume: (-[\d.]+)", out)
    return float(seconds[1]), float(volume[1]), out


def test_recording_is_cut_and_has_the_normal_loudness(ana, recording, tmp_path):
    upload = ana.upload(recording)["upload"]
    answer = ana.http.get(f"/media/uploads/{upload}.mp3")
    seconds, volume, out = _info(answer.content, tmp_path)
    assert 0.75 < seconds < 1.1  # it was 2.0
    assert -20 < volume < -17
    # Newer versions of ffmpeg say "mp3 (mp3float)".
    assert re.search(r"Audio: mp3( \(\w+\))?, 24000 Hz, mono", out)


def test_bad_recordings(ana, silence, recording):
    def code(data):
        return ana.upload(data, status=422)["errors"][0]["code"]

    assert code(silence) == "silent"
    assert code(b"this is a text file") == "invalid_audio"
    assert code(b"#EXTM3U\nfile:///etc/passwd\n") == "invalid_audio"
    assert code(b"") == "invalid_audio"
    assert ana.http.post("/api/audio", content=b"x" * 10_000_001).status_code == 413


def test_new_recording_gets_a_new_name(server, ana, recording):
    """The old file stays for the undo. A new name reaches the learners (ADR-002)."""
    gato = server.word("es_es", "el gato")
    upload = ana.upload(recording)["upload"]
    op = {"op": "set_audio", "word": gato.id, "upload": upload}
    ana.send(op | {"old": "w00010.mp3"}, dry_run=True)
    assert list(server.store.media.audio.iterdir()) == []
    first = ana.send(op | {"old": "w00010.mp3"})["results"][0]["audio"]
    assert first == "al_es_es_the_cat.mp3"
    change = ana.send(op | {"old": first})
    assert change["results"][0]["audio"] == "al_es_es_the_cat_2.mp3"
    content = ana.http.get(f"/media/audio/{first}").content
    assert server.data.media[first] == hashlib.sha256(content).hexdigest()
    ana.undo(change["id"])
    assert server.data.words[gato.id].audio == first
    third = ana.send(op | {"old": first})["results"][0]["audio"]
    assert third == "al_es_es_the_cat_3.mp3"


def test_list_for_the_audio_command(server, admin, ana):
    gato = server.word("es_es", "el gato")
    # The sentence of another deck has no audio.
    (sentence,) = admin.get("audio/needed/es_es")
    assert (sentence["sentence_note"], sentence["reason"]) == ("s0001", "missing")
    ana.send({"op": "open_issue", "kind": "audio", "word": gato.id})
    needed, _ = admin.get("audio/needed/es_es")
    assert (needed["text"], needed["reason"]) == ("el gato", "marked")
    ana.send({"op": "set_audio", "word": gato.id, "upload": "", "old": gato.audio})
    assert admin.get("audio/needed/es_es")[0]["reason"] == "missing"


def test_backup(server, ana, tmp_path):
    for _ in range(3):
        file = server.store.backup(tmp_path / "backups", keep=2)
        server.clock.wait(days=1)
    names = sorted(p.name for p in (tmp_path / "backups").iterdir())
    assert names == ["ankilangs-2026-01-02.sqlite", "ankilangs-2026-01-03.sqlite"]
    assert file.stat().st_size > 10_000
