export const plural = (n: number, noun: string): string =>
  `${n.toLocaleString("en")} ${noun}${n === 1 ? "" : "s"}`;

export const minutes = (seconds: number): string =>
  seconds < 60 ? "less than 1 min" : `${Math.round(seconds / 60)} min`;

/** For the search: no accents, no upper case. */
export const plain = (text: string): string =>
  text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** The value that `confirm` sends for audio and IPA. */
export const pair = (text: string, value: string): string =>
  JSON.stringify([text, value]);

export const when = (at: string | null): string =>
  at
    ? new Date(at).toLocaleString(undefined, {
        dateStyle: "medium",
        timeStyle: "short",
      })
    : "never";

/** `el barco; el buque` → two words. Gender forms (`el actor / la actriz`) are also split. */
export const parts = (text: string): string[] =>
  text
    .split(/\s*;\s*|\s+\/\s+/)
    .map((p) => p.trim())
    .filter(Boolean);
