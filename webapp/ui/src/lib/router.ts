import { useSyncExternalStore, type MouseEvent } from "react";

const listeners = new Set<() => void>();
const notify = () => {
  for (const listener of [...listeners]) listener();
};
if (typeof window !== "undefined") window.addEventListener("popstate", notify);

export function go(to: string, replace = false): void {
  if (to === location.pathname + location.search) return;
  history[replace ? "replaceState" : "pushState"](null, "", to);
  notify();
}

export const usePath = (): string =>
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => location.pathname + location.search,
  );

/** Attributes of a link inside of the app. Ctrl+click still opens a new tab. */
export const link = (to: string) => ({
  href: to,
  onClick: (event: MouseEvent) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.button)
      return;
    event.preventDefault();
    go(to);
    window.scrollTo(0, 0);
  },
});
