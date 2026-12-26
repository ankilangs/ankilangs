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
  textIn,
  useConceptDecks,
  useLanguages,
} from "../lib/app";
import { go, usePath } from "../lib/router";
import { useStore } from "../lib/store";
import { plural } from "../lib/text";
import type { TableConcept, TableWord } from "../lib/types";
import { Dialog } from "../ui/Dialog";
import { Frame } from "../ui/Frame";
import { Icon } from "../ui/Icon";
import { useKeys, type Keys } from "../ui/keys";
import { ConceptPanel, NewConcept } from "./Concept";
import { columns, problem, rows, todo, undo, useTableData } from "./store";
import {
  countUses,
  FILTERS,
  filterRows,
  markOf,
  marksFor,
  TODO,
  type Marks,
  type Uses,
} from "./table";
import {
  addWord,
  canSplit,
  correctText,
  say,
  splitText,
  stillRight,
  WordDialog,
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

export default function TablePage() {
  useTableData();
  const { filter, concept, set } = useAddress();
  const isPhone = usePhone();
  const all = useStore(rows);
  const lists = useStore(todo);
  const locales = useStore(columns);
  const error = useStore(problem);
  const [query, setQuery] = useState("");
  const [keep, setKeep] = useState("");
  const [dialog, setDialog] = useState<"" | "columns" | "new" | "help">("");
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
      "/": () => search.current?.select(),
      c: () => setDialog("columns"),
      n: () => setDialog("new"),
      u: () => void undo(),
      "?": () => setDialog("help"),
    },
    !concept,
  );
  useKeys({ Escape: close, u: () => void undo() }, !!concept);

  return (
    <Frame full>
      <div className="tools table">
        <input
          ref={search}
          type="search"
          placeholder={isPhone ? "Search" : "Search ( / )"}
          aria-label="Search"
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
          aria-label="Filter"
          value={filter}
          onChange={(e) => {
            set({ filter: e.target.value }, true);
            setKeep("");
          }}
        >
          <option value="">All concepts</option>
          {FILTERS.map(([group, items]) => (
            <optgroup key={group} label={group}>
              {items.map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                  {key in lists && ` (${lists[key]?.length ?? 0})`}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
        {!isPhone && (
          <button
            type="button"
            className="btn small"
            onClick={() => setDialog("columns")}
          >
            Languages <kbd>C</kbd>
          </button>
        )}
        <button
          type="button"
          className="btn small"
          onClick={() => setDialog("new")}
        >
          {isPhone ? "New" : "New concept"} <kbd>N</kbd>
        </button>
        {!isPhone && (
          <button
            type="button"
            className="btn small quiet"
            onClick={() => setDialog("help")}
          >
            Keys <kbd>?</kbd>
          </button>
        )}
        <span className="count" role="status">
          {all ? `${shown.length} of ${all.length}` : "Loading …"}
        </span>
      </div>
      {error && (
        <p className="problem" role="alert">
          {error}
        </p>
      )}
      {all &&
        (isPhone ? (
          <PhoneList shown={shown} marks={marks} uses={uses} onOpen={open} />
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
          />
        ))}
      {concept && <ConceptPanel key={concept} id={concept} onClose={close} />}
      {dialog === "columns" && <Columns onClose={() => setDialog("")} />}
      {dialog === "new" && (
        <NewConcept
          onClose={() => setDialog("")}
          onCreated={() => setDialog("")}
        />
      )}
      {dialog === "help" && <Help onClose={() => setDialog("")} />}
    </Frame>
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
}) {
  const [position, setPosition] = useState<Position>({ row: 0, col: 0 });
  const [editing, setEditing] = useState<string | null>(null);
  const [dialog, setDialog] = useState<WordDialogKind | null>(null);
  const [size, setSize] = useState({ width: 1000, height: 600 });
  const [from, setFrom] = useState(0);

  const row = Math.min(position.row, Math.max(0, shown.length - 1));
  const col = Math.min(position.col, locales.length - 1);
  const concept = shown[row];
  const locale = locales[col] ?? "";
  const word = concept?.cells[locale]?.[0];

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

  const place = (c: TableConcept, w: TableWord, at: string) => ({
    locale: at,
    concept: c.id,
    concepts: all.filter((x) => x.cells[at]?.some((y) => y.id === w.id)),
  });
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

  const keys: Keys = {
    ArrowDown: () => move(row + 1, col),
    ArrowUp: () => move(row - 1, col),
    ArrowRight: () => move(row, col + 1),
    ArrowLeft: () => move(row, col - 1),
    PageDown: () => move(row + page, col),
    PageUp: () => move(row - page, col),
    Home: () => move(0, col),
    End: () => move(shown.length - 1, col),
    Enter: () => setEditing(word?.text ?? ""),
    F2: () => setEditing(word?.text ?? ""),
    Space: () => say(word),
    o: () => concept && onOpen(concept.id),
    r: () => word && setDialog("sound"),
    i: () => word && setDialog("ipa"),
    m: nextMark,
  };
  useKeys(keys, active && editing === null && !dialog);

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
        aria-label="Concepts and languages"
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
              Concept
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
            />
          ))}
        </div>
        {!shown.length && (
          <p className="empty">
            Nothing here. Change the search or the filter.
          </p>
        )}
      </div>
      {concept && (
        <Inspector
          concept={concept}
          word={word}
          locale={locale}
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
}) {
  return (
    <div
      className="gridrow"
      role="row"
      aria-rowindex={index + 2}
      style={{ gridTemplateColumns: template, width, top: (index + 1) * ROW }}
    >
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
              if (editing === null) actions.edit(word?.text ?? "");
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
                    (concept.none.includes(locale) ? "no own word" : "–")}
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
  const text = complete
    ? "checked"
    : checked.length
      ? `checked: ${checked.join(", ")}`
      : "not checked";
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
        <span className="badge" title={`This word has ${count} concepts`}>
          ×{count}
        </span>
      )}
      {(word.audio_old || word.ipa_old) && (
        <span
          className="badge warn"
          title={`${word.audio_old ? "Audio" : "IPA"} out of date`}
        >
          old
        </span>
      )}
    </>
  );
}

