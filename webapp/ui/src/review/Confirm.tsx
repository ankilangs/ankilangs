import { number, plural, rich, t } from "../lib/i18n";
import { useEffect, useState } from "react";
import { change, textIn, redoChange, undoChange, useAccount } from "../lib/app";
import { useStore } from "../lib/store";
import type { Op, Review } from "../lib/types";
import { HelpTip } from "../ui/HelpTip";
import { useKeys } from "../ui/keys";
import {
  clearMessages,
  MessageLine,
  redoLast,
  toastUndo,
  undoLast,
} from "../ui/toast";
import { offerUndo, sayMarks, someWords } from "./handled";
import { Steps } from "./Steps";
import {
  confirmOps,
  groups,
  type Handled,
  type ReviewSession,
} from "./session";

const WORDS_PER_CHANGE = 40;
// The titles of changes are in English, see `KNOWN`.

/** One click at the end: all heard words without a mark are right. */
export function Confirm({
  session,
  review,
  showIpa,
  onRepair,
  onMore,
  onEnd,
}: {
  session: ReviewSession;
  review: Review;
  showIpa: boolean;
  onRepair: () => void;
  onMore: () => void;
  onEnd: () => void;
}) {
  const { words, heard, marks, handled } = useStore(session.state);
  const account = useAccount();
  const asksIpa = account.can_read_ipa && showIpa;
  const [ipa, setIpa] = useState(false);
  const [confirmed, setConfirmed] = useState(0);
  const open = words.filter((w) => heard.has(w.id) && !marks.has(w.id));
  const marked = words.filter((w) => marks.has(w.id));

  const fixed = handled.filter((h) => h.result !== "right");
  useEffect(() => clearMessages, []);
  useKeys({ undo: undoLast, redo: redoLast });

  const confirm = () => {
    const changes: string[] = [];
    for (const group of groups(open, WORDS_PER_CHANGE)) {
      const ops = group.flatMap((w) => confirmOps(w, asksIpa && ipa));
      const title =
        group.length === 1 ? "1 word checked" : `${group.length} words checked`;
      changes.push(change(title, ops, { partial: true }));
    }
    const ids = open.map((w) => w.id);
    session.done(ids);
    setConfirmed((n) => n + ids.length);
    toastUndo(
      `${t("{count} confirmed", { count: plural(ids.length, "word") })}: ${someWords(open)}`,
      async () => {
        for (const id of [...changes].reverse()) await undoChange(id);
        session.bringBack(ids);
        setConfirmed((n) => n - ids.length);
      },
      async () => {
        for (const id of changes) await redoChange(id);
        session.done(ids);
        setConfirmed((n) => n + ids.length);
      },
    );
  };
  const leave = () => {
    const ops: Op[] = marked.map((w) => ({
      op: "open_issue",
      kind: "unclear",
      word: w.id,
    }));
    const id = change(
      marked.length === 1 ? "1 word marked" : `${marked.length} words marked`,
      ops,
      { partial: true },
    );
    session.handle(marked, "sent", [id]);
  };

  const dismiss = () => {
    const ids = open.map((w) => w.id);
    session.dismiss(ids);
    toastUndo(
      `${t("{count} not confirmed", { count: plural(ids.length, "word") })}: ${someWords(open)}`,
      () => Promise.resolve(session.bringBack(ids)),
      () => Promise.resolve(session.dismiss(ids)),
    );
  };
  const removeMarks = () => {
    const ids = marked.map((w) => w.id);
    const wasHeard = ids.filter((id) => heard.has(id));
    session.dismiss(ids);
    toastUndo(
      `${t("Marks removed")}: ${someWords(marked)}`,
      () => Promise.resolve(session.bringBack(wasHeard, ids)),
      () => Promise.resolve(session.dismiss(ids)),
    );
  };

  return (
    <main className={`page ${marked.length + handled.length ? "double" : ""}`}>
      <Steps now={3} />
      <div
        className={
          marked.length + handled.length ? "columns ending" : "columns one"
        }
      >
        <div>
          {open.length > 0 ? (
            <>
              <p className="huge">
                {t("{count} heard, {n} marked.", {
                  count: plural(
                    open.length + marked.length + fixed.length,
                    "word",
                  ),
                  n: marked.length + fixed.length,
                })}
              </p>
              <p>
                {t(
                  "You did not mark the other words. Are they right: the text, the sound and the meaning?",
                )}{" "}
                <HelpTip about={t("what happens when you confirm")}>
                  <p>
                    {rich(
                      "<b>Yes:</b> the words count as checked. Say yes only if you really listened.",
                    )}
                  </p>
                  <p>
                    {rich(
                      "<b>No:</b> the words stay open and come again. For example, if they only played in the background.",
                    )}
                  </p>
                </HelpTip>
              </p>
              {asksIpa && (
                <label className="check">
                  <input
                    type="checkbox"
                    checked={ipa}
                    onChange={(e) => setIpa(e.target.checked)}
                  />
                  {t("I also read the IPA, and it is right")}
                </label>
              )}
              <div className="answers">
                <button type="button" className="btn primary" onClick={confirm}>
                  {marked.length + fixed.length
                    ? t("Yes, confirm the other {n}", { n: open.length })
                    : t("Yes, confirm the {n}", { n: open.length })}
                </button>
                <button type="button" className="btn" onClick={dismiss}>
                  {t("No, don't confirm")}
                </button>
              </div>
            </>
          ) : (
            <p className="huge" role="status">
              {confirmed
                ? t("Thank you! {count} confirmed.", {
                    count: plural(confirmed, "word"),
                  })
                : fixed.length
                  ? t("Thank you! No other words to confirm.")
                  : t("Nothing to confirm.")}
            </p>
          )}
          <MessageLine />
        </div>
        {marked.length + handled.length > 0 && (
          <div>
            {marked.length > 0 && (
              <section className="panel">
                <h2>{plural(marked.length, "marked word")}</h2>
                <ul className="summary">
                  {marked.map((w) => (
                    <li key={w.id}>
                      <span {...textIn(review.locale)}>{w.text}</span>
                    </li>
                  ))}
                </ul>
                <div className="row">
                  <button
                    type="button"
                    className="btn primary"
                    onClick={onRepair}
                  >
                    {t("Say what is wrong")}
                  </button>
                  <button type="button" className="btn" onClick={leave}>
                    {t("Leave them to the admin")}
                  </button>
                  <button
                    type="button"
                    className="btn quiet"
                    onClick={removeMarks}
                  >
                    {t("Remove the marks")}
                  </button>
                </div>
              </section>
            )}
            {handled.length > 0 && (
              <Finished
                session={session}
                handled={handled}
                locale={review.locale}
              />
            )}
          </div>
        )}
        <div className="answers">
          <button type="button" className="btn" onClick={onMore}>
            {t("Continue with review")}
          </button>
          {open.length === 0 && marked.length === 0 && (
            <button type="button" className="btn" onClick={onEnd}>
              {t("Finish")}
            </button>
          )}
        </div>
      </div>
    </main>
  );
}

