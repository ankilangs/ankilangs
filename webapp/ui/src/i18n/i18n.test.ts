import { readdirSync, readFileSync } from "node:fs";
import ts from "typescript";
import { afterEach, expect, test } from "vitest";
import { plural, t, ui, valuesOf, type Messages } from "../lib/i18n";
import de from "./de";
import es from "./es";
import fr from "./fr";
import { KNOWN, tx } from "./known";

const LANGUAGES = { de, es, fr } as Record<"de" | "es" | "fr", Messages>;
const ROOT = `${import.meta.dirname}/..`;
const filesIn = (folder: string, end: RegExp): string[] =>
  readdirSync(folder, { recursive: true, encoding: "utf8" })
    .filter((f) => end.test(f) && !f.includes("test"))
    .map((f) => `${folder}/${f}`);
const SOURCES = filesIn(ROOT, /\.tsx?$/).filter(
  (f) => !/i18n\/(de|es|fr)\.ts$/.test(f),
);

/** All texts in `t`, `rich`, `msg` and `plural`, also behind a condition */
function keysInCode(): Set<string> {
  const keys = new Set<string>();
  const add = (node: ts.Node | undefined, make: (text: string) => string) => {
    if (!node) return;
    if (ts.isConditionalExpression(node)) {
      add(node.whenTrue, make);
      add(node.whenFalse, make);
    } else if (ts.isStringLiteralLike(node)) keys.add(make(node.text));
  };
  for (const file of SOURCES) {
    const visit = (node: ts.Node): void => {
      if (ts.isCallExpression(node) && ts.isIdentifier(node.expression)) {
        const name = node.expression.text;
        if (["t", "rich", "msg"].includes(name))
          add(node.arguments[0], (x) => x);
        if (name === "plural") add(node.arguments[1], (x) => `{n} ${x}`);
      }
      ts.forEachChild(node, visit);
    };
    const text = readFileSync(file, "utf8");
    visit(ts.createSourceFile(file, text, ts.ScriptTarget.Latest));
  }
  return keys;
}
const KEYS = keysInCode();
/** `{name}` and `<b>`, which a translation must have too */
const partsOf = (text: string) =>
  [...new Set(text.match(/\{\w+\}|<\w+>/g) ?? [])].sort();

afterEach(() => ui.set({ language: "en", messages: {} }));

test.each(Object.entries(LANGUAGES))("%s has all texts", (_, messages) => {
  expect([...KEYS].filter((k) => !(k in messages))).toEqual([]);
  expect(Object.keys(messages).filter((k) => !KEYS.has(k))).toEqual([]);
});

test.each(Object.entries(LANGUAGES))("%s keeps the values", (_, messages) => {
  for (const [key, text] of Object.entries(messages))
    for (const form of typeof text === "string" ? [text] : [text.other])
      expect([key, partsOf(form)]).toEqual([key, partsOf(key)]);
});

/** Titles of older changes: the history still has them. */
const OLD = ["Card is clear: {word}"];

test("texts from the server still exist there", () => {
  const code = [
    ...filesIn(`${ROOT}/../../server`, /\.py$/),
    ...filesIn(`${ROOT}/../../../al_tools`, /\.py$/),
    ...SOURCES.filter((f) => !f.endsWith("known.ts")),
  ]
    .map((f) => readFileSync(f, "utf8"))
    .join("\n");
  const longest = (text: string) =>
    text.split(/\{\w+\}/).sort((a, b) => b.length - a.length)[0] ?? "";
  expect(
    KNOWN.filter((k) => !OLD.includes(k)).filter(
      (k) => !code.includes(longest(k).replace(/^\W+/, "").trim()),
    ),
  ).toEqual([]);
});

test("known texts are translated, words are not", () => {
  ui.set({ language: "de", messages: de });
  expect(tx("Undo: Corrected: the bank")).toBe(
    "Rückgängig: Korrigiert: the bank",
  );
  expect(tx("Reading of 'claro' (light): no hint")).toBe(
    "Lesen von 'claro' (light): kein Hinweis",
  );
  expect(tx("light → bright")).toBe("light → bright");
  expect(tx("noon: 12 pm")).toBe("noon: 12 pm");
  expect(plural(1, "word")).toBe("1 Wort");
  expect(plural(1200, "word")).toBe("1.200 Wörter");
  expect(t("a text without a translation {n}", { n: 1 })).toBe(
    "a text without a translation 1",
  );
});

test("values of a template", () => {
  expect(valuesOf("{a}: no (hint)", "x: y: no (hint)")).toEqual({ a: "x: y" });
  expect(valuesOf("{a}: no hint", "x")).toBeNull();
});
