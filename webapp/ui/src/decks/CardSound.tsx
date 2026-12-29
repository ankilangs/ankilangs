import { t } from "../lib/i18n";
import { useCallback, useEffect, useRef, useState } from "react";
import { messageOf } from "../lib/api";
import { saveSettings, useSettings } from "../lib/app";
import {
  audioPath,
  playSound,
  prepareSounds,
  silence,
  stopSound,
  unlockSound,
} from "../review/player";
import { DEFAULTS } from "../review/session";
import { nextSpeed, SpeedSlider } from "../review/SoundSettings";
import { Dialog } from "../ui/Dialog";
import { Icon, IconButton } from "../ui/Icon";
import { useKeys } from "../ui/keys";
import { Key } from "../ui/Shortcuts";
import { toast } from "../ui/toast";

/** Between the recordings of one card, such as the two words of a pair */
const GAP_MS = 500;

/** A line of the list, with the names of its audio files */
interface Line {
  key: string;
  sounds: string[];
}

export interface CardSound {
  playing: boolean;
  /** The file that somebody hears now */
  sound: string;
  possible: boolean;
  /** Plays the selected card, or stops */
  toggle: () => void;
  again: () => void;
  stop: () => void;
  /** The person goes to this line. Plays it, if they want that. */
  visit: (index: number) => void;
}

/**
 * The audio of the selected card. It never goes to another card: there is more to check than the sound.
 * Any other sound of the page stops it.
 */
export function useCardSound(lines: Line[], index: number): CardSound {
  const { speed = DEFAULTS.speed, autoplay = false } = useSettings();
  /** The card that plays, and a number, because the same card can start again */
  const run = useRef({ key: "", id: 0 });
  const [sound, setSound] = useState("");
  const [playing, setPlaying] = useState(false);

  const end = useCallback(() => {
    run.current = { key: "", id: run.current.id + 1 };
    setSound("");
    setPlaying(false);
  }, []);
  const stop = useCallback(() => {
    // Not the sound of somebody else.
    if (!run.current.key) return;
    end();
    stopSound();
  }, [end]);

  const play = async (line: Line | undefined) => {
    if (!line?.sounds.length) return;
    unlockSound();
    const id = run.current.id + 1;
    run.current = { key: line.key, id };
    const isCurrent = () => run.current.id === id;
    setPlaying(true);
    try {
      for (const [i, file] of line.sounds.entries()) {
        if (i && !(await silence(GAP_MS))) break;
        if (!isCurrent()) return;
        setSound(file);
        if (!(await playSound(audioPath(file), speed))) break;
        if (!isCurrent()) return;
        setSound("");
      }
    } catch (error) {
      if (isCurrent()) toast(messageOf(error));
    }
    if (isCurrent()) end();
  };

  // Also if the card changes in another way, such as a search, or if the page closes.
  const line = lines[index];
  const key = line?.key;
  useEffect(
    () => () => {
      if (run.current.key === key) stop();
    },
    [key, stop],
  );

  return {
    playing,
    sound,
    possible: !!line?.sounds.length,
    toggle: () => (playing ? stop() : void play(line)),
    again: () => void play(line),
    stop,
    visit: (i) => {
      if (!autoplay) return;
      void play(lines[i]);
      prepareSounds(lines[i + 1]?.sounds ?? []);
    },
  };
}

/** The button, its settings, and the keys for both. The speed is the same as on the listening page. */
export function CardSoundButtons({ card }: { card: CardSound }) {
  const { speed = DEFAULTS.speed, autoplay = false } = useSettings();
  const [settings, setSettings] = useState(false);
  const changeSpeed = (direction: 1 | -1) =>
    saveSettings({ speed: nextSpeed(speed, direction) });
  useKeys({
    play: card.toggle,
    again: card.again,
    faster: () => changeSpeed(1),
    slower: () => changeSpeed(-1),
  });
  const label = card.playing ? t("Stop") : t("Play the audio of this card");
  return (
    <>
      <button
        type="button"
        className="btn small"
        aria-label={label}
        title={label}
        disabled={!card.possible && !card.playing}
        onClick={card.toggle}
      >
        <Icon name={card.playing ? "pause" : "play"} />
        <span className="notphone">
          {card.playing ? t("Stop") : t("Play")}
        </span>{" "}
        <Key action="play" />
      </button>
      <label
        className="check autoplay"
        title={t("Play the audio when you go to a card")}
      >
        <input
          type="checkbox"
          aria-label={t("Play automatically")}
          checked={autoplay}
          onChange={(e) => saveSettings({ autoplay: e.target.checked })}
        />
        <span className="notphone">{t("Play automatically")}</span>
        <span className="onlyphone">{t("Auto")}</span>
      </label>
      <IconButton
        icon="gear"
        label={t("Speed")}
        className="plain"
        onClick={() => {
          card.stop();
          setSettings(true);
        }}
      />
      {settings && (
        <Dialog title={t("Speed")} onClose={() => setSettings(false)}>
          <div className="stack">
            <SpeedSlider speed={speed} onChange={saveSettings} />
            <p className="muted">
              {t("This setting is also for “Listen to words”.")}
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
