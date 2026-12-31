import { msg, plural, rich, t, uiLanguage } from "../lib/i18n";
import {
  memo,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { textIn } from "../lib/app";
import { useStore } from "../lib/store";
import { minutes } from "../lib/text";
import type { Changed, Review, ReviewWord } from "../lib/types";
import { Dialog } from "../ui/Dialog";
import { Icon, IconButton } from "../ui/Icon";
import { HelpTip } from "../ui/HelpTip";
import { Key, ShortcutsButton } from "../ui/Shortcuts";
import { useKeys, useShortcuts } from "../ui/keys";
import { MessageLine, toast } from "../ui/toast";
import { averageSeconds, currentSeconds, keepAwake, READ_MS } from "./player";
import { sayMarks } from "./handled";
import { Steps } from "./Steps";
import { nextSpeed, Slider, SoundSliders } from "./SoundSettings";
import { secondsLeft, type Options, type ReviewSession } from "./session";

const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** The words scroll like song lyrics. A tap on a word marks it as wrong. */
export function Listen({
  session,
  review,
  showIpa,
  onOptions,
  onFinish,
}: {
  session: ReviewSession;
  review: Review;
  showIpa: boolean;
  onOptions: (options: Partial<Options> & { show_ipa?: boolean }) => void;
  onFinish: () => void;
}) {
  const state = useStore(session.state);
  const { words, index, phase, marks, heard, turn } = state;
  const shortcuts = useShortcuts();
  /** The person scrolled, and the current word is out of view. The list stays where it is. */
  const [away, setAway] = useState(false);
  const isAway = useRef(false);
  const byHand = useRef(false);
  const [settings, setSettings] = useState(false);
  const list = useRef<HTMLOListElement>(null);
  const running = phase === "playing" || phase === "gap";
  // A language without any audio says so once, at the start.
  const hasSound = useMemo(() => review.words.some((w) => w.audio), [review]);
  const current = words[index];
  const silent = !!current && !current.audio;

  const setBoth = useCallback((next: boolean) => {
    isAway.current = next;
    setAway(next);
  }, []);
  const onScroll = () => {
    const row = list.current?.querySelector("li.now")?.getBoundingClientRect();
    const box = list.current?.getBoundingClientRect();
    if (!row || !box) return;
    if (row.top >= box.top && row.bottom <= box.bottom) setBoth(false);
    else if (byHand.current) setBoth(true); // not while the list follows the words
  };
  const scrolls = () => {
    byHand.current = true;
  };
  const center = useCallback((smooth: boolean) => {
    const row = list.current?.querySelector<HTMLElement>("li.now");
    if (!list.current || !row) return;
    byHand.current = false;
    const top =
      row.offsetTop -
      list.current.offsetTop -
      list.current.clientHeight / 2 +
      row.offsetHeight / 2;
    list.current.scrollTo({ top, behavior: smooth ? "smooth" : "instant" });
  }, []);
  const first = useRef(true);
  useLayoutEffect(() => {
    if (!isAway.current) center(!first.current && !calm());
    first.current = false;
  }, [index, center]);

  useEffect(() => {
    void keepAwake(running);
    return () => void keepAwake(false);
  }, [running]);
  useEffect(() => {
    if (phase === "end") onFinish();
  }, [phase, onFinish]);
  useEffect(() => {
    const listener = () => {
      if (document.hidden) session.pause();
    };
    document.addEventListener("visibilitychange", listener);
    return () => document.removeEventListener("visibilitychange", listener);
  }, [session]);

  const openSettings = () => {
    session.pause();
    setSettings(true);
  };
  const changeSpeed = (direction: 1 | -1) =>
    onOptions({ speed: nextSpeed(session.options.speed, direction) });
  const redo = () =>
    toast(sayMarks(session.redoMark()) || t("Nothing to redo here."));
  const undo = () => {
    const done = sayMarks(session.undoMark());
    if (done) toast(done, [t("Redo"), redo], false);
    else toast(t("No mark to undo here."));
  };
  useKeys({
    wrong: session.markCurrent,
    play: session.toggle,
    again: session.repeat,
    back: session.back,
    next: session.next,
    faster: () => changeSpeed(1),
    slower: () => changeSpeed(-1),
    undo,
    redo,
  });
  const playFrom = useCallback(
    (i: number) => {
      setBoth(false);
      session.play(i);
    },
    [session, setBoth],
  );

  const left = secondsLeft(state, session.options, averageSeconds());
  return (
    <div className="full">
      <Steps now={1} />
      <header className="top">
        <button type="button" className="btn small" onClick={onFinish}>
          {marks.size
            ? t("Stop and correct {words}", {
                words: plural(marks.size, "word"),
              })
            : t("Stop")}
        </button>
        <div className="info">
          <span>
            {t("{n} of {all} · {time} left", {
              n: index + 1,
              all: words.length,
              time: minutes(left),
            })}
          </span>
          <progress
            max={words.length}
            value={index + 1}
            aria-label={t("Progress")}
          />
        </div>
        <HelpTip about={t("how to listen")}>
          {t(
            "Tap a word when the text, the sound or the meaning is wrong. You say later what is wrong. If the next word plays already, the app marks the word before. Words without a mark count as right only when you confirm them at the end.",
          )}
        </HelpTip>
        <ShortcutsButton group="listen" />
        <IconButton
          icon="gear"
          label={t("Settings")}
          className="plain"
          onClick={openSettings}
        />
      </header>
      <div className="stream">
        <div className="lines">
          <ol
            ref={list}
            onScroll={onScroll}
            onWheel={scrolls}
            onTouchMove={scrolls}
            onPointerDown={scrolls} // the scroll bar
            onKeyDown={scrolls}
          >
            {words.map((word, i) => (
              <Line
                key={word.id}
                word={word}
                index={i}
                locale={review.locale}
                known={knownText(review, word)}
                knownLocale={review.concepts[word.concepts[0] ?? ""]?.locale}
                showIpa={showIpa}
                silent={hasSound && !word.audio}
                now={i === index}
                marked={marks.has(word.id)}
                heard={heard.has(word.id)}
                onMark={session.toggleMark}
                onPlay={playFrom}
              />
            ))}
          </ol>
          {away && (
            <button
              type="button"
              className="btn primary follow"
              onClick={() => {
                setBoth(false);
                center(!calm());
              }}
            >
              {t("To the current word")}
            </button>
          )}
        </div>
        <div className="foot">
          <MessageLine
            idle={
              hasSound && silent
                ? t("This word has no audio. Read it.")
                : t("Tap a word when something is wrong.")
            }
          />
          <TimeBar
            key={`${turn}${phase}`}
            phase={phase}
            pause={session.options.pause}
            speed={session.options.speed}
            silent={silent}
          />
          <div className="transport">
            <IconButton
              icon="undo"
              label={t("Undo")}
              shortcut="undo"
              disabled={!session.canUndoMark}
              onClick={undo}
            />
            <IconButton
              icon="redo"
              label={t("Redo")}
              shortcut="redo"
              className="notphone"
              disabled={!session.canRedoMark}
              onClick={redo}
            />
            <IconButton
              icon="back"
              label={t("Back")}
              shortcut="back"
              onClick={session.back}
            />
            <IconButton
              icon={running ? "pause" : "play"}
              label={running ? t("Pause") : t("Play")}
              shortcut="play"
              className="big"
              onClick={session.toggle}
            />
            <IconButton
              icon="repeat"
              label={t("Repeat")}
              shortcut="again"
              onClick={session.repeat}
            />
            <IconButton
              icon="x"
              label={t("Wrong")}
              shortcut="wrong"
              className="wrong"
              onClick={session.markCurrent}
            />
          </div>
        </div>
      </div>
      {shortcuts && (
        <div className="keys">
          <span>{rich("{key} wrong", { key: <Key action="wrong" /> })}</span>
          <span>{rich("{key} back", { key: <Key action="back" /> })}</span>
          <span>{rich("{key} pause", { key: <Key action="play" /> })}</span>
          <span>{rich("{key} repeat", { key: <Key action="again" /> })}</span>
          <span>{rich("{key} undo", { key: <Key action="undo" /> })}</span>
          <span>
            {rich("{key} {key2} speed", {
              key: <Key action="faster" />,
              key2: <Key action="slower" />,
            })}
          </span>
          <span>
            {rich("{key} marks any word", { key: <kbd>{t("click")}</kbd> })}
          </span>
        </div>
      )}
      {settings && (
        <ListenSettings
          options={session.options}
          showIpa={showIpa}
          left={(options) => secondsLeft(state, options, averageSeconds())}
          onChange={onOptions}
          onClose={() => setSettings(false)}
        />
      )}
    </div>
  );
}

const CHANGED: Record<Changed, string> = {
  text: msg("text changed"),
  meaning: msg("new meaning"),
  audio: msg("audio not checked, text is checked"),
  ipa: msg("new IPA"),
};

/** Where to look and listen more closely. It does not say who checked the word. */
function WhyAgain({ word }: { word: ReviewWord }) {
  if (!word.changed?.length) return null;
  return (
    <span className="why" lang={uiLanguage()} dir="ltr">
      {word.changed.map((c) => t(CHANGED[c])).join(", ")}
    </span>
  );
}

export const knownText = (review: Review, word: ReviewWord): string =>
  word.concepts
    .map((id) => {
      const concept = review.concepts[id];
      if (!concept) return id;
      return concept.hint ? `${concept.text} (${concept.hint})` : concept.text;
    })
    .join(" · ");

const Line = memo(function Line(props: {
  word: ReviewWord;
  index: number;
  locale: string;
  known: string;
  knownLocale: string | undefined;
  showIpa: boolean;
  /** Without audio, in a language with audio */
  silent: boolean;
  now: boolean;
  marked: boolean;
  heard: boolean;
  onMark: (index: number) => void;
  onPlay: (index: number) => void;
}) {
  const { word, index, now, marked, heard } = props;
  const state = `${now ? "now" : ""} ${marked ? "marked" : ""} ${heard ? "heard" : ""}`;
  return (
    <li className={state} aria-current={now || undefined}>
      <button
        type="button"
        className="line"
        aria-pressed={marked}
        title={marked ? t("Marked as wrong") : t("Mark as wrong")}
        onClick={() => {
          props.onMark(index);
          navigator.vibrate?.(20);
        }}
      >
        <span className="state" />
        <span className="text" {...textIn(props.locale)}>
          {word.text}
          {props.showIpa && word.ipa && !word.ipa_old && (
            <span className="ipa" dir="ltr">
              {word.ipa}
            </span>
          )}
          {props.silent && (
            <span className="why silent" lang={uiLanguage()} dir="ltr">
              {t("no audio")}
            </span>
          )}
          <WhyAgain word={word} />
        </span>
        <span
          className="known"
          {...(props.knownLocale ? textIn(props.knownLocale) : {})}
        >
          {props.known}
        </span>
      </button>
      {props.silent && (
        <span className="nosound" title={t("no audio")}>
          <Icon name="noSound" />
        </span>
      )}
      {word.audio && (
        <IconButton
          icon="play"
          label={t("Play from here: {text}", { text: word.text })}
          className="plain from"
          onClick={() => props.onPlay(index)}
        />
      )}
    </li>
  );
});

/** Fills while the word plays, and empties in the pause after it. */
function TimeBar({
  phase,
  pause,
  speed,
  silent,
}: {
  phase: string;
  pause: number;
  speed: number;
  silent: boolean;
}) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    if (phase !== "playing" && phase !== "gap") return;
    const seconds =
      phase === "gap"
        ? pause
        : silent
          ? READ_MS / 1000
          : currentSeconds() / speed;
    const frames = [{ transform: "scaleX(0)" }, { transform: "scaleX(1)" }];
    const animation = ref.current?.animate(
      phase === "gap" ? frames.reverse() : frames,
      { duration: calm() ? 0 : seconds * 1000, fill: "forwards" },
    );
    return () => animation?.cancel();
  }, [phase, pause, speed, silent]);
  return (
    <div className={`time ${phase}`} aria-hidden="true">
      <i ref={ref} />
    </div>
  );
}

