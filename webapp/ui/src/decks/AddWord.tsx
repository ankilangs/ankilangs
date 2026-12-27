import { plural, t } from "../lib/i18n";
import { useState } from "react";
import { ApiError, messageOf, post } from "../lib/api";
import { languageName, textIn, useConceptDecks } from "../lib/app";
import { newId } from "../lib/queue";
import { plain } from "../lib/text";
import type { DeckCards, Op } from "../lib/types";
import { ConceptTip } from "../ui/ConceptHelp";
import { Dialog } from "../ui/Dialog";

const ENGLISH = "en_us";

/** A new concept, with its words in the languages of the deck. */
export function AddWord({
  cards: { deck, notes },
  onAdd,
  onClose,
}: {
  cards: DeckCards;
  onAdd: (title: string, op: Op) => void;
  onClose: () => void;
}) {
  const decks = useConceptDecks().filter((d) => d.list === deck.list).length;
  // The name of a concept is in English, so that all reviewers understand it.
  const locales = [...new Set([deck.source, deck.target, ENGLISH])];
  const [words, setWords] = useState<Record<string, string>>({});
  const [meaning, setMeaning] = useState("");
  const [problem, setProblem] = useState("");
  const [checking, setChecking] = useState(false);
  const textOf = (locale: string) =>
    (words[locale] ?? "").normalize("NFC").trim();

  const save = async () => {
    const same = (a: string, b: string) => plain(a) === plain(b);
    const known = notes.some(
      (n) =>
        same(n.source_text, textOf(deck.source)) &&
        same(n.target_text, textOf(deck.target)),
    );
    if (known) return setProblem(t("This deck has a card with these words."));
    const more = meaning.trim();
    const name = textOf(ENGLISH);
    const label = more ? `${name} (${more})` : name;
    const op = {
      op: "create_concept",
      label,
      clarification: more,
      lists: [deck.list],
      words: Object.fromEntries(locales.map((l) => [l, textOf(l)])),
      explanations: more ? { [deck.source]: more } : {},
    };
    const title = `New word: ${textOf(deck.source)} ↔ ${textOf(deck.target)}`;
    setChecking(true);
    try {
      // Ask first: later, the person would not remember what this was about.
      await post("/api/changes", {
        id: newId(),
        title,
        ops: [op],
        dry_run: true,
      });
    } catch (error) {
      setChecking(false);
      return setProblem(
        error instanceof ApiError && error.code === "exists"
          ? t(
              "There is a concept “{label}” already. If you mean another meaning, write it below.",
              { label },
            )
          : messageOf(error),
      );
    }
    onAdd(title, op);
  };

  return (
    <Dialog title={t("Add a word")} onClose={onClose}>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <p className="row nowrap">
          <span>
            {t(
              "One meaning (a concept), with its word or phrase in each language.",
            )}
          </span>
          <ConceptTip />
        </p>
        {locales.map((locale, i) => (
          <label key={locale}>
            {languageName(locale)}
            <input
              type="text"
              required
              maxLength={300}
              data-focus={i ? undefined : true}
              value={words[locale] ?? ""}
              {...textIn(locale)}
              onChange={(e) => setWords({ ...words, [locale]: e.target.value })}
            />
          </label>
        ))}
        <p className="muted">
          {t("A noun with its article, for example “the bank”, “el banco”.")}
        </p>
        <label>
          {t("Which meaning? In {language}, only if there are several", {
            language: languageName(deck.source),
          })}
          <input
            type="text"
            maxLength={100}
            placeholder={t("for money")}
            value={meaning}
            {...textIn(deck.source)}
            onChange={(e) => setMeaning(e.target.value)}
          />
        </label>
        {problem && (
          <p role="alert" className="problem">
            {problem}
          </p>
        )}
        <p className="muted">
          {t(
            "{count} share this list. The word appears in each one when its languages have a word too.",
            { count: plural(decks, "deck") },
          )}
        </p>
        <div className="row">
          <button className="btn primary" disabled={checking}>
            {t("Add")}
          </button>
          <button type="button" className="btn quiet" onClick={onClose}>
            {t("Cancel")}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
