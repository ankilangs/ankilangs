import { Fragment, createElement, type ReactNode } from "react";
import { Store } from "./store";

/** The languages of the app itself. Each one but English has a file in `src/i18n`. */
export const UI_LANGUAGES = {
  en: "English",
  de: "Deutsch",
  es: "Español",
  fr: "Français",
};
export type UiLanguage = keyof typeof UI_LANGUAGES;

/** For a number, one text for each plural form of the language */
export type Forms = Partial<Record<Intl.LDMLPluralRule, string>> & {
  other: string;
};
/** The key is the English text in the code. */
export type Messages = Record<string, string | Forms>;

const FILES: Record<
  Exclude<UiLanguage, "en">,
  () => Promise<{ default: Messages }>
> = {
  de: () => import("../i18n/de"),
  es: () => import("../i18n/es"),
  fr: () => import("../i18n/fr"),
};

export const ui = new Store<{ language: UiLanguage; messages: Messages }>({
  language: "en",
  messages: {},
});
export const uiLanguage = (): UiLanguage => ui.get().language;

/** The guide on the website, which has the same languages. It says first what the app is for. */
export const guideUrl = (): string => {
  const language = uiLanguage();
  return `https://ankilangs.org/${language === "en" ? "" : `${language}/`}app/`;
};

const isKnown = (code: unknown): code is UiLanguage =>
  typeof code === "string" && Object.hasOwn(UI_LANGUAGES, code);
const REMEMBERED = "language";

/** What the person selected, or the first language of the browser that the app knows. */
export function wantedLanguage(selected?: string): UiLanguage {
  const wishes = [
    selected,
    localStorage.getItem(REMEMBERED),
    ...navigator.languages.map((l) => l.split("-")[0]),
  ];
  return wishes.find(isKnown) ?? "en";
}

/** Remembers it for the login page too. Without a connection, the old language stays. */
export async function setLanguage(
  language: UiLanguage,
  remember = false,
): Promise<void> {
  if (remember) localStorage.setItem(REMEMBERED, language);
  if (language === uiLanguage()) return;
  const messages = language === "en" ? {} : (await FILES[language]()).default;
  document.documentElement.lang = language;
  ui.set({ language, messages });
}

type Values = Record<string, string | number>;

const fill = (text: string, values: Values): string =>
  text.replace(/\{(\w+)\}/g, (all, name: string) =>
    String(values[name] ?? all),
  );
const lookUp = (text: string): string => {
  const found = ui.get().messages[text];
  return typeof found === "string" ? found : text;
};

/** The text in the language of the app. `{name}` is replaced by a value. */
export const t = (text: string, values: Values = {}): string =>
  fill(lookUp(text), values);

/** Only marks a text for the translation. `t` must get it later. */
export const msg = (text: string): string => text;

/** `plural(2, "word")` is "2 words". The key of the translation is "{n} word". */
export function plural(n: number, noun: string): string {
  const { language, messages } = ui.get();
  const forms = messages[`{n} ${noun}`];
  const text =
    typeof forms === "object"
      ? (forms[new Intl.PluralRules(language).select(n)] ?? forms.other)
      : `{n} ${noun}${n === 1 ? "" : "s"}`;
  return fill(text, { n: number(n) });
}

export const number = (n: number): string => n.toLocaleString(uiLanguage());

/** "Spanish and German", in the way of the language */
export const listOf = (items: string[]): string =>
  new Intl.ListFormat(uiLanguage()).format(items);

type Part = ReactNode | ((inside: ReactNode) => ReactNode);

/**
 * Like `t`, for a text with elements inside: `<b>…</b>` is bold, `<a>…</a>` goes to the function
 * `a`, and `{name}` can be an element.
 */
export function rich(text: string, parts: Record<string, Part> = {}) {
  const nodes: ReactNode[] = [];
  let end = 0;
  const translated = lookUp(text);
  for (const m of translated.matchAll(/<(\w+)>(.*?)<\/\1>|\{(\w+)\}/g)) {
    nodes.push(translated.slice(end, m.index));
    end = m.index + m[0].length;
    const [, tag, inside = "", name] = m;
    const part = parts[tag ?? name ?? ""];
    if (tag)
      nodes.push(
        typeof part === "function"
          ? part(inside)
          : createElement("b", null, inside),
      );
    else nodes.push(typeof part === "function" ? null : (part ?? m[0]));
  }
  nodes.push(translated.slice(end));
  return createElement(Fragment, null, ...nodes);
}

const escaped = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** The values of a text that was made from this template. Null if it was not. */
export function valuesOf(template: string, text: string): Values | null {
  const names: string[] = [];
  const pattern = template
    .split(/(\{\w+\})/)
    .map((part) => {
      if (!/^\{\w+\}$/.test(part)) return escaped(part);
      names.push(part.slice(1, -1));
      return "([^]*)";
    })
    .join("");
  const found = new RegExp(`^${pattern}$`).exec(text);
  return (
    found && Object.fromEntries(names.map((n, i) => [n, found[i + 1] ?? ""]))
  );
}
