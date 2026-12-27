import { useState, type ReactNode } from "react";
import { saveSettings, useAccount } from "../lib/app";
import { link } from "../lib/router";
import { Dialog } from "./Dialog";
import { Icon } from "./Icon";
import { useKeys, useShortcuts } from "./keys";

/** The key on a button. Only for people who use shortcuts. */
export const Key = ({ children }: { children: ReactNode }) =>
  useShortcuts() ? <kbd>{children}</kbd> : null;

type Row = [keys: string[], text: string];
export type KeyGroup = "cards" | "listen" | "table";

export const KEY_GROUPS: Record<KeyGroup, [title: string, rows: Row[]]> = {
  cards: [
    "Cards of a deck",
    [
      [["Space"], "Show or hide the answers"],
      [["C"], "It is right. Go to the next card"],
      [["→", "J"], "Next card, without a check"],
      [["←", "K"], "Card before"],
      [["E"], "Edit, in a deck with its own notes"],
      [["N"], "Add a word"],
      [["/"], "Search"],
    ],
  ],
  listen: [
    "Listen to words",
    [
      [["X"], "This word is wrong"],
      [["Space"], "Pause, go on"],
      [["R"], "Repeat"],
      [["←"], "Back, or move the mark to the word before"],
      [["→"], "Next word"],
      [["+", "−"], "Faster, slower"],
      [["S"], "Settings"],
    ],
  ],
  table: [
    "Table",
    [
      [["Space"], "Play the audio"],
      [["R"], "Record or upload audio"],
      [["I"], "Edit the IPA"],
      [["O"], "Open the concept with all languages"],
      [["M"], "Go to the next mark of the to-do list"],
      [["N"], "New concept"],
      [["C"], "Select the languages"],
      [["/"], "Search"],
      [["U"], "Undo your last change"],
    ],
  ],
};
/** These work for everybody, as in every spreadsheet. */
const TABLE_KEYS: Row[] = [
  [["↑", "↓", "←", "→"], "Move"],
  [["Enter"], "Edit. Again: save and go down"],
  [["Tab"], "Save and go to the next language"],
  [["Esc"], "Cancel, or close"],
];

export const KeyTable = ({ rows }: { rows: Row[] }) => (
  <dl className="keylist">
    {rows.map(([keys, text]) => (
      <div key={text}>
        <dt>
          {keys.map((k) => (
            <kbd key={k}>{k}</kbd>
          ))}
        </dt>
        <dd>{text}</dd>
      </div>
    ))}
  </dl>
);

export const KeyGroupTable = ({ group }: { group: KeyGroup }) => (
  <>
    <KeyTable rows={KEY_GROUPS[group][1]} />
    {group === "table" && (
      <>
        <p className="muted">Always, also without shortcuts:</p>
        <KeyTable rows={TABLE_KEYS} />
      </>
    )}
  </>
);

export const ShortcutSwitch = () => (
  <label className="check">
    <input
      type="checkbox"
      role="switch"
      checked={useShortcuts()}
      onChange={(e) => saveSettings({ shortcuts: e.target.checked })}
    />
    Use keyboard shortcuts
  </label>
);

/** In the bar of each page. A phone does not show it. */
export function ShortcutsButton({ group }: { group: KeyGroup }) {
  const on = useShortcuts();
  const isAdmin = useAccount().role === "admin";
  const [open, setOpen] = useState(false);
  useKeys({ "?": () => setOpen(true) });
  return (
    <>
      <button
        type="button"
        className="btn small quiet shortcuts"
        onClick={() => setOpen(true)}
      >
        <Icon name="keyboard" /> Shortcuts: {on ? "on" : "off"}
      </button>
      {open && (
        <Dialog title="Keyboard shortcuts" onClose={() => setOpen(false)}>
          <p>
            One key instead of a click. With many cards or words, this is a lot
            faster.
          </p>
          <ShortcutSwitch />
          <h3>{KEY_GROUPS[group][0]}</h3>
          <KeyGroupTable group={group} />
          <p className="muted">
            On every page: <kbd>?</kbd> shows this list
            {isAdmin && (
              <>
                , <kbd>Ctrl K</kbd> goes to a page, deck or concept
              </>
            )}
            .{" "}
            <a
              {...link("/help#shortcuts")}
              onClickCapture={() => setOpen(false)}
            >
              All shortcuts
            </a>
          </p>
          <button
            type="button"
            className="btn primary"
            onClick={() => setOpen(false)}
          >
            Done
          </button>
        </Dialog>
      )}
    </>
  );
}
