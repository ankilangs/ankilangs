import { useEffect, useRef, useState } from "react";
import { byLanguage, decksFor, findDecks } from "../decks/find";
import { get, messageOf } from "../lib/api";
import { deckName } from "../lib/app";
import { plural, t } from "../lib/i18n";
import { go, link, usePath } from "../lib/router";
import type { Deck } from "../lib/types";
import { useKeys, useShortcuts } from "../ui/keys";
import { PublicFrame } from "./PublicFrame";

type PublicDeck = Deck & { notes: number };

export default function PublicDecks() {
  const [decks, setDecks] = useState<PublicDeck[]>();
  const [problem, setProblem] = useState("");
  const [query, setQuery] = useState("");
  const search = useRef<HTMLInputElement>(null);
  const shortcuts = useShortcuts();
  useKeys({ search: () => search.current?.select() });
  useEffect(() => {
    get<PublicDeck[]>("/api/decks")
      .then(setDecks)
      .catch((e) => setProblem(messageOf(e)));
  }, []);
  // The website links to the decks for the language of its page. A search finds all decks.
  const language =
    new URL(usePath(), location.origin).searchParams.get("language") ?? "";
  const all = decks ?? [];
  const shown = query.trim() ? findDecks(all, query) : decksFor(all, language);
  const groups = byLanguage(shown);
  const first = groups[0]?.[1][0];
  return (
    <PublicFrame>
      <main className="page wide">
        <div className="row">
          <h1 className="grow">{t("Decks")}</h1>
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
        </div>
        <p>
          {t(
            "Here you can read all cards of the AnkiLangs decks. Did you find a mistake? Tell us, you need no account.",
          )}{" "}
          <a {...link("/about")}>{t("More about this app")}</a>
        </p>
        {problem && <p role="alert">{problem}</p>}
        {!decks && !problem && <p role="status">{t("Loading …")}</p>}
        {decks && !first && (
          <p className="empty" role="status">
            {t("No deck has this name.")}
          </p>
        )}
        {groups.map(([language, list]) => (
          <section key={language} className="box" aria-label={language}>
            <h2 title={t("Decks for people who learn this language")}>
              {t("Learn {language}", { language })}
              <span className="muted">{plural(list.length, "deck")}</span>
            </h2>
            {list.map((deck) => (
              <a
                key={deck.id}
                className="deckline public"
                {...link(`/decks/${deck.id}`)}
              >
                <b>{deckName(deck)}</b>
                <span className="muted">{plural(deck.notes, "note")}</span>
              </a>
            ))}
          </section>
        ))}
        {!query.trim() && shown.length < all.length && (
          <p>
            <a {...link("/decks")}>{t("All decks")}</a>
          </p>
        )}
      </main>
    </PublicFrame>
  );
}
