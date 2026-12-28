import { tx } from "../i18n/known";
import { listOf, msg, plural, t } from "../lib/i18n";
import { useCallback, useEffect, useState } from "react";
import { ApiError, get, messageOf, post } from "../lib/api";
import {
  deckName,
  languageName,
  queue,
  useAccount,
  saveSettings,
  useDecks,
  useSettings,
} from "../lib/app";
import { newId } from "../lib/queue";
import { link, usePath } from "../lib/router";
import { when } from "../lib/text";
import type { Change, ChangeAbout, ChangeDetail } from "../lib/types";
import { audioPath, playSound } from "../review/player";
import { ask } from "../ui/Dialog";
import { Frame } from "../ui/Frame";
import { toast } from "../ui/toast";

const PAGE = 200;
const NAMES: Record<string, string> = {
  text: msg("text"),
  ipa: msg("IPA"),
  audio: msg("audio"),
  tts_text: msg("text for the voice"),
  label: msg("name"),
  explanation: msg("hint for all decks"),
  no_own_word: msg("no own word"),
  role: msg("role"),
  excluded_reason: msg("left out"),
  keep_separate: msg("separate notes"),
  notes: msg("note"),
  addition: msg("hint, added"),
  replacement: msg("hint"),
  part_of_speech: msg("part of speech"),
  say_it: msg("help for the pronunciation"),
  also_correct: msg("also correct"),
  value: msg("text"),
};

const nameOf = (field: string): string =>
  t(NAMES[field] ?? field.replace("_", " "));

export default function ChangesPage() {
  const account = useAccount();
  const url = new URL(usePath(), location.origin);
  const person = url.searchParams.get("account") ?? "";
  const about = url.searchParams.get("about") ?? "";
  const [list, setList] = useState<Change[]>();
  const [problem, setProblem] = useState("");
  const [complete, setComplete] = useState(false);

  const load = useCallback(
    async (before?: number) => {
      const query = new URLSearchParams();
      if (person) query.set("account", person);
      if (about) query.set("about", about);
      if (before) query.set("before", String(before));
      try {
        await queue.flush();
        const next = await get<Change[]>(`/api/changes?${query}`);
        setComplete(next.length < PAGE);
        setList((old) => (before ? [...(old ?? []), ...next] : next));
      } catch (error) {
        setProblem(messageOf(error));
      }
    },
    [person, about],
  );
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- it waits for the server first
    void load();
  }, [load]);

  const undo = async (change: Change) => {
    try {
      await post(`/api/changes/${change.id}/undo`, { id: newId() });
      toast(t("Undone: {title}", { title: tx(change.title) }));
      await load();
    } catch (error) {
      if (error instanceof ApiError && error.code === "conflict") {
        const values = error.errors
          .map((e) => `${nameOf(e.field)}: ${String(e.current)}`)
          .join("; ");
        await ask(
          t("Somebody changed it later"),
          [{ value: "ok", label: t("Close") }],
          <p>
            {t(
              "Undo would remove a newer change. Now it is: {values}. Undo the newer change first, or correct the value in the table.",
              { values },
            )}
          </p>,
        );
      } else toast(messageOf(error));
    }
  };
  const name = list?.[0]?.name ?? "";
  const undoAll = async () => {
    const answer = await ask(
      t("Undo all changes of {name}?", { name }),
      [{ value: "yes", label: t("Undo all"), bad: true }],
      <p>{t("Values that somebody else changed later stay as they are.")}</p>,
    );
    if (!answer) return;
    try {
      const { undone, skipped } = await post<{
        undone: string[];
        skipped: { title: string; field: string }[];
      }>(`/api/accounts/${person}/undo`, { id: newId() });
      await load();
      if (skipped.length)
        await ask(
          t("{count} undone", { count: plural(undone.length, "change") }),
          [{ value: "ok", label: t("Close") }],
          <>
            <p>{t("These values changed later, so they stay:")}</p>
            <ul>
              {skipped.map((s, i) => (
                <li key={i}>
                  {tx(s.title)}: {nameOf(s.field)}
                </li>
              ))}
            </ul>
          </>,
        );
      else
        toast(t("{count} undone", { count: plural(undone.length, "change") }));
    } catch (error) {
      toast(messageOf(error));
    }
  };

  const isAdmin = account.role === "admin";
  // The list of one person or one word is a history: it is always complete.
  const canRead = isAdmin && !person && !about;
  const read = useSettings().changes_read ?? 0;
  const [showsRead, setShowsRead] = useState(false);
  const hidesRead = canRead && !showsRead;
  const fresh = list?.filter((c) => c.number > read) ?? [];
  const shown = hidesRead ? fresh : list;
  // The older ones on the server are all read.
  const allFreshLoaded = complete || fresh.length < (list?.length ?? 0);
  const markRead = (number: number) => {
    saveSettings({ changes_read: number });
    toast("Marked as read", [
      t("Undo"),
      () => saveSettings({ changes_read: read }),
    ]);
  };
  return (
    <Frame>
      <main className="page broad">
        <div className="row">
          <h1 className="grow">
            {about
              ? t("History")
              : !isAdmin
                ? t("Your changes")
                : person
                  ? t("Changes of {name}", { name })
                  : t("Changes")}
          </h1>
          {isAdmin && person && !!list?.length && (
            <button
              type="button"
              className="btn"
              onClick={() => void undoAll()}
            >
              {t("Undo all")}
            </button>
          )}
          {canRead && !!fresh.length && (
            <button
              type="button"
              className="btn"
              onClick={() => markRead(fresh[0]?.number ?? read)}
            >
              Mark all as read
            </button>
          )}
          {isAdmin && (person || about) && (
            <a className="btn" {...link("/changes")}>
              {t("All changes")}
            </a>
          )}
        </div>
        {problem && <p role="alert">{problem}</p>}
        {list?.length === 0 && <p>{t("No changes yet.")}</p>}
        {hidesRead && !!list?.length && !fresh.length && (
          <p>No new changes. You read all of them.</p>
        )}
        <ol className="changes">
          {shown?.map((c, i) => (
            <li key={c.id} className={c.undone_by ? "undone" : ""}>
              <div className="row">
                <b className="grow">{tx(c.title)}</b>
                {canRead && i > 0 && c.number > read && (
                  <button
                    type="button"
                    className="btn small quiet"
                    title="Marks this change and all older ones as read"
                    onClick={() => markRead(c.number)}
                  >
                    Read up to here
                  </button>
                )}
                {c.undone_by ? (
                  <span className="badge">{t("undone")}</span>
                ) : (
                  (isAdmin || c.account_id === account.id) && (
                    <button
                      type="button"
                      className="btn small"
                      onClick={() => void undo(c)}
                    >
                      {t("Undo")}
                    </button>
                  )
                )}
              </div>
              <div className="muted">
                {isAdmin ? (
                  <a {...link(`/changes?account=${c.account_id}`)}>{c.name}</a>
                ) : (
                  c.name
                )}
                {c.by_agent && ` (${t("agent")})`} · {when(c.at)}
              </div>
              <About about={c.about} />
              <Details details={c.details} />
            </li>
          ))}
        </ol>
        {hidesRead && allFreshLoaded && fresh.length < (list?.length ?? 0) && (
          <button
            type="button"
            className="btn"
            onClick={() => setShowsRead(true)}
          >
            Show the changes that you read
          </button>
        )}
        {list && !complete && !(hidesRead && allFreshLoaded) && (
          <button
            type="button"
            className="btn"
            onClick={() => void load(list.at(-1)?.number)}
          >
            {t("Older changes")}
          </button>
        )}
      </main>
    </Frame>
  );
}

