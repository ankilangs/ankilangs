import { useEffect, useRef } from "react";

export type Keys = Record<string, (event: KeyboardEvent) => void>;

const isTyping = (target: EventTarget | null): boolean =>
  target instanceof HTMLElement &&
  target.matches("input:not([type=checkbox]), textarea, select");

/** Keys of a page. Names: `x`, `Space`, `ArrowLeft`, `Ctrl+k`. Not while somebody types. */
export function useKeys(keys: Keys, active = true): void {
  const latest = useRef(keys);
  useEffect(() => {
    latest.current = keys;
  });
  useEffect(() => {
    if (!active) return;
    const listener = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.altKey) return;
      const control = event.ctrlKey || event.metaKey;
      if (!control && isTyping(event.target)) return;
      if (document.querySelector("dialog[open]")) return;
      let name = event.key === " " ? "Space" : event.key;
      if (name.length === 1) name = name.toLowerCase();
      if (control) name = `Ctrl+${name}`;
      const isButton =
        event.target instanceof HTMLElement &&
        event.target.matches("button, a, summary, [role=button]");
      // These keys belong to the button that has the focus.
      if (isButton && (name === "Space" || name === "Enter")) return;
      const action = latest.current[name];
      if (!action || (event.repeat && !name.startsWith("Arrow"))) return;
      event.preventDefault();
      action(event);
    };
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, [active]);
}

/** After a click, the space key must not click the same button again. */
if (typeof window !== "undefined")
  window.addEventListener("click", (event) => {
    if (event.detail && event.target instanceof Element)
      event.target.closest<HTMLElement>("button")?.blur();
  });
