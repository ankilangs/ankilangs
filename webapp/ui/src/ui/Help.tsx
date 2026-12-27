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
      "What you do here",
      <>
        <p>
          AnkiLangs makes free decks for Anki, an app to learn with cards. A
          computer made many of the texts and recordings. You know the language,
          so you find what is wrong or not natural.
        </p>
        <p>There are two ways to help:</p>
        <ul>
          <li>
            <a {...link("/")}>Review</a>: listen to the words of a language, and
            mark the wrong ones. Easy to do on a phone.
          </li>
          <li>
            <a {...link("/decks")}>Decks</a>: look at the cards as learners see
            them, and say if they are clear.
          </li>
        </ul>
        <p>
          You cannot break anything. Every change can be undone, and you can
          stop at any time.
        </p>
      </>,
    ],
    [
      "words",
      "Listen to words",
      <ol key="words">
        <li>The words play one after the other.</li>
        <li>
          Tap a word if the text, the sound or the meaning is wrong. You do not
          have to be fast: the app can move the mark to the word before.
        </li>
        <li>
          Tap “Stop” when you want. Then say what is wrong with each marked
          word. You can correct the text, record the word, or leave it to the
          admin.
        </li>
        <li>
          At the end, confirm the other words that you heard. Only then they
          count as checked.
        </li>
      </ol>,
    ],
    ["concepts", "Words and concepts", <ConceptSection key="concepts" />],
    [
      "decks",
      "Check the cards of a deck",
      <>
        <p>
          A learner must be able to know which answer the card wants. Many words
          have more than one meaning: “the bank” is for money, or next to a
          river. A <b>hint</b> on the card says which one.
        </p>
        <ul>
          <li>
            <b>It is clear, It is right:</b> you checked the card. If somebody
            changes it later, it must be checked again.
          </li>
          <li>
            <b>A good hint</b> is short, and does not give the answer away: “for
            money”, not “where you keep your savings”.
          </li>
          <li>
            <b>Comment:</b> for everything that you cannot correct yourself. The
            admin reads it.
          </li>
          <li>
            <b>Problems</b> are found by the app, for example two cards with the
            same question.
          </li>
        </ul>
        <p>
          Is a word missing? “Add a word” at the top of a deck adds it, with its
          card.
        </p>
        <p>
          Decks with sentences, letters, sounds or pairs of words have their own
          notes. You can edit, record and add them on the page of the deck. In a
          deck with letters, the order matters: a word can have only letters
          that the learner knows already.
        </p>
      </>,
    ],
    [
      "saving",
      "Saving, undo and connection",
      <>
        <p>
          The app saves each change at once. Without a connection, the changes
          wait on your device and are sent later. You see “waiting” at the top
          until then.
        </p>
        <p>
          <a {...link("/changes")}>{isAdmin ? "Changes" : "Your changes"}</a>{" "}
          has the history. There you can undo a change later too.
        </p>
      </>,
    ],
  ];
  if (isAdmin)
    sections.push([
      "admin",
      "For admins",
      <ul key="admin">
        <li>
          <a {...link("/table")}>Table</a>: all words of all languages. The
          filter has the to-do lists, for example comments and missing audio.
        </li>
        <li>
          <a {...link("/changes")}>Changes</a>: who changed what. You can undo
          one change, or all changes of a person.
        </li>
        <li>
          <a {...link("/accounts")}>Accounts</a>: invite reviewers, make a new
          login link, and switch shortcuts on for a person.
        </li>
      </ul>,
    ]);
  return (
    <Frame>
      <main className="page help">
        <h1>Help</h1>
        <p className="muted">
          A <span className="helptip">?</span> in a page explains what is next
          to it.
        </p>
        <section className="panel callout onlykeyboard" id="shortcuts">
          <h2>{on ? "You use shortcuts" : "Work faster with the keyboard"}</h2>
          <p>
            Do you check more than a few cards or words on a computer? Try the
            keyboard shortcuts: <kbd>Space</kbd> shows the answer, <kbd>C</kbd>{" "}
            confirms and goes to the next card. Your hand does not have to move,
            and you learn the keys in some minutes: the buttons show them.
          </p>
          <ShortcutSwitch />
          {(Object.keys(KEY_GROUPS) as KeyGroup[])
            .filter((group) => group !== "table" || isAdmin)
            .map((group) => (
              <details key={group} open={on}>
                <summary>{KEY_GROUPS[group][0]}</summary>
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
          More questions? Ask the person who invited you.{" "}
          <a {...link("/privacy")}>Privacy</a>
        </p>
      </main>
    </Frame>
  );
}
