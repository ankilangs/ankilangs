import { useCallback, useEffect, useState } from "react";
import { ApiError, get, messageOf, post } from "../lib/api";
import {
  deckName,
  languageName,
  queue,
  useAccount,
  useDecks,
} from "../lib/app";
import { newId } from "../lib/queue";
import { link, usePath } from "../lib/router";
import { plural, when } from "../lib/text";
import type { Change, ChangeDetail } from "../lib/types";
import { ask } from "../ui/Dialog";
import { Frame } from "../ui/Frame";
import { toast } from "../ui/toast";

const PAGE = 200;
const NAMES: Record<string, string> = {
  text: "text",
  ipa: "IPA",
  audio: "audio",
  tts_text: "text for the voice",
  label: "name",
  explanation: "hint for all decks",
  no_own_word: "no own word",
  role: "role",
  excluded_reason: "left out",
  keep_separate: "separate notes",
  notes: "note",
  addition: "hint, added",
  replacement: "hint",
  part_of_speech: "part of speech",
  say_it: "help for the pronunciation",
  also_correct: "also correct",
  value: "text",
};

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
      toast(`Undone: ${change.title}`);
      await load();
    } catch (error) {
      if (error instanceof ApiError && error.code === "conflict") {
        const values = error.errors
          .map((e) => `${NAMES[e.field] ?? e.field}: ${String(e.current)}`)
          .join("; ");
        await ask(
          "Somebody changed it later",
          [{ value: "ok", label: "Close" }],
          <p>
            Undo would remove a newer change. Now it is: {values}. Undo the
            newer change first, or correct the value in the table.
          </p>,
        );
      } else toast(messageOf(error));
    }
  };
  const name = list?.[0]?.name ?? "";
  const undoAll = async () => {
    const answer = await ask(
      `Undo all changes of ${name}?`,
      [{ value: "yes", label: "Undo all", bad: true }],
      <p>Values that somebody else changed later stay as they are.</p>,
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
          `${plural(undone.length, "change")} undone`,
          [{ value: "ok", label: "Close" }],
          <>
            <p>These values changed later, so they stay:</p>
            <ul>
              {skipped.map((s, i) => (
                <li key={i}>
                  {s.title}: {NAMES[s.field] ?? s.field}
                </li>
              ))}
            </ul>
          </>,
        );
      else toast(`${plural(undone.length, "change")} undone`);
    } catch (error) {
      toast(messageOf(error));
    }
  };

  const isAdmin = account.role === "admin";
  return (
    <Frame>
      <main className="page broad">
        <div className="row">
          <h1 className="grow">
            {about
              ? "History"
              : !isAdmin
                ? "Your changes"
                : person
                  ? `Changes of ${name}`
                  : "Changes"}
          </h1>
          {isAdmin && person && !!list?.length && (
            <button
              type="button"
              className="btn"
              onClick={() => void undoAll()}
            >
              Undo all
            </button>
          )}
          {isAdmin && (person || about) && (
            <a className="btn" {...link("/changes")}>
              All changes
            </a>
          )}
        </div>
        {problem && <p role="alert">{problem}</p>}
        {list?.length === 0 && <p>No changes yet.</p>}
        <ol className="changes">
          {list?.map((c) => (
            <li key={c.id} className={c.undone_by ? "undone" : ""}>
              <div className="row">
                <b className="grow">{c.title}</b>
                {c.undone_by ? (
                  <span className="badge">undone</span>
                ) : (
                  (isAdmin || c.account_id === account.id) && (
                    <button
                      type="button"
                      className="btn small"
                      onClick={() => void undo(c)}
                    >
                      Undo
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
                {c.by_agent && " (agent)"} · {when(c.at)}
              </div>
              <Details details={c.details} />
            </li>
          ))}
        </ol>
        {list && !complete && (
          <button
            type="button"
            className="btn"
            onClick={() => void load(list.at(-1)?.number)}
          >
            Older changes
          </button>
        )}
      </main>
    </Frame>
  );
}

function Details({ details }: { details: ChangeDetail[] }) {
  const decks = useDecks();
  if (!details.length) return null;
  const rows = details.map((d, i) => {
    const deck = decks.find((x) => x.id === d.deck);
    const place = [
      d.label || d.word,
      d.locale && languageName(d.locale),
      deck && deckName(deck),
      d.card,
      NAMES[d.field] ?? d.field.replace("_", " "),
    ];
    return (
      <li key={i}>
        {place.filter(Boolean).join(", ")}: <del>{d.old || "–"}</del> →{" "}
        <ins>{d.new || "–"}</ins>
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
