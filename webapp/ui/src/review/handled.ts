import { redoChange, undoChange } from "../lib/app";
import { t } from "../lib/i18n";
import type { ReviewWord } from "../lib/types";
import { toastUndo } from "../ui/toast";
import type { MarkChange, ReviewSession } from "./session";

/** What undo and redo did with the marks, with the words, so that nobody takes back the wrong one */
export const sayMarks = (changes: MarkChange[]): string =>
  changes
    .map(({ word: { text }, marked }) =>
      marked
        ? t("“{text}” is marked as wrong again", { text })
        : t("“{text}” is not marked as wrong any more", { text }),
    )
    .join(" · ");

/** For a message: the first words, and "…" if there are more */
export const someWords = (words: ReviewWord[], most = 3): string =>
  words
    .slice(0, most)
    .map((w) => w.text)
    .join(", ") + (words.length > most ? " …" : "");

/** Undo: the word is marked again, and all changes for it are gone. */
export function offerUndo(
  session: ReviewSession,
  text: string,
  changes: string[],
  /** What the undo says. Without it: "Undone: text" */
  undone?: string,
): void {
  let again = (): void => undefined;
  toastUndo(
    text,
    async () => {
      for (const id of [...changes].reverse()) await undoChange(id);
      again = session.restore(changes);
    },
    async () => {
      for (const id of changes) await redoChange(id);
      again();
    },
    undone,
  );
}