function Inspector({
  concept,
  word,
  locale,
  mark,
  place,
  onDialog,
  onOpen,
  onNextMark,
}: {
  concept: TableConcept;
  word?: TableWord;
  locale: string;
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
  const extra = concept.cells[locale]?.slice(1) ?? [];
  return (
    <section className="inspect" aria-label="Selected word">
      <div className="line">
        {word ? (
          <>
            <span className="big" {...textIn(locale)}>
              {word.text}
            </span>
            <span className="ipa">{word.ipa ?? "no IPA"}</span>
          </>
        ) : (
          <span className="muted">No word. Press Enter to add one.</span>
        )}
        <span className="muted">
          {concept.label}
          {concept.clarification && `: ${concept.clarification}`}
        </span>
        {others.length > 0 && (
          <span className="badge">
            also: {others.map((c) => c.label).join(", ")}
          </span>
        )}
        {extra.length > 0 && (
          <span className="badge">
            extra: {extra.map((w) => w.text).join(", ")}
          </span>
        )}
        <span className="muted">in {plural(decks, "deck")}</span>
        {mark && <span className="problem">{mark}</span>}
      </div>
      <div className="line">
        <button
          type="button"
          className="btn small"
          disabled={!word?.audio}
          onClick={() => say(word)}
        >
          Play <kbd>Space</kbd>
        </button>
        <button
          type="button"
          className="btn small"
          disabled={!word}
          onClick={() => onDialog("sound")}
        >
          Record <kbd>R</kbd>
        </button>
        <button
          type="button"
          className="btn small"
          disabled={!word}
          onClick={() => onDialog("ipa")}
        >
          IPA <kbd>I</kbd>
        </button>
        <button type="button" className="btn small" onClick={onOpen}>
          All languages <kbd>O</kbd>
        </button>
        {word && place && (
          <WordActions word={word} split={() => splitText(word, place)} />
        )}
        {onNextMark && (
          <button type="button" className="btn small" onClick={onNextMark}>
            Next <kbd>M</kbd>
          </button>
        )}
      </div>
    </section>
  );
}

export function WordActions({
  word,
  split,
}: {
  word: TableWord;
  split: () => void;
}) {
  return (
    <>
      {word.audio_old && (
        <button
          type="button"
          className="btn small"
          title="The audio belongs to the old text"
          onClick={() => stillRight(word, "audio")}
        >
          Audio is still right
        </button>
      )}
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
            aria-label={`Language ${i + 1}`}
            value={value}
            onChange={(e) => pick(i, e.target.value)}
          >
            {languages.map((l) => (
              <option key={l.locale} value={l.locale}>
                {l.name}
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
        {!shown.length && <li className="empty">Nothing here.</li>}
      </ul>
    </>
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
    <Dialog title="Languages in the table" onClose={onClose} wide>
      <div className="chips">
        {languages.map(({ locale, name }) => (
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
            {name}
          </label>
        ))}
      </div>
      <p className="muted">The order is the order of your clicks.</p>
      <div className="row">
        <button type="button" className="btn primary" onClick={onClose}>
          Done
        </button>
        <button
          type="button"
          className="btn"
          onClick={() => setColumns(languages.map((l) => l.locale))}
        >
          All
        </button>
      </div>
    </Dialog>
  );
}

const HELP: [string, string][] = [
  ["↑ ↓ ← →", "Move. Page up, page down, home and end work too"],
  ["Enter", "Edit. Again: save and go down"],
  ["Tab", "Save and go to the next language"],
  ["Esc", "Cancel, or close"],
  ["Space", "Play the audio"],
  ["R", "Record or upload audio"],
  ["I", "Edit the IPA"],
  ["O", "Open the concept with all languages"],
  ["M", "Go to the next mark of the to-do list"],
  ["N", "New concept"],
  ["C", "Select the languages"],
  ["/", "Search"],
  ["U", "Undo your last change"],
  ["Ctrl K", "Go to a page, deck or concept"],
];

const Help = ({ onClose }: { onClose: () => void }) => (
  <Dialog title="Keys" onClose={onClose}>
    <dl className="help">
      {HELP.map(([key, text]) => (
        <div key={key}>
          <dt>
            <kbd>{key}</kbd>
          </dt>
          <dd>{text}</dd>
        </div>
      ))}
    </dl>
    <p className="muted">
      Green dot: text and audio are checked. Ring: one of them. ×2: the word has
      two concepts. +1: the concept has one more word.
    </p>
    <button type="button" className="btn" onClick={onClose}>
      <Icon name="check" /> Close
    </button>
  </Dialog>
);