const outcome = ({ result }: Handled): string =>
  result === "sent"
    ? t("sent to the admin")
    : result === "right"
      ? t("not marked any more")
      : t("corrected");

/** So many lines without a click. With one more, the button would not save room. */
const SHORT = 5;

/** What happened with the marked words, so that nobody thinks that they are lost */
function Finished({
  session,
  handled,
  locale,
}: {
  session: ReviewSession;
  handled: readonly Handled[];
  locale: string;
}) {
  const [all, setAll] = useState(false);
  // The newest first: a mistake is most often there.
  const words = [...handled].reverse();
  const short = !all && words.length > SHORT + 1;
  return (
    <section className="panel" aria-label={t("Your marked words")}>
      <h2>
        {t("Your marked words")}{" "}
        <span className="muted">{number(words.length)}</span>
      </h2>
      <ul className="finished">
        {words.slice(0, short ? SHORT : undefined).map((one) => (
          <li key={one.word.id}>
            <b {...textIn(locale)}>{one.word.text}</b>
            <span className="muted">{outcome(one)}</span>
            <button
              type="button"
              className="btn small"
              aria-label={t("Undo: {change}", { change: one.word.text })}
              onClick={() => {
                offerUndo(
                  session,
                  `${one.word.text}: ${outcome(one)}`,
                  one.changes,
                  sayMarks([{ word: one.word, marked: true }]),
                );
                undoLast();
              }}
            >
              {t("Undo")}
            </button>
          </li>
        ))}
      </ul>
      {short && (
        <button type="button" className="btn" onClick={() => setAll(true)}>
          {t("Show all {n}", { n: words.length })}
        </button>
      )}
    </section>
  );
}
