/** The data of the table, and what the filters do. Without React, so that it can be tested. */
import { plain } from "../lib/text";
import type {
  Op,
  Priority,
  TableConcept,
  TableWord,
  TodoEntry,
} from "../lib/types";

export const TODO: Record<string, string> = {
  audio_marked: "Audio marked by a reviewer",
  text_marked: "Text marked by a reviewer",
  comments: "Comments",
  audio_outdated: "Audio out of date",
  audio_missing: "Audio missing",
  ipa_outdated: "IPA out of date",
  ipa_missing: "IPA missing",
  word_missing: "Words missing",
  several_words: "Several words in one text",
  hint_missing: "Hints missing",
  hint_same: "Hints that do not help",
  hint_differs: "Hints only for one card",
};

export type Uses = ReadonlyMap<string, number>;

/** How many concepts use each word */
export function countUses(rows: TableConcept[]): Uses {
  const uses = new Map<string, number>();
  for (const row of rows)
    for (const words of Object.values(row.cells))
      for (const w of words) uses.set(w.id, (uses.get(w.id) ?? 0) + 1);
  return uses;
}

const OTHER: Record<
  string,
  [label: string, test: (w: TableWord, uses: Uses) => boolean]
> = {
  shared: [
    "Word with several concepts",
    (w, uses) => (uses.get(w.id) ?? 0) > 1,
  ],
  unchecked: ["Text not checked", (w) => !w.checked?.includes("word")],
  unheard: [
    "Audio not checked",
    (w) => !!w.audio && !w.checked?.includes("audio"),
  ],
};

export const PRIORITIES: [value: Priority, label: string][] = [
  ["1", "1: essential"],
  ["2", "2: useful"],
  ["3", "3: later"],
  ["", "Not set"],
];
const PRIORITY = "priority_";

export const FILTERS: [group: string, [key: string, label: string][]][] = [
  ["To do", Object.entries(TODO)],
  ["Priority", PRIORITIES.map(([key, label]) => [PRIORITY + key, label])],
  ["Other", Object.entries(OTHER).map(([key, [label]]) => [key, label])],
];

export type Todo = Record<string, TodoEntry[]>;

export interface Marks {
  /** `concept locale` → what to do */
  cells: Map<string, string>;
  concepts: Map<string, string>;
}

const cellKey = (concept: string, locale: string) => `${concept} ${locale}`;
export const markOf = (marks: Marks, concept: string, locale: string) =>
  marks.cells.get(cellKey(concept, locale)) ?? "";

/** The cells of a to-do list. A shared word is marked at each concept that shows it. */
export function marksFor(entries: TodoEntry[], label: string): Marks {
  const marks: Marks = { cells: new Map(), concepts: new Map() };
  const put = (map: Map<string, string>, key: string, text: string) => {
    const old = map.get(key);
    map.set(key, old && old !== label ? `${old}; ${text}` : text);
  };
  for (const e of entries) {
    const text = e.text ?? label;
    put(marks.concepts, e.concept, text);
    if (e.locale) put(marks.cells, cellKey(e.concept, e.locale), text);
  }
  return marks;
}

export function filterRows(
  rows: TableConcept[],
  filter: string,
  query: string,
  marks: Marks | null,
  uses: Uses,
  keep?: string,
): TableConcept[] {
  const q = plain(query.trim());
  const test = OTHER[filter]?.[1];
  return rows.filter((row) => {
    // The edited row stays, although it does not match any more.
    if (row.id === keep) return true;
    const words = Object.values(row.cells).flat();
    if (marks && !marks.concepts.has(row.id)) return false;
    if (filter.startsWith(PRIORITY) && filter !== PRIORITY + row.priority)
      return false;
    if (test && !words.some((w) => test(w, uses))) return false;
    return (
      !q ||
      plain(row.label).includes(q) ||
      words.some((w) => plain(w.text).includes(q))
    );
  });
}

/** Shows simple edits at once, before the server answers. */
export function applyLocally(rows: TableConcept[], op: Op): TableConcept[] {
  const patch = (id: unknown, change: (w: TableWord) => TableWord) =>
    rows.map((row) => {
      const hit = Object.values(row.cells).some((ws) =>
        ws.some((w) => w.id === id),
      );
      if (!hit) return row;
      const cells = Object.fromEntries(
        Object.entries(row.cells).map(([l, ws]) => [
          l,
          ws.map((w) => (w.id === id ? change(w) : w)),
        ]),
      );
      return { ...row, cells };
    });
  if (op.op === "set_word" && op.scope === "all")
    return patch(op.word, (w) => ({
      ...w,
      text: String(op.text),
      checked: [],
      audio_old: !!w.audio,
      ipa_old: !!w.ipa,
    }));
  if (op.op === "update_word" && op.field === "ipa")
    return patch(op.word, (w) => ({
      ...w,
      ipa: String(op.value),
      ipa_old: false,
    }));
  return rows;
}
