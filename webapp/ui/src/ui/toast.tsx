import { useEffect } from "react";
import { messageOf, OfflineError } from "../lib/api";
import { t } from "../lib/i18n";
import { Store, useStore } from "../lib/store";
import { Icon } from "./Icon";

interface Message {
  text: string;
  action?: [label: string, action: () => void];
}
interface Undoable {
  text: string;
  undo: () => Promise<unknown>;
}

/** Only what happened last. It has a fixed place on the page, so it can stay and covers nothing. */
export const message = new Store<Message | null>(null);
/** Nobody must miss these: they stay until the person closes them. */
export const problems = new Store<string[]>([]);
/** What the key U takes back, the newest is last. Only for this page. */
const undoable: Undoable[] = [];
/** How many `MessageLine` are on the page now */
const lines = new Store(0);

const SHOWN_MS = 5000;
let timer: ReturnType<typeof setTimeout> | undefined;

/** Says what happened. After a message without a button, the last "Undo" comes back. */
export function toast(text: string, action?: Message["action"]): void {
  clearTimeout(timer);
  message.set({ text, action });
  if (!action) timer = setTimeout(showLast, SHOWN_MS);
}
function showLast(): void {
  const last = undoable.at(-1);
  if (last) offer(last);
  else message.set(null);
}
const offer = (entry: Undoable): void =>
  toast(entry.text, [t("Undo"), () => void takeBack(entry)]);

export const toastError = (error: unknown): void => {
  const text = messageOf(error);
  problems.set((all) => [...all.filter((x) => x !== text), text]);
};

/** Says what happened. The button and the key U take it back. */
export function toastUndo(text: string, undo: Undoable["undo"]): void {
  const entry = { text, undo };
  undoable.push(entry);
  offer(entry);
}

async function takeBack(entry: Undoable): Promise<void> {
  const index = undoable.indexOf(entry);
  if (index < 0) return; // a second click
  undoable.splice(index, 1);
  try {
    await entry.undo();
    toast(t("Undone: {title}", { title: entry.text }));
  } catch (error) {
    if (error instanceof OfflineError) undoable.splice(index, 0, entry);
    toastError(error);
  }
}

/** For the key U. Again: the change before it. */
export function undoLast(): void {
  const last = undoable.at(-1);
  if (last) void takeBack(last);
  else toast(t("Nothing to undo here. Older changes: page “Changes”"));
}

/** On the next page, nobody sees any more what an old "Undo" would change. */
export function clearMessages(): void {
  clearTimeout(timer);
  message.set(null);
  undoable.length = 0;
}

function MessageText({ text, action }: Message) {
  return (
    <>
      <span className="messagetext" title={text}>
        {text}
      </span>
      {action && (
        <button type="button" className="btn small" onClick={action[1]}>
          {action[0]}
        </button>
      )}
    </>
  );
}

/** The place for messages on a page where people do the same thing many times. */
export function MessageLine({ idle }: { idle?: string }) {
  const now = useStore(message);
  useEffect(() => {
    lines.set((n) => n + 1);
    return () => lines.set((n) => n - 1);
  }, []);
  return (
    <div className="messageline" role="status">
      {now ? (
        <MessageText {...now} />
      ) : (
        idle && <span className="messagetext muted">{idle}</span>
      )}
    </div>
  );
}

// Time to read, decide and click
const SHOWN_WITH_ACTION_MS = 10_000;

/** Problems, and the messages of all pages without a `MessageLine`. */
export function Toasts() {
  const found = useStore(problems);
  const now = useStore(message);
  const floats = useStore(lines) === 0;
  useEffect(() => {
    if (!now?.action || !floats) return;
    const timer = setTimeout(() => message.set(null), SHOWN_WITH_ACTION_MS);
    return () => clearTimeout(timer);
  }, [now, floats]);
  return (
    <>
      <div id="problems">
        {found.map((text) => (
          <div key={text} className="toast bad" role="alert">
            <span>{text}</span>
            <Close
              onClick={() =>
                problems.set((all) => all.filter((x) => x !== text))
              }
            />
          </div>
        ))}
      </div>
      <div id="toasts" role="status">
        {floats && now && (
          <div className="toast">
            <MessageText {...now} />
            <Close onClick={() => message.set(null)} />
          </div>
        )}
      </div>
    </>
  );
}

const Close = ({ onClick }: { onClick: () => void }) => (
  <button
    type="button"
    className="close"
    aria-label={t("Close")}
    onClick={onClick}
  >
    <Icon name="x" />
  </button>
);
