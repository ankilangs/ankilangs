import { plural, rich, t } from "../lib/i18n";
import {
  memo,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import {
  languageName,
  saveSettings,
  session,
  textIn,
  useConceptDecks,
  useLanguages,
} from "../lib/app";
import { go, usePath } from "../lib/router";
import { useStore } from "../lib/store";
import type { TableConcept, TableWord } from "../lib/types";
import { IpaSwitch, useIpa } from "../decks/parts";
import { FeedbackForm } from "../public/FeedbackForm";
import { PublicFrame } from "../public/PublicFrame";
import { Dialog } from "../ui/Dialog";
import { Frame } from "../ui/Frame";
import { Key } from "../ui/Shortcuts";
import { HelpTip } from "../ui/HelpTip";
import { MessageLine, redoLast, undoLast } from "../ui/toast";
import {
  useGridKeys,
  useKeys,
  useShortcuts,
  type GridKeys,
  type Shortcuts,
} from "../ui/keys";
import { ConceptPanel, NewConcept } from "./Concept";
import { columns, problem, rows, todo, useTableData } from "./store";
import {
  countUses,
  FILTERS,
  filterRows,
  markOf,
  marksFor,
  TODO,
  TODO_GROUP,
  type Marks,
  type Uses,
} from "./table";
import {
  aboutLanguage,
  addWord,
  canSplit,
  CommentDialog,
  correctText,
  say,
  splitText,
  stillRight,
  TextDialog,
  textRight,
  WordDialog,
  WrongDialog,
  type WordDialogKind,
} from "./words";

const phone = matchMedia("(max-width: 799px)");
const usePhone = () =>
  useSyncExternalStore(
    (listener) => {
      phone.addEventListener("change", listener);
      return () => phone.removeEventListener("change", listener);
    },
    () => phone.matches,
  );

const NONE: TableConcept[] = [];
const NO_LOCALES: string[] = [];

/** The address has the filter and the open concept, so "back" and links work. */
function useAddress() {
  const url = new URL(usePath(), location.origin);
  const set = useCallback((values: Record<string, string>, replace = false) => {
    const next = new URL(location.href);
    for (const [key, value] of Object.entries(values))
      if (value) next.searchParams.set(key, value);
      else next.searchParams.delete(key);
    go(next.pathname + next.search, replace);
  }, []);
  return {
    filter: url.searchParams.get("filter") ?? "",
    concept: url.searchParams.get("concept") ?? "",
    set,
  };
}

/**
 * Admins edit everything. Reviewers correct the words of their languages, and comment on the others.
 * Visitors read it, and report mistakes.
 */
export default function TablePage() {
  const account = useStore(session)?.account;
  const mayEdit = account?.role === "admin";
  const mine = account?.locales ?? NO_LOCALES;
  const Page = account ? Frame : PublicFrame;
  useTableData();
  const address = useAddress();
  const { filter, set } = address;
  const concept = mayEdit ? address.concept : "";
  const isPhone = usePhone();
  const all = useStore(rows);
  const lists = useStore(todo);
  const locales = useStore(columns);
  const error = useStore(problem);
  const [query, setQuery] = useState("");
  const [keep, setKeep] = useState("");
  const [dialog, setDialog] = useState<"" | "columns" | "new">("");
  /** The concept that a reader opened on a phone */
  const [reading, setReading] = useState("");
  const readingConcept = all?.find((c) => c.id === reading);
  const shortcuts = useShortcuts();
  const search = useRef<HTMLInputElement>(null);
  const grid = useRef<HTMLDivElement>(null);

  const uses = useMemo(() => countUses(all ?? NONE), [all]);
  const marks = useMemo(
    () =>
      filter in TODO ? marksFor(lists[filter] ?? [], TODO[filter] ?? "") : null,
    [filter, lists],
  );
  const shown = useMemo(
    () => filterRows(all ?? NONE, filter, query, marks, uses, keep),
    [all, filter, query, marks, uses, keep],
  );
  const open = useCallback((id: string) => set({ concept: id }), [set]);
  const close = useCallback(() => {
    set({ concept: "" });
    grid.current?.focus();
  }, [set]);

  useKeys(
    {
      search: () => search.current?.select(),
      ...(account && { undo: undoLast, redo: redoLast }),
    },
    !concept,
  );
  useKeys({ close, undo: undoLast, redo: redoLast }, !!concept);

  return (
    <Page full keys="table">
      <div className="tools table">
        <input
          ref={search}
          type="search"
          placeholder={
            shortcuts && !isPhone ? `${t("Search")} ( / )` : t("Search")
          }
          aria-label={t("Search")}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setKeep("");
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === "Escape") {
              e.preventDefault();
              grid.current?.focus();
            }
          }}
        />
        <select
          aria-label={t("Filter")}
          value={filter}
          onChange={(e) => {
            set({ filter: e.target.value }, true);
            setKeep("");
          }}
        >
          <option value="">{t("All concepts")}</option>
          {FILTERS.filter(([group]) => mayEdit || group !== TODO_GROUP).map(
            ([group, items]) => (
              <optgroup key={group} label={t(group)}>
                {items.map(([key, label]) => (
                  <option key={key} value={key}>
                    {t(label)}
                    {key in lists && ` (${lists[key]?.length ?? 0})`}
                  </option>
                ))}
              </optgroup>
            ),
          )}
        </select>
        {!isPhone && (
          <button
            type="button"
            className="btn small"
            onClick={() => setDialog("columns")}
          >
            {t("Languages")}
          </button>
        )}
        {mayEdit && (
          <button
            type="button"
            className="btn small"
            onClick={() => setDialog("new")}
          >
            {isPhone ? "New" : "New concept"}
          </button>
        )}
        <HelpTip about={t("the signs in the table")}>
          <p>
            {t(
              "One line per concept (a meaning), one column per language with its word.",
            )}{" "}
            {mayEdit &&
              "Double-click a word to edit it. Click a concept to see all its languages."}
            {!mayEdit &&
              (account
                ? t(
                    "You can correct the words of the languages that you check: double-click a word. For all others, write a comment.",
                  )
                : t(
                    "Is a word wrong or missing? Select it, and report the mistake.",
                  ))}
          </p>
          <p>
            {rich(
              "<b>Green dot:</b> text and audio are checked. <b>Ring:</b> only one of them.",
            )}
          </p>
          <p>
            {rich(
              "<b>×2:</b> the word is associated with two concepts. <b>+1:</b> the concept has one more word. <b>old:</b> the audio or IPA belongs to an older text.",
            )}
          </p>
        </HelpTip>
        <span className="count" role="status">
          {all
            ? t("{n} of {all}", { n: shown.length, all: all.length })
            : t("Loading …")}
        </span>
      </div>
      {error && (
        <p className="problem" role="alert">
          {error}
        </p>
      )}
      {all &&
        (isPhone ? (
          <PhoneList
            shown={shown}
            marks={marks}
            uses={uses}
            onOpen={mayEdit ? open : setReading}
          />
        ) : (
          <Grid
            key={`${filter} ${query}`}
            box={grid}
            shown={shown}
            all={all}
            locales={locales}
            marks={marks}
            uses={uses}
            onOpen={open}
            onEdit={setKeep}
            active={!concept && !dialog}
            mayEdit={mayEdit}
            mine={mine}
          />
        ))}
      {concept && <ConceptPanel key={concept} id={concept} onClose={close} />}
      {isPhone && readingConcept && (
        <PhoneConcept
          concept={readingConcept}
          all={all ?? NONE}
          onClose={() => setReading("")}
        />
      )}
      {dialog === "columns" && <Columns onClose={() => setDialog("")} />}
      {dialog === "new" && (
        <NewConcept
          onClose={() => setDialog("")}
          onCreated={() => setDialog("")}
        />
      )}
    </Page>
  );
}

