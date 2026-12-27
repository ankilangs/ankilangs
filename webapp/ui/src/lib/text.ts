import { t, uiLanguage } from "./i18n";

export const minutes = (seconds: number): string =>
  seconds < 60
    ? t("less than 1 min")
    : t("{n} min", { n: Math.round(seconds / 60) });

/** For the search: no accents, no upper case. */
export const plain = (text: string): string =>
  text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** The value that `confirm` sends for audio and IPA. */
export const pair = (text: string, value: string): string =>
  JSON.stringify([text, value]);

export const when = (at: string | null): string =>
  at
    ? new Date(at).toLocaleString(
        uiLanguage() === "en" ? undefined : uiLanguage(),
        {
          dateStyle: "medium",
          timeStyle: "short",
        },
      )
    : t("never");

/** `el barco; el buque` → two words. Gender forms (`el actor / la actriz`) are also split. */
export const parts = (text: string): string[] =>
  text
    .split(/\s*;\s*|\s+\/\s+/)
    .map((p) => p.trim())
    .filter(Boolean);
