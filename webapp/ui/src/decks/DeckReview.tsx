import { SideHandle } from "../ui/layout";
import { tx } from "../i18n/known";
import { plural, msg, t } from "../lib/i18n";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { get, messageOf } from "../lib/api";
import {
  change,
  deckName,
  languageName,
  queue,
  textIn,
  redoChange,
  undoChange,
  useAccount,
  useConceptDecks,
} from "../lib/app";
import { editText } from "../lib/edit";
import { link } from "../lib/router";
import { plain } from "../lib/text";
import type { Card, DeckCards, DeckNote, Op } from "../lib/types";
import { TextForm } from "../review/Repair";
import { Frame, Loading } from "../ui/Frame";
import { HelpTip } from "../ui/HelpTip";
import { Icon } from "../ui/Icon";
import { Key } from "../ui/Shortcuts";
import { useKeys } from "../ui/keys";
import {
  MessageLine,
  toastError,
  redoLast,
  toastUndo,
  undoLast,
} from "../ui/toast";
import { AddWord } from "./AddWord";
import { CardPreview } from "./CardPreview";
import { CardSoundButtons, useCardSound } from "./CardSound";
import {
  AddLabel,
  AnswerSwitch,
  CardTitle,
  DeckTitle,
  useAnswers,
  useCurrentInView,
} from "./parts";

type Filter = "unclear" | "problems" | "unchecked" | "all";
const FILTERS: Record<Filter, [string, (note: DeckNote) => boolean]> = {
  unclear: [msg("More than one meaning"), (n) => n.several && !n.checked],
  problems: [
    msg("Problems"),
    (n) => n.problems.some((p) => p.level === "serious"),
  ],
  unchecked: [msg("Not checked"), (n) => !n.checked],
  all: [msg("All"), () => true],
};

/** `?note=c0001` or `?note=c0001-w00002`, from the page of a card */
const linkedNote = (): string => {
  const id = new URLSearchParams(location.search).get("note") ?? "";
  const [concept = "", word = ""] = id.split("-");
  return id && `${concept} ${word}`;
};
const keyOf = (note: DeckNote) => `${note.concept} ${note.word}`;

