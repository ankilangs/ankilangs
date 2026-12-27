import { useEffect, useState } from "react";
import { ApiError, get, messageOf } from "../lib/api";
import { deckName, session } from "../lib/app";
import { t } from "../lib/i18n";
import { link } from "../lib/router";
import { useStore } from "../lib/store";
import { Loading } from "../ui/Frame";
import { FeedbackForm } from "./FeedbackForm";
import { PublicNote, type AnyCards } from "./PublicCards";
import { PublicFrame } from "./PublicFrame";

/** The links on the cards of learners lead here: `/n/<deck>/<note>`. This address stays forever. */
export default function NotePage({
  deck,
  note,
}: {
  deck: string;
  note: string;
}) {
  const account = useStore(session)?.account;
  const [cards, setCards] = useState<AnyCards>();
  const [gone, setGone] = useState(false);
  const [problem, setProblem] = useState("");
  const [writing, setWriting] = useState(false);
  useEffect(() => {
    get<AnyCards>(
      `/api/decks/${encodeURIComponent(deck)}/notes/${encodeURIComponent(note)}`,
    )
      .then(setCards)
      .catch((e) => {
        if (e instanceof ApiError && e.status === 404) setGone(true);
        else setProblem(messageOf(e));
      });
  }, [deck, note]);
  if (!cards && !gone && !problem) return <Loading />;
  const found = cards?.notes[0];
  return (
    <PublicFrame>
      <main className="page wide">
        {problem && <p role="alert">{problem}</p>}
        {!problem && !found && (
          <>
            <h1>{t("This card does not exist any more.")}</h1>
            <p>
              {t(
                "It was deleted after the version of the deck that you have. You can still send us feedback about it.",
              )}
            </p>
            <button
              type="button"
              className="btn primary"
              onClick={() => setWriting(true)}
            >
              {t("Send feedback")}
            </button>
          </>
        )}
        {cards && (
          <p className="row">
            <a {...link(`/decks/${deck}${found ? `?note=${found.id}` : ""}`)}>
              {account ? t("Check or correct it") : t("All cards of this deck")}
            </a>
            <span className="muted">{deckName(cards.deck)}</span>
          </p>
        )}
        {cards && found && <PublicNote cards={cards} note={found} />}
      </main>
      {writing && (
        <FeedbackForm
          about={{ deck, note, title: "" }}
          onClose={() => setWriting(false)}
        />
      )}
    </PublicFrame>
  );
}
