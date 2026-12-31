import { redoChange, undoChange } from "../lib/app";
import { toastUndo } from "../ui/toast";
import type { ReviewSession } from "./session";

/** Undo: the word is marked again, and all changes for it are gone. */
export function offerUndo(
  session: ReviewSession,
  text: string,
  changes: string[],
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
  );
}
