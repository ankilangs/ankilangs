import { tx } from "../i18n/known";
import { plural, t } from "../lib/i18n";
import { useState, type ReactNode } from "react";
import { queue, useAccount } from "../lib/app";
import { link, usePath } from "../lib/router";
import { useStore } from "../lib/store";
import type { Failed } from "../lib/queue";
import { Dialog } from "./Dialog";
import { Icon } from "./Icon";
import { ShortcutsButton, type KeyGroup } from "./Shortcuts";

/** The normal page: navigation at the top. */
export function Frame({
  children,
  full,
  keys = "listen",
}: {
  children: ReactNode;
  /** The page scrolls inside, not as a whole */
  full?: boolean;
  /** Which shortcuts the button shows first */
  keys?: KeyGroup;
}) {
  const account = useAccount();
  const path = usePath();
  const items: [string, string][] = [
    ["/", t("Review")],
    ["/decks", t("Decks")],
  ];
  if (account.role === "admin")
    items.push(
      ["/table", t("Table")],
      ["/changes", t("Changes")],
      ["/feedback", t("Feedback")],
      ["/accounts", t("Accounts")],
    );
  const isHere = (to: string) =>
    to === "/"
      ? path === "/" || path.startsWith("/review")
      : path.startsWith(to);
  return (
    <div className={full ? "full" : ""}>
      <header className="nav">
        <nav aria-label={t("Pages")}>
          {items.map(([to, label]) => (
            <a
              key={to}
              {...link(to)}
              aria-current={isHere(to) ? "page" : undefined}
            >
              {label}
            </a>
          ))}
        </nav>
        <SyncState />
        <ShortcutsButton group={keys} />
        <a
          {...link("/help")}
          className="iconbtn plain"
          aria-label={t("Help")}
          title={t("Help")}
          aria-current={path.startsWith("/help") ? "page" : undefined}
        >
          <Icon name="question" />
        </a>
        <a
          {...link("/profile")}
          className="iconbtn plain"
          aria-label={t("Your profile")}
          title={account.name}
        >
          <Icon name="user" />
        </a>
      </header>
      {children}
    </div>
  );
}

export const Loading = () => (
  <div className="loading" role="status">
    {t("Loading …")}
  </div>
);

/** Shows only what the person must know: not sent, or refused. */
export function SyncState() {
  const { waiting, failed, offline } = useStore(queue.state);
  const [open, setOpen] = useState(false);
  if (failed.length)
    return (
      <>
        <button
          type="button"
          className="btn small bad"
          onClick={() => setOpen(true)}
        >
          {t("{n} not saved", { n: failed.length })}
        </button>
        {open && (
          <FailedDialog failed={failed} onClose={() => setOpen(false)} />
        )}
      </>
    );
  if (offline && waiting.length)
    return (
      <button
        type="button"
        className="btn small"
        title={t(
          "They stay on this device and are sent later. Click to try now.",
        )}
        onClick={() => void queue.flush()}
      >
        {t("{count} waiting", { count: plural(waiting.length, "change") })}
      </button>
    );
  return null;
}

function FailedDialog({
  failed,
  onClose,
}: {
  failed: Failed[];
  onClose: () => void;
}) {
  return (
    <Dialog title={t("Not saved")} onClose={onClose} wide>
      <div className="stack">
        {failed.map(({ change, errors }) => {
          const conflicts = errors.filter((e) => e.code === "conflict");
          const canForce =
            conflicts.length === errors.length &&
            errors.every((e) => e.op !== null && e.field === "text");
          return (
            <section key={change.id} className="panel">
              <h3>{tx(change.title)}</h3>
              {errors.map((e, i) => (
                <p key={i}>
                  {e.code === "conflict"
                    ? t(
                        "Somebody changed it in the meantime. Now it is: {value}",
                        { value: show(e.current) },
                      )
                    : tx(e.message)}
                </p>
              ))}
              <div className="row">
                {canForce && (
                  <button
                    type="button"
                    className="btn"
                    onClick={() =>
                      queue.tryAgain(
                        change.id,
                        change.ops.map((op, i) => {
                          const error = errors.find((e) => e.op === i);
                          return error ? { ...op, old: error.current } : op;
                        }),
                      )
                    }
                  >
                    {t("Use my text")}
                  </button>
                )}
                <button
                  type="button"
                  className="btn"
                  onClick={() => queue.discard(change.id)}
                >
                  {canForce ? t("Keep the new value") : t("Discard my change")}
                </button>
              </div>
            </section>
          );
        })}
        {failed.length === 0 && <p>{t("Everything is saved.")}</p>}
        <button type="button" className="btn primary" onClick={onClose}>
          {t("Close")}
        </button>
      </div>
    </Dialog>
  );
}

const show = (value: unknown): string =>
  typeof value === "string" && value ? `“${value}”` : t("empty or deleted");