function ListenSettings({
  options,
  showIpa,
  left,
  onChange,
  onClose,
}: {
  options: Options;
  showIpa: boolean;
  left: (options: Options) => number;
  onChange: (options: Partial<Options> & { show_ipa?: boolean }) => void;
  onClose: () => void;
}) {
  return (
    <Dialog title={t("Settings")} onClose={onClose}>
      <div className="stack">
        <SoundSliders
          pause={options.pause}
          speed={options.speed}
          onChange={onChange}
        />
        <div className="withtip">
          <Slider
            label={t("A late tap on ✗ counts for the word before")}
            text={
              options.late
                ? t("in the first {n} s", { n: options.late })
                : t("never")
            }
            min={0}
            max={1}
            step={0.1}
            value={options.late}
            onChange={(late) => onChange({ late })}
          />
          <HelpTip about={t("late taps")}>
            {t(
              "You often notice an error only when the next word starts. In this short time, ✗ marks the word that you just heard, and not the new one. If ✗ marks the wrong word too often, change this time.",
            )}
          </HelpTip>
        </div>
        <label className="check">
          <input
            type="checkbox"
            checked={showIpa}
            onChange={(e) => onChange({ show_ipa: e.target.checked })}
          />
          {t("Show the IPA")}
        </label>
        <p className="muted">
          {t("With these settings: {time} left.", {
            time: minutes(left(options)),
          })}
        </p>
        <button type="button" className="btn primary" onClick={onClose}>
          {t("Done")}
        </button>
      </div>
    </Dialog>
  );
}
