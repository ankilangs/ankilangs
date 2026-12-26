import { useEffect, useState } from "react";
import { get, messageOf } from "../lib/api";
import { deckName, useAccount } from "../lib/app";
import { link } from "../lib/router";
import { plural } from "../lib/text";
import type { DeckSummary } from "../lib/types";
import { Frame } from "../ui/Frame";

export default function DeckList() {
  const { locales } = useAccount();
  const [decks, setDecks] = useState<DeckSummary[]>();
  const [problem, setProblem] = useState("");
  useEffect(() => {
    get<DeckSummary[]>("/api/decks")
      .then(setDecks)
      .catch((e) => setProblem(messageOf(e)));
  }, []);
  const mine = (d: DeckSummary) =>
    !locales.length || locales.includes(d.source) || locales.includes(d.target);
  return (
    <Frame>
      <main className="page">
        <h1>Are the cards clear?</h1>
        <p className="muted">
          Here you see the cards as learners see them. First come the words with
          more than one meaning. In a deck made of sentences, you check each
          note.
        </p>
        {problem && <p role="alert">{problem}</p>}
        {!decks && !problem && <p role="status">Loading …</p>}
        <div className="choices">
          {decks?.filter(mine).map((deck) => (
            <a key={deck.id} className="choice" {...link(`/decks/${deck.id}`)}>
              <b>{deckName(deck)}</b>
              {deck.serious > 0 && (
                <span className="badge warn">
                  {plural(deck.serious, "problem")}
                </span>
              )}
              {!!deck.comments && (
                <span className="badge">
                  {plural(deck.comments, "card")} with comments
                </span>
              )}
              <span className="muted">
                {deck.checked} of {deck.notes} checked
              </span>
            </a>
          ))}
        </div>
      </main>
    </Frame>
  );
}