const ASPECTS: Record<string, string> = {
  word: msg("text"),
  audio: msg("audio"),
  ipa: msg("IPA"),
  card: msg("card"),
};
const ISSUES: Record<string, string> = {
  text: msg("the text is wrong"),
  audio: msg("the audio is wrong"),
  concept: msg("another meaning"),
  unclear: msg("something is wrong"),
  comment: msg("comment"),
};

/** Everything that this person checked, marked or commented, to decide about an undo */
function About({ about }: { about: ChangeAbout[] }) {
  const decks = useDecks();
  if (!about.length) return null;
  const rows = about.map((a, i) => {
    const deck = decks.find((d) => d.id === a.deck);
    const place = [
      a.word && a.label,
      a.locale && languageName(a.locale),
      deck && deckName(deck),
    ].filter(Boolean);
    const what =
      a.kind === "checked"
        ? t("checked: {parts}", {
            parts: listOf(a.aspects.map((x) => t(ASPECTS[x] ?? x))),
          })
        : a.kind === "closed"
          ? t("closed: {what}", { what: t(ISSUES[a.issue] ?? a.issue) })
          : t(ISSUES[a.issue] ?? a.issue);
    const name = a.word || a.label;
    return (
      <li key={i}>
        {deck && a.note ? (
          <a {...link(`/n/${deck.id}/${a.note}`)}>{name}</a>
        ) : (
          <b>{name || t("Deck")}</b>
        )}
        {a.audio && <Play name={a.audio} />}
        {place.length > 0 && ` (${place.join(", ")})`}: {what}
        {a.text && <q className="plaintext">{a.text}</q>}
      </li>
    );
  });
  if (rows.length <= 3) return <ul>{rows}</ul>;
  const names = about.map((a) => a.word || a.label);
  return (
    <details>
      <summary>
        {names.slice(0, 5).join(", ")}
        {names.length > 5 && ` … (${names.length})`}
      </summary>
      <ul>{rows}</ul>
    </details>
  );
}

const Play = ({ name }: { name: string }) => (
  <button
    type="button"
    className="btn small quiet"
    aria-label={t("Play")}
    title={name}
    onClick={() => playSound(audioPath(name)).catch((e) => toast(messageOf(e)))}
  >
    ▶
  </button>
);

/** A recording is a button: its file name says nothing. */
const Value = ({ field, value }: { field: string; value: string | number }) =>
  value && /^audio/.test(field) ? <Play name={String(value)} /> : value || "–";

function Details({ details }: { details: ChangeDetail[] }) {
  const decks = useDecks();
  if (!details.length) return null;
  const rows = details.map((d, i) => {
    const deck = decks.find((x) => x.id === d.deck);
    const place = [
      d.label || d.word,
      d.locale && languageName(d.locale),
      deck && deckName(deck),
      tx(d.card),
      nameOf(d.field),
    ];
    return (
      <li key={i}>
        {place.filter(Boolean).join(", ")}:{" "}
        <del>
          <Value field={d.field} value={d.old} />
        </del>{" "}
        →{" "}
        <ins>
          <Value field={d.field} value={d.new} />
        </ins>
      </li>
    );
  });
  if (rows.length <= 3) return <ul>{rows}</ul>;
  return (
    <details>
      <summary>{plural(rows.length, "value")}</summary>
      <ul>{rows}</ul>
    </details>
  );
}
