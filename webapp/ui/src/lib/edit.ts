import { ask } from "../ui/Dialog";
import { get } from "./api";
import { languageName } from "./app";
import { plural } from "./text";
import type { Op, WordChoice } from "./types";

interface EditedWord {
  id: string;
  text: string;
  locale: string;
  /** All concepts of the word, with names that the person understands */
  concepts: { id: string; label: string }[];
}

export interface TextEdit {
  op: Op;
  /** The text of the word itself changed: no other word is used */
  inPlace: boolean;
  existing: WordChoice | null;
}

/**
 * The questions for a corrected text: for which concepts, and which word if the text exists
 * already. Null if the person cancels.
 */
export async function editText(
  word: EditedWord,
  concept: string,
  value: string,
): Promise<TextEdit | null> {
  const text = value.normalize("NFC").trim();
  if (!text || text === word.text) return null;
  let scope = "all";
  const others = word.concepts.filter((c) => c.id !== concept);
  const here = word.concepts.find((c) => c.id === concept);
  if (others.length) {
    const answer = await ask(
      `“${word.text}” has ${plural(word.concepts.length, "meaning")}`,
      [
        { value: "all", label: `Correct it for all: ${labels(word.concepts)}` },
        { value: "concept", label: `Only for “${here?.label ?? concept}”` },
      ],
    );
    if (!answer) return null;
    scope = answer;
  }
  let existing: WordChoice | null = null;
  let choice = "";
  const query = new URLSearchParams({ locale: word.locale, text });
  // Without a connection, the server decides later. It connects the only word with this text.
  const found = await get<WordChoice[]>(`/api/words?${query}`).catch(() => []);
  const same = found.filter((w) => w.id !== word.id);
  if (same.length === 1) existing = same[0] ?? null;
  if (same.length > 1) {
    const answer = await ask(
      `“${text}” exists already in ${languageName(word.locale)}`,
      [
        ...same.map((w) => ({
          value: w.id,
          label: `The same word as “${w.labels?.join(", ")}” ${w.ipa ?? ""}`,
        })),
        { value: "new", label: "Another word with another sound" },
      ],
    );
    if (!answer) return null;
    choice = answer;
    existing = same.find((w) => w.id === answer) ?? null;
  }
  return {
    op: {
      op: "set_word",
      concept,
      word: word.id,
      text,
      old: word.text,
      scope,
      existing: choice,
    },
    inPlace: !existing && (scope === "all" || !others.length),
    existing,
  };
}

const labels = (concepts: { label: string }[]) =>
  concepts.map((c) => c.label).join(", ");
