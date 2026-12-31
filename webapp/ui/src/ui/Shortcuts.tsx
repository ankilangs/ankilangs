import { msg, rich, t } from "../lib/i18n";
import { useState } from "react";
import { saveSettings, session } from "../lib/app";
import { link } from "../lib/router";
import { useStore } from "../lib/store";
import { Dialog } from "./Dialog";
import { Icon } from "./Icon";
import { keyNames, useKeys, useShortcuts, type Action } from "./keys";
import { toast } from "./toast";

/** The key on a button. Only for people who use shortcuts. */
export const Key = ({
  action,
  inTable,
}: {
  action: Action;
  inTable?: boolean;
}) => (useShortcuts() ? <kbd>{keyNames(action, inTable)[0]}</kbd> : null);

/** Who can use a key: everybody, people with an account, or admins */
type Level = 0 | 1 | 2;
type Limits = [from?: Level, to?: Level];
type Row = [actions: Action | Action[], text: string, ...Limits];
export type KeyGroup = "cards" | "listen" | "table" | "changes";

const KEY_GROUPS: Record<KeyGroup, [title: string, rows: Row[]]> = {
  cards: [
    msg("Cards of a deck"),
    [
      ["answers", msg("Show or hide the answers")],
      ["right", msg("It is right. Go to the next card"), 1],
      ["next", msg("Next card"), 0, 0],
      ["next", msg("Next card, without a check"), 1],
      ["back", msg("Card before")],
      ["play", msg("Play the audio of the card, or stop"), 1],
      ["again", msg("Repeat"), 1],
      [["faster", "slower"], msg("Faster, slower"), 1],
      ["edit", msg("Edit, in a deck with its own notes"), 1],
      ["search", msg("Search")],
      ["undo", msg("Undo your last change"), 1],
      ["redo", msg("Redo what you took back"), 1],
    ],
  ],
  listen: [
    msg("Listen to words"),
    [
      ["wrong", msg("This word is wrong"), 1],
      ["play", msg("Pause, go on"), 1],
      ["again", msg("Repeat"), 1],
      ["back", msg("Word before"), 1],
      ["next", msg("Next word"), 1],
      [["faster", "slower"], msg("Faster, slower"), 1],
      ["undo", msg("Undo your last mark or change"), 1],
      ["redo", msg("Redo what you took back"), 1],
    ],
  ],
  // The texts of keys for admins are in English, like their pages.
  table: [
    msg("Table"),
    [
      ["play", msg("Play the audio")],
      ["record", msg("Record audio"), 1],
      ["ipa", msg("Edit the IPA"), 1],
      ["text", msg("The text is right"), 1],
      ["audio", msg("The audio is right"), 1],
      ["wrong", msg("Something is wrong"), 1],
      ["open", "Open the concept with all languages", 2],
      ["next", "Go to the next mark of the to-do list", 2],
      ["search", msg("Search")],
      ["undo", msg("Undo your last change"), 1],
      ["redo", msg("Redo what you took back"), 1],
    ],
  ],
  changes: [
    msg("Changes"),
    [
      ["next", msg("Next change"), 1],
      ["back", msg("Change before"), 1],
      ["open", msg("Open the card or the word"), 1],
      ["play", msg("Play the audio"), 1],
      ["wrong", msg("Undo this change, after a question"), 1],
      ["right", "Mark this and all older changes as read", 2],
      ["undo", msg("Undo your last change"), 1],
      ["redo", msg("Redo what you took back"), 1],
    ],
  ],
};
/** These work for everybody, as in every spreadsheet. */
const TABLE_KEYS: [keys: string[], text: string, ...Limits][] = [
  [["↑", "↓", "←", "→"], msg("Move")],
  [["Enter"], msg("Edit. Again: save and go down"), 1],
  [["Tab"], msg("Save and go to the next language"), 1],
  [["Esc"], msg("Cancel, or close"), 1],
];

const useLevel = (): Level => {
  const account = useStore(session)?.account;
  return !account ? 0 : account.role === "admin" ? 2 : 1;
};
const rowsFor = <T extends [unknown, string, ...Limits]>(
  rows: T[],
  level: Level,
): T[] => rows.filter(([, , from = 0, to = 2]) => from <= level && level <= to);

const KeyTable = ({ rows }: { rows: [keys: string[], text: string][] }) => (
  <dl className="keylist">
    {rows.map(([keys, text]) => (
      <div key={text}>
        <dt>
          {keys.map((k) => (
            <kbd key={k}>{k}</kbd>
          ))}
        </dt>
        <dd>{t(text)}</dd>
      </div>
    ))}
  </dl>
);

function KeyGroupTable({ group }: { group: KeyGroup }) {
  const level = useLevel();
  const isTable = group === "table";
  return (
    <>
      <KeyTable
        rows={rowsFor(KEY_GROUPS[group][1], level).map(([actions, text]) => [
          [actions].flat().flatMap((action) => keyNames(action, isTable)),
          text,
        ])}
      />
      {isTable && (
        <>
          <p className="muted">{t("Always, also without shortcuts:")}</p>
          <KeyTable
            rows={rowsFor(TABLE_KEYS, level).map(([keys, text]) => [
              keys,
              text,
            ])}
          />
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
                "Do you check more than a few cards or words on a computer? Try the keyboard shortcuts: {key} plays the audio, {key2} confirms and goes to the next card. Your hand does not have to move, and you learn the keys in some minutes: the buttons show them.",
                {
                  key: <kbd>{keyNames("play")}</kbd>,
                  key2: <kbd>{keyNames("right")}</kbd>,
                },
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
  useKeys({ help: () => (on ? setOpen(true) : explain()) }, true, true);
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
        <Dialog
          wide
          title={t("Keyboard shortcuts")}
          onClose={() => setOpen(false)}
        >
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
              key: <kbd>{keyNames("help")}</kbd>,
            })}{" "}
            {level === 2 &&
              rich("{key} goes to a page, deck or concept.", {
                key: <kbd>{keyNames("palette")}</kbd>,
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
