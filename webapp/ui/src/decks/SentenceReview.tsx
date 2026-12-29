import { tx } from "../i18n/known";
import { plural, msg, t } from "../lib/i18n";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  Fragment,
  type ReactNode,
} from "react";
import { get, messageOf } from "../lib/api";
import {
  change,
  languageName,
  queue,
  textIn,
  undoChange,
  useAccount,
} from "../lib/app";
import { link } from "../lib/router";
import { plain, when } from "../lib/text";
import type {
  Deck,
  NoteRecording,
  Op,
  SentenceCards,
  SentenceNote,
} from "../lib/types";
import { audioPath, playSound } from "../review/player";
import { TextForm } from "../review/Repair";
import { SoundPanel, type Sound } from "../review/SoundPanel";
import { ask } from "../ui/Dialog";
import { Frame, Loading } from "../ui/Frame";
import { HelpTip } from "../ui/HelpTip";
import { Icon } from "../ui/Icon";
import { IpaKeys } from "../ui/IpaKeys";
import { Key } from "../ui/Shortcuts";
import { useKeys } from "../ui/keys";
import { toast } from "../ui/toast";
import { CardPreview } from "./CardPreview";
import { PlayAllButton, usePlayAll } from "./PlayAll";
import {
  AddLabel,
  AnswerSwitch,
  CardTitle,
  DeckTitle,
  useAnswers,
  useCurrentInView,
} from "./parts";
import { editOps, fieldInfo, whyWrong } from "./sentences";

type Filter = "unchecked" | "problems" | "comments" | "all";
const FILTERS: Record<Filter, [string, (note: SentenceNote) => boolean]> = {
  unchecked: [msg("Not checked"), (n) => !n.checked],
  problems: [
    msg("Problems"),
    (n) => n.problems.some((p) => p.level === "serious"),
  ],
  comments: [msg("With comments"), (n) => n.issues.length > 0],
  all: [msg("All"), () => true],
};

const ADD = {
  word: msg("Add a word"),
  gap: msg("Add a sentence"),
  letter: msg("Add a letter"),
  sound: msg("Add a sound"),
  pair: msg("Add a pair"),
};

type Send = (
  title: string,
  ops: Op[],
  files?: Record<number, Blob>,
  /** The message replaces the one before in this slot */
  slot?: string,
) => string;

