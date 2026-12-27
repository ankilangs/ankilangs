import { useEffect } from "react";
import { Store, useStore } from "../lib/store";

interface Message {
  text: string;
  action?: [label: string, action: () => void];
  id: number;
}
const current = new Store<Message | null>(null);
let count = 0;

export const toast = (text: string, action?: Message["action"]): void =>
  current.set({ text, action, id: ++count });
export const closeToast = (): void => current.set(null);

const SHOWN_MS = 5000;
// Time to read, decide and click
const SHOWN_WITH_ACTION_MS = 10_000;

export function Toast() {
  const message = useStore(current);
  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(
      closeToast,
      message.action ? SHOWN_WITH_ACTION_MS : SHOWN_MS,
    );
    return () => clearTimeout(timer);
  }, [message]);
  return (
    <div id="toast" role="status">
      {message && (
        <>
          <span>{message.text}</span>
          {message.action && (
            <button
              type="button"
              onClick={() => {
                const run = message.action?.[1];
                closeToast();
                run?.();
              }}
            >
              {message.action[0]}
            </button>
          )}
        </>
      )}
    </div>
  );
}
