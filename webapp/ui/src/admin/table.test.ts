import { expect, it } from "vitest";
import type { TableConcept } from "../lib/types";
import { applyLocally, countUses, filterRows, markOf, marksFor } from "./table";

const row = (id: string, label: string, es: string, word: string) =>
  ({
    id,
    label,
    clarification: "",
    priority: id === "c3" ? "1" : "",
    lists: [],
    cells: { es_es: [{ id: word, text: es, audio: "a.mp3" }] },
    explanations: {},
    none: [],
  }) satisfies TableConcept;
const rows = [
  row("c1", "sky", "el cielo", "w1"),
  row("c2", "heaven", "el cielo", "w1"),
  row("c3", "tree", "el árbol", "w3"),
];
const ids = (found: TableConcept[]) => found.map((r) => r.id);

it("searches without accents, in the names and in the words", () => {
  const search = (q: string) =>
    ids(filterRows(rows, "", q, null, countUses(rows)));
  expect(search("arbol")).toEqual(["c3"]);
  expect(search("cielo")).toEqual(["c1", "c2"]);
  expect(search("Heav")).toEqual(["c2"]);
});

it("filters by priority", () => {
  const filter = (key: string) =>
    ids(filterRows(rows, key, "", null, countUses(rows)));
  expect(filter("priority_1")).toEqual(["c3"]);
  expect(filter("priority_")).toEqual(["c1", "c2"]);
});

it("filters shared words and to-do lists, and keeps the current row", () => {
  const uses = countUses(rows);
  expect(ids(filterRows(rows, "shared", "", null, uses))).toEqual(["c1", "c2"]);
  const marks = marksFor(
    [{ concept: "c3", locale: "es_es", text: "too quiet" }],
    "Audio",
  );
  expect(ids(filterRows(rows, "", "", marks, uses))).toEqual(["c3"]);
  expect(ids(filterRows(rows, "", "", marks, uses, "c1"))).toEqual([
    "c1",
    "c3",
  ]);
  expect(markOf(marks, "c3", "es_es")).toBe("too quiet");
});

it("shows a check at once: the text for one concept, the audio for all", () => {
  const checked = (aspect: string) =>
    applyLocally(rows, {
      op: "confirm",
      aspect,
      concept: "c1",
      word: "w1",
    }).map((r) => r.cells.es_es?.[0]?.checked);
  expect(checked("word")).toEqual([["word"], undefined, undefined]);
  expect(checked("audio")).toEqual([["audio"], ["audio"], undefined]);
});

it("shows a corrected word at all its concepts at once", () => {
  const next = applyLocally(rows, {
    op: "set_word",
    word: "w1",
    scope: "all",
    text: "los cielos",
  });
  expect(next.map((r) => r.cells.es_es?.[0]?.text)).toEqual([
    "los cielos",
    "los cielos",
    "el árbol",
  ]);
  expect(next[0]?.cells.es_es?.[0]?.audio_old).toBe(true);
  expect(next[2]).toBe(rows[2]);
});
