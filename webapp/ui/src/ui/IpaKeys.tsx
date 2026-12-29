import { t } from "../lib/i18n";
import { useState, type KeyboardEvent, type RefObject } from "react";

const COMMON = "ˈˌːəɛɔɪʊæɑʌɒœøyɯɨʃʒŋɲʎɾʁχçðθβɣʔ".match(/./gu) ?? [];
const MARKS = [
  "̃",
  "̯",
  "̩",
  "ʲ",
  "ʰ",
  "ʷ",
  "͡",
  ".",
  "ʂ",
  "ʐ",
  "ɕ",
  "ʑ",
  "ħ",
  "ʕ",
  "ɡ",
  "ɫ",
  "ɥ",
  "ɐ",
  "ɜ",
  "ɵ",
  "ʏ",
];

const CHARACTERS = [...COMMON, ...MARKS];

/**
 * Characters that keyboards do not have. After a click, the input has the focus and the cursor. With the
 * keyboard, all are one stop of the Tab key, and the arrows move between them.
 */
export function IpaKeys({
  input,
  onChange,
}: {
  input: RefObject<HTMLInputElement | null>;
  onChange: (value: string) => void;
}) {
  const [current, setCurrent] = useState(0);
  const insert = (character: string, byMouse: boolean) => {
    const field = input.current;
    if (!field) return;
    const from = field.selectionStart ?? field.value.length;
    const to = field.selectionEnd ?? from;
    onChange(field.value.slice(0, from) + character + field.value.slice(to));
    requestAnimationFrame(() => {
      if (byMouse) field.focus();
      field.setSelectionRange(from + character.length, from + character.length);
    });
  };
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!step) return;
    e.preventDefault(); // else it goes to the next card
    const next = (current + step + CHARACTERS.length) % CHARACTERS.length;
    setCurrent(next);
    (e.currentTarget.children[next] as HTMLElement).focus();
  };
  return (
    <div
      className="ipakeys"
      role="toolbar"
      aria-label={t("IPA characters")}
      onKeyDown={onKeyDown}
    >
      {CHARACTERS.map((c, i) => (
        <button
          key={c}
          type="button"
          tabIndex={i === current ? 0 : -1}
          onMouseDown={(e) => e.preventDefault()}
          onFocus={() => setCurrent(i)}
          onClick={(e) => insert(c, e.detail > 0)}
        >
          {/\p{M}/u.test(c) ? `◌${c}` : c}
        </button>
      ))}
    </div>
  );
}