export default function DeckReview({ deckId }: { deckId: string }) {
  const [loaded, setLoaded] = useState<DeckCards>();
  // Confirmed here. An older answer of the server must not take it back.
  const [confirmed, setConfirmed] = useState<ReadonlySet<string>>(new Set());
  const cards = useMemo(
    () =>
      loaded && {
        ...loaded,
        notes: loaded.notes.map((n) =>
          confirmed.has(n.content) ? { ...n, checked: true } : n,
        ),
      },
    [loaded, confirmed],
  );
  const [problem, setProblem] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const [current, setCurrent] = useState(linkedNote);
  const [showList, setShowList] = useState(false);
  const [adding, setAdding] = useState(false);
  const account = useAccount();

  const load = useCallback(async () => {
    try {
      await queue.flush();
      setLoaded(await get<DeckCards>(`/api/decks/${deckId}/cards`));
      setProblem("");
    } catch (error) {
      setProblem(messageOf(error));
    }
  }, [deckId]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- it waits for the server first
    void load();
  }, [load]);

  const notes = useMemo(() => {
    const q = plain(query.trim());
    const wanted = FILTERS[filter][1];
    const found = (cards?.notes ?? []).filter(
      (n) =>
        // The current card stays in the list after a click on "clear".
        (wanted(n) || keyOf(n) === current) &&
        (!q || plain(`${n.source_text} ${n.target_text}`).includes(q)),
    );
    // Cards that somebody compares are next to each other.
    return filter === "unclear"
      ? [...found].sort((a, b) => groupOf(a).localeCompare(groupOf(b)))
      : found;
  }, [cards, filter, query, current]);
  const chosen = notes.findIndex((n) => keyOf(n) === current);
  // At the start: the first one that is still open.
  const index = Math.max(
    0,
    chosen >= 0 ? chosen : notes.findIndex((n) => !n.checked),
  );
  const note = notes[index];
  const list = useCurrentInView(note ? keyOf(note) : "");
  const search = useRef<HTMLInputElement>(null);
  const sound = useCardSound(
    useMemo(
      () =>
        notes.map((n) => ({
          key: keyOf(n),
          sounds: n.audio ? [n.audio] : [],
        })),
      [notes],
    ),
    index,
  );
  const select = (i: number) => {
    const next = notes[i];
    if (!next) return;
    setCurrent(keyOf(next));
    sound.visit(i);
    setShowList(false);
    document.querySelector(".cardpage")?.scrollTo(0, 0);
  };

  const startAdding = () => {
    sound.stop();
    setAdding(true);
  };
  const send = (title: string, ops: Op[]) => {
    const id = change(title, ops);
    toastUndo(
      tx(title),
      () => undoChange(id).then(load),
      () => redoChange(id).then(load),
    );
    void load();
    return id;
  };
  const confirm = () => {
    if (!cards || !note) return;
    if (!note.checked) {
      const { concept, word, content } = note;
      const title = `Checked: ${note.source_text} ↔ ${note.target_text}`;
      const id = change(title, [
        {
          op: "confirm",
          aspect: "card",
          deck: deckId,
          concept,
          word,
          value: content,
        },
      ]);
      setConfirmed((all) => new Set([...all, content]));
      const back = keyOf(note);
      toastUndo(
        tx(title),
        async () => {
          await undoChange(id);
          setConfirmed((all) => new Set([...all].filter((c) => c !== content)));
          setCurrent(back);
          await load();
        },
        async () => {
          await redoChange(id);
          setConfirmed((all) => new Set([...all, content]));
          await load();
        },
      );
    }
    // At the end, go back to the cards that are still open.
    const next =
      notes[index + 1] ?? notes.find((n) => n !== note && !n.checked);
    if (next) select(notes.indexOf(next));
    else if (filter !== "all") setCurrent("");
  };
  const mayAdd =
    !!cards &&
    (account.role === "admin" ||
      [cards.deck.source, cards.deck.target].some((l) =>
        account.locales.includes(l),
      ));
  const add = (title: string, op: Op) => {
    const id = send(title, [op]);
    const stop = queue.onSent((sent, result) => {
      if (sent.id !== id) return;
      stop();
      const concept = result.results[0]?.concept;
      if (concept) setCurrent(`${concept} `);
    });
    setAdding(false);
    setQuery("");
    setFilter("all");
  };
  useKeys({
    right: confirm,
    next: () => select(index + 1),
    back: () => select(index - 1),
    search: () => search.current?.select(),
    undo: undoLast,
    redo: redoLast,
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
  const open = notes.filter((n) => !n.checked).length;
  return (
    <Frame full keys="cards">
      <div className="tools deckbar">
        <a
          {...link("/decks")}
          className="iconbtn plain"
          aria-label={t("All decks")}
        >
          <Icon name="left" />
        </a>
        <DeckTitle deck={cards.deck} />
        <HelpTip about={t("how to check cards")}>
          <p>
            {t(
              "Is the question clear, so that a learner can only mean this answer? Then say “Mark as correct”.",
            )}
          </p>
          <p>
            {t(
              "If not, add a hint: a short text that says which meaning you want, without the answer.",
            )}
          </p>
          <p>
            {t(
              "The list has all cards. Select “More than one meaning” there to see only the open cards that need this most.",
            )}
          </p>
          <a {...link("/help#decks")}>{t("More in the help")}</a>
        </HelpTip>
        <span className="grow" />
        <CardSoundButtons card={sound} />
        {mayAdd && (
          <button
            type="button"
            className="btn small"
            aria-label={t("Add a word")}
            onClick={startAdding}
          >
            <AddLabel>{t("Add a word")}</AddLabel>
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
        <aside aria-label={t("Cards")}>
          <div className="asidetools">
            <select
              aria-label={t("Filter")}
              value={filter}
              onChange={(e) => {
                sound.stop();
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
                sound.stop();
                setQuery(e.target.value);
              }}
            />
          </div>
          <ul ref={list} className="list">
            {notes.map((n, i) => (
              <li key={keyOf(n)}>
                <button
                  type="button"
                  className="item two"
                  aria-current={n === note || undefined}
                  onClick={() => select(i)}
                >
                  <span {...textIn(cards.deck.source)}>
                    {n.checked && "✓ "}
                    {n.source_text}
                  </span>
                  <span {...textIn(cards.deck.target)}>{n.target_text}</span>
                </button>
              </li>
            ))}
          </ul>
          <SideHandle />
        </aside>
        <main className="cardpage">
          {note ? (
            <NoteReview
              key={keyOf(note)}
              cards={cards}
              note={note}
              send={send}
              sound={sound.sound}
              onEdit={sound.stop}
            />
          ) : (
            <p className="empty huge">
              {filter === "unclear" && !query
                ? t(
                    "All cards with more than one meaning are checked. Thank you!",
                  )
                : t("No cards here.")}
            </p>
          )}
        </main>
      </div>
      {adding && (
        <AddWord cards={cards} onAdd={add} onClose={() => setAdding(false)} />
      )}
      {note && (
        <footer className="bottom">
          <button
            type="button"
            className="btn"
            disabled={index === 0}
            onClick={() => select(index - 1)}
          >
            {t("Back")} <Key action="back" />
          </button>
          <div className="middle">
            <span className="muted">
              {t("{count} left", { count: plural(open, "card") })}
            </span>
            <MessageLine />
          </div>
          <button type="button" className="btn primary" onClick={confirm}>
            {note.checked ? t("Next") : t("Mark as correct")}{" "}
            <Key action={note.checked ? "next" : "right"} />
          </button>
        </footer>
      )}
    </Frame>
  );
}

const groupOf = (note: DeckNote): string =>
  note.same.Reading || note.same.Listening
    ? `1 ${note.target_text}`
    : `0 ${note.source_text}`;

type Editing = Card | "notes" | "source" | "target" | "comment" | null;

function NoteReview({
  cards,
  note,
  send,
  sound,
  onEdit,
}: {
  cards: DeckCards;
  note: DeckNote;
  send: (title: string, ops: Op[]) => void;
  /** The audio file that plays now */
  sound: string;
  /** The next card must not come before the person is ready. `useCallback` is necessary. */
  onEdit: () => void;
}) {
  const account = useAccount();
  const { deck, model } = cards;
  const answer = useAnswers(false);
  const [editing, setEditing] = useState<Editing>(null);
  const close = () => setEditing(null);
  useEffect(() => {
    if (editing) onEdit();
  }, [editing, onEdit]);
  const mayEdit = (locale: string) =>
    account.role === "admin" || account.locales.includes(locale);
  const mayHint = mayEdit(deck.source) || mayEdit(deck.target);

  const correct = async (side: "source" | "target", text: string) => {
    const locale = deck[side];
    const id = side === "source" ? note.source_word : note.target_word;
    const details = await get<{
      words: {
        id: string;
        text: string;
        also: { id: string; label: string }[];
      }[];
      label: string;
    }>(`/api/concepts/${note.concept}`).catch((e) => {
      toastError(e);
      return null;
    });
    const word = details?.words.find((w) => w.id === id);
    if (!details || !word) return;
    const concepts = [{ id: note.concept, label: details.label }, ...word.also];
    const edit = await editText(
      { id, text: word.text, locale, concepts },
      note.concept,
      text,
    );
    if (edit) send(`${word.text} → ${text}`, [edit.op]);
    close();
  };

  const wrong: [Editing, string, string, string][] = [];
  if (mayEdit(deck.target))
    wrong.push([
      "target",
      t("Correct the word: {language}", {
        language: languageName(deck.target),
      }),
      note.target_text,
      deck.target,
    ]);
  if (mayEdit(deck.source) && !note.source_text.includes(" / "))
    wrong.push([
      "source",
      t("Correct the word: {language}", {
        language: languageName(deck.source),
      }),
      note.source_text,
      deck.source,
    ]);

  return (
    <div className="stack">
      <div className="row">
        <h1>
          <span {...textIn(deck.source)}>{note.source_text}</span>
          {" ↔ "}
          <span className={sound ? "now" : ""} {...textIn(deck.target)}>
            {note.target_text}
          </span>
        </h1>
        {note.checked && <span className="badge">{t("checked")}</span>}
        {note.small && (
          <span className="badge">{t("extra word: 2 cards")}</span>
        )}
        <AnswerSwitch answers={answer} />
      </div>
      {note.problems
        .filter((p) => p.level === "serious")
        .map((p) => (
          <p key={p.text} className="problem">
            {tx(p.text)}
          </p>
        ))}
      <div className="cards">
        {note.cards.map((card) => (
          <section key={card} className="cardbox" aria-label={tx(card)}>
            <CardTitle card={card}>
              {mayHint && (
                <button
                  type="button"
                  className="btn small quiet"
                  onClick={() => setEditing(card)}
                >
                  {note.hints[card] ? t("Edit hint") : t("Add hint")}
                </button>
              )}
            </CardTitle>
            <CardPreview
              model={model}
              note={note}
              card={card}
              answer={answer}
              sound={sound}
            />
            {note.same[card] && (
              <p className="muted same">
                {t("Same question: {cards}", {
                  cards: note.same[card]
                    .map((o) => `${o.source} ↔ ${o.target}`)
                    .join(", "),
                })}
              </p>
            )}
            {editing === card && (
              <HintForm
                cards={cards}
                note={note}
                card={card}
                onSend={(ops) => {
                  send(`Hint of ${note.source_text}`, ops);
                  close();
                }}
                onCancel={close}
              />
            )}
          </section>
        ))}
      </div>
      {editing === "notes" ? (
        <NotesForm cards={cards} note={note} send={send} onClose={close} />
      ) : editing === "comment" ? (
        <TextForm
          label={t("Your comment for the admin")}
          value=""
          long
          placeholder={t(
            "For example: “the sky” and “heaven” should be one card.",
          )}
          onSave={(text) => {
            const { concept } = note;
            const op = "open_issue";
            send(`Comment sent: ${note.source_text}`, [
              { op, kind: "comment", deck: deck.id, concept, text },
            ]);
            close();
          }}
          onCancel={close}
        />
      ) : editing === "source" || editing === "target" ? (
        wrong
          .filter(([side]) => side === editing)
          .map(([side, label, value, locale]) => (
            <TextForm
              key={side}
              label={label}
              value={value}
              attributes={textIn(locale)}
              onSave={(text) => void correct(editing, text)}
              onCancel={close}
            >
              <Affected locale={locale} />
            </TextForm>
          ))
      ) : (
        <div className="row">
          {wrong.map(([side, label]) => (
            <button
              key={side}
              type="button"
              className="btn"
              onClick={() => setEditing(side)}
            >
              {label}
            </button>
          ))}
          {mayHint && !note.small && (
            <button
              type="button"
              className="btn"
              onClick={() => setEditing("notes")}
            >
              {t("Edit the note under the answer")}
            </button>
          )}
          <button
            type="button"
            className="btn"
            onClick={() => setEditing("comment")}
          >
            <Icon name="comment" /> {t("Comment, or propose to split or merge")}
          </button>
        </div>
      )}
    </div>
  );
}

/** Which other decks change with a correction */
function Affected({ locale }: { locale: string }) {
  const decks = useDecksWith(locale);
  return (
    <p className="muted">
      {t("This changes {count}: {decks}", {
        count: plural(decks.length, "deck"),
        decks: decks.join(", "),
      })}
    </p>
  );
}

const useDecksWith = (locale: string): string[] =>
  useConceptDecks()
    .filter((d) => d.source === locale || d.target === locale)
    .map(deckName);

function HintForm({
  cards: { deck },
  note,
  card,
  onSend,
  onCancel,
}: {
  cards: DeckCards;
  note: DeckNote;
  card: Card;
  onSend: (ops: Op[]) => void;
  onCancel: () => void;
}) {
  const own = note.own_hints.find(
    (h) => h.card === card && h.word === note.word,
  );
  const [text, setText] = useState(note.hints[card] ?? "");
  // The explanation of a concept is shown only where the rules need a hint.
  const canShare = !!note.same[card] && note.concepts.length === 1;
  const [shared, setShared] = useState(canShare);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => input.current?.focus(), []);
  const { concept } = note;
  const from = languageName(deck.source);
  const save = () => {
    const value = text.trim();
    const hint = {
      op: "set_hint",
      deck: deck.id,
      concept,
      word: note.word,
      card,
      old_addition: own?.addition ?? "",
      old_replacement: own?.replacement ?? "",
    };
    if (!shared) return onSend([{ ...hint, replacement: value }]);
    const ops: Op[] = [
      {
        op: "set_explanation",
        concept,
        locale: deck.source,
        value,
        old: note.explanations[concept] ?? "",
      },
    ];
    // A special hint of this card would hide the new one.
    if (own) ops.push(hint);
    onSend(ops);
  };
  return (
    <form
      className="panel"
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      <label>
        {t("Hint for the card “{card}”, in this language: {language}", {
          card: tx(card),
          language: from,
        })}
        <input
          ref={input}
          type="text"
          value={text}
          {...textIn(deck.source)}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Escape") onCancel();
          }}
        />
      </label>
      <p className="muted">
        {t(
          "Short, and without the answer. It only helps to choose between the meanings.",
        )}
      </p>
      {canShare && (
        <fieldset>
          <label className="check">
            <input
              type="radio"
              checked={shared}
              onChange={() => setShared(true)}
            />
            {t("For all decks from this language: {language}", {
              language: from,
            })}
          </label>
          <label className="check">
            <input
              type="radio"
              checked={!shared}
              onChange={() => setShared(false)}
            />
            {t("Only for this card in this deck")}
          </label>
        </fieldset>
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

function NotesForm({
  cards: { deck },
  note,
  send,
  onClose,
}: {
  cards: DeckCards;
  note: DeckNote;
  send: (title: string, ops: Op[]) => void;
  onClose: () => void;
}) {
  const { concept } = note;
  const old = note.notes[concept] ?? "";
  const [text, setText] = useState(old);
  return (
    <form
      className="panel"
      onSubmit={(e) => {
        e.preventDefault();
        if (text.trim() !== old)
          send(`Note of ${note.source_text}`, [
            { op: "set_notes", deck: deck.id, concept, value: text, old },
          ]);
        onClose();
      }}
    >
      <label>
        {t("Note under the answer, only in this deck")}
        <textarea
          rows={3}
          autoFocus
          value={text}
          {...textIn(deck.source)}
          onChange={(e) => setText(e.target.value)}
        />
      </label>
      <div className="row">
        <button className="btn primary">{t("Save")}</button>
        <button type="button" className="btn quiet" onClick={onClose}>
          {t("Cancel")}
        </button>
      </div>
    </form>
  );
}
