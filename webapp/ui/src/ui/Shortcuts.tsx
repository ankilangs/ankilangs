import { msg, rich, t } from "../lib/i18n";
import { useState, type ReactNode } from "react";
import { saveSettings, session } from "../lib/app";
import { link } from "../lib/router";
import { useStore } from "../lib/store";
import { Dialog } from "./Dialog";
import { Icon } from "./Icon";
import { useKeys, useShortcuts } from "./keys";
import { toast } from "./toast";

/** The key on a button. Only for people who use shortcuts. */
export const Key = ({ children }: { children: ReactNode }) =>
  useShortcuts() ? <kbd>{children}</kbd> : null;

/** Who can use a key: everybody, people with an account, or admins */
type Level = 0 | 1 | 2;
type Row = [keys: string[], text: string, from?: Level, to?: Level];
export type KeyGroup = "cards" | "listen" | "table";

/** A key does the same on all pages: see "Keyboard shortcuts" in docs/design-webapp.md. */
const KEY_GROUPS: Record<KeyGroup, [title: string, rows: Row[]]> = {
  cards: [
    msg("Cards of a deck"),
    [
      [[msg("Space")], msg("Show or hide the answers")],
      [["C"], msg("It is right. Go to the next card"), 1],
      [["→", "J"], msg("Next card"), 0, 0],
      [["→", "J"], msg("Next card, without a check"), 1],
      [["←", "K"], msg("Card before")],
      [["P"], msg("Play the audio of all cards in order, or pause"), 1],
      [["+", "−"], msg("Faster, slower"), 1],
      [["S"], msg("Speed and pause"), 1],
      [["E"], msg("Edit, in a deck with its own notes"), 1],
      [["N"], msg("Add a word"), 1],
      [["/"], msg("Search")],
    ],
  ],
  listen: [
    msg("Listen to words"),
    [
      [["X"], msg("This word is wrong"), 1],
      [[msg("Space"), "P"], msg("Pause, go on"), 1],
      [["R"], msg("Repeat"), 1],
      [["←"], msg("Back, or move the mark to the word before"), 1],
      [["→"], msg("Next word"), 1],
      [["+", "−"], msg("Faster, slower"), 1],
      [["S"], msg("Settings"), 1],
    ],
  ],
  // The texts of keys for admins are in English, like their pages.
  table: [
    msg("Table"),
    [
      [[msg("Space"), "P"], msg("Play the audio")],
      [["R"], msg("Record or upload audio"), 1],
      [["I"], msg("Edit the IPA"), 1],
      [["T"], msg("The text is right"), 1],
      [["A"], msg("The audio is right"), 1],
      [["X"], msg("Something is wrong"), 1],
      [["O"], "Open the concept with all languages", 2],
      [["M"], "Go to the next mark of the to-do list", 2],
      [["N"], "New concept", 2],
      [["C"], msg("Select the languages")],
      [["/"], msg("Search")],
      [["U"], msg("Undo your last change"), 1],
    ],
  ],
};
/** These work for everybody, as in every spreadsheet. */
const TABLE_KEYS: Row[] = [
  [["↑", "↓", "←", "→"], msg("Move")],
  [["Enter"], msg("Edit. Again: save and go down"), 1],
  [["Tab"], msg("Save and go to the next language"), 1],
  [["Esc"], msg("Cancel, or close"), 1],
];

const useLevel = (): Level => {
  const account = useStore(session)?.account;
  return !account ? 0 : account.role === "admin" ? 2 : 1;
};
const rowsFor = (rows: Row[], level: Level): Row[] =>
  rows.filter(([, , from = 0, to = 2]) => from <= level && level <= to);

const KeyTable = ({ rows }: { rows: Row[] }) => (
  <dl className="keylist">
    {rows.map(([keys, text]) => (
      <div key={text}>
        <dt>
          {keys.map((k) => (
            <kbd key={k}>{t(k)}</kbd>
          ))}
        </dt>
        <dd>{t(text)}</dd>
      </div>
    ))}
  </dl>
);

