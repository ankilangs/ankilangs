import { t } from "../lib/i18n";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { messageOf, post } from "../lib/api";
import { Icon } from "../ui/Icon";
import { Key } from "../ui/Shortcuts";
import { useKeys } from "../ui/keys";
import { toast } from "../ui/toast";
import { playSound, stopSound } from "./player";

const MAX_MS = 10_000;

/** `upload`: the server has it already. Without a connection, the file waits in the queue. */
export interface Sound {
  blob: Blob;
  upload?: string;
}

interface Recording extends Sound {
  url: string;
  checking?: boolean;
  problem?: string;
}

/** Record, or upload a file. "Use it" gives the file to the caller. */
export function SoundPanel({
  note,
  onUse,
  children,
  onCancel,
}: {
  note?: ReactNode;
  onUse: (sound: Sound) => void;
  /** Other ways to finish */
  children?: ReactNode;
  onCancel: () => void;
}) {
  const [recording, setRecording] = useState<Recording | null>(null);
  const [live, setLive] = useState(false);
  const recorder = useRef<{ stop: () => void } | null>(null);
  const level = useRef<HTMLElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      recorder.current?.stop();
      stopSound();
    };
  }, []);

  /** The server cuts the silence and sets the loudness, so listen to its version. */
  const preview = async (blob: Blob) => {
    setLive(false);
    let next: Recording = { blob, url: URL.createObjectURL(blob) };
    setRecording({ ...next, checking: true });
    try {
      const { upload } = await post<{ upload: string }>("/api/audio", blob);
      const response = await fetch(`/media/uploads/${upload}.mp3`);
      if (response.ok) {
        const clean = await response.blob();
        next = { blob: clean, url: URL.createObjectURL(clean), upload };
      }
    } catch (error) {
      // Without a connection, the check comes later. A bad recording must not be used.
      const problem = messageOf(error);
      if ((error as { status?: number }).status === 422)
        next = { ...next, problem };
    }
    if (!mounted.current) return;
    setRecording(next);
    if (!next.problem) listen(next.url);
  };
  const listen = (url: string) => {
    playSound(url).catch((e) => toast(messageOf(e)));
  };

  const record = async () => {
    stopSound();
    // Without HTTPS, the browser has no `mediaDevices`.
    const devices = navigator.mediaDevices as MediaDevices | undefined;
    if (!devices || !("MediaRecorder" in window))
      return toast(t("This browser cannot record. Upload a file."));
    let stream: MediaStream;
    try {
      stream = await devices.getUserMedia({ audio: true });
    } catch {
      return toast(t("No access to the microphone. Allow it in the browser."));
    }
    const parts: Blob[] = [];
    const media = new MediaRecorder(stream);
    const context = new AudioContext();
    const analyser = context.createAnalyser();
    context.createMediaStreamSource(stream).connect(analyser);
    const data = new Uint8Array(analyser.fftSize);
    let running = true;
    const draw = () => {
      if (!running) return;
      analyser.getByteTimeDomainData(data);
      const loud = Math.max(...data.map((v) => Math.abs(v - 128)));
      if (level.current)
        level.current.style.width = `${Math.min(100, loud * 1.6)}%`;
      requestAnimationFrame(draw);
    };
    media.ondataavailable = (e) => parts.push(e.data);
    media.onstop = () => {
      running = false;
      for (const track of stream.getTracks()) track.stop();
      void context.close();
      recorder.current = null;
      if (mounted.current)
        void preview(new Blob(parts, { type: media.mimeType }));
    };
    const timer = setTimeout(() => recorder.current?.stop(), MAX_MS);
    recorder.current = {
      stop: () => {
        clearTimeout(timer);
        if (media.state === "recording") media.stop();
      },
    };
    media.start();
    setRecording(null);
    setLive(true);
    draw();
  };
  const stop = () => recorder.current?.stop();
  const use = () => {
    if (recording && !recording.problem && !recording.checking)
      onUse(recording);
  };

  useKeys(
    live
      ? { record: stop, play: stop, accept: stop }
      : recording
        ? {
            record: () => void record(),
            play: () => listen(recording.url),
            accept: use,
          }
        : { record: () => void record(), upload: () => file.current?.click() },
  );

  if (live)
    return (
      <div className="panel">
        <button type="button" className="btn rec live" onClick={stop}>
          {t("Recording. Say the word, then tap here")}
        </button>
        <div className="level">
          <i ref={level} />
        </div>
      </div>
    );
  if (recording)
    return (
      <div className="panel">
        {recording.problem ? (
          <p role="alert" className="problem">
            {recording.problem}
          </p>
        ) : (
          <>
            <p>{t("Listen to it. Is it right?")}</p>
            <button
              type="button"
              className="btn primary rec"
              onClick={use}
              disabled={recording.checking}
            >
              {recording.checking ? t("Checking …") : t("Use it")}
            </button>
          </>
        )}
        <div className="row">
          <button
            type="button"
            className="btn"
            onClick={() => listen(recording.url)}
          >
            {t("Play again")} <Key action="play" />
          </button>
          <button type="button" className="btn" onClick={() => void record()}>
            {t("Record again")} <Key action="record" />
          </button>
          <button
            type="button"
            className="btn quiet"
            onClick={() => setRecording(null)}
          >
            {t("Cancel")}
          </button>
        </div>
      </div>
    );
  return (
    <div className="panel">
      {note && <p role="status">{note}</p>}
      <button
        type="button"
        className="btn primary rec"
        onClick={() => void record()}
      >
        <span className="row middle">
          <Icon name="mic" /> {t("Record it")} <Key action="record" />
        </span>
      </button>
      <div className="row">
        <button
          type="button"
          className="btn"
          onClick={() => file.current?.click()}
        >
          {t("Upload a file")} <Key action="upload" />
        </button>
        {children}
        <button type="button" className="btn quiet" onClick={onCancel}>
          {t("Cancel")}
        </button>
      </div>
      <p className="muted">
        {t(
          "Only upload audio that you recorded, or that you have the right to share.",
        )}
      </p>
      <input
        ref={file}
        type="file"
        accept="audio/*"
        hidden
        aria-label={t("Audio file")}
        onChange={(e) => {
          const chosen = e.target.files?.[0];
          e.target.value = "";
          if (chosen) void preview(chosen);
        }}
      />
    </div>
  );
}
