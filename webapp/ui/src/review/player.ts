import type { ReviewWord } from "../lib/types";
import type { Player } from "./session";

/**
 * One audio element for everything: iOS allows sound only for an element that a tap has started.
 * The files are loaded before, so that a word starts at once and a bad connection is no problem.
 */
const element = typeof Audio === "undefined" ? null : new Audio();
/** Without audio (Latin), the person needs time to read. */
const READ_MS = 2000;
const KEEP = 60;

const files = new Map<string, Promise<string>>();

const load = (path: string): Promise<string> => {
  let file = files.get(path);
  if (!file) {
    file = fetch(path).then(async (response) => {
      if (!response.ok) throw new Error(`${response.status}`);
      return URL.createObjectURL(await response.blob());
    });
    file.catch(() => files.delete(path));
    files.set(path, file);
    for (const [old, url] of files) {
      if (files.size <= KEEP) break;
      files.delete(old);
      void url.then((u) => URL.revokeObjectURL(u)).catch(() => undefined);
    }
  }
  return file;
};

export const audioPath = (name: string): string =>
  `/media/audio/${encodeURIComponent(name)}`;

let end: (complete: boolean) => void = () => undefined;

export function stopSound(): void {
  element?.pause();
  end(false);
}

/** During a tap: plays silence, so that iOS allows sound a moment later. */
export function unlockSound(): void {
  if (!element || element.src) return;
  const bytes = new Uint8Array(46);
  bytes.set(
    [
      ..."RIFF&\0\0\0WAVEfmt \x10\0\0\0\x01\0\x01\0@\x1f\0\0@\x1f\0\0\x01\0\b\0data\x02\0\0\0",
    ].map((c) => c.charCodeAt(0)),
  );
  bytes.set([128, 128], 44);
  element.src = URL.createObjectURL(new Blob([bytes], { type: "audio/wav" }));
  element.play().catch(() => undefined);
}

/** Plays a file or a recording. Resolves true at the end. Rejects if it cannot play. */
export async function playSound(url: string, speed = 1): Promise<boolean> {
  if (!element) return false;
  stopSound();
  let stopped = false;
  const finished = new Promise<boolean>((resolve, reject) => {
    end = (complete) => {
      stopped = true;
      resolve(complete);
    };
    element.onended = () => resolve(true);
    element.onerror = () => reject(new Error("This file cannot be played."));
  });
  // The caller sees the error of `play` first.
  finished.catch(() => undefined);
  const local = url.startsWith("blob:") ? url : await load(url);
  if (stopped) return false;
  element.src = local;
  element.defaultPlaybackRate = element.playbackRate = speed;
  try {
    await element.play();
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError")
      return false;
    // The browser wants a tap first. This is a pause, not a problem.
    if (error instanceof DOMException && error.name === "NotAllowedError")
      return false;
    throw error;
  }
  return finished;
}

/** Resolves true after this time, or false if a sound or `stopSound` came first. */
export function silence(ms: number): Promise<boolean> {
  stopSound();
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(true), ms);
    end = () => {
      clearTimeout(timer);
      resolve(false);
    };
  });
}

/** Loads these files, so that they start at once later. */
export function prepareSounds(names: string[]): void {
  for (const name of names)
    if (name) void load(audioPath(name)).catch(() => undefined);
}

/** Durations of the words that played, for "… minutes left". */
const durations: number[] = [];
export const averageSeconds = (): number =>
  durations.length < 5
    ? 1
    : durations.reduce((a, b) => a + b, 0) / durations.length;

export const player: Player = {
  async play(word: ReviewWord, speed: number) {
    if (!word.audio) return silence(READ_MS);
    const complete = await playSound(audioPath(word.audio), speed);
    if (complete && element && Number.isFinite(element.duration))
      durations.push(element.duration);
    return complete;
  },
  stop: stopSound,
  prepare: (words) => prepareSounds(words.map((w) => w.audio ?? "")),
};

/** For the seconds of the current word on the bar. */
export const currentSeconds = (): number =>
  element && Number.isFinite(element.duration) ? element.duration : 1;

// ---------------------------------------------------------------- The screen stays on

let lock: WakeLockSentinel | null = null;
export async function keepAwake(on: boolean): Promise<void> {
  try {
    if (on && !lock && "wakeLock" in navigator) {
      lock = await navigator.wakeLock.request("screen");
      lock.addEventListener("release", () => (lock = null));
    } else if (!on && lock) await lock.release();
  } catch {
    // Not possible with a low battery. The review works without it.
  }
}