function KeyGroupTable({ group }: { group: KeyGroup }) {
  const level = useLevel();
  return (
    <>
      <KeyTable rows={rowsFor(KEY_GROUPS[group][1], level)} />
      {group === "table" && (
        <>
          <p className="muted">{t("Always, also without shortcuts:")}</p>
          <KeyTable rows={rowsFor(TABLE_KEYS, level)} />
        </>
      )}
    </>
  );
}

/** All keys that this person can use. Closed, until somebody wants to read it. */
export function ShortcutsSection() {
  const on = useShortcuts();
  const level = useLevel();
  const [open] = useState(() => location.hash === "#shortcuts");
  return (
    <details className="panel callout onlykeyboard" id="shortcuts" open={open}>
      <summary>
        <h2>
          {on ? t("You use shortcuts") : t("Work faster with the keyboard")}
        </h2>
      </summary>
      <div className="stack">
        <p>
          {level
            ? rich(
                "Do you check more than a few cards or words on a computer? Try the keyboard shortcuts: {key} shows the answer, {key2} confirms and goes to the next card. Your hand does not have to move, and you learn the keys in some minutes: the buttons show them.",
                { key: <kbd>{t("Space")}</kbd>, key2: <kbd>C</kbd> },
              )
            : t(
                "One key instead of a click. With many cards or words, this is a lot faster.",
              )}
        </p>
        <ShortcutSwitch />
        {(Object.keys(KEY_GROUPS) as KeyGroup[])
          .filter((group) => rowsFor(KEY_GROUPS[group][1], level).length)
          .map((group) => (
            <section key={group}>
              <h3>{t(KEY_GROUPS[group][0])}</h3>
              <KeyGroupTable group={group} />
            </section>
          ))}
      </div>
    </details>
  );
}

export const ShortcutSwitch = () => (
  <label className="check">
    <input
      type="checkbox"
      role="switch"
      checked={useShortcuts()}
      onChange={(e) => saveSettings({ shortcuts: e.target.checked })}
    />
    {t("Use keyboard shortcuts")}
  </label>
);

/** In the bar of each page. A phone does not show it. */
export function ShortcutsButton({ group }: { group: KeyGroup }) {
  const on = useShortcuts();
  const level = useLevel();
  const [open, setOpen] = useState(false);
  // Also without shortcuts, for people who expect them. No action in the toast: it must go away soon.
  const explain = () =>
    toast(
      t(
        "Keyboard shortcuts are off. To switch them on, click “{button}” at the top.",
        { button: t("Shortcuts: off") },
      ),
    );
  useKeys({ "?": () => (on ? setOpen(true) : explain()) }, true, true);
  return (
    <>
      <button
        type="button"
        className="btn small quiet shortcuts"
        onClick={() => setOpen(true)}
      >
        <Icon name="keyboard" /> {on ? t("Shortcuts: on") : t("Shortcuts: off")}
      </button>
      {open && (
        <Dialog title={t("Keyboard shortcuts")} onClose={() => setOpen(false)}>
          <p>
            {t(
              "One key instead of a click. With many cards or words, this is a lot faster.",
            )}
          </p>
          <ShortcutSwitch />
          <h3>{t(KEY_GROUPS[group][0])}</h3>
          <KeyGroupTable group={group} />
          <p className="muted">
            {rich("On every page: {key} shows this list.", {
              key: <kbd>?</kbd>,
            })}{" "}
            {level === 2 &&
              rich("{key} goes to a page, deck or concept.", {
                key: <kbd>Ctrl K</kbd>,
              })}{" "}
            <a
              {...link(level ? "/help#shortcuts" : "/about#shortcuts")}
              onClickCapture={() => setOpen(false)}
            >
              {t("All shortcuts")}
            </a>
          </p>
          <button
            type="button"
            className="btn primary"
            onClick={() => setOpen(false)}
          >
            {t("Done")}
          </button>
        </Dialog>
      )}
    </>
  );
}
