import { t } from "../lib/i18n";
import type { RefObject } from "react";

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

/** Characters that keyboards do not have. The input keeps the focus and the cursor. */
export function IpaKeys({
  input,
  onChange,
}: {
  input: RefObject<HTMLInputElement | null>;
  onChange: (value: string) => void;
}) {
  const insert = (character: string) => {
    const field = input.current;
    if (!field) return;
    const from = field.selectionStart ?? field.value.length;
    const to = field.selectionEnd ?? from;
    onChange(field.value.slice(0, from) + character + field.value.slice(to));
    requestAnimationFrame(() => {
      field.focus();
      field.setSelectionRange(from + character.length, from + character.length);
    });
  };
  return (
    <div className="ipakeys" role="group" aria-label={t("IPA characters")}>
      {[...COMMON, ...MARKS].map((c) => (
        <button
          key={c}
          type="button"
          tabIndex={-1}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => insert(c)}
        >
          {/\p{M}/u.test(c) ? `◌${c}` : c}
        </button>
      ))}
    </div>
  );
}
