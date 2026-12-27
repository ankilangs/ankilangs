import { useState } from "react";
import { textIn } from "../lib/app";
import { t } from "../lib/i18n";
import type { DeckCards, DeckNote, SentenceCards } from "../lib/types";
import { CardPreview } from "../decks/CardPreview";
import {
  AnswerSwitch,
  CardTitle,
  IpaSwitch,
  useAnswers,
  useIpa,
} from "../decks/parts";
import { hasIpa } from "../decks/template";
import { Icon } from "../ui/Icon";
import { FeedbackForm } from "./FeedbackForm";

export type AnyCards = DeckCards | SentenceCards;
export type AnyNote = AnyCards["notes"][number];

const isConcept = (note: AnyNote): note is DeckNote => "source_text" in note;

/** Both kinds of notes have two texts: in the language you know, and in the new one. */
export const textsOf = (note: AnyNote): [string, string] =>
  isConcept(note)
    ? [note.source_text, note.target_text]
    : [note.subtitle ?? "", note.title];

export const titleOf = (note: AnyNote): string =>
  textsOf(note).filter(Boolean).join(" ↔ ");

/** The cards of a note, to read. */
export function PublicNote({
  cards,
  note,
}: {
  cards: AnyCards;
  note: AnyNote;
}) {
  const answers = useAnswers(true);
  const ipa = useIpa();
  const [writing, setWriting] = useState(false);
  const [source, target] = textsOf(note);
  return (
    <div className="stack">
      <div className="row">
        <h1 className="grow">
          {source && <span {...textIn(cards.deck.source)}>{source}</span>}
          {source && " ↔ "}
          <span {...textIn(cards.deck.target)}>{target}</span>
        </h1>
        <button
          type="button"
          className="btn primary"
          onClick={() => setWriting(true)}
        >
          <Icon name="comment" /> {t("Report a mistake")}
        </button>
      </div>
      <div className="row switches">
        <AnswerSwitch answers={answers} />
        {hasIpa(cards.model) && <IpaSwitch />}
      </div>
      <div className="cards">
        {note.cards.map((card) => (
          <section key={card} className="cardbox" aria-label={card}>
            <CardTitle card={card} />
            <CardPreview
              model={cards.model}
              note={note}
              card={card}
              answer={answers}
              ipa={ipa}
            />
          </section>
        ))}
      </div>
      {writing && (
        <FeedbackForm
          about={{ deck: cards.deck.id, note: note.id, title: titleOf(note) }}
          onClose={() => setWriting(false)}
        />
      )}
    </div>
  );
}