/** A deck without concepts: read the cards, correct them, confirm them. */
export default function SentenceReview({ deckId }: { deckId: string }) {
  const account = useAccount();
  const [loaded, setLoaded] = useState<SentenceCards>();
  // Confirmed here. An older answer of the server must not take it back.
  const [confirmed, setConfirmed] = useState<ReadonlySet<string>>(new Set());
  const [problem, setProblem] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const [current, setCurrent] = useState(
    () => new URLSearchParams(location.search).get("note") ?? "",
  );
  const [showList, setShowList] = useState(false);
  const [adding, setAdding] = useState(false);

  const load = useCallback(async () => {
    try {
      await queue.flush();
      setLoaded(await get<SentenceCards>(`/api/decks/${deckId}/cards`));
      setProblem("");
    } catch (error) {
      setProblem(messageOf(error));
    }
  }, [deckId]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- it waits for the server first
    void load();
  }, [load]);

  const cards = useMemo(
    () =>
      loaded && {
        ...loaded,
        notes: loaded.notes.map((n) =>
          confirmed.has(n.id + n.content) ? { ...n, checked: true } : n,
        ),
      },
    [loaded, confirmed],
  );
  const notes = useMemo(() => {
    const q = plain(query.trim());
    return (cards?.notes ?? []).filter(
      (n) =>
        // The current note stays in the list after a click on "It is right".
        (FILTERS[filter][1](n) || n.id === current) &&
        (!q || plain(Object.values(n.values).join(" ")).includes(q)),
    );
  }, [cards, filter, query, current]);
  const chosen = notes.findIndex((n) => n.id === current);
  // At the start: the first one that is still open.
  const index = Math.max(
    0,
    chosen >= 0 ? chosen : notes.findIndex((n) => !n.checked),
  );
  const note = notes[index];
  const list = useCurrentInView(note?.id ?? "");
  const search = useRef<HTMLInputElement>(null);

  const select = (i: number) => {
    const next = notes[i];
    if (!next) return;
    setAdding(false);
    setCurrent(next.id);
    setShowList(false);
    document.querySelector(".cardpage")?.scrollTo(0, 0);
  };
  const all = usePlayAll(
    useMemo(
      () =>
        notes.map((n) => ({
          key: n.id,
          sounds: n.recordings.map((r) => r.audio).filter(Boolean),
        })),
      [notes],
    ),
    index,
    // Not `select`: on a phone, the open list and the place on the page stay.
    (i) => notes[i] && setCurrent(notes[i].id),
  );
  const send: Send = (title, ops, files, slot) => {
    const id = change(title, ops, { files });
    toast(
      tx(title),
      [
        t("Undo"),
        () => {
          undoChange(id)
            .then(() => {
              setConfirmed(new Set());
              return load();
            })
            .catch((e) => toast(messageOf(e)));
        },
      ],
      slot,
    );
    void load();
    return id;
  };
  const confirm = () => {
    if (!note || adding) return;
    if (!note.checked) {
      send(
        `Checked: ${note.title}`,
        [
          {
            op: "confirm",
            aspect: "card",
            deck: deckId,
            concept: note.id,
            value: note.content,
          },
        ],
        undefined,
        // With many quick confirmations, a stack would always cover the next note.
        "checked",
      );
      setConfirmed(new Set([...confirmed, note.id + note.content]));
    }
    // At the end, go back to the notes that are still open.
    const next =
      notes[index + 1] ?? notes.find((n) => n !== note && !n.checked);
    if (next) select(notes.indexOf(next));
    else if (filter !== "all") setCurrent("");
  };
  useKeys({
    c: confirm,
    ArrowRight: () => select(index + 1),
    ArrowLeft: () => select(index - 1),
    j: () => select(index + 1),
    k: () => select(index - 1),
    "/": () => search.current?.select(),
    p: () => !adding && all.toggle(),
  });

  if (problem && !cards)
    return (
      <Frame>
        <main className="page">
          <p role="alert">{problem}</p>
          <a {...link("/decks")}>{t("All decks")}</a>
        </main>
      </Frame>
    );
  if (!cards) return <Loading />;
  const { deck } = cards;
  const open = notes.filter((n) => !n.checked).length;
  const mayCheck =
    account.role === "admin" ||
    [deck.source, deck.target].some((l) => account.locales.includes(l));
  const add = (values: Record<string, string>) => {
    const fields = Object.fromEntries(
      Object.entries(values).filter(([, text]) => text.trim()),
    );
    const id = send("New note", [
      { op: "create_sentence_note", deck: deckId, fields },
    ]);
    const stop = queue.onSent((sent, result) => {
      if (sent.id !== id) return;
      stop();
      setCurrent(result.results[0]?.note ?? "");
    });
    setAdding(false);
  };
  return (
    <Frame full keys="cards">
      <div className="tools">
        <a
          {...link("/decks")}
          className="iconbtn plain"
          aria-label={t("All decks")}
        >
          <Icon name="left" />
        </a>
        <DeckTitle deck={deck} />
        <HelpTip about={t("how to check notes")}>
          <p>
            {t(
              "Read the cards of a note, with the answers. Is everything right and natural? Then say “It is right”.",
            )}
          </p>
          <p>{t("If not, correct it, or write a comment for the admin.")}</p>
          {cards.examples.length > 0 && (
            <p>
              {t(
                "The example words come from the words of the app. If you correct a word there, it changes here too.",
              )}
            </p>
          )}
          <a {...link("/help#decks")}>{t("More in the help")}</a>
        </HelpTip>
        <span className="grow" />
        {!adding && <PlayAllButton all={all} />}
        {mayCheck && (
          <button
            type="button"
            className="btn small"
            aria-label={t(ADD[deck.kind])}
            onClick={() => {
              all.stop();
              setAdding(true);
              setShowList(false);
            }}
          >
            <AddLabel>{t(ADD[deck.kind])}</AddLabel>
          </button>
        )}
        <button
          type="button"
          className="btn small onlyphone"
          aria-expanded={showList}
          onClick={() => setShowList(!showList)}
        >
          {t("List")}
        </button>
      </div>
      <div className={`split ${showList ? "showlist" : ""}`}>
        <aside aria-label={t("Notes")}>
          <div className="asidetools">
            <select
              aria-label={t("Filter")}
              value={filter}
              onChange={(e) => {
                all.stop();
                setFilter(e.target.value as Filter);
                setCurrent("");
              }}
            >
              {Object.entries(FILTERS).map(([key, [label, test]]) => (
                <option key={key} value={key}>
                  {t(label)} ({cards.notes.filter(test).length})
                </option>
              ))}
            </select>
            <input
              ref={search}
              type="search"
              placeholder={t("Search")}
              aria-label={t("Search")}
              value={query}
              onChange={(e) => {
                all.stop();
                setQuery(e.target.value);
              }}
            />
          </div>
          <ul ref={list} className="list">
            {notes.map((n, i) => (
              <li key={n.id}>
                <button
                  type="button"
                  className={`item ${n.subtitle ? "two" : ""} ${n === note && all.playing ? "now" : ""}`}
                  aria-current={(!adding && n === note) || undefined}
                  onClick={() => select(i)}
                >
                  <span {...textIn(deck.target)}>
                    {n.checked && "✓ "}
                    {n.title}
                  </span>
                  {n.subtitle && <span className="muted">{n.subtitle}</span>}
                </button>
              </li>
            ))}
          </ul>
        </aside>
        <main className="cardpage">
          {adding ? (
            <>
              <h1>{t(ADD[deck.kind])}</h1>
              <NoteForm
                cards={cards}
                values={{}}
                onSave={add}
                onCancel={() => setAdding(false)}
              />
            </>
          ) : note ? (
            <NoteReview
              key={note.id}
              cards={cards}
              note={note}
              send={send}
              mayEdit={mayCheck}
              onDeleted={() => setCurrent("")}
              sound={all.sound}
              onEdit={all.stop}
            />
          ) : (
            <p className="empty huge">
              {filter === "unchecked" && !query
                ? t("All notes are checked. Thank you!")
                : t("No notes here.")}
            </p>
          )}
        </main>
      </div>
      {note && !adding && (
        <footer className="bottom">
          <button
            type="button"
            className="btn"
            disabled={index === 0}
            onClick={() => select(index - 1)}
          >
            {t("Back")} <Key>←</Key>
          </button>
          <span className="muted">
            {t("{count} left", { count: plural(open, "note") })}
          </span>
          {mayCheck ? (
            <button type="button" className="btn primary" onClick={confirm}>
              {note.checked ? t("Next") : t("It is right")}{" "}
              <Key>{note.checked ? "→" : "C"}</Key>
            </button>
          ) : (
            <button
              type="button"
              className="btn primary"
              onClick={() => select(index + 1)}
            >
              {t("Next")} <Key>→</Key>
            </button>
          )}
        </footer>
      )}
    </Frame>
  );
}

