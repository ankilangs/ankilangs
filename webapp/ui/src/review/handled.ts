import { messageOf } from "../lib/api";
import { undoChange } from "../lib/app";
import { toast } from "../ui/toast";
import type { ReviewSession } from "./session";

/** The word is marked again, and all changes for it are gone. */
export async function undoHandled(
  session: ReviewSession,
  changes: string[],
): Promise<void> {
  try {
    for (const id of [...changes].reverse()) await undoChange(id);
    session.restore(changes);
  } catch (error) {
    toast(messageOf(error));
  }
}
