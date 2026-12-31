import { tx } from "../i18n/known";
import { listOf, msg, number, plural, t, uiLanguage } from "../lib/i18n";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ApiError, get, messageOf, post } from "../lib/api";
import {
  deckName,
  languageName,
  queue,
  useAccount,
  useDecks,
  useLanguages,
  saveSettings,
  useSettings,
} from "../lib/app";
import { newId } from "../lib/queue";
import { go, link, usePath } from "../lib/router";
import { when } from "../lib/text";
import type {
  Change,
  ChangeAbout,
  ChangeDetail,
  ChangeGroup,
  ChangePage,
  Deck,
} from "../lib/types";
import { audioPath, playSound } from "../review/player";
import { ask } from "../ui/Dialog";
import { Frame } from "../ui/Frame";
import { useKeys } from "../ui/keys";
import { Key } from "../ui/Shortcuts";
import {
  MessageLine,
  toast,
  toastError,
  redoLast,
  toastUndo,
  undoLast,
} from "../ui/toast";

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

type Listed = ChangeGroup["changes"][number];

/** One line of the table: one value that changed, or one mark */
interface Line {
  name: string;
  to: string;
  audio: string;
  place: string;
  what: string;
  old?: string | number;
  next?: string | number;
  field?: string;
  text?: string;
}

/** What the keys work with: a change, or all checks of a group */
type Item =
  | { kind: "change"; key: string; change: Listed; lines: Line[] }
  | { kind: "checks"; key: string; changes: Listed[] };

const isUndo = (change: Change) => change.title.startsWith("Undo");

function itemsOf(group: ChangeGroup, decks: Deck[]): Item[] {
  const checks = group.changes.filter((c) => c.only_checks && !c.undone_by);
  const items: Item[] = group.changes
    .filter((c) => !checks.includes(c))
    .map((change) => ({
      kind: "change",
      key: change.id,
      change,
      lines: linesOf(change, decks),
    }));
  // Checks need no second look, so they do not hide the corrections.
  if (checks.length)
    items.push({
      kind: "checks",
      key: `checks ${group.number}`,
      changes: checks,
    });
  return items;
}

function linesOf(change: Change, decks: Deck[]): Line[] {
  const lines = [
    ...change.about.map((a) => aboutLine(a, decks)),
    ...change.details.map((d) => detailLine(d, decks)),
  ];
  if (lines.length && !isUndo(change)) return lines;
  const title = { name: tx(change.title), to: "", audio: "" };
  return [{ ...title, place: "", what: "" }, ...lines];
}

function aboutLine(a: ChangeAbout, decks: Deck[]): Line {
  const deck = decks.find((d) => d.id === a.deck);
  const issue = t(ISSUES[a.issue] ?? a.issue);
  return {
    name: a.word || a.label || t("Deck"),
    to:
      deck && a.note
        ? `/n/${deck.id}/${a.note}`
        : tableLink(a.note.split("-").find((x) => x.startsWith("c"))),
    audio: a.audio,
    place: placeOf(a.word && a.label, a.locale, deck),
    what:
      a.kind === "checked"
        ? t("checked: {parts}", {
            parts: listOf(a.aspects.map((x) => t(ASPECTS[x] ?? x))),
          })
        : a.kind === "closed"
          ? t("closed: {what}", { what: issue })
          : issue,
    text: a.text,
  };
}

function detailLine(d: ChangeDetail, decks: Deck[]): Line {
  const deck = decks.find((x) => x.id === d.deck);
  return {
    name: d.word || d.label,
    to: tableLink(d.concept),
    audio: "",
    place: placeOf(d.word && d.label, d.locale, deck, tx(d.card)),
    what: nameOf(d.field),
    field: d.field,
    old: d.old,
    next: d.new,
  };
}

const tableLink = (concept?: string): string =>
  concept ? `/table?concept=${concept}` : "";
const placeOf = (
  label: string,
  locale: string,
  deck?: Deck,
  card?: string,
): string =>
  [label, locale && languageName(locale), deck && deckName(deck), card]
    .filter(Boolean)
    .join(", ");

const KIND: [string, string][] = [
  ["", msg("Everything")],
  ["changes", msg("Corrections and other changes")],
  ["marks", msg("Marks and comments")],
  ["checks", msg("Only checks")],
];
const BY: [string, string][] = [
  ["", "People and agents"],
  ["people", "Only people"],
  ["agents", "Only agents"],
];

