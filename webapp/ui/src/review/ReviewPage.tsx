import { number, plural, t } from "../lib/i18n";
import { useCallback, useEffect, useMemo, useState } from "react";
import { get, messageOf } from "../lib/api";
import { languageName, queue, saveSettings, useAccount } from "../lib/app";
import { read, write } from "../lib/idb";
import { link } from "../lib/router";
import { useStore } from "../lib/store";
import { minutes } from "../lib/text";
import type { Review, Settings } from "../lib/types";
import { Frame, Loading } from "../ui/Frame";
import { clearMessages, toast } from "../ui/toast";
import { Choose } from "./Choose";
import { Confirm } from "./Confirm";
import { Listen } from "./Listen";
import { player, stopSound, unlockSound } from "./player";
import { Repair } from "./Repair";
import { HowItWorks } from "./Steps";
import {
  DEFAULTS,
  filterWords,
  isFiltered,
  isPart,
  mergeProgress,
  NO_FILTER,
  ReviewSession,
  secondsLeft,
  selectWords,
  startOf,
  type Filter,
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
}: {
  locale: string;
  selection: Selection;
}) {
  const account = useAccount();
  const [review, setReview] = useState<Review | null>(null);
  const [problem, setProblem] = useState("");
  const [saved, setSaved] = useState<Progress>();
  const [round, setRound] = useState(0);
  // Stays for the next round of this visit.
  const [filter, setFilter] = useState(NO_FILTER);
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
            {t("Try again")}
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
      filter={filter}
      onFilter={setFilter}
      onReload={reload}
    />
  );
}

function LoadedReview({
  review,
  saved: loaded,
  progressKey,
  wanted,
  filter,
  onFilter,
  onReload,
}: {
  review: Review;
  saved: Progress | undefined;
  progressKey: string;
  wanted: Selection;
  filter: Filter;
  onFilter: (filter: Filter) => void;
  onReload: () => void;
}) {
  const account = useAccount();
  const [stage, setStage] = useState<Stage>("start");
  const [selection, setSelection] = useState<Selection>(wanted);
  const [options, setOptions] = useState(() => optionsOf(account.settings));
  const showIpa = account.settings.show_ipa ?? true;
  const readsIpa = account.can_read_ipa;

  const [saved, setSaved] = useState(loaded);
  const [session, setLocalSession] = useState(() =>
    makeSession(review, selection, filter, options, saved, readsIpa),
  );
  /** What stays on the device. "Hear again" is short: it must not replace the position. */
  const progressNow = useCallback(
    () =>
      selection === "again"
        ? saved
        : isFiltered(filter) || isPart(selection)
          ? mergeProgress(saved, session.state.get().words, session.progress)
          : session.progress,
    [selection, saved, filter, session],
  );
  const choose = (next: Selection, nextFilter = filter) => {
    const progress = progressNow();
    setSaved(progress);
    setSelection(next);
    onFilter(nextFilter);
    setLocalSession(
      makeSession(review, next, nextFilter, options, progress, readsIpa),
    );
  };

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const save = () => {
      timer = undefined;
      const progress = progressNow();
      if (progress)
        void write("progress", progressKey, progress).catch(() => undefined);
    };
    const stop = session.state.subscribe(() => {
      timer ??= setTimeout(save, 300);
    });
    return () => {
      stop();
      clearTimeout(timer);
      save();
    };
  }, [session, progressKey, progressNow]);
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
  const finish = useCallback(() => {
    session.pause();
    clearMessages(); // its button would change a mark of another page
    setStage(session.state.get().marks.size ? "repair" : "confirm");
  }, [session]);
  const toConfirm = useCallback(() => setStage("confirm"), []);
  const more = () => {
    const { words, index } = session.state.get();
    session.forgetHandled();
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
      filter={filter}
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
  filter: Filter,
  options: Options,
  saved: Progress | undefined,
  readsIpa: boolean,
): ReviewSession {
  const filtered =
    selection !== "again" && (isFiltered(filter) || isPart(selection));
  const all = selectWords(review, selection, saved, readsIpa);
  const words = filtered ? filterWords(all, review, filter) : all;
  const made: ReviewSession = new ReviewSession(
    words,
    player,
    options,
    selection === "again"
      ? undefined
      : filtered
        ? startOf(words, saved)
        : saved,
    (notice) => announce(made, notice),
  );
  return made;
}

