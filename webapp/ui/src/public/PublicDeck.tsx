import { SideHandle } from "../ui/layout";
import { useEffect, useMemo, useRef, useState } from "react";
import { DeckTitle, useCurrentInView } from "../decks/parts";
import { get, messageOf } from "../lib/api";
import { textIn } from "../lib/app";
import { t } from "../lib/i18n";
import { go, link, usePath } from "../lib/router";
import { plain } from "../lib/text";
import { Loading } from "../ui/Frame";
import { Icon } from "../ui/Icon";
import { useKeys } from "../ui/keys";
import { Key } from "../ui/Shortcuts";
import {
  PublicNote,
  textsOf,
  type AnyCards,
  type AnyNote,
} from "./PublicCards";
import { PublicFrame } from "./PublicFrame";

/** All cards of a deck, to read. The address has the note, so that people can share it. */
export default function PublicDeck({ deckId }: { deckId: string }) {
  const [cards, setCards] = useState<AnyCards>();
  const [problem, setProblem] = useState("");
  const [query, setQuery] = useState("");
  const [showList, setShowList] = useState(false);
  const url = new URL(usePath(), location.origin);
  const current = url.searchParams.get("note") ?? "";
  useEffect(() => {
    get<AnyCards>(`/api/decks/${deckId}/cards`)
      .then(setCards)
      .catch((e) => setProblem(messageOf(e)));
  }, [deckId]);
  const all: AnyNote[] = useMemo(() => cards?.notes ?? [], [cards]);
  const notes = useMemo(() => {
    const q = plain(query.trim());
    return all.filter((n) => !q || plain(textsOf(n).join(" ")).includes(q));
  }, [all, query]);
  const index = Math.max(
    0,
    notes.findIndex((n) => n.id === current),
  );
  const note = notes[index];
  const list = useCurrentInView(note?.id ?? "");
  const select = (i: number) => {
    const next = notes[i];
    if (!next) return;
    go(`/decks/${deckId}?note=${next.id}`, true);
    setShowList(false);
    document.querySelector(".cardpage")?.scrollTo(0, 0);
  };
  const search = useRef<HTMLInputElement>(null);
  const next = () => select(index + 1);
  const back = () => select(index - 1);
  useKeys({
    next,
    back,
    search: () => search.current?.select(),
  });
  if (problem)
    return (
      <PublicFrame>
        <main className="page">
          <p role="alert">{problem}</p>
          <a {...link("/decks")}>{t("All decks")}</a>
        </main>
      </PublicFrame>
    );
  if (!cards) return <Loading />;
  const { deck } = cards;
  return (
    <PublicFrame full>
      <div className="tools">
        <a
          {...link("/decks")}
          className="iconbtn plain"
          aria-label={t("All decks")}
        >
          <Icon name="left" />
        </a>
        <DeckTitle deck={deck} />
        <span className="grow" />
        <button
          type="button"
          className="btn small onlyphone"
          aria-expanded={showList}
          onClick={() => setShowList(!showList)}
        >
          {t("List")}
        </button>
      </div>
      <div className={`split ${showList ? "showlist" : ""}`}>
        <aside aria-label={t("Cards")}>
          <div className="asidetools">
            <input
              ref={search}
              type="search"
              placeholder={t("Search")}
              aria-label={t("Search")}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <ul ref={list} className="list">
            {notes.map((n, i) => {
              const [source, target] = textsOf(n);
              return (
                <li key={n.id}>
                  <button
                    type="button"
                    className={source ? "item two" : "item"}
                    aria-current={n === note || undefined}
                    onClick={() => select(i)}
                  >
                    {source && <span {...textIn(deck.source)}>{source}</span>}
                    <span {...textIn(deck.target)}>{target}</span>
                  </button>
                </li>
              );
            })}
          </ul>
          <SideHandle />
        </aside>
        <main className="cardpage">
          {note ? (
            <PublicNote key={note.id} cards={cards} note={note} />
          ) : (
            <p className="empty huge">{t("No cards here.")}</p>
          )}
        </main>
      </div>
      {note && (
        <footer className="bottom">
          <button
            type="button"
            className="btn"
            disabled={index === 0}
            onClick={back}
          >
            {t("Back")} <Key action="back" />
          </button>
          <button
            type="button"
            className="btn"
            disabled={index === notes.length - 1}
            onClick={next}
          >
            {t("Next")} <Key action="next" />
          </button>
        </footer>
      )}
    </PublicFrame>
  );
}