export default function ChangesPage() {
  const account = useAccount();
  const decks = useDecks();
  const languages = useLanguages();
  const url = new URL(usePath(), location.origin);
  const person = url.searchParams.get("account") ?? "";
  const about = url.searchParams.get("about") ?? "";
  const isAdmin = account.role === "admin";
  // The list of one person or one word is a history: it is always complete.
  const canRead = isAdmin && !person && !about;
  const read = useSettings().changes_read ?? 0;
  const [showsRead, setShowsRead] = useState(false);
  const after = canRead && !showsRead ? read : 0;

  const [filter, setFilter] = useState({ locale: "", kind: "", by: "" });
  const [page, setPage] = useState<ChangePage>();
  const [problem, setProblem] = useState("");
  /** Where each page before this one started, and this one */
  const [starts, setStarts] = useState([0]);
  const cursor = starts.at(-1) ?? 0;
  const [current, setCurrent] = useState("");
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  const box = useRef<HTMLDivElement>(null);

  const load = useCallback(
    async (before: number) => {
      const query = new URLSearchParams(
        Object.entries({ account: person, about, ...filter }).filter(
          ([, value]) => value,
        ),
      );
      if (after) query.set("after", String(after));
      if (before) query.set("before", String(before));
      try {
        await queue.flush();
        setPage(await get<ChangePage>(`/api/changes/groups?${query}`));
        setProblem("");
      } catch (error) {
        setProblem(messageOf(error));
      }
    },
    [person, about, filter, after],
  );
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- it waits for the server first
    void load(cursor);
  }, [load, cursor]);

  const groups = useMemo(
    () =>
      (page?.groups ?? []).map((group) => ({
        group,
        items: itemsOf(group, decks),
      })),
    [page, decks],
  );
  const all = groups.flatMap((g) => g.items);
  const index = Math.max(
    0,
    all.findIndex((i) => i.key === current),
  );
  // Without a selection, a key does nothing: C would mark everything as read.
  const item = current ? all[index] : undefined;

  const turn = (next: number[]) => {
    setStarts(next);
    setCurrent("");
    box.current?.scrollTo(0, 0);
  };
  const change = (next: Partial<typeof filter>) => {
    setFilter({ ...filter, ...next });
    turn([0]);
  };
  const select = (i: number) => {
    const next = all[i];
    if (!next) return;
    setCurrent(next.key);
    box.current
      ?.querySelector(`[data-key="${next.key}"]`)
      ?.scrollIntoView({ block: "nearest" });
  };
  const toggle = (key: string) => {
    const next = new Set(open);
    if (!next.delete(key)) next.add(key);
    setOpen(next);
  };

  const undo = async (change: Change) => {
    try {
      await post(`/api/changes/${change.id}/undo`, { id: newId() });
      await load(cursor);
      toast(t("Undone: {title}", { title: tx(change.title) }));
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
      } else toastError(error);
    }
  };
  const name = page?.groups[0]?.name ?? "";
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
      await load(cursor);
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
      toastError(error);
    }
  };

  const markRead = (upTo: number) => {
    saveSettings({ changes_read: upTo });
    turn([0]);
    toastUndo(
      "Marked as read",
      () => {
        saveSettings({ changes_read: read });
        return Promise.resolve();
      },
      () => {
        saveSettings({ changes_read: upTo });
        return Promise.resolve();
      },
    );
  };
  const askUndo = async (c: Listed) => {
    const answer = await ask(
      t("Undo this change?"),
      [{ value: "yes", label: t("Undo"), bad: true }],
      <p>
        {tx(c.title)} ({c.name})
      </p>,
    );
    if (answer) await undo(c);
  };
  const mayUndo = (c: Change) =>
    !c.undone_by && (isAdmin || c.account_id === account.id);
  useKeys({
    next: () => select(index + (current ? 1 : 0)),
    back: () => select(index - 1),
    undo: undoLast,
    redo: redoLast,
    open: () => {
      if (item?.kind === "checks") return toggle(item.key);
      const to = item?.lines.find((l) => l.to)?.to;
      if (to) go(to);
    },
    play: () => {
      const files =
        item?.kind === "change"
          ? item.lines.map((l) => soundOf(l) || l.audio)
          : [];
      const file = files.find(Boolean);
      if (file) playSound(audioPath(file)).catch(toastError);
    },
    wrong: () => {
      if (item?.kind === "change" && mayUndo(item.change))
        void askUndo(item.change);
    },
    ...(canRead &&
      !showsRead && {
        right: () => {
          if (item)
            markRead(
              item.kind === "change"
                ? item.change.number
                : (item.changes[0]?.number ?? read),
            );
        },
      }),
  });

  const isFiltered = !!(filter.locale || filter.kind || filter.by);
  return (
    <Frame full keys="changes">
      <div className="tools changetools">
        <h1>
          {about
            ? t("History")
            : !isAdmin
              ? t("Your changes")
              : person
                ? t("Changes of {name}", { name })
                : t("Changes")}
        </h1>
        <select
          aria-label={t("Language")}
          value={filter.locale}
          onChange={(e) => change({ locale: e.target.value })}
        >
          <option value="">{t("All languages")}</option>
          {languages.map((l) => (
            <option key={l.locale} value={l.locale}>
              {languageName(l.locale)}
            </option>
          ))}
        </select>
        <select
          aria-label={t("What")}
          value={filter.kind}
          onChange={(e) => change({ kind: e.target.value })}
        >
          {KIND.map(([key, label]) => (
            <option key={key} value={key}>
              {t(label)}
            </option>
          ))}
        </select>
        {isAdmin && (
          <select
            aria-label="Who"
            value={filter.by}
            onChange={(e) => change({ by: e.target.value })}
          >
            {BY.map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        )}
        <span className="grow" />
        {isAdmin && person && all.length > 0 && (
          <button
            type="button"
            className="btn small"
            onClick={() => void undoAll()}
          >
            {t("Undo all")}
          </button>
        )}
        {canRead && !showsRead && !isFiltered && !cursor && all.length > 0 && (
          <button
            type="button"
            className="btn small"
            onClick={() => markRead(page?.groups[0]?.number ?? read)}
          >
            Mark all as read
          </button>
        )}
        {canRead && read > 0 && (
          <button
            type="button"
            className="btn small"
            onClick={() => {
              setShowsRead(!showsRead);
              turn([0]);
            }}
          >
            {showsRead
              ? "Hide the changes that you read"
              : "Show the changes that you read"}
          </button>
        )}
        {isAdmin && (person || about) && (
          <a className="btn small" {...link("/changes")}>
            {t("All changes")}
          </a>
        )}
      </div>
      <div className="changebox" ref={box}>
        {problem && <p role="alert">{problem}</p>}
        {page && !all.length && (
          <p className="empty">
            {isFiltered || cursor
              ? t("No changes here.")
              : after
                ? "No new changes. You read all of them."
                : t("No changes yet.")}
          </p>
        )}
        {groups.map(({ group, items }) => (
          <section key={group.number} className="changegroup">
            <h2>
              {isAdmin ? (
                <a {...link(`/changes?account=${group.account_id}`)}>
                  {group.name}
                </a>
              ) : (
                group.name
              )}
              {group.by_agent && ` (${t("agent")})`}
              <span className="muted">
                {when(group.from)}
                {time(group.from) !== time(group.to) && ` – ${time(group.to)}`}
                {" · "}
                {plural(group.changes.length + group.more, "change")}
                {group.more > 0 &&
                  `. ${t("The oldest {n} are not shown.", { n: number(group.more) })}`}
              </span>
            </h2>
            <ul className="changes">
              {items.map((i) => (
                <li
                  key={i.key}
                  data-key={i.key}
                  aria-current={i.key === current || undefined}
                  className={
                    i.kind === "change" && i.change.undone_by ? "undone" : ""
                  }
                  onClick={() => setCurrent(i.key)}
                >
                  {i.kind === "checks" ? (
                    <Checks
                      changes={i.changes}
                      decks={decks}
                      isOpen={open.has(i.key)}
                      onToggle={() => toggle(i.key)}
                      onUndo={(c) => void askUndo(c)}
                    />
                  ) : (
                    <>
                      <time dateTime={i.change.at} title={tx(i.change.title)}>
                        {time(i.change.at)}
                      </time>
                      <Lines
                        lines={i.lines}
                        isOpen={open.has(i.key)}
                        onToggle={() => toggle(i.key)}
                      />
                      <span className="changeactions">
                        {i.change.undone_by ? (
                          <span className="badge">{t("undone")}</span>
                        ) : (
                          mayUndo(i.change) && (
                            <button
                              type="button"
                              className="btn small quiet"
                              onClick={() => void undo(i.change)}
                            >
                              {t("Undo")}
                              {i.key === current && (
                                <>
                                  {" "}
                                  <Key action="wrong" />
                                </>
                              )}
                            </button>
                          )
                        )}
                        {canRead && !showsRead && (
                          <button
                            type="button"
                            className="btn small quiet"
                            title="Marks this change and all older ones as read"
                            onClick={() => markRead(i.change.number)}
                          >
                            Read up to here
                            {i.key === current && (
                              <>
                                {" "}
                                <Key action="right" />
                              </>
                            )}
                          </button>
                        )}
                      </span>
                    </>
                  )}
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      <footer className="bottom">
        <button
          type="button"
          className="btn"
          disabled={starts.length < 2}
          onClick={() => turn(starts.slice(0, -1))}
        >
          {t("Newer")}
        </button>
        <div className="middle">
          <MessageLine />
        </div>
        <button
          type="button"
          className="btn"
          disabled={!page?.next}
          onClick={() => page?.next && turn([...starts, page.next])}
        >
          {t("Older")}
        </button>
      </footer>
    </Frame>
  );
}

const time = (at: string): string =>
  new Date(at).toLocaleTimeString(
    uiLanguage() === "en" ? undefined : uiLanguage(),
    { timeStyle: "short" },
  );
/** The new recording, if this line is about one */
const soundOf = (line: Line): string =>
  line.field && /^audio/.test(line.field) ? String(line.next || "") : "";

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

const SHOWN = 3;

function Lines({
  lines,
  isOpen,
  onToggle,
}: {
  lines: Line[];
  isOpen: boolean;
  onToggle: () => void;
}) {
  const shown = isOpen ? lines : lines.slice(0, SHOWN);
  return (
    <div className="changelines">
      {shown.map((l, i) => (
        <div key={i} className="changeline">
          <span>
            {l.to ? <a {...link(l.to)}>{l.name}</a> : <b>{l.name}</b>}
            {l.audio && <Play name={l.audio} />}
          </span>
          <span className="muted">{l.place}</span>
          <span>
            {l.what}
            {l.field && (
              <>
                {": "}
                <del>
                  <Value field={l.field} value={l.old ?? ""} />
                </del>
                {" → "}
                <ins>
                  <Value field={l.field} value={l.next ?? ""} />
                </ins>
              </>
            )}
            {l.text && <q className="plaintext">{l.text}</q>}
          </span>
        </div>
      ))}
      {lines.length > SHOWN && (
        <button type="button" className="btn small quiet" onClick={onToggle}>
          {isOpen
            ? t("Show less")
            : t("{n} more", { n: number(lines.length - SHOWN) })}
        </button>
      )}
    </div>
  );
}

function Checks({
  changes,
  decks,
  isOpen,
  onToggle,
  onUndo,
}: {
  changes: Listed[];
  decks: Deck[];
  isOpen: boolean;
  onToggle: () => void;
  onUndo: (change: Listed) => void;
}) {
  /** The changes with all of their lines */
  const [all, setAll] = useState<ReadonlySet<string>>(new Set());
  const about = changes.flatMap((c) => c.about);
  const names = about.map((a) => a.word || a.label);
  return (
    <>
      <span aria-hidden="true">✓</span>
      <div className="changelines">
        <button
          type="button"
          className="checksummary"
          aria-expanded={isOpen}
          onClick={onToggle}
        >
          <b>{plural(about.length, "check")}</b>{" "}
          <span className="muted">
            {names.slice(0, 6).join(", ")}
            {names.length > 6 && " …"}
          </span>
        </button>
        {isOpen &&
          changes.map((c) => (
            <div key={c.id} className="onecheck">
              <Lines
                lines={linesOf(c, decks)}
                isOpen={c.about.length <= SHOWN || all.has(c.id)}
                onToggle={() => setAll(new Set([...all, c.id]))}
              />
              <button
                type="button"
                className="btn small quiet"
                onClick={() => onUndo(c)}
              >
                {t("Undo")}
              </button>
            </div>
          ))}
      </div>
      <span />
    </>
  );
}

const Play = ({ name }: { name: string }) => (
  <button
    type="button"
    className="btn small quiet"
    aria-label={t("Play")}
    title={name}
    onClick={() => playSound(audioPath(name)).catch(toastError)}
  >
    ▶
  </button>
);

/** A recording is a button: its file name says nothing. */
const Value = ({ field, value }: { field: string; value: string | number }) =>
  value && /^audio/.test(field) ? <Play name={String(value)} /> : value || "–";
