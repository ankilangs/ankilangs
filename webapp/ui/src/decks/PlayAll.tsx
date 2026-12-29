import { t } from "../lib/i18n";
import { useCallback, useEffect, useRef, useState } from "react";
import { messageOf } from "../lib/api";
import { saveSettings, useSettings } from "../lib/app";
import {
  audioPath,
  keepAwake,
  playSound,
  prepareSounds,
  silence,
  stopSound,
  unlockSound,
} from "../review/player";
import { DEFAULTS } from "../review/session";
import { nextSpeed, SoundSliders } from "../review/SoundSettings";
import { Dialog } from "../ui/Dialog";
import { Icon, IconButton } from "../ui/Icon";
import { useKeys } from "../ui/keys";
import { Key } from "../ui/Shortcuts";
import { toast } from "../ui/toast";

/** A line of the list, with the names of its audio files */
interface Line {
  key: string;
  sounds: string[];
}

export interface PlayAll {
  playing: boolean;
  /** The file that somebody hears now */
  sound: string;
  possible: boolean;
  toggle: () => void;
  stop: () => void;
}

/**
 * Plays the audio of the selected line, then selects the next line that has audio, and so on. If the
 * person selects another line, it goes on from there. Any other sound of the page stops it.
 */
export function usePlayAll(
  lines: Line[],
  index: number,
  onSelect: (index: number) => void,
): PlayAll {
  // As on the listening page
  const { pause = DEFAULTS.pause, speed = DEFAULTS.speed } = useSettings();
  const [playing, setPlaying] = useState(false);
  const [sound, setSound] = useState("");
  const latest = useRef({ lines, index, onSelect, pause, speed });
  useEffect(() => {
    latest.current = { lines, index, onSelect, pause, speed };
  });
  const stop = useCallback(() => setPlaying(false), []);

  const key = lines[index]?.key;
  useEffect(() => {
    if (!playing) return;
    let current = true;
    let interrupted = false;
    const next = () => {
      const { lines, index } = latest.current;
      return lines.findIndex((x, i) => i > index && x.sounds.length > 0);
    };
    /** False if something else came first */
    const play = async (): Promise<boolean> => {
      const { lines, index, speed, pause } = latest.current;
      const sounds = lines[index]?.sounds ?? [];
      prepareSounds([...sounds, ...(lines[next()]?.sounds ?? [])]);
      for (const file of sounds) {
        setSound(file);
        if (!(await playSound(audioPath(file), speed))) return false;
        if (!current) return false;
        setSound("");
        if (!(await silence(pause * 1000))) return false;
        if (!current) return false;
      }
      return sounds.length > 0 || silence(pause * 1000);
    };
    play()
      .then((complete) => {
        if (!current) return;
        interrupted = !complete;
        const following = next();
        if (complete && following >= 0) latest.current.onSelect(following);
        else setPlaying(false);
      })
      .catch((error) => {
        if (!current) return;
        setPlaying(false);
        toast(messageOf(error));
      });
    return () => {
      current = false;
      setSound("");
      // Not the sound that came instead.
      if (!interrupted) stopSound();
    };
  }, [playing, key]);

  useEffect(() => {
    void keepAwake(playing);
    if (!playing) return;
    const listener = () => {
      if (document.hidden) stop();
    };
    document.addEventListener("visibilitychange", listener);
    return () => {
      document.removeEventListener("visibilitychange", listener);
      void keepAwake(false);
    };
  }, [playing, stop]);

  const possible = lines.some((x) => x.sounds.length > 0);
  const toggle = () => {
    if (playing) return stop();
    if (!possible) return;
    unlockSound();
    // Not a wait at a line without audio. After the last one with audio, from the top.
    const from = lines.findIndex((x, i) => i >= index && x.sounds.length > 0);
    onSelect(from >= 0 ? from : lines.findIndex((x) => x.sounds.length > 0));
    setPlaying(true);
  };
  return { playing, sound, possible, toggle, stop };
}

/** The button, its settings, and the keys for both. They are the same as on the listening page. */
export function PlayAllButton({ all }: { all: PlayAll }) {
  const { pause = DEFAULTS.pause, speed = DEFAULTS.speed } = useSettings();
  const [settings, setSettings] = useState(false);
  const openSettings = () => {
    all.stop();
    setSettings(true);
  };
  const changeSpeed = (direction: 1 | -1) =>
    saveSettings({ speed: nextSpeed(speed, direction) });
  useKeys({
    play: all.toggle,
    settings: openSettings,
    faster: () => changeSpeed(1),
    slower: () => changeSpeed(-1),
  });
  const label = all.playing ? t("Pause") : t("Play the audio of all cards");
  return (
    <>
      <button
        type="button"
        className="btn small"
        aria-label={label}
        title={label}
        disabled={!all.possible && !all.playing}
        onClick={all.toggle}
      >
        <Icon name={all.playing ? "pause" : "play"} />
        <span className="notphone">
          {all.playing ? t("Pause") : t("Play all")}
        </span>{" "}
        <Key action="play" />
      </button>
      <IconButton
        icon="gear"
        label={t("Speed and pause")}
        shortcut="settings"
        className="plain"
        onClick={openSettings}
      />
      {settings && (
        <Dialog title={t("Speed and pause")} onClose={() => setSettings(false)}>
          <div className="stack">
            <SoundSliders pause={pause} speed={speed} onChange={saveSettings} />
            <p className="muted">
              {t("These settings are also for “Listen to words”.")}
            </p>
            <button
              type="button"
              className="btn primary"
              onClick={() => setSettings(false)}
            >
              {t("Done")}
            </button>
          </div>
        </Dialog>
      )}
    </>
  );
}
