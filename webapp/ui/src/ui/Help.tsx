import { rich, t } from "../lib/i18n";
import { useEffect, type ReactNode } from "react";
import { useAccount } from "../lib/app";
import { link } from "../lib/router";
import { ConceptSection } from "./ConceptHelp";
import { Frame } from "./Frame";
import { useShortcuts } from "./keys";
import {
  KEY_GROUPS,
  KeyGroupTable,
  ShortcutSwitch,
  type KeyGroup,
} from "./Shortcuts";

/** The most important things in one place. The (?) in the pages explain the details. */
export default function HelpPage() {
  const isAdmin = useAccount().role === "admin";
  const on = useShortcuts();
  useEffect(() => {
    // The page loads after the browser looked for the place.
    if (location.hash)
      document.getElementById(location.hash.slice(1))?.scrollIntoView();
  }, []);
  const sections: [id: string, title: string, content: ReactNode][] = [
    [
      "start",
      t("What you do here"),
      <>
        <p>
          {t(
            "AnkiLangs makes free decks for Anki, an app to learn with cards. A computer made many of the texts and recordings. You know the language, so you find what is wrong or not natural.",
          )}
        </p>
        <p>{t("There are two ways to help:")}</p>
        <ul>
          <li>
            {rich(
              "<a>Review</a>: listen to the words of a language, and mark the wrong ones. Easy to do on a phone.",
              { a: (x) => <a {...link("/")}>{x}</a> },
            )}
          </li>
          <li>
            {rich(
              "<a>Decks</a>: look at the cards as learners see them, and say if they are clear.",
              { a: (x) => <a {...link("/decks")}>{x}</a> },
            )}
          </li>
        </ul>
        <p>
          {t(
            "You cannot break anything. Every change can be undone, and you can stop at any time.",
          )}
        </p>
      </>,
    ],
    [
      "words",
      t("Listen to words"),
      <ol key="words">
        <li>{t("The words play one after the other.")}</li>
        <li>
          {t(
            "Tap a word if the text, the sound or the meaning is wrong. You do not have to be fast: the app can move the mark to the word before.",
          )}
        </li>
        <li>
          {t(
            "Tap “Stop” when you want. Then say what is wrong with each marked word. You can correct the text, record the word, or leave it to the admin.",
          )}
        </li>
        <li>
          {t(
            "At the end, confirm the other words that you heard. Only then they count as checked.",
          )}
        </li>
      </ol>,
    ],
    ["concepts", t("Words and concepts"), <ConceptSection key="concepts" />],
    [
      "decks",
      t("Check the cards of a deck"),
      <>
        <p>
          {rich(
            "A learner must be able to know which answer the card wants. Many words have more than one meaning: “the bank” is for money, or next to a river. A <b>hint</b> on the card says which one.",
          )}
        </p>
        <ul>
          <li>
            {rich(
              "<b>It is clear, It is right:</b> you checked the card. If somebody changes it later, it must be checked again.",
            )}
          </li>
          <li>
            {rich(
              "<b>A good hint</b> is short, and does not give the answer away: “for money”, not “where you keep your savings”.",
            )}
          </li>
          <li>
            {rich(
              "<b>Comment:</b> for everything that you cannot correct yourself. The admin reads it.",
            )}
          </li>
          <li>
            {rich(
              "<b>Problems</b> are found by the app, for example two cards with the same question.",
            )}
          </li>
        </ul>
        <p>
          {t(
            "Is a word missing? “Add a word” at the top of a deck adds it, with its card.",
          )}
        </p>
        <p>
          {t(
            "Decks with sentences, letters, sounds or pairs of words have their own notes. You can edit, record and add them on the page of the deck. In a deck with letters, the order matters: a word can have only letters that the learner knows already.",
          )}
        </p>
      </>,
    ],
    [
      "saving",
      t("Saving, undo and connection"),
      <>
        <p>
          {t(
            "The app saves each change at once. Without a connection, the changes wait on your device and are sent later. You see “waiting” at the top until then.",
          )}
        </p>
        <p>
          {rich(
            "The <a>history</a> has all of them. There you can undo a change later too.",
            { a: (x) => <a {...link("/changes")}>{x}</a> },
          )}
        </p>
      </>,
    ],
  ];
  if (isAdmin)
    sections.push([
      "admin",
      t("For admins"),
      <ul key="admin">
        <li>
          {rich(
            "<a>Table</a>: all words of all languages. The filter has the to-do lists, for example comments and missing audio.",
            { a: (x) => <a {...link("/table")}>{x}</a> },
          )}
        </li>
        <li>
          {rich(
            "<a>Changes</a>: who changed what. You can undo one change, or all changes of a person.",
            { a: (x) => <a {...link("/changes")}>{x}</a> },
          )}
        </li>
        <li>
          {rich(
            "<a>Accounts</a>: invite reviewers, make a new login link, and switch shortcuts on for a person.",
            { a: (x) => <a {...link("/accounts")}>{x}</a> },
          )}
        </li>
      </ul>,
    ]);
  return (
    <Frame>
      <main className="page help">
        <h1>{t("Help")}</h1>
        <p className="muted">
          {rich("A {x} in a page explains what is next to it.", {
            x: <span className="helptip">?</span>,
          })}
        </p>
        <section className="panel callout onlykeyboard" id="shortcuts">
          <h2>
            {on ? t("You use shortcuts") : t("Work faster with the keyboard")}
          </h2>
          <p>
            {rich(
              "Do you check more than a few cards or words on a computer? Try the keyboard shortcuts: {key} shows the answer, {key2} confirms and goes to the next card. Your hand does not have to move, and you learn the keys in some minutes: the buttons show them.",
              { key: <kbd>{t("Space")}</kbd>, key2: <kbd>C</kbd> },
            )}
          </p>
          <ShortcutSwitch />
          {(Object.keys(KEY_GROUPS) as KeyGroup[])
            .filter((group) => group !== "table" || isAdmin)
            .map((group) => (
              <details key={group} open={on}>
                <summary>{t(KEY_GROUPS[group][0])}</summary>
                <KeyGroupTable group={group} />
              </details>
            ))}
        </section>
        {sections.map(([id, title, content]) => (
          <section key={id} id={id} className="stack">
            <h2>{title}</h2>
            {content}
          </section>
        ))}
        <p>
          {rich(
            "More questions? Ask the person who invited you. <a>Privacy</a>",
            { a: (x) => <a {...link("/privacy")}>{x}</a> },
          )}
        </p>
      </main>
    </Frame>
  );
}
