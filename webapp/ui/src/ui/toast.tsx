import { useEffect } from "react";
import { Store, useStore } from "../lib/store";

interface Message {
  text: string;
  action?: [label: string, action: () => void];
  slot?: string;
  id: number;
}
/** The newest is first, so that the older ones do not move when it goes away. */
export const messages = new Store<Message[]>([]);
let count = 0;

// More would cover the card on a phone.
const MOST = 3;

/**
 * Shows a message above the ones before. A message with the same `slot` is replaced:
 * for actions that are only right for the last thing that happened.
 */
export const toast = (
  text: string,
  action?: Message["action"],
  slot?: string,
): void => {
  const isReplaced = (old: Message) =>
    slot ? old.slot === slot : !action && !old.action && old.text === text;
  messages.set((all) =>
    [
      { text, action, slot, id: ++count },
      ...all.filter((old) => !isReplaced(old)),
    ].slice(0, MOST),
  );
};
/** For a message about something that the person cannot see any more */
export const dropToast = (slot: string): void =>
  messages.set((all) => all.filter((m) => m.slot !== slot));
const close = (id: number): void =>
  messages.set((all) => all.filter((m) => m.id !== id));

const SHOWN_MS = 5000;
// Time to read, decide and click
const SHOWN_WITH_ACTION_MS = 10_000;

export const Toasts = () => (
  <div id="toasts" role="status" aria-atomic="false">
    {useStore(messages).map((message) => (
      <Toast key={message.id} message={message} />
    ))}
  </div>
);

function Toast({ message: { id, text, action } }: { message: Message }) {
  const time = action ? SHOWN_WITH_ACTION_MS : SHOWN_MS;
  useEffect(() => {
    const timer = setTimeout(() => close(id), time);
    return () => clearTimeout(timer);
  }, [id, time]);
  return (
    <div className="toast">
      <span>{text}</span>
      {action && (
        <button
          type="button"
          onClick={() => {
            close(id);
            action[1]();
          }}
        >
          {action[0]}
        </button>
      )}
    </div>
  );
}
