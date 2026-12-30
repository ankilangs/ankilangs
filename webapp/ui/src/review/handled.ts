import { undoChange } from "../lib/app";
import type { ReviewSession } from "./session";

/** The word is marked again, and all changes for it are gone. */
export async function undoHandled(
  session: ReviewSession,
  changes: string[],
): Promise<void> {
  for (const id of [...changes].reverse()) await undoChange(id);
  session.restore(changes);
}
