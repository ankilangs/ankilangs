import { useCallback, useEffect, useMemo, useState } from "react";
import { api, get, messageOf } from "../lib/api";
import {
  languageName,
  queue,
  session as appSession,
  setSession,
  useAccount,
} from "../lib/app";
import { read, write } from "../lib/idb";
import { go, link } from "../lib/router";
import { useStore } from "../lib/store";
import { minutes, plural } from "../lib/text";
import type { Review, Session, Settings } from "../lib/types";
import { Frame, Loading } from "../ui/Frame";
import { toast } from "../ui/toast";
import { Confirm } from "./Confirm";
import { Listen } from "./Listen";
import { player, stopSound, unlockSound } from "./player";
import { Repair } from "./Repair";
import {
  DEFAULTS,
  ReviewSession,
  secondsLeft,
  selectWords,
  type Notice,
  type Options,
  type Progress,
  type Selection,
} from "./session";

type Stage = "start" | "listen" | "repair" | "confirm";

const optionsOf = (settings: Settings): Options => ({
  pause: settings.pause ?? DEFAULTS.pause,
  speed: settings.speed ?? DEFAULTS.speed,
  late: settings.late ?? DEFAULTS.late,
});

export function ReviewPage({
  locale,
  selection: wanted,
  startNow,
}: {
  locale: string;
  selection: Selection;
  startNow: boolean;
}) {
  const account = useAccount();
  const [review, setReview] = useState<Review | null>(null);
  const [problem, setProblem] = useState("");
  const [saved, setSaved] = useState<Progress>();
  const [round, setRound] = useState(0);
  const key = `${account.id} ${locale}`;
  const known = account.known_locales.filter((l) => l !== locale).join(",");

  useEffect(() => {
    let current = true;
    void (async () => {
      try {
        // What waits in the queue is not in the answer of the server yet.
        await queue.flush();
        const [loaded, progress] = await Promise.all([
          get<Review>(`/api/review/${locale}?known=${known}`),
          read<Progress>("progress", key).catch(() => undefined),
        ]);
        if (!current) return;
        setSaved(progress);
        setReview(loaded);
        setProblem("");
      } catch (error) {
        if (current) setProblem(messageOf(error));
      }
    })();
    return () => {
      current = false;
    };
  }, [locale, known, key, round]);

  const reload = useCallback(() => {
    setReview(null);
    setRound((n) => n + 1);
  }, []);

  if (problem)
    return (
      <Frame>
        <main className="page">
          <p role="alert">{problem}</p>
          <button type="button" className="btn primary" onClick={reload}>
            Try again
          </button>
        </main>
      </Frame>
    );
  if (!review) return <Loading />;
  return (
    <LoadedReview
      key={`${round} ${wanted}`}
      review={review}
      saved={saved}
      progressKey={key}
      wanted={wanted}
      startNow={startNow}
      onReload={reload}
    />
  );
}

function LoadedReview({
  review,
  saved,
  progressKey,
  wanted,
  startNow,
  onReload,
}: {
  review: Review;
  saved: Progress | undefined;
  progressKey: string;
  wanted: Selection;
  startNow: boolean;
  onReload: () => void;
}) {
  const account = useAccount();
  const [stage, setStage] = useState<Stage>("start");
  const [selection, setSelection] = useState<Selection>(wanted);
  const [options, setOptions] = useState(() => optionsOf(account.settings));
  const showIpa = account.settings.show_ipa ?? account.can_read_ipa;

  const [session, setLocalSession] = useState(() =>
    makeSession(review, selection, options, saved),
  );
  const choose = (next: Selection) => {
    setSelection(next);
    setLocalSession(makeSession(review, next, options, saved));
  };

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const save = () => {
      timer = undefined;
      // "Hear again" is short. It must not replace the position of the review.
      if (selection === "again") return;
      void write("progress", progressKey, session.progress).catch(
        () => undefined,
      );
    };
    const stop = session.state.subscribe(() => {
      timer ??= setTimeout(save, 300);
    });
    return () => {
      stop();
      clearTimeout(timer);
      save();
    };
  }, [session, progressKey, selection]);
  useEffect(() => stopSound, []);

  const changeOptions = (change: Partial<Options> & Settings) => {
    const next = { ...options, ...change };
    const { pause, speed, late } = next;
    session.setOptions({ pause, speed, late });
    setOptions({ pause, speed, late });
    saveSettings(change);
  };

  const begin = useCallback(() => {
    setStage("listen");
    session.play();
  }, [session]);
  const [started, setStarted] = useState(false);
  useEffect(() => {
    if (!startNow || started) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- once, after the welcome page
    setStarted(true);
    go(location.pathname, true);
    begin();
  }, [startNow, started, begin]);

  const finish = useCallback(() => {
    session.pause();
    setStage(session.state.get().marks.size ? "repair" : "confirm");
  }, [session]);
  const toConfirm = useCallback(() => setStage("confirm"), []);
  const more = () => {
    const { words, index } = session.state.get();
    setStage("listen");
    if (session.state.get().phase === "end") {
      // After the last word: is there one that did not play?
      if (index >= words.length - 1) return onReload();
    }
    session.play(Math.min(index + 1, words.length - 1));
  };

  if (stage === "listen")
    return (
      <Listen
        session={session}
        review={review}
        showIpa={showIpa}
        onOptions={changeOptions}
        onFinish={finish}
      />
    );
  if (stage === "repair")
    return (
      <Repair
        session={session}
        review={review}
        onFinish={toConfirm}
        onBack={() => setStage("listen")}
      />
    );
  if (stage === "confirm")
    return (
      <Frame>
        <Confirm
          session={session}
          review={review}
          showIpa={showIpa}
          onRepair={() => setStage("repair")}
          onMore={more}
          onEnd={onReload}
        />
      </Frame>
    );
  return (
    <Start
      review={review}
      session={session}
      selection={selection}
      saved={saved}
      onChoose={choose}
      onStart={() => {
        unlockSound();
        begin();
      }}
      onRepair={() => setStage("repair")}
      onConfirm={() => setStage("confirm")}
    />
  );
}

