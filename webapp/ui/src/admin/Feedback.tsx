import { useCallback, useEffect, useState } from "react";
import { get, messageOf, post } from "../lib/api";
import { deckName, useDecks } from "../lib/app";
import { link } from "../lib/router";
import { plain, when } from "../lib/text";
import { ask } from "../ui/Dialog";
import { Frame } from "../ui/Frame";
import { toast, toastError } from "../ui/toast";

interface Message {
  id: number;
  at: string;
  deck_id: string;
  note_id: string;
  title: string;
  text: string;
  contact: string;
}

/** Messages of people without an account, to read and delete. */
export default function FeedbackPage() {
  const decks = useDecks();
  const [messages, setMessages] = useState<Message[]>();
  const [problem, setProblem] = useState("");
  const [query, setQuery] = useState("");
  const [deckId, setDeckId] = useState("");
  const [selected, setSelected] = useState<ReadonlySet<number>>(new Set());
  const [last, setLast] = useState<number>();
  const load = useCallback(
    () =>
      get<Message[]>("/api/feedback")
        .then(setMessages)
        .catch((e) => setProblem(messageOf(e))),
    [],
  );
  useEffect(() => void load(), [load]);

  const nameOf = (id: string) => {
    const deck = decks.find((d) => d.id === id);
    return deck ? deckName(deck) : id || "General";
  };
  const all = messages ?? [];
  const deckIds = [...new Set(all.map((m) => m.deck_id))].sort((a, b) =>
    nameOf(a).localeCompare(nameOf(b)),
  );
  const q = plain(query.trim());
  const shown = all.filter(
    (m) =>
      (!deckId || m.deck_id === deckId) &&
      (!q || plain(`${m.title} ${m.text} ${m.contact}`).includes(q)),
  );
  // Nobody deletes a message that they do not see.
  const chosen = shown.filter((m) => selected.has(m.id));

  const select = (list: Message[], on: boolean) => {
    const next = new Set(selected);
    for (const { id } of list) {
      if (on) next.add(id);
      else next.delete(id);
    }
    setSelected(next);
  };
  const click = (index: number, on: boolean, range: boolean) => {
    const from = shown.findIndex((m) => m.id === last);
    const [a, b] = range && from >= 0 ? [from, index] : [index, index];
    select(shown.slice(Math.min(a, b), Math.max(a, b) + 1), on);
    setLast(shown[index]?.id);
  };
  const remove = async (list: Message[]) => {
    const count = list.length === 1 ? "1 message" : `${list.length} messages`;
    const sure = await ask(
      `Delete ${count}?`,
      [{ value: "yes", label: "Delete", bad: true }],
      <p>You cannot undo this.</p>,
    );
    if (!sure) return;
    try {
      await post("/api/feedback/delete", { ids: list.map((m) => m.id) });
      select(list, false);
      toast(`Deleted: ${count}`);
    } catch (e) {
      toastError(e);
    }
    await load();
  };

  return (
    <Frame>
      <main className="page wide">
        <h1>Feedback</h1>
        <p className="muted">
          Messages of people without an account. Delete them when you are done.
          After 12 months they are deleted automatically.
        </p>
        {problem && <p role="alert">{problem}</p>}
        {messages?.length === 0 && <p className="empty">No messages.</p>}
        {all.length > 0 && (
          <section className="box messages" aria-label="Messages">
            <div className="messagetools">
              <label className="check">
                <input
                  type="checkbox"
                  checked={chosen.length > 0 && chosen.length === shown.length}
                  ref={(box) => {
                    if (box)
                      box.indeterminate =
                        chosen.length > 0 && chosen.length < shown.length;
                  }}
                  onChange={(e) => select(shown, e.target.checked)}
                />
                Select all {shown.length}
              </label>
              <button
                type="button"
                className="btn small bad"
                disabled={!chosen.length}
                onClick={() => void remove(chosen)}
              >
                Delete selected{chosen.length > 0 && ` (${chosen.length})`}
              </button>
              <span className="grow" />
              <select
                aria-label="Deck"
                value={deckId}
                onChange={(e) => setDeckId(e.target.value)}
              >
                <option value="">All decks</option>
                {deckIds.filter(Boolean).map((id) => (
                  <option key={id} value={id}>
                    {nameOf(id)}
                  </option>
                ))}
              </select>
              <input
                type="search"
                placeholder="Search"
                aria-label="Search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>
            {!shown.length && <p className="empty">No messages found.</p>}
            <ul>
              {shown.map((m, i) => (
                <li key={m.id} className={selected.has(m.id) ? "selected" : ""}>
                  <label className="check">
                    <input
                      type="checkbox"
                      aria-label={`Select: ${m.text}`}
                      checked={selected.has(m.id)}
                      onChange={(e) =>
                        click(
                          i,
                          e.target.checked,
                          (e.nativeEvent as MouseEvent).shiftKey,
                        )
                      }
                    />
                  </label>
                  <div className="grow">
                    <p className="row">
                      {m.note_id && (
                        <a
                          {...link(
                            m.deck_id
                              ? `/n/${m.deck_id}/${m.note_id}`
                              : `/table?concept=${m.note_id.split("-")[0]}`,
                          )}
                        >
                          {m.title || `${m.note_id} (gone)`}
                        </a>
                      )}
                      <span className="muted">
                        {m.note_id && !m.deck_id ? "Table" : nameOf(m.deck_id)}{" "}
                        · {when(m.at)}
                      </span>
                    </p>
                    <p className="plaintext">{m.text}</p>
                    {m.contact && <p className="muted">Contact: {m.contact}</p>}
                  </div>
                </li>
              ))}
            </ul>
            <p className="muted hint">
              To select a range, hold Shift and click the last message.
            </p>
          </section>
        )}
      </main>
    </Frame>
  );
}
