import { CardSize } from "../ui/layout";
import { tx } from "../i18n/known";
import { msg, t } from "../lib/i18n";
import { useEffect, useRef, type ReactNode, type RefObject } from "react";
import { deckName, saveSettings, useSettings } from "../lib/app";
import type { Deck } from "../lib/types";
import { HelpTip } from "../ui/HelpTip";
import { useKeys } from "../ui/keys";
import { Key } from "../ui/Shortcuts";

/** Stays the same for the next cards, and for the next visit. */
export function useAnswers(standard: boolean): boolean {
  const answers = useSettings().show_answers ?? standard;
  useKeys({ answers: () => saveSettings({ show_answers: !answers }) });
  return answers;
}

/** How the cards look: with the answers, and how large */
export const AnswerSwitch = ({ answers }: { answers: boolean }) => (
  <>
    <label className="check">
      <input
        type="checkbox"
        checked={answers}
        onChange={(e) => saveSettings({ show_answers: e.target.checked })}
      />
      {t("Show the answers")} <Key action="answers" />
    </label>
    <CardSize />
  </>
);

const END = 12;
/** On one line. If there is no room, the middle is missing: the end says which deck it is. */
export function DeckTitle({ deck }: { deck: Deck }) {
  const name = deckName(deck);
  return (
    <b className="decktitle" title={name}>
      <span>{name.slice(0, -END)}</span>
      <span>{name.slice(-END)}</span>
    </b>
  );
}

/** "Add" on a phone, and the long text on a computer */
export const AddLabel = ({ children }: { children: string }) => (
  <>
    <span className="onlyphone">{t("Add")}</span>
    <span className="notphone">{children}</span>
  </>
);

export const useIpa = (): boolean => useSettings().show_ipa ?? true;

export const IpaSwitch = () => (
  <label className="check">
    <input
      type="checkbox"
      checked={useIpa()}
      onChange={(e) => saveSettings({ show_ipa: e.target.checked })}
    />
    {t("Show the IPA")}
  </label>
);

/** Keeps the current line of a list in view. */
export function useCurrentInView(
  current: string,
): RefObject<HTMLUListElement | null> {
  const list = useRef<HTMLUListElement>(null);
  useEffect(() => {
    list.current
      ?.querySelector("[aria-current]")
      ?.scrollIntoView({ block: "nearest" });
  }, [current]);
  return list;
}

/** What a learner does with a card. The names are the ones in Anki. */
const CARD_HELP: Record<string, string> = {
  Pronunciation: msg(
    "The learner sees the word in their own language, and says it in the new language.",
  ),
  Spelling: msg(
    "The learner sees the word in their own language, hears it in the new language, and writes it.",
  ),
  Listening: msg("The learner hears it, and says what it is."),
  Reading: msg(
    "The learner reads it in the new language, and says what it means.",
  ),
  Meaning: msg(
    "The learner reads a sentence, and says what the marked word means in it.",
  ),
  Word: msg("The learner says which word is missing in the sentence."),
  Gap: msg("The learner says what is missing in the sentence."),
  Letter: msg("The learner sees a letter, and says its sound."),
  Writing: msg("The learner reads the sound, and writes the letter."),
  Shape: msg(
    "The learner sees a letter as it looks inside of a word, and says which letter it is.",
  ),
  Symbol: msg("The learner sees a phonetic symbol, and says the sound."),
  Test: msg(
    "The learner hears two similar words, and says which one is shown.",
  ),
};

export const CardTitle = ({
  card,
  children,
}: {
  card: string;
  children?: ReactNode;
}) => {
  const help = CARD_HELP[card.replace(/ ?\d$/, "")];
  return (
    <h2>
      <span className="row">
        {tx(card)}
        {help && <HelpTip about={tx(card)}>{t(help)}</HelpTip>}
      </span>
      {children}
    </h2>
  );
};