function makeSession(
  review: Review,
  selection: Selection,
  options: Options,
  saved: Progress | undefined,
): ReviewSession {
  const made: ReviewSession = new ReviewSession(
    selectWords(review, selection, saved),
    player,
    options,
    selection === "again" ? undefined : saved,
    (notice) => announce(made, notice),
  );
  return made;
}

function announce(session: ReviewSession, notice: Notice): void {
  if (notice.kind === "offline")
    return toast("No connection. The review waits here.", [
      "Try again",
      () => session.play(),
    ]);
  if (notice.kind === "unmarked")
    return toast(`Not marked any more: ${notice.word.text}`);
  const { word, before, canMove } = notice;
  if (before)
    toast(`Marked the word before: ${word.text}`, [
      "No, this one",
      () => session.moveMark(1),
    ]);
  else
    toast(
      `Marked: ${word.text}`,
      canMove ? ["No, the one before", () => session.moveMark(-1)] : undefined,
    );
}

let settingsTimer: ReturnType<typeof setTimeout> | undefined;
let unsaved: Settings = {};
function saveSettings(change: Settings): void {
  const current = appSession.get();
  if (!current?.account) return;
  const settings = { ...current.account.settings, ...change };
  appSession.set({ ...current, account: { ...current.account, settings } });
  unsaved = { ...unsaved, ...change };
  clearTimeout(settingsTimer);
  settingsTimer = setTimeout(() => {
    const body = { settings: unsaved };
    unsaved = {};
    // Not important: without a connection, the settings are only for this visit.
    void api<Session>("PATCH", "/api/session", body)
      .then(setSession)
      .catch(() => undefined);
  }, 800);
}

function Start({
  review,
  session,
  selection,
  saved,
  onChoose,
  onStart,
  onRepair,
  onConfirm,
}: {
  review: Review;
  session: ReviewSession;
  selection: Selection;
  saved: Progress | undefined;
  onChoose: (selection: Selection) => void;
  onStart: () => void;
  onRepair: () => void;
  onConfirm: () => void;
}) {
  const state = useStore(session.state);
  const again = useMemo(() => selectWords(review, "again").length, [review]);
  const all = review.words.length;
  const open = useMemo(() => selectWords(review, "open").length, [review]);
  const name = languageName(review.locale);
  const withoutAudio = review.words.every((w) => !w.audio);
  const time = minutes(secondsLeft(state, session.options));
  const goesOn = !!saved && state.index > 0 && selection !== "again";
  const waiting = [...state.heard].filter((id) => !state.marks.has(id)).length;
  return (
    <Frame>
      <main className="page setup">
        <h1>{name}</h1>
        <div>
          <progress max={all} value={all - open} aria-label="Checked words" />
          <p className="muted">
            {(all - open).toLocaleString("en")} of {plural(all, "word")} checked
          </p>
        </div>
        {again > 0 && selection !== "again" && (
          <button
            type="button"
            className="btn"
            onClick={() => onChoose("again")}
          >
            Hear {plural(again, "word")} again that you marked
          </button>
        )}
        {state.words.length > 0 ? (
          <>
            <p>
              {withoutAudio
                ? "This language has no audio. Read the words, and tap a word when something is wrong."
                : "The words play one after the other. Tap a word when something is wrong. You can stop at any time."}
            </p>
            <button
              type="button"
              className="btn primary large"
              onClick={onStart}
            >
              {goesOn ? "Go on" : "Start"} (
              {plural(state.words.length - state.index, "word")}, {time})
            </button>
          </>
        ) : (
          <p className="huge">
            {selection === "again"
              ? "No words to hear again."
              : "All words are checked. Thank you!"}
          </p>
        )}
        {selection !== "again" && (state.marks.size > 0 || waiting > 0) && (
          <section className="panel">
            <h2>From your last visit</h2>
            <div className="row">
              {state.marks.size > 0 && (
                <button type="button" className="btn" onClick={onRepair}>
                  Repair {plural(state.marks.size, "marked word")}
                </button>
              )}
              {waiting > 0 && (
                <button type="button" className="btn" onClick={onConfirm}>
                  Confirm {plural(waiting, "heard word")}
                </button>
              )}
            </div>
          </section>
        )}
        <label className="check">
          <input
            type="checkbox"
            checked={selection === "all"}
            onChange={(e) => onChoose(e.target.checked ? "all" : "open")}
          />
          All words, also the checked ones
        </label>
        <p>
          <a {...link("/decks")}>Or check the cards of a deck</a>
        </p>
      </main>
    </Frame>
  );
}
