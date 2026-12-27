import { useEffect, useRef, type ReactNode, type RefObject } from "react";
import { saveSettings, useAccount } from "../lib/app";
import { HelpTip } from "../ui/HelpTip";
import { useKeys } from "../ui/keys";
import { Key } from "../ui/Shortcuts";

/** Stays the same for the next cards, and for the next visit. */
export function useAnswers(standard: boolean): boolean {
  const answers = useAccount().settings.show_answers ?? standard;
  useKeys({ Space: () => saveSettings({ show_answers: !answers }) });
  return answers;
}

export const AnswerSwitch = ({ answers }: { answers: boolean }) => (
  <label className="check">
    <input
      type="checkbox"
      checked={answers}
      onChange={(e) => saveSettings({ show_answers: e.target.checked })}
    />
    Show the answers <Key>Space</Key>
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
  Pronunciation:
    "The learner sees the word in their own language, and says it in the new language.",
  Spelling:
    "The learner sees the word in their own language, hears it in the new language, and writes it.",
  Listening: "The learner hears it, and says what it is.",
  Reading: "The learner reads it in the new language, and says what it means.",
  Meaning:
    "The learner reads a sentence, and says what the marked word means in it.",
  Word: "The learner says which word is missing in the sentence.",
  Gap: "The learner says what is missing in the sentence.",
  Letter: "The learner sees a letter, and says its sound.",
  Writing: "The learner reads the sound, and writes the letter.",
  Shapes:
    "The learner sees a letter as it looks inside of a word, and says which letter it is.",
  Symbol: "The learner sees a phonetic symbol, and says the sound.",
  Test1: "The learner hears two similar words, and says which one is shown.",
};

export const CardTitle = ({
  card,
  children,
}: {
  card: string;
  children?: ReactNode;
}) => {
  const help = CARD_HELP[card.replace(/^Test\d$/, "Test1")];
  return (
    <h2>
      <span className="row">
        {card}
        {help && <HelpTip about={card}>{help}</HelpTip>}
      </span>
      {children}
    </h2>
  );
};
