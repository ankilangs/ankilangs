import { expect, test } from "vitest";
import { editOps, whyWrong } from "./sentences";

const word = (more: Record<string, string>) =>
  whyWrong("word", ["word", "definition"], {
    word: "fox",
    definition: "an animal",
    ...more,
  });

test("says what is wrong before the form is sent", () => {
  expect(word({ sentence_1: "A {fox}." })).toBe("");
  expect(word({})).toMatch(/at least one sentence/);
  expect(word({ sentence_1: "A fox." })).toMatch(/^Sentence 1: put/);
  expect(word({ sentence_1: "A {fox} {here." })).toMatch(/no partner/);
  expect(word({ sentence_1: "A {fox}.", word: " " })).toMatch(/is empty/);
});

test("sends only changes, and removes a text after it added another", () => {
  const note = { id: "s0001", values: { word: "fox", sentence_1: "A {fox}." } };
  const ops = editOps(note, {
    word: "fox ",
    sentence_1: "",
    sentence_2: "The {fox}.",
  });
  expect(ops.map((o) => [o.field, o.old, o.value])).toEqual([
    ["sentence_2", "", "The {fox}."],
    ["sentence_1", "A {fox}.", ""],
  ]);
});

test("a letter uses the names of concepts, or its own word", () => {
  const letter = (word: string) =>
    whyWrong("letter", ["letter"], { letter: "ب", word_1: word }, ["the door"]);
  expect(letter("the door")).toBe("");
  expect(letter("بَاب|/baːb/|a door")).toBe("");
  expect(letter("the unicorn")).toMatch(/no concept “the unicorn”/);
});
