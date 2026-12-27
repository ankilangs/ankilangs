import { beforeEach, expect, test } from "vitest";
import { session } from "../lib/app";
import type { Deck } from "../lib/types";
import { byLanguage, findDecks } from "./find";

const deck = (id: string, kind: Deck["kind"], name: string): Deck => ({
  id,
  kind,
  list: "",
  list_name: name,
  source: "en_us",
  target: id.includes("_ar_") ? "ar_xa" : "es_es",
  builds_on: "",
});
const decks = [
  deck("en_to_es_625", "concepts", "625 words"),
  deck("en_to_es_grammar", "gap", "Spanish (EN to ES) | Grammar"),
  deck("en_to_ar_alphabet", "letter", "Arabic (EN to AR) | Alphabet"),
];

beforeEach(() => {
  const language = (locale: string, name: string) => ({
    locale,
    name,
    rtl: false,
    tag: "",
  });
  session.set({
    account: null,
    version: "",
    logins: { github: false, email: false },
    languages: [
      language("en_us", "English"),
      language("es_es", "Spanish"),
      language("ar_xa", "Arabic"),
    ],
  });
});

const found = (query: string) => findDecks(decks, query).map((d) => d.id);

test("finds a deck by any words of its name, languages or ID", () => {
  expect(found("")).toHaveLength(3);
  expect(found("gram SPANISH")).toEqual(["en_to_es_grammar"]);
  expect(found("en es 625")).toEqual(["en_to_es_625"]);
  expect(found("arabic alph")).toEqual(["en_to_ar_alphabet"]);
  expect(found("arabic grammar")).toEqual([]);
});

test("groups by the language that people learn", () => {
  const names = byLanguage(decks).map(([name, d]) => [name, d.length]);
  expect(names).toEqual([
    ["Arabic", 1],
    ["Spanish", 2],
  ]);
});
