import { useCallback, useEffect, useState } from "react";
import { api, get, messageOf } from "../lib/api";
import { deckName, useDecks } from "../lib/app";
import { link } from "../lib/router";
import { when } from "../lib/text";
import { Frame } from "../ui/Frame";
import { toast } from "../ui/toast";

interface Message {
  id: number;
  at: string;
  deck_id: string;
  note_id: string;
  title: string;
  text: string;
  contact: string;
}

/** Messages of people without an account. "Done" deletes them. */
export default function FeedbackPage() {
  const decks = useDecks();
  const [messages, setMessages] = useState<Message[]>();
  const [problem, setProblem] = useState("");
  const load = useCallback(
    () =>
      get<Message[]>("/api/feedback")
        .then(setMessages)
        .catch((e) => setProblem(messageOf(e))),
    [],
  );
  useEffect(() => void load(), [load]);
  const close = (id: number) =>
    api("DELETE", `/api/feedback/${id}`)
      .catch((e) => toast(messageOf(e)))
      .then(load);
  return (
    <Frame>
      <main className="page">
        <h1>Feedback</h1>
        <p className="muted">
          Messages of people without an account. “Done” deletes a message, and
          after 12 months it is deleted automatically.
        </p>
        {problem && <p role="alert">{problem}</p>}
        {messages?.length === 0 && <p className="empty">No messages.</p>}
        <div className="stack">
          {messages?.map((m) => {
            const deck = decks.find((d) => d.id === m.deck_id);
            return (
              <section key={m.id} className="panel" aria-label="Message">
                <p className="row">
                  {m.note_id ? (
                    <a {...link(`/n/${m.deck_id}/${m.note_id}`)}>
                      {m.title || `${m.note_id} (gone)`}
                    </a>
                  ) : (
                    <span>General</span>
                  )}
                  <span className="muted">
                    {deck ? deckName(deck) : m.deck_id} {when(m.at)}
                  </span>
                </p>
                <p className="plaintext">{m.text}</p>
                <div className="row">
                  <span className="grow">
                    {m.contact && `Contact: ${m.contact}`}
                  </span>
                  <button
                    type="button"
                    className="btn small"
                    onClick={() => void close(m.id)}
                  >
                    Done
                  </button>
                </div>
              </section>
            );
          })}
        </div>
      </main>
    </Frame>
  );
}
