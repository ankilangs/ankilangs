import { msg, t } from "../lib/i18n";
import { tx } from "../i18n/known";
import type { Deck, Op, SentenceNote } from "../lib/types";

export interface FieldInfo {
  label: string;
  /** The form offers the words of concepts */
  example?: boolean;
  /** Not a text of one of the two languages: IPA, tags, priority */
  plain?: boolean;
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

const example = (n: number, help?: string): FieldInfo => ({
  label: `Example word ${n}`,
  help,
  side: "source",
  example: true,
});

/** The labels of the form. The fields are in `al_tools/sentences.py`. */
const FIELDS: Record<string, FieldInfo> = {
  word: { label: msg("Word or expression"), side: "target" },
  ipa: { label: msg("IPA"), side: "target", plain: true },
  part_of_speech: { label: msg("Part of speech"), side: "source" },
  definition: { label: msg("Explanation"), side: "source", long: true },
  sentence_1: sentence(1),
  sentence_2: sentence(2),
  sentence_3: sentence(3),
  sentence_4: sentence(4),
  sentence_5: sentence(5),
  usage: { label: msg("Usage"), side: "source", long: true },
  say_it: {
    label: msg("Help for the pronunciation"),
    help: msg(
      "Only for a surprise. With a text here, the note has one more card.",
    ),
    side: "source",
  },
  sentence: { label: msg("Sentence"), side: "target", long: true },
  cue: {
    label: msg("Cue under the sentence"),
    help: msg("What to choose from, or the meaning of the gap."),
    side: "source",
  },
  translation: { label: msg("Translation"), side: "source", long: true },
  rule: { label: msg("Why it is right"), side: "source", long: true },
  also_correct: { label: msg("Also correct"), side: "target" },
  tags: {
    label: msg("Tags in Anki"),
    help: msg("Separated by spaces"),
    side: "source",
    plain: true,
  },
  priority: {
    label: msg("Priority"),
    help: msg("1 essential, 2 useful, 3 later"),
    side: "source",
    plain: true,
  },
  letter: { label: msg("Letter"), side: "target" },
  romanization: { label: msg("In Latin letters"), side: "source", plain: true },
  group: {
    label: msg("Group"),
    help: msg("For example: consonant"),
    side: "source",
  },
  sound: { label: msg("How it sounds"), side: "source" },
  tip: { label: msg("Tip"), side: "source", long: true },
  hint: {
    label: msg("Hint on the question"),
    help: msg("Only if two letters have the same sound."),
    side: "source",
  },
  say: {
    label: msg("What the recording says"),
    help: msg("The letter alone, or its name."),
    side: "target",
  },
  listen_for: {
    label: msg("Which letter do you hear? The two letters"),
    help: msg("Optional: one more card. With a space between them."),
    side: "target",
  },
  listen_to: {
    ...example(4),
    label: msg("The word with one of these two letters"),
  },
  symbol: { label: msg("IPA symbol"), side: "target", plain: true },
  spellings: { label: msg("Usual spellings"), side: "target" },
  word_1: example(1, msg("The listening card uses this one.")),
  word_2: example(2),
  word_3: example(3),
  text_1: { label: msg("First word"), side: "target" },
  ipa_1: { label: msg("IPA of the first word"), side: "target", plain: true },
  meaning_1: { label: msg("Meaning of the first word"), side: "source" },
  text_2: { label: msg("Second word"), side: "target" },
  ipa_2: { label: msg("IPA of the second word"), side: "target", plain: true },
  meaning_2: { label: msg("Meaning of the second word"), side: "source" },
};

/** Fields that mean something else in this kind of deck */
const OF_KIND: Partial<Record<Deck["kind"], Record<string, FieldInfo>>> = {
  word: {
    hint: {
      label: msg("Hint on the question"),
      help: msg(
        "Only if the meaning is not enough to find the word. The card “Word” shows it on the question.",
      ),
      side: "source",
    },
  },
  letter: {
    ipa: {
      label: msg("IPA"),
      side: "target",
      plain: true,
      help: msg("– for no sound"),
    },
    word_1: example(
      1,
      msg(
        "A card asks the learner to read it. So it has only letters that came before.",
      ),
    ),
  },
};

/** With the texts in the language of the app */
export function fieldInfo(kind: Deck["kind"], name: string): FieldInfo {
  const info = OF_KIND[kind]?.[name] ??
    FIELDS[name] ?? { label: name, side: "source" };
  return { ...info, label: t(tx(info.label)), help: info.help && t(info.help) };
}

export const isSentence = (name: string): boolean =>
  /^sentence(_\d)?$/.test(name);

/** The same rules as the server, so that the form can say it at once. "" if all is right. */
export function whyWrong(
  kind: Deck["kind"],
  required: string[],
  values: Record<string, string>,
  examples: string[] = [],
): string {
  for (const name of required)
    if (!values[name]?.trim())
      return t("{field}: the text is empty.", {
        field: fieldInfo(kind, name).label,
      });
  for (const [name, value] of Object.entries(values)) {
    const text = value.trim();
    const { label, example } = fieldInfo(kind, name);
    if (example && text && !text.includes("|") && !examples.includes(text))
      return t("{field}: there is no concept “{text}”.", {
        field: label,
        text,
      });
  }
  let count = 0;
  for (const [name, value] of Object.entries(values)) {
    if (!isSentence(name) || !value.trim()) continue;
    count += 1;
    const label = fieldInfo(kind, name).label;
    if (!/\{.+?\}/.test(value))
      return t(
        "{field}: put the words that the card asks for in braces, {like this}.",
        { field: label },
      );
    if (/[{}]/.test(value.replace(/\{[^{}]+\}/g, "")))
      return t("{field}: a brace has no partner.", { field: label });
  }
  if (kind === "word" && !count)
    return t("A word needs at least one sentence.");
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