function announce(session: ReviewSession, notice: Notice): void {
  if (notice.kind === "offline")
    return toast(t("No connection. The review waits here."), [
      t("Try again"),
      () => session.play(),
    ]);
  if (notice.kind === "unmarked")
    return toast(t("Not marked any more: {text}", { text: notice.word.text }));
  const { word, before, canMove } = notice;
  if (before)
    toast(
      t("Marked the word before: {text}", { text: word.text }),
      [t("No, this one"), () => session.moveMark(1)],
      false,
    );
  else
    toast(
      t("Marked: {text}", { text: word.text }),
      canMove
        ? [t("No, the one before"), () => session.moveMark(-1)]
        : undefined,
      false,
    );
}

function Start({
  review,
  session,
  selection,
  saved,
  filter,
  onChoose,
  onStart,
  onRepair,
  onConfirm,
}: {
  review: Review;
  session: ReviewSession;
  selection: Selection;
  saved: Progress | undefined;
  filter: Filter;
  onChoose: (selection: Selection, filter?: Filter) => void;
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
  const silent = withoutAudio ? 0 : state.words.filter((w) => !w.audio).length;
  const silentOnly = withoutAudio || silent === state.words.length;
  const waiting = [...state.heard].filter((id) => !state.marks.has(id)).length;
  return (
    <Frame>
      <main className="page setup double">
        <h1>{name}</h1>
        <div>
          <progress
            max={all}
            value={all - open}
            aria-label={t("Checked words")}
          />
          <p className="muted">
            {t("{n} of {all} checked", {
              n: number(all - open),
              all: plural(all, "word"),
            })}
          </p>
        </div>
        <div className="columns">
          <div>
            {again > 0 && selection !== "again" && (
              <button
                type="button"
                className="btn"
                onClick={() => onChoose("again")}
              >
                {t("Hear {count} again that you marked", {
                  count: plural(again, "word"),
                })}
              </button>
            )}
            {state.words.length > 0 ? (
              <>
                {silentOnly && (
                  <p>
                    {withoutAudio
                      ? t(
                          "This language has no audio. Read the words, and tap a word when something is wrong.",
                        )
                      : t(
                          "These words have no audio. Read them, and tap a word when something is wrong.",
                        )}
                  </p>
                )}
                {silent > 0 && silent < state.words.length && (
                  <div className="row middle silent">
                    <span className="muted">
                      {t("{count} without audio, only to read", {
                        count: plural(silent, "word"),
                      })}
                    </span>
                    {selection !== "again" && (
                      <button
                        type="button"
                        className="btn small"
                        onClick={() =>
                          onChoose(selection, { ...filter, sound: "with" })
                        }
                      >
                        {t("Leave them out")}
                      </button>
                    )}
                  </div>
                )}
                <HowItWorks silent={silentOnly} />
                <button
                  type="button"
                  className="btn primary large"
                  onClick={onStart}
                >
                  {goesOn ? t("Go on") : t("Start")} (
                  {plural(state.words.length - state.index, "word")}, {time})
                </button>
              </>
            ) : (
              <p className="huge">
                {selection === "again"
                  ? t("No words to hear again.")
                  : isFiltered(filter)
                    ? t("No open words here. Choose other words.")
                    : t("All words are checked. Thank you!")}
              </p>
            )}
          </div>
          <div>
            {selection !== "again" && (state.marks.size > 0 || waiting > 0) && (
              <section className="panel">
                <h2>{t("From your last visit")}</h2>
                <div className="row">
                  {state.marks.size > 0 && (
                    <button type="button" className="btn" onClick={onRepair}>
                      {t("Repair {count}", {
                        count: plural(state.marks.size, "marked word"),
                      })}
                    </button>
                  )}
                  {waiting > 0 && (
                    <button type="button" className="btn" onClick={onConfirm}>
                      {t("Confirm {count}", {
                        count: plural(waiting, "heard word"),
                      })}
                    </button>
                  )}
                  {waiting > 0 && (
                    <button
                      type="button"
                      className="btn quiet"
                      onClick={() => {
                        session.dismiss(
                          [...state.heard].filter((id) => !state.marks.has(id)),
                        );
                        onChoose(selection); // starts at these words again
                      }}
                    >
                      {t("Do not confirm")}
                    </button>
                  )}
                </div>
              </section>
            )}
            <Choose
              review={review}
              selection={selection}
              filter={filter}
              count={state.words.length}
              onChoose={onChoose}
            />
            <p>
              <a {...link("/decks")}>{t("Or check the cards of a deck")}</a>
            </p>
          </div>
        </div>
      </main>
    </Frame>
  );
}
