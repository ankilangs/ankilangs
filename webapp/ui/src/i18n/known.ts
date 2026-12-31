import { msg, t, valuesOf } from "../lib/i18n";

/**
 * Texts that reach the app in English: titles of changes (the history has them in one language for
 * all), messages and problems from the server. `tx` finds the template and translates it.
 * The first one that fits counts, so the general ones are at the end.
 */
export const KNOWN = [
  // Titles of changes
  msg("Undo: {change}"),
  msg("New word: {word}"),
  msg("New note: {word}"),
  msg("New note"),
  msg("New deck: {deck}"),
  msg("Checked: {word}"),
  msg("Corrected: {word}"),
  msg("Connected to the existing word “{word}”"),
  msg("Moved: {word}"),
  msg("Deleted: {word}"),
  msg("New recording: {word}"),
  msg("Audio removed: {word}"),
  msg("Audio of {word} is right"),
  msg("IPA of {word}"),
  msg("Hint of {word}"),
  msg("Note of {word}"),
  msg("Card is clear: {word}"),
  msg("Comment on {word}"),
  msg("Audio is wrong: {word}"),
  msg("Something is wrong: {word}"),
  msg("Comment closed: {word}"),
  msg("Comment closed"),
  msg("Comment sent: {word}"),
  msg("Left to the admin"),
  msg("The admin will make new audio"),
  msg("{n} words checked"),
  msg("1 word checked"),
  msg("{n} words marked"),
  msg("1 word marked"),
  // Fields and lists
  msg("Sentence {n}"),
  msg("Example word {n}"),
  msg("Shape {n}"),
  // Messages of the app and the server
  msg("No connection to the server."),
  msg("This file cannot be played."),
  msg("This file takes too long to read."),
  msg("The recording is empty."),
  msg("This is not an audio file that we can read."),
  msg("There is only silence. Is the microphone on?"),
  msg("The recording is too short. Speak after the tap."),
  msg("Longer than {n} seconds."),
  msg("This link is too old. Ask for a new one."),
  msg("Too many tries. Wait a little."),
  msg("We have too many messages now. Try again in some days."),
  msg("This is not an e-mail address."),
  msg("The e-mail address or the password is wrong."),
  msg("Use at least {n} characters."),
  msg("Confirm an e-mail address first."),
  msg("the text is empty"),
  msg("the text must be one line"),
  msg("changed in the meantime"),
  msg("this is not one of your languages"),
  msg("the recording is gone, send it again"),
  msg("the comment is empty"),
  msg("there is no concept “{word}”"),
  msg("the concept has this word already"),
  // Problems of cards
  msg("{card} of {word}: no hint"),
  msg("{card} of {word}: another card has the same hint {hint}"),
  msg("{word}: no word in {locale}"),
  msg("{word}: the audio says {other}"),
  msg("{word}: is in the deck twice"),
  msg("{word}: {problem}"),
  msg("{letter} is not in {word}"),
  msg("{word} is not a word with IPA and audio"),
  msg("{word} is not a word with IPA"),
  msg("{word} has {letters}, too early"),
  msg("{word} is word 1 of two letters"),
  msg("{word} needs audio and one of {letters}"),
  msg("{sound} must be once in {ipa}"),
];

/** These values are known texts too. All others are words, and must stay as they are. */
const NESTED = new Set(["change", "problem", "card"]);

/** Translates a text that was made in English. An unknown text stays. */
export function tx(text: string): string {
  for (const template of KNOWN) {
    const values = valuesOf(template, text);
    if (!values) continue;
    // "word: something" fits to many texts.
    if ("problem" in values && tx(String(values.problem)) === values.problem)
      continue;
    for (const name of Object.keys(values))
      if (NESTED.has(name)) values[name] = tx(String(values[name]));
    return t(template, values);
  }
  return CARDS.has(text) ? t(text) : text;
}

/** The names of the cards in Anki */
const CARDS = new Set([
  msg("Pronunciation"),
  msg("Spelling"),
  msg("Listening"),
  msg("Reading"),
  msg("Meaning"),
  msg("Word"),
  msg("Gap"),
  msg("Letter"),
  msg("Writing"),
  msg("Symbol"),
]);