// ---------------------------------------------------------------- Grid

const ROW = 34;
const FIRST = 220;
const MIN_COLUMN = 170;
const MORE = 6;

interface Position {
  row: number;
  col: number;
}

function Grid({
  box,
  shown,
  all,
  locales,
  marks,
  uses,
  onOpen,
  onEdit,
  active,
  mayEdit,
  mine,
}: {
  box: React.RefObject<HTMLDivElement | null>;
  shown: TableConcept[];
  all: TableConcept[];
  locales: string[];
  marks: Marks | null;
  uses: Uses;
  onOpen: (id: string) => void;
  onEdit: (id: string) => void;
  active: boolean;
  mayEdit: boolean;
  /** The languages of the reviewer */
  mine: string[];
}) {
  const [position, setPosition] = useState<Position>({ row: 0, col: 0 });
  const [editing, setEditing] = useState<string | null>(null);
  const [dialog, setDialog] = useState<WordDialogKind | null>(null);
  const [wrong, setWrong] = useState(false);
  const [size, setSize] = useState({ width: 1000, height: 600 });
  const [from, setFrom] = useState(0);

  const row = Math.min(position.row, Math.max(0, shown.length - 1));
  const col = Math.min(position.col, locales.length - 1);
  const concept = shown[row];
  const locale = locales[col] ?? "";
  const word = concept?.cells[locale]?.[0];

  const mayEditWord = mayEdit || (!!word && mine.includes(locale));
  const mayEditIpa =
    mayEdit || (mayEditWord && !!session.get()?.account?.can_read_ipa);

  useLayoutEffect(() => {
    const element = box.current;
    if (!element) return;
    const observer = new ResizeObserver(() =>
      setSize({ width: element.clientWidth, height: element.clientHeight }),
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [box]);
  // The search field keeps the focus while somebody types in it.
  useEffect(() => {
    if (document.activeElement === document.body) box.current?.focus();
  }, [box]);

  const columnWidth = Math.max(
    MIN_COLUMN,
    Math.floor((size.width - FIRST) / Math.max(1, locales.length)),
  );
  const width = FIRST + columnWidth * locales.length;
  const visible = Math.ceil(size.height / ROW) + MORE * 2;
  const start = Math.max(0, Math.min(from, shown.length - visible));

  const move = (nextRow: number, nextCol: number) => {
    const r = Math.max(0, Math.min(shown.length - 1, nextRow));
    const c = Math.max(0, Math.min(locales.length - 1, nextCol));
    setPosition({ row: r, col: c });
    setEditing(null);
    const element = box.current;
    if (!element) return;
    // The header covers the first line, the names cover the first column.
    const top = r * ROW;
    const last = element.clientHeight - 2 * ROW;
    const left = c * columnWidth;
    const room = element.clientWidth - FIRST - columnWidth;
    const inside = (now: number, max: number, min: number) =>
      Math.max(min, Math.min(max, now));
    element.scrollTo({
      top: inside(element.scrollTop, top, top - last),
      left: inside(element.scrollLeft, left, left - room),
    });
  };
  const page = Math.max(1, Math.floor(size.height / ROW) - 2);

  const place = (c: TableConcept, w: TableWord, at: string) =>
    placeOf(all, c, w, at);
  const save = async (text: string) => {
    if (!concept) return;
    const value = text.trim();
    if (value === (word?.text ?? "")) return;
    onEdit(concept.id);
    if (word) {
      // To remove a word needs a decision, so it is in the panel.
      if (value) await correctText(word, place(concept, word, locale), value);
    } else await addWord(concept.id, locale, value);
  };
  const nextMark = () => {
    if (!marks) return;
    const count = shown.length * locales.length;
    for (let i = 1; i <= count; i++) {
      const at = (row * locales.length + col + i) % count;
      const r = Math.floor(at / locales.length);
      const c = at % locales.length;
      if (markOf(marks, shown[r]?.id ?? "", locales[c] ?? ""))
        return move(r, c);
    }
  };

  const isActive = active && editing === null && !dialog && !wrong;
  const keys: GridKeys = {
    ArrowDown: () => move(row + 1, col),
    ArrowUp: () => move(row - 1, col),
    ArrowRight: () => move(row, col + 1),
    ArrowLeft: () => move(row, col - 1),
    PageDown: () => move(row + page, col),
    PageUp: () => move(row - page, col),
    Home: () => move(0, col),
    End: () => move(shown.length - 1, col),
    ...(mayEditWord && {
      Enter: () => setEditing(word?.text ?? ""),
      F2: () => setEditing(word?.text ?? ""),
    }),
  };
  const shortcuts: Shortcuts = {
    play: () => say(word),
    ...(mayEdit && {
      open: () => concept && onOpen(concept.id),
      next: nextMark,
    }),
    ...(mayEditWord && {
      record: () => word && setDialog("sound"),
      text: () => word && concept && textRight(word, concept.id),
      audio: () => word?.audio && stillRight(word, "audio"),
      wrong: () => word && setWrong(true),
    }),
    ...(mayEditIpa && { ipa: () => word && setDialog("ipa") }),
  };
  useKeys(shortcuts, isActive);
  // After the shortcuts, so these come first: the arrows move.
  useGridKeys(keys, isActive);

  const isEditing = useRef(false);
  const back = () => {
    // The input loses the focus now. Without this, its blur event would save a second time.
    isEditing.current = false;
    setEditing(null);
    box.current?.focus();
  };
  const onEditKey = (e: ReactKeyboardEvent<HTMLInputElement>) => {
    const text = e.currentTarget.value;
    if (e.key === "Escape") back();
    else if (e.key === "Enter" || e.key === "Tab") {
      back();
      void save(text);
      if (e.key === "Enter") move(row + 1, col);
      else move(row, col + (e.shiftKey ? -1 : 1));
    } else return;
    e.preventDefault();
    e.stopPropagation();
  };
  useLayoutEffect(() => {
    isEditing.current = editing !== null;
  }, [editing]);
  const latest = useRef({ save, move, onEditKey, row, col, editing });
  useLayoutEffect(() => {
    latest.current = { save, move, onEditKey, row, col, editing };
  });
  /** Always the same object, so that only the rows with a change are drawn again. */
  const [actions] = useState(() => ({
    select: (r: number, c: number) => {
      const { row, col, editing } = latest.current;
      if (editing !== null && r === row && c === col) return;
      latest.current.move(r, c);
      box.current?.focus();
    },
    edit: (text: string) => setEditing(text),
    blur: (text: string) => {
      if (!isEditing.current) return;
      isEditing.current = false;
      setEditing(null);
      void latest.current.save(text);
    },
    key: (e: ReactKeyboardEvent<HTMLInputElement>) =>
      latest.current.onEditKey(e),
    open: onOpen,
  }));

  const template = `${FIRST}px repeat(${locales.length}, ${columnWidth}px)`;
  return (
    <>
      <div
        ref={box}
        className="sheet"
        role="grid"
        aria-label={t("Concepts and languages")}
        aria-rowcount={shown.length + 1}
        aria-activedescendant={concept ? `cell-${row}-${col}` : undefined}
        tabIndex={0}
        onScroll={(e) => {
          const next = Math.floor(e.currentTarget.scrollTop / ROW) - MORE;
          // Steps, so that not each pixel draws the table.
          setFrom(Math.max(0, next - (next % 3)));
        }}
      >
        <div
          className="canvas"
          style={{ height: (shown.length + 1) * ROW, width }}
        >
          <div
            className="gridrow headrow"
            role="row"
            style={{ gridTemplateColumns: template, width }}
          >
            <div className="cell first" role="columnheader">
              {t("Concept")}
            </div>
            {locales.map((l) => (
              <div key={l} className="cell" role="columnheader">
                {languageName(l)}
              </div>
            ))}
          </div>
          {shown.slice(start, start + visible).map((c, i) => (
            <Row
              key={c.id}
              index={start + i}
              concept={c}
              locales={locales}
              template={template}
              width={width}
              marks={marks}
              uses={uses}
              current={start + i === row ? col : -1}
              editing={start + i === row ? editing : null}
              actions={actions}
              mayEdit={mayEdit}
              mine={mine}
            />
          ))}
        </div>
        {!shown.length && (
          <p className="empty">
            {t("Nothing here. Change the search or the filter.")}
          </p>
        )}
      </div>
      {concept && (
        <Inspector
          concept={concept}
          word={word}
          locale={locale}
          mayEdit={mayEdit}
          mark={
            marks
              ? markOf(marks, concept.id, locale) ||
                marks.concepts.get(concept.id) ||
                ""
              : ""
          }
          place={word ? place(concept, word, locale) : null}
          onDialog={setDialog}
          onOpen={() => onOpen(concept.id)}
          onNextMark={marks ? nextMark : undefined}
        />
      )}
      {wrong && word && concept && (
        <WrongDialog
          word={word}
          concept={concept.id}
          onClose={() => {
            setWrong(false);
            box.current?.focus();
          }}
        />
      )}
      {dialog && word && (
        <WordDialog
          kind={dialog}
          word={word}
          locale={locale}
          onClose={() => {
            setDialog(null);
            box.current?.focus();
          }}
        />
      )}
    </>
  );
}

const placeOf = (
  all: TableConcept[],
  concept: TableConcept,
  word: TableWord,
  locale: string,
) => ({
  locale,
  concept: concept.id,
  concepts: all.filter((c) => c.cells[locale]?.some((w) => w.id === word.id)),
});

interface Actions {
  select: (row: number, col: number) => void;
  edit: (text: string) => void;
  blur: (text: string) => void;
  key: (e: ReactKeyboardEvent<HTMLInputElement>) => void;
  open: (id: string) => void;
}

const Row = memo(function Row({
  index,
  concept,
  locales,
  template,
  width,
  marks,
  uses,
  current,
  editing,
  actions,
  mayEdit,
  mine,
}: {
  index: number;
  concept: TableConcept;
  locales: string[];
  template: string;
  width: number;
  marks: Marks | null;
  uses: Uses;
  current: number;
  editing: string | null;
  actions: Actions;
  mayEdit: boolean;
  mine: string[];
}) {
  return (
    <div
      className="gridrow"
      role="row"
      aria-rowindex={index + 2}
      style={{ gridTemplateColumns: template, width, top: (index + 1) * ROW }}
    >
      {mayEdit ? (
        <button
          type="button"
          tabIndex={-1}
          className="cell first"
          role="rowheader"
          title={concept.clarification || "All languages"}
          onClick={() => actions.open(concept.id)}
        >
          <span className="t">{concept.label}</span>
        </button>
      ) : (
        <div
          className="cell first"
          role="rowheader"
          title={concept.clarification}
        >
          <span className="t">{concept.label}</span>
        </div>
      )}
      {locales.map((locale, col) => {
        const words = concept.cells[locale] ?? [];
        const [word] = words;
        const isCurrent = col === current;
        const mark = marks && markOf(marks, concept.id, locale);
        return (
          <div
            key={locale}
            id={`cell-${index}-${col}`}
            className={`cell ${isCurrent ? "cur" : ""} ${mark ? "marked" : ""}`}
            role="gridcell"
            aria-selected={isCurrent}
            onMouseDown={(e) => {
              if (isCurrent && editing !== null) return;
              e.preventDefault();
              actions.select(index, col);
            }}
            onDoubleClick={() => {
              if (
                editing === null &&
                (mayEdit || (word && mine.includes(locale)))
              )
                actions.edit(word?.text ?? "");
            }}
          >
            {isCurrent && editing !== null ? (
              <input
                type="text"
                autoFocus
                defaultValue={editing}
                aria-label={`${concept.label}, ${languageName(locale)}`}
                autoComplete="off"
                spellCheck={false}
                onFocus={(e) => e.target.select()}
                onBlur={(e) => actions.blur(e.target.value)}
                onKeyDown={actions.key}
                {...textIn(locale)}
              />
            ) : (
              <>
                <Dot word={word} />
                <span className="t" {...textIn(locale)}>
                  {word?.text ??
                    (concept.none.includes(locale) ? t("no own word") : "–")}
                </span>
                <Badges words={words} uses={uses} />
              </>
            )}
          </div>
        );
      })}
    </div>
  );
});

export function Dot({ word }: { word?: TableWord }) {
  const checked = word?.checked ?? [];
  const complete =
    checked.includes("word") && (!word?.audio || checked.includes("audio"));
  const people = word?.people ?? 0;
  const text = complete
    ? people > 1
      ? t("checked by {people}", { people: plural(people, "person") })
      : t("checked")
    : checked.length
      ? t("partly checked")
      : t("not checked");
  if (!word) return <span className="dot none" />;
  return (
    <span
      className={`dot ${complete ? "checked" : checked.length ? "half" : ""}`}
      role="img"
      aria-label={text}
      title={text}
    />
  );
}

function Badges({ words, uses }: { words: TableWord[]; uses: Uses }) {
  const [word] = words;
  if (!word) return null;
  const count = uses.get(word.id) ?? 0;
  return (
    <>
      {words.length > 1 && (
        <span
          className="badge"
          title={words
            .slice(1)
            .map((w) => w.text)
            .join(", ")}
        >
          +{words.length - 1}
        </span>
      )}
      {count > 1 && (
        <span
          className="badge"
          title={t("This word is associated with {n} concepts", { n: count })}
        >
          ×{count}
        </span>
      )}
      {(word.audio_old || word.ipa_old) && (
        <span
          className="badge warn"
          title={word.audio_old ? t("Audio out of date") : t("IPA out of date")}
        >
          {t("old")}
        </span>
      )}
    </>
  );
}

function Inspector({
  concept,
  word,
  locale,
  mayEdit,
  mark,
  place,
  onDialog,
  onOpen,
  onNextMark,
}: {
  concept: TableConcept;
  word?: TableWord;
  locale: string;
  mayEdit: boolean;
  mark: string;
  place: Parameters<typeof splitText>[1] | null;
  onDialog: (kind: WordDialogKind) => void;
  onOpen: () => void;
  onNextMark?: () => void;
}) {
  const decks = useConceptDecks().filter(
    (d) => d.source === locale || d.target === locale,
  ).length;
  const others = place?.concepts.filter((c) => c.id !== concept.id) ?? [];
  const ipa = useIpa();
  const extra = concept.cells[locale]?.slice(1) ?? [];
  return (
    <section className="inspect" aria-label={t("Selected word")}>
      <MessageLine />
      <div className="line">
        {word ? (
          <>
            <span className="big" {...textIn(locale)}>
              {word.text}
            </span>
            {(ipa || mayEdit) && (
              <span className="ipa">{word.ipa ?? t("no IPA")}</span>
            )}
          </>
        ) : (
          <span className="muted">
            {mayEdit
              ? "No word. Double-click or press Enter to add one."
              : t("No word")}
          </span>
        )}
        <span className="muted">
          {concept.label}
          {concept.clarification && `: ${concept.clarification}`}
        </span>
        {others.length > 0 && (
          <span className="badge">
            {t("also: {words}", {
              words: others.map((c) => c.label).join(", "),
            })}
          </span>
        )}
        {extra.length > 0 && (
          <span className="badge">
            {t("extra: {words}", {
              words: extra.map((w) => w.text).join(", "),
            })}
          </span>
        )}
        <span className="muted">
          {t("in {decks}", { decks: plural(decks, "deck") })}
        </span>
        {mark && <span className="problem">{mark}</span>}
      </div>
      <div className="line">
        {word?.audio && (
          <button type="button" className="btn small" onClick={() => say(word)}>
            {t("Play")} <Key action="play" />
          </button>
        )}
        {!mayEdit && (
          <>
            <ReaderActions
              concept={concept}
              word={word}
              locale={locale}
              place={place}
              onDialog={onDialog}
            />
            <IpaSwitch />
          </>
        )}
        {mayEdit && (
          <>
            <button
              type="button"
              className="btn small"
              disabled={!word}
              onClick={() => onDialog("sound")}
            >
              Record <Key action="record" />
            </button>
            <button
              type="button"
              className="btn small"
              disabled={!word}
              onClick={() => onDialog("ipa")}
            >
              IPA <Key action="ipa" />
            </button>
            <button type="button" className="btn small" onClick={onOpen}>
              All languages <Key action="open" />
            </button>
          </>
        )}
        {mayEdit && word && place && (
          <WordActions
            word={word}
            concept={concept.id}
            split={() => splitText(word, place)}
          />
        )}
        {onNextMark && (
          <button type="button" className="btn small" onClick={onNextMark}>
            Next <Key action="next" inTable />
          </button>
        )}
      </div>
    </section>
  );
}

/** What a reviewer or a visitor can do with a word */
function ReaderActions({
  concept,
  word,
  locale,
  place,
  onDialog,
}: {
  concept: TableConcept;
  word?: TableWord;
  locale: string;
  place: Parameters<typeof splitText>[1] | null;
  onDialog: (kind: WordDialogKind) => void;
}) {
  const account = useStore(session)?.account;
  const [open, setOpen] = useState<"" | "text" | "comment">("");
  const close = () => setOpen("");
  const isMine = !!word && !!account?.locales.includes(locale);
  return (
    <>
      {isMine && (
        <>
          <CheckActions word={word} concept={concept.id} />
          <button
            type="button"
            className="btn small"
            onClick={() => setOpen("text")}
          >
            {t("Edit")}
          </button>
          <button
            type="button"
            className="btn small"
            onClick={() => onDialog("sound")}
          >
            {t("Record it")} <Key action="record" />
          </button>
          {account?.can_read_ipa && (
            <button
              type="button"
              className="btn small"
              onClick={() => onDialog("ipa")}
            >
              {t("IPA")} <Key action="ipa" />
            </button>
          )}
        </>
      )}
      <button
        type="button"
        className="btn small"
        onClick={() => setOpen("comment")}
      >
        {account ? t("Comment") : t("Report a mistake")}
      </button>
      {open === "text" && word && place && (
        <TextDialog word={word} place={place} onClose={close} />
      )}
      {open === "comment" &&
        (account ? (
          <CommentDialog
            concept={concept}
            word={word}
            locale={locale}
            onClose={close}
          />
        ) : (
          <FeedbackForm
            about={{
              deck: "",
              note: word ? `${concept.id}-${word.id}` : concept.id,
              title: `${concept.label}: ${word?.text ?? languageName(locale)}`,
            }}
            prefix={aboutLanguage("", word, locale)}
            onClose={close}
          />
        ))}
    </>
  );
}

/** Like in the review, but for one word that the person looked for. */
function CheckActions({ word, concept }: { word: TableWord; concept: string }) {
  const [wrong, setWrong] = useState(false);
  const checked = word.checked ?? [];
  return (
    <>
      <button
        type="button"
        className="btn small"
        aria-pressed={checked.includes("word")}
        onClick={() => textRight(word, concept)}
      >
        {checked.includes("word") && "✓ "}
        {t("Text is right")} <Key action="text" />
      </button>
      {word.audio && (
        <button
          type="button"
          className="btn small"
          aria-pressed={checked.includes("audio")}
          title={word.audio_old ? t("Audio out of date") : undefined}
          onClick={() => stillRight(word, "audio")}
        >
          {checked.includes("audio") && "✓ "}
          {t("Audio is right")} <Key action="audio" />
        </button>
      )}
      <button
        type="button"
        className="btn small"
        onClick={() => setWrong(true)}
      >
        {t("Something is wrong")} <Key action="wrong" />
      </button>
      {wrong && (
        <WrongDialog
          word={word}
          concept={concept}
          onClose={() => setWrong(false)}
        />
      )}
    </>
  );
}

export function WordActions({
  word,
  concept,
  split,
}: {
  word: TableWord;
  concept: string;
  split: () => void;
}) {
  return (
    <>
      <CheckActions word={word} concept={concept} />
      {word.ipa_old && (
        <button
          type="button"
          className="btn small"
          title="The IPA belongs to the old text"
          onClick={() => stillRight(word, "ipa")}
        >
          IPA is still right
        </button>
      )}
      {canSplit(word) && (
        <button type="button" className="btn small" onClick={split}>
          Split into words
        </button>
      )}
    </>
  );
}

// ---------------------------------------------------------------- Phone

function PhoneList({
  shown,
  marks,
  uses,
  onOpen,
}: {
  shown: TableConcept[];
  marks: Marks | null;
  uses: Uses;
  onOpen: (id: string) => void;
}) {
  const locales = useStore(columns);
  const languages = useLanguages();
  const two = [locales[0] ?? "", locales[1] ?? locales[0] ?? ""];
  const pick = (index: number, value: string) => {
    const next = [...two];
    next[index] = value;
    setColumns([
      ...new Set([...next, ...locales.slice(2).filter((l) => l !== value)]),
    ]);
  };
  return (
    <>
      <div className="langs">
        {two.map((value, i) => (
          <select
            key={i}
            aria-label={t("Language {n}", { n: i + 1 })}
            value={value}
            onChange={(e) => pick(i, e.target.value)}
          >
            {languages.map((l) => (
              <option key={l.locale} value={l.locale}>
                {languageName(l.locale)}
              </option>
            ))}
          </select>
        ))}
      </div>
      <ul className="list">
        {shown.map((c) => (
          <li key={c.id}>
            <button
              type="button"
              className="item two"
              onClick={() => onOpen(c.id)}
            >
              {two.map((l, i) => (
                <span
                  key={i}
                  className={`cellp ${marks && markOf(marks, c.id, l) ? "marked" : ""}`}
                >
                  <Dot word={c.cells[l]?.[0]} />
                  <span className="t" {...textIn(l)}>
                    {c.cells[l]?.map((w) => w.text).join(", ") ?? "–"}
                  </span>
                  <Badges words={c.cells[l]?.slice(0, 1) ?? []} uses={uses} />
                </span>
              ))}
            </button>
          </li>
        ))}
        {!shown.length && <li className="empty">{t("Nothing here.")}</li>}
      </ul>
    </>
  );
}

/** For readers: the two words with their actions. Admins have the panel of the concept. */
function PhoneConcept({
  concept,
  all,
  onClose,
}: {
  concept: TableConcept;
  all: TableConcept[];
  onClose: () => void;
}) {
  const locales = useStore(columns).slice(0, 2);
  const [dialog, setDialog] = useState<{
    kind: WordDialogKind;
    locale: string;
  }>();
  const open = dialog && concept.cells[dialog.locale]?.[0];
  return (
    <Dialog title={concept.label} onClose={onClose}>
      {locales.map((locale) => {
        const word = concept.cells[locale]?.[0];
        return (
          <Inspector
            key={locale}
            concept={concept}
            word={word}
            locale={locale}
            mayEdit={false}
            mark=""
            place={word ? placeOf(all, concept, word, locale) : null}
            onDialog={(kind) => setDialog({ kind, locale })}
            onOpen={onClose}
          />
        );
      })}
      <button type="button" className="btn primary" onClick={onClose}>
        {t("Close")}
      </button>
      {dialog && open && (
        <WordDialog
          kind={dialog.kind}
          word={open}
          locale={dialog.locale}
          onClose={() => setDialog(undefined)}
        />
      )}
    </Dialog>
  );
}

// ---------------------------------------------------------------- Dialogs

function setColumns(next: string[]): void {
  columns.set(next);
  saveSettings({ table_locales: next.join(",") });
}

function Columns({ onClose }: { onClose: () => void }) {
  const selected = useStore(columns);
  const languages = useLanguages();
  return (
    <Dialog title={t("Languages in the table")} onClose={onClose} wide>
      <div className="chips">
        {languages.map(({ locale }) => (
          <label key={locale} className="chip">
            <input
              type="checkbox"
              checked={selected.includes(locale)}
              disabled={selected.length === 1 && selected.includes(locale)}
              onChange={(e) =>
                setColumns(
                  e.target.checked
                    ? [...selected, locale]
                    : selected.filter((l) => l !== locale),
                )
              }
            />
            {languageName(locale)}
          </label>
        ))}
      </div>
      <p className="muted">{t("The order is the order of your clicks.")}</p>
      <div className="row">
        <button type="button" className="btn primary" onClick={onClose}>
          {t("Done")}
        </button>
        <button
          type="button"
          className="btn"
          onClick={() => setColumns(languages.map((l) => l.locale))}
        >
          {t("All")}
        </button>
        <button
          type="button"
          className="btn"
          disabled={selected.length === 1}
          onClick={() => setColumns(selected.slice(0, 1))}
        >
          {t("Only {language}", { language: languageName(selected[0] ?? "") })}
        </button>
      </div>
    </Dialog>
  );
}
