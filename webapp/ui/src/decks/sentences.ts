import type { Op, SentenceKind, SentenceNote } from "../lib/types";

export interface FieldInfo {
  label: string;
  help?: string;
  /** Which language of the deck */
  side: "source" | "target";
  long?: boolean;
}

const sentence = (n: number): FieldInfo => ({
  label: `Sentence ${n}`,
  side: "target",
  long: true,
});

/** The labels of the form. The fields are in `al_tools/sentences.py`. */
export const FIELDS: Record<string, FieldInfo> = {
  word: { label: "Word or expression", side: "target" },
  ipa: { label: "IPA", side: "target" },
  part_of_speech: { label: "Part of speech", side: "source" },
  definition: { label: "Explanation", side: "source", long: true },
  sentence_1: sentence(1),
  sentence_2: sentence(2),
  sentence_3: sentence(3),
  sentence_4: sentence(4),
  sentence_5: sentence(5),
  usage: { label: "Usage", side: "source", long: true },
  say_it: {
    label: "Help for the pronunciation",
    help: "Only for a surprise. With a text here, the note has one more card.",
    side: "source",
  },
  sentence: { label: "Sentence", side: "target", long: true },
  cue: {
    label: "Cue under the sentence",
    help: "What to choose from, or the meaning of the gap.",
    side: "source",
  },
  translation: { label: "Translation", side: "source", long: true },
  rule: { label: "Why it is right", side: "source", long: true },
  also_correct: { label: "Also correct", side: "target" },
  tags: { label: "Tags in Anki", help: "Separated by spaces", side: "source" },
};

export const isSentence = (name: string): boolean =>
  /^sentence(_\d)?$/.test(name);

/** The same rules as the server, so that the form can say it at once. "" if all is right. */
export function whyWrong(
  kind: SentenceKind,
  required: string[],
  values: Record<string, string>,
): string {
  for (const name of required)
    if (!values[name]?.trim())
      return `${FIELDS[name]?.label ?? name}: the text is empty.`;
  let count = 0;
  for (const [name, value] of Object.entries(values)) {
    if (!isSentence(name) || !value.trim()) continue;
    count += 1;
    const label = FIELDS[name]?.label ?? name;
    if (!/\{.+?\}/.test(value))
      return `${label}: put the words that the card asks for in braces, {like this}.`;
    if (/[{}]/.test(value.replace(/\{[^{}]+\}/g, "")))
      return `${label}: a brace has no partner.`;
  }
  if (kind === "word" && !count)
    return "Sentence 1: a word needs at least one sentence.";
  return "";
}

/** Only what is different. New texts come first: a word is never without a sentence. */
export function editOps(
  note: Pick<SentenceNote, "id" | "values">,
  values: Record<string, string>,
): Op[] {
  return Object.entries(values)
    .map(([field, text]) => ({
      op: "set_sentence_field",
      note: note.id,
      field,
      value: text.trim(),
      old: note.values[field] ?? "",
    }))
    .filter((op) => op.value !== op.old)
    .sort((a, b) => Number(!a.value) - Number(!b.value));
}
