import { listOf, number, plural, rich, t } from "../lib/i18n";
import { useEffect, useRef, useState } from "react";
import { get, messageOf } from "../lib/api";
import { deckName, languageName, useAccount } from "../lib/app";
import { go, link } from "../lib/router";
import type { DeckSummary } from "../lib/types";
import { Frame } from "../ui/Frame";
import { HelpTip } from "../ui/HelpTip";
import { useKeys, useShortcuts } from "../ui/keys";
import { byLanguage, findDecks } from "./find";
import { NewDeck } from "./NewDeck";

export default function DeckList() {
  const { locales, role } = useAccount();
  const [adding, setAdding] = useState(false);
  const [decks, setDecks] = useState<DeckSummary[]>();
  const [problem, setProblem] = useState("");
  const [query, setQuery] = useState("");
  const search = useRef<HTMLInputElement>(null);
  const shortcuts = useShortcuts();
  useEffect(() => {
    get<DeckSummary[]>("/api/decks")
      .then(setDecks)
      .catch((e) => setProblem(messageOf(e)));
  }, []);
  useKeys({ search: () => search.current?.select() });
  const mine = (decks ?? []).filter(
    (d) =>
      !locales.length ||
      locales.includes(d.source) ||
      locales.includes(d.target),
  );
  const groups = byLanguage(findDecks(mine, query));
  const first = groups[0]?.[1][0];
  return (
    <Frame keys="cards">
      <main className="page wide">
        <div className="row">
          <h1 className="grow row">
            {t("Decks")}
            <HelpTip about={t("decks")}>
              <p>
                {t(
                  "Here you see the cards as learners see them in Anki. Open a deck and say for each card if it is clear, or correct it.",
                )}
              </p>
              <p>
                {t(
                  "They are sorted by the language that the learner wants to learn. “English → Spanish” is for people who know English and learn Spanish.",
                )}
              </p>
              {locales.length > 0 && (
                <p>
                  {t(
                    "You see all decks with at least one language that you check: {languages}.",
                    { languages: listOf(locales.map(languageName)) },
                  )}
                </p>
              )}
              <p>
                {rich(
                  "<b>Problems</b> must be solved before a release, for example two cards with the same question.",
                )}
              </p>
              <a {...link("/help#decks")}>{t("More in the help")}</a>
            </HelpTip>
          </h1>
          <form
            className="decksearch"
            role="search"
            onSubmit={(e) => {
              e.preventDefault();
              if (first && query.trim()) go(`/decks/${first.id}`);
            }}
          >
            <input
              ref={search}
              type="search"
              placeholder={
                shortcuts ? `${t("Find a deck")} ( / )` : t("Find a deck")
              }
              aria-label={t("Find a deck")}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </form>
          {role === "admin" && (
            <button className="btn" onClick={() => setAdding(true)}>
              {t("New deck")}
            </button>
          )}
        </div>
        {adding && <NewDeck onClose={() => setAdding(false)} />}
        {problem && <p role="alert">{problem}</p>}
        {!decks && !problem && <p role="status">{t("Loading …")}</p>}
        {decks && !first && (
          <p className="empty" role="status">
            {query
              ? t("No deck has this name.")
              : t("No decks for your languages.")}
          </p>
        )}
        {groups.map(([language, list]) => (
          <section key={language} className="box" aria-label={language}>
            <h2 title={t("Decks for people who learn this language")}>
              {t("Learn {language}", { language })}
              <span className="muted">{plural(list.length, "deck")}</span>
            </h2>
            {list.map((deck) => (
              <DeckLine key={deck.id} deck={deck} />
            ))}
          </section>
        ))}
      </main>
    </Frame>
  );
}

const DeckLine = ({ deck }: { deck: DeckSummary }) => (
  <a className="deckline" {...link(`/decks/${deck.id}`)}>
    <b>{deckName(deck)}</b>
    <span className="badges">
      {deck.serious > 0 && (
        <span className="badge warn">{plural(deck.serious, "problem")}</span>
      )}
      {!!deck.comments && (
        <span className="badge">
          {t("{count} with comments", { count: plural(deck.comments, "card") })}
        </span>
      )}
    </span>
    <progress max={deck.notes || 1} value={deck.checked} aria-hidden />
    <span className="muted">
      {t("{n} of {all} checked", {
        n: number(deck.checked),
        all: number(deck.notes),
      })}
    </span>
  </a>
);
