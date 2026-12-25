import { useState } from "react";
import { change, textIn, useAccount } from "../lib/app";
import { useStore } from "../lib/store";
import { plural } from "../lib/text";
import type { Op, Review } from "../lib/types";
import { confirmOps, groups, type ReviewSession } from "./session";

const WORDS_PER_CHANGE = 40;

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
  const { words, heard, marks } = useStore(session.state);
  const account = useAccount();
  const asksIpa = account.can_read_ipa && showIpa;
  const [ipa, setIpa] = useState(false);
  const [confirmed, setConfirmed] = useState(0);
  const open = words.filter((w) => heard.has(w.id) && !marks.has(w.id));
  const marked = words.filter((w) => marks.has(w.id));

  const confirm = () => {
    for (const group of groups(open, WORDS_PER_CHANGE)) {
      const ops = group.flatMap((w) => confirmOps(w, asksIpa && ipa));
      change(`${plural(group.length, "word")} checked`, ops, { partial: true });
    }
    session.done(open.map((w) => w.id));
    setConfirmed((n) => n + open.length);
  };
  const leave = () => {
    const ops: Op[] = marked.map((w) => ({
      op: "open_issue",
      kind: "unclear",
      word: w.id,
    }));
    change(`${plural(marked.length, "word")} marked`, ops, { partial: true });
    session.done(marked.map((w) => w.id));
  };

  return (
    <main className="page">
      {open.length > 0 ? (
        <>
          <p className="huge">
            {plural(open.length + marked.length, "word")} heard, {marked.length}{" "}
            marked.
          </p>
          <p>
            You did not mark the other words. Are they right: the text, the
            sound and the meaning?
          </p>
          {asksIpa && (
            <label className="check">
              <input
                type="checkbox"
                checked={ipa}
                onChange={(e) => setIpa(e.target.checked)}
              />
              I also read the IPA, and it is right
            </label>
          )}
          <button type="button" className="btn primary rec" onClick={confirm}>
            Yes, confirm the {marked.length > 0 && "other "}
            {open.length}
          </button>
        </>
      ) : (
        <p className="huge" role="status">
          {confirmed
            ? `Thank you! ${plural(confirmed, "word")} confirmed.`
            : "Nothing to confirm."}
        </p>
      )}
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
            <button type="button" className="btn primary" onClick={onRepair}>
              Say what is wrong
            </button>
            <button type="button" className="btn" onClick={leave}>
              Leave them to the admin
            </button>
          </div>
        </section>
      )}
      <button type="button" className="btn" onClick={onMore}>
        Listen to more words
      </button>
      {open.length === 0 && marked.length === 0 && (
        <button type="button" className="btn" onClick={onEnd}>
          Finish
        </button>
      )}
    </main>
  );
}
