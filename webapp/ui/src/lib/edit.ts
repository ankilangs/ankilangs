import { plural, t } from "./i18n";
import { ask } from "../ui/Dialog";
import { get } from "./api";
import { languageName } from "./app";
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
      t("“{text}” has {count}", {
        text: word.text,
        count: plural(word.concepts.length, "meaning"),
      }),
      [
        {
          value: "all",
          label: t("Correct it for all: {meanings}", {
            meanings: labels(word.concepts),
          }),
        },
        {
          value: "concept",
          label: t("Only for “{meaning}”", { meaning: here?.label ?? concept }),
        },
      ],
    );
    if (!answer) return null;
    scope = answer;
  }
  const found = await findWord(word.locale, text, word.id);
  if (!found) return null;
  const { existing, choice } = found;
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

/**
 * An existing word with this text. If there are several, the person selects. Null: canceled.
 * Without a connection, the server decides later. It connects the only word with this text.
 */
export async function findWord(
  locale: string,
  text: string,
  besides: string,
): Promise<{ existing: WordChoice | null; choice: string } | null> {
  const query = new URLSearchParams({ locale, text });
  const found = await get<WordChoice[]>(`/api/words?${query}`).catch(() => []);
  const same = found.filter((w) => w.id !== besides);
  if (same.length < 2) return { existing: same[0] ?? null, choice: "" };
  const choice = await ask(
    t("“{text}” exists already in {language}", {
      text,
      language: languageName(locale),
    }),
    [
      ...same.map((w) => ({
        value: w.id,
        label: t("The same word as “{word}” {ipa}", {
          word: w.labels?.join(", ") ?? "",
          ipa: w.ipa ?? "",
        }),
      })),
      { value: "new", label: t("Another word with another sound") },
    ],
  );
  if (!choice) return null;
  return { existing: same.find((w) => w.id === choice) ?? null, choice };
}

const labels = (concepts: { label: string }[]) =>
  concepts.map((c) => c.label).join(", ");