function NoteReview({
  cards,
  note,
  send,
  mayEdit,
  onDeleted,
  sound,
  onEdit,
}: {
  cards: SentenceCards;
  note: SentenceNote;
  send: Send;
  mayEdit: boolean;
  onDeleted: () => void;
  /** The audio file that plays now */
  sound: string;
  /** The next note must not come before the person is ready. `useCallback` is necessary. */
  onEdit: () => void;
}) {
  const account = useAccount();
  const isAdmin = account.role === "admin";
  const { deck, model } = cards;
  const answer = useAnswers(true);
  const [shown, setShown] = useState(0);
  const [panel, setPanel] = useState<"" | "edit" | "comment" | "move">("");
  const [recording, setRecording] = useState<NoteRecording>();
  const close = () => {
    setPanel("");
    setRecording(undefined);
  };
  useEffect(() => {
    if (panel || recording) onEdit();
  }, [panel, recording, onEdit]);
  const mayRecord = isAdmin || account.locales.includes(deck.target);
  useKeys(mayEdit && !panel ? { e: () => setPanel("edit") } : {});

  const setAudio = (r: NoteRecording, upload: string): Op => ({
    op: "set_sentence_audio",
    note: note.id,
    slot: r.slot,
    upload,
    old: r.audio,
  });
  const saveSound = (r: NoteRecording, { blob, upload }: Sound) => {
    send(
      `New recording: ${r.text}`,
      [setAudio(r, upload ?? "")],
      upload ? undefined : { 0: blob },
    );
    close();
  };
  const remove = async () => {
    onEdit();
    const yes = await ask(
      t("Delete this note?"),
      [{ value: "yes", label: t("Delete"), bad: true }],
      <p>{note.title}</p>,
    );
    if (!yes) return;
    send(`Deleted: ${note.title}`, [
      { op: "delete_sentence_note", note: note.id },
    ]);
    onDeleted();
  };

  const several = note.recordings.length > 1;
  return (
    <div className="stack">
      <div className="row">
        <h1 className={sound ? "now" : ""} {...textIn(deck.target)}>
          {note.title}
        </h1>
        {note.checked && <span className="badge">{t("checked")}</span>}
        {note.values.tags && <span className="badge">{note.values.tags}</span>}
        <AnswerSwitch answers={answer} />
      </div>
      {note.sentences > 1 && (
        <label className="row">
          {t("Anki shows another sentence from day to day. Show day")}
          <select
            value={shown}
            onChange={(e) => setShown(Number(e.target.value))}
          >
            {Array.from({ length: note.sentences }, (_, i) => (
              <option key={i} value={i}>
                {i + 1}
              </option>
            ))}
          </select>
        </label>
      )}
      {note.problems
        .filter((p) => p.level === "serious")
        .map((p) => (
          <p key={p.kind + p.text} className="problem">
            {tx(p.text)}
          </p>
        ))}
      {note.issues.map((issue) => (
        <div key={issue.id} className="row">
          <p className="grow">
            <Icon name="comment" /> {issue.text}{" "}
            <span className="muted">
              {issue.name}, {when(issue.at)}
            </span>
          </p>
          <button
            type="button"
            className="btn small"
            onClick={() =>
              send("Comment closed", [{ op: "close_issue", issue: issue.id }])
            }
          >
            {t("Close comment")}
          </button>
        </div>
      ))}
      <div className="cards">
        {note.cards.map((card) => (
          <section key={card} className="cardbox" aria-label={tx(card)}>
            <CardTitle card={card} />
            <CardPreview
              model={model}
              note={note}
              card={card}
              answer={answer}
              shown={shown}
              sound={sound}
            />
          </section>
        ))}
      </div>
      {panel === "edit" ? (
        <NoteForm
          cards={cards}
          values={note.values}
          onSave={(values) => {
            const ops = editOps(note, values);
            if (ops.length) send(`Corrected: ${note.title}`, ops);
            close();
          }}
          onCancel={close}
        />
      ) : panel === "comment" ? (
        <TextForm
          label={t("Your comment for the admin")}
          value=""
          long
          placeholder={
            cards.examples.length
              ? t("For example: the tip is wrong.")
              : t("For example: nobody says this in Mexico.")
          }
          onSave={(text) => {
            send("Comment sent. Thank you!", [
              {
                op: "open_issue",
                kind: "comment",
                deck: deck.id,
                concept: note.id,
                text,
              },
            ]);
            close();
          }}
          onCancel={close}
        />
      ) : panel === "move" ? (
        <MoveForm
          cards={cards}
          note={note}
          onMove={(after) => {
            send(`Moved: ${note.title}`, [
              { op: "move_note", note: note.id, after },
            ]);
            close();
          }}
          onCancel={close}
        />
      ) : recording ? (
        <SoundPanel
          note={t("It says: {text}", { text: recording.text })}
          onUse={(sound) => saveSound(recording, sound)}
          onCancel={close}
        >
          {recording.audio && (
            <button
              type="button"
              className="btn"
              onClick={() => {
                send(`Audio removed: ${recording.text}`, [
                  setAudio(recording, ""),
                ]);
                close();
              }}
            >
              {t("Remove the audio")}
            </button>
          )}
        </SoundPanel>
      ) : (
        <div className="row">
          {mayEdit && (
            <button
              type="button"
              className="btn"
              onClick={() => setPanel("edit")}
            >
              {t("Edit")} <Key>E</Key>
            </button>
          )}
          {note.recordings.map((r) => (
            <Fragment key={r.slot}>
              {r.audio && (
                <button
                  type="button"
                  className={`btn ${sound === r.audio ? "now" : ""}`}
                  onClick={() => {
                    playSound(audioPath(r.audio)).catch((e) =>
                      toast(messageOf(e)),
                    );
                  }}
                >
                  <Icon name="play" /> {t("Play")}
                  {several && ` “${r.text}”`}
                </button>
              )}
              {mayRecord && (
                <button
                  type="button"
                  className="btn"
                  onClick={() => setRecording(r)}
                >
                  <Icon name="mic" />{" "}
                  {r.audio ? t("Change audio") : t("Add audio")}
                  {several && ` “${r.text}”`}
                </button>
              )}
            </Fragment>
          ))}
          <button
            type="button"
            className="btn"
            onClick={() => setPanel("comment")}
          >
            <Icon name="comment" /> {t("Comment")}
          </button>
          {isAdmin && (
            <>
              <button
                type="button"
                className="btn"
                onClick={() => setPanel("move")}
              >
                {t("Move")}
              </button>
              <a className="btn" {...link(`/changes?about=${note.id}`)}>
                {t("History")}
              </a>
              <button
                type="button"
                className="btn quiet"
                onClick={() => void remove()}
              >
                {t("Delete")}
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}

/** The order is the order of learning. For letters, it says which words they can use. */
function MoveForm({
  cards: { notes },
  note,
  onMove,
  onCancel,
}: {
  cards: SentenceCards;
  note: SentenceNote;
  onMove: (after: string) => void;
  onCancel: () => void;
}) {
  const before = notes[notes.findIndex((n) => n.id === note.id) - 1]?.id ?? "";
  const [after, setAfter] = useState(before);
  return (
    <form
      className="panel"
      aria-label={t("Move")}
      onSubmit={(e) => {
        e.preventDefault();
        if (after === before) onCancel();
        else onMove(after);
      }}
    >
      <label>
        {t("Learners get {title} directly after", { title: note.title })}
        <select value={after} onChange={(e) => setAfter(e.target.value)}>
          <option value="">{t("nothing: it is the first one")}</option>
          {notes
            .filter((n) => n.id !== note.id)
            .map((n) => (
              <option key={n.id} value={n.id}>
                {n.title} {n.subtitle}
              </option>
            ))}
        </select>
      </label>
      <div className="row">
        <button className="btn primary">{t("Move")}</button>
        <button type="button" className="btn quiet" onClick={onCancel}>
          {t("Cancel")}
        </button>
      </div>
    </form>
  );
}

function NoteForm({
  cards: { deck, names, required, examples },
  values: before,
  onSave,
  onCancel,
}: {
  cards: SentenceCards;
  values: Record<string, string>;
  onSave: (values: Record<string, string>) => void;
  onCancel: () => void;
}) {
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(names.map((name) => [name, before[name] ?? ""])),
  );
  const [problem, setProblem] = useState("");
  const set = (name: string, text: string) =>
    setValues((v) => ({ ...v, [name]: text }));
  return (
    <form
      className="panel"
      aria-label={t("Note")}
      onKeyDown={(e) => {
        if (e.key === "Escape") onCancel();
        if (e.key === "Enter" && (e.ctrlKey || e.metaKey))
          e.currentTarget.requestSubmit();
      }}
      onSubmit={(e) => {
        e.preventDefault();
        const labels = examples.map((x) => x.label);
        const wrong = whyWrong(deck.kind, required, values, labels);
        setProblem(wrong);
        if (!wrong) onSave(values);
      }}
    >
      {(deck.kind === "word" || deck.kind === "gap") && (
        <p className="muted">
          {t(
            "In a sentence, put the words that the card asks for in braces: {like this}.",
          )}
        </p>
      )}
      {examples.length > 0 && (
        <>
          <p className="muted">
            {t(
              "Example words: write or select the name of a concept, for example “{label}”.",
              { label: examples[0]?.label ?? "" },
            )}
            {deck.kind === "letter" &&
              ` ${t("Or, if no word has the letter: word|/IPA/|meaning")}`}
          </p>
          <datalist id="examples">
            {examples.map((x) => (
              <option key={x.label} value={x.label}>
                {x.text} {x.ipa}
              </option>
            ))}
          </datalist>
        </>
      )}
      {names.map((name, i) => (
        <NoteField
          key={name}
          name={name}
          deck={deck}
          value={values[name] ?? ""}
          focus={i === 0}
          required={required.includes(name)}
          onChange={(text) => set(name, text)}
        />
      ))}
      {problem && (
        <p role="alert" className="problem">
          {problem}
        </p>
      )}
      <div className="row">
        <button className="btn primary">{t("Save")}</button>
        <button type="button" className="btn quiet" onClick={onCancel}>
          {t("Cancel")}
        </button>
      </div>
    </form>
  );
}

function NoteField({
  name,
  deck,
  value,
  focus,
  required,
  onChange,
}: {
  name: string;
  deck: Deck;
  value: string;
  focus: boolean;
  required: boolean;
  onChange: (text: string) => void;
}): ReactNode {
  const input = useRef<HTMLInputElement>(null);
  const info = fieldInfo(deck.kind, name);
  const isIpa = name.startsWith("ipa") || name === "symbol";
  const locale = deck[info.side];
  const language =
    deck.source === deck.target || info.plain || info.example
      ? ""
      : `, ${languageName(locale)}`;
  const shared = {
    autoFocus: focus,
    value,
    ...(info.plain ? {} : textIn(locale)),
  };
  return (
    <>
      <label>
        {info.label}
        {language}
        {required && " *"}
        {info.long ? (
          <textarea
            rows={2}
            {...shared}
            onChange={(e) => onChange(e.target.value)}
          />
        ) : (
          <input
            ref={input}
            type="text"
            className={isIpa ? "ipa" : ""}
            list={info.example ? "examples" : undefined}
            {...shared}
            onChange={(e) => onChange(e.target.value)}
          />
        )}
        {info.help && <span className="muted">{info.help}</span>}
      </label>
      {isIpa && <IpaKeys input={input} onChange={onChange} />}
    </>
  );
}
