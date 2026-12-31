import { useEffect, useRef } from "react";
import { currentSettings, useSettings } from "../lib/app";
import { t } from "../lib/i18n";

/**
 * All shortcuts of the app. A key has one meaning, on all pages: a page can only use an action of this
 * list, and a test refuses a key with two actions. Only frequent actions have a key: the Tab key
 * reaches all others. See "Keyboard shortcuts" in docs/design-webapp.md.
 */
export const KEYS = {
  /** Play or pause. Also: stop a recording */
  play: ["Space"],
  /** The same sound from the start */
  again: ["g"],
  faster: ["+"],
  slower: ["-"],
  next: ["ArrowRight", "j"],
  back: ["ArrowLeft", "k"],
  /** It is right. Go on */
  right: ["c"],
  /** Something is wrong */
  wrong: ["x"],
  // A part of the word. The page says if it is right, or asks what is wrong.
  text: ["t"],
  audio: ["a"],
  ipa: ["i"],
  meaning: ["m"],
  answers: ["h"],
  record: ["r"],
  accept: ["Enter"],
  edit: ["e"],
  open: ["o"],
  undo: ["u", "Ctrl+z"],
  redo: ["y", "Ctrl+Shift+z", "Ctrl+y"],
  search: ["/"],
  help: ["?"],
  palette: ["Ctrl+k"],
  close: ["Escape"],
} satisfies Record<string, string[]>;
export type Action = keyof typeof KEYS;

const ACTIONS = new Map(
  Object.entries(KEYS).flatMap(([action, keys]) =>
    keys.map((key) => [key, action as Action]),
  ),
);

const NAMES: Record<string, string> = {
  ArrowRight: "→",
  ArrowLeft: "←",
  "-": "−",
  "Ctrl+k": "Ctrl K",
  "Ctrl+z": "Ctrl Z",
  "Ctrl+Shift+z": "Ctrl Shift Z",
  "Ctrl+y": "Ctrl Y",
  Escape: "Esc",
};
/** What a person reads. `inTable`: the arrows move there, and are no shortcuts. */
export const keyNames = (action: Action, inTable = false): string[] =>
  KEYS[action]
    .filter((key) => !inTable || !key.startsWith("Arrow"))
    .map((key) =>
      key === "Space"
        ? t("Space")
        : (NAMES[key] ?? (key.length === 1 ? key.toUpperCase() : key)),
    );

type Handler = (event: KeyboardEvent) => void;
export type Shortcuts = Partial<Record<Action, Handler>>;
export type GridKeys = Record<string, Handler>;

const isTyping = (target: EventTarget | null): boolean =>
  target instanceof HTMLElement &&
  target.matches("input:not([type=checkbox]), textarea, select");

/** Shortcuts are off until somebody switches them on: a wrong key must not confirm a card. */
const areOn = (): boolean => currentSettings().shortcuts === true;
export const useShortcuts = (): boolean => useSettings().shortcuts === true;

/** Finds what a key does. `always`: also without shortcuts. */
interface Layer {
  find: (key: string) => Handler | undefined;
  always: boolean;
}
/** Usual in all programs, and nobody presses them by accident. So they work also without shortcuts. */
const USUAL = new Set(["Escape", "Ctrl+z", "Ctrl+Shift+z", "Ctrl+y"]);
/** The newest is last, and comes first: a recorder that opens on a card gets the key, not the card. */
const layers: Layer[] = [];

function onKey(event: KeyboardEvent): void {
  if (event.defaultPrevented || event.altKey) return;
  const control = event.ctrlKey || event.metaKey;
  if (!control && isTyping(event.target)) return;
  if (document.querySelector("dialog[open]")) return;
  // The browser closes the help text. The form below it stays.
  if (event.key === "Escape" && document.querySelector(".tip:popover-open"))
    return;
  let key = event.key === " " ? "Space" : event.key;
  if (key.length === 1) key = key.toLowerCase();
  if (control) key = `Ctrl+${event.shiftKey ? "Shift+" : ""}${key}`;
  // In a field, these keys are for its text.
  if (isTyping(event.target) && USUAL.has(key)) return;
  const hasFocus =
    event.target instanceof HTMLElement &&
    event.target.matches("button, a, summary, input, [role=button]");
  // These keys belong to the button that has the focus.
  if (hasFocus && (key === "Space" || key === "Enter")) return;
  if (event.repeat && !/^Arrow|^[jk]$/.test(key)) return;
  const on = areOn() || USUAL.has(key);
  const handler = layers
    .filter((layer) => on || layer.always)
    .map((layer) => layer.find(key))
    .findLast(Boolean);
  if (!handler) return;
  event.preventDefault();
  handler(event);
}

function useLayer(
  find: (key: string) => Handler | undefined,
  active: boolean,
  always: boolean,
): void {
  const latest = useRef(find);
  useEffect(() => {
    latest.current = find;
  });
  useEffect(() => {
    if (!active) return;
    const layer = { find: (key: string) => latest.current(key), always };
    if (!layers.length) window.addEventListener("keydown", onKey);
    layers.push(layer);
    return () => {
      layers.splice(layers.indexOf(layer), 1);
      if (!layers.length) window.removeEventListener("keydown", onKey);
    };
  }, [active, always]);
}

/** Shortcuts of a page. Not while somebody types. `always`: also if shortcuts are off, as Escape. */
export function useKeys(
  shortcuts: Shortcuts,
  active = true,
  always = false,
): void {
  const find = (key: string) => {
    const action = ACTIONS.get(key);
    return action && shortcuts[action];
  };
  useLayer(find, active, always);
}

/** Only for the usual keys of a spreadsheet, such as the arrows. They work without shortcuts. */
export const useGridKeys = (keys: GridKeys, active: boolean): void =>
  useLayer((key) => keys[key], active, true);

/** After a click, the space key must not click the same button or checkbox again. */
if (typeof window !== "undefined")
  window.addEventListener("click", (event) => {
    if (!event.detail || !(event.target instanceof Element)) return;
    event.target.closest<HTMLElement>("button")?.blur();
    const field = event.target.closest("label")?.control;
    if (field?.matches("[type=checkbox]")) setTimeout(() => field.blur());
  });
