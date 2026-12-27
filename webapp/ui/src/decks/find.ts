import { deckName, languageName, languageOf } from "../lib/app";
import { plain } from "../lib/text";
import type { Deck } from "../lib/types";

/** All words of the search, in any order: "spanish gram", "en es 625". */
export function findDecks<T extends Deck>(decks: T[], query: string): T[] {
  const words = plain(query).split(/\s+/).filter(Boolean);
  return decks.filter((d) => {
    const names = [d.source, d.target]
      .flatMap((l) => [languageName(l), languageOf(l).name])
      .join(" ");
    const text = plain(`${deckName(d)} ${names} ${d.id.replaceAll("_", " ")}`);
    return words.every((w) => text.includes(w));
  });
}

/** One group per language that people learn, by name. */
export function byLanguage<T extends Deck>(decks: T[]): [string, T[]][] {
  const groups = new Map<string, T[]>();
  for (const deck of decks) {
    const name = languageName(deck.target);
    groups.set(name, [...(groups.get(name) ?? []), deck]);
  }
  return [...groups].sort(([a], [b]) => a.localeCompare(b));
}
