import { useEffect, useState } from "react";
import { guideUrl, rich, t } from "../lib/i18n";
import { link } from "../lib/router";
import { ShortcutsSection } from "../ui/Shortcuts";
import { FeedbackForm } from "./FeedbackForm";
import { PublicFrame } from "./PublicFrame";

const LICENSE = "https://creativecommons.org/licenses/by-sa/4.0/";

/** For people who do not know the app. The help is for people with an account. */
export default function About() {
  const [writing, setWriting] = useState(false);
  useEffect(() => {
    // The page loads after the browser looked for the place.
    if (location.hash)
      document.getElementById(location.hash.slice(1))?.scrollIntoView();
  }, []);
  return (
    <PublicFrame>
      <main className="page help">
        <h1>{t("About this app")}</h1>
        <section className="stack">
          <p>
            {t(
              "AnkiLangs makes free decks to learn the words of a language with Anki, an app to learn with cards. In this app, we check and correct the words, the sound and the cards of these decks.",
            )}
          </p>
          <p>
            {rich(
              "Do you only want to learn? Then get the finished decks on <a>ankilangs.org</a>.",
              { a: (x) => <a href="https://ankilangs.org">{x}</a> },
            )}
          </p>
          <p>
            {rich(
              "The <a>guide on ankilangs.org</a> explains each step, with pictures.",
              {
                a: (x) => (
                  <a href={guideUrl()} target="_blank" rel="noreferrer">
                    {x}
                  </a>
                ),
              },
            )}
          </p>
        </section>
        <section className="stack">
          <h2>{t("What you can do without an account")}</h2>
          <ul>
            <li>
              {rich(
                "<a>Decks</a>: read all cards as learners see them, and hear the audio.",
                { a: (x) => <a {...link("/decks")}>{x}</a> },
              )}
            </li>
            <li>
              {rich(
                "<a>Table</a>: compare the words of several languages next to each other.",
                { a: (x) => <a {...link("/table")}>{x}</a> },
              )}
            </li>
            <li>
              {rich(
                "<b>Feedback:</b> report a mistake on a card, or send us a message.",
              )}
            </li>
          </ul>
        </section>
        <section className="stack">
          <h2>{t("What reviewers do")}</h2>
          <p>
            {t(
              "A computer made many of the texts and recordings. Reviewers know the language well: they listen to the words, correct mistakes, record better audio, and check if the cards are clear. The next version of the decks has their corrections.",
            )}
          </p>
          <p>
            {t(
              "Reviewers get an account from an admin. Do you want to help? Write to us which languages you know, and how we can reach you.",
            )}
          </p>
          <div>
            <button
              type="button"
              className="btn primary"
              onClick={() => setWriting(true)}
            >
              {t("Write to us")}
            </button>
          </div>
        </section>
        <section className="stack">
          <h2>{t("License")}</h2>
          <p>
            {rich(
              "You can use, change and share AnkiLangs with the license <a>CC BY-SA 4.0</a>.",
              {
                a: (x) => (
                  <a href={LICENSE} target="_blank" rel="noreferrer">
                    {x}
                  </a>
                ),
              },
            )}
          </p>
        </section>
        <ShortcutsSection />
      </main>
      {writing && <FeedbackForm onClose={() => setWriting(false)} />}
    </PublicFrame>
  );
}
