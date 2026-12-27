import { useEffect, useMemo, useRef, useState } from "react";
import { get } from "../lib/api";
import { deckName, languageName, useDecks, useLanguages } from "../lib/app";
import { go } from "../lib/router";
import { useStore } from "../lib/store";
import { plain } from "../lib/text";
import type { TableConcept } from "../lib/types";
import { Dialog } from "../ui/Dialog";
import { rows } from "./store";
import { TODO } from "./table";

const SHOWN = 12;

interface Entry {
  kind: string;
  label: string;
  more?: string;
  to: string;
}

/** Ctrl+K: go to a page, a to-do list, a deck or a concept. */
export default function Palette({ onClose }: { onClose: () => void }) {
  const decks = useDecks();
  const languages = useLanguages();
  const loaded = useStore(rows);
  const [concepts, setConcepts] = useState<TableConcept[]>([]);
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState(0);
  const list = useRef<HTMLUListElement>(null);
  useEffect(() => {
    if (loaded) return;
    get<{ concepts: TableConcept[] }>("/api/concepts?locales=en_us")
      .then((table) => setConcepts(table.concepts))
      .catch(() => undefined);
  }, [loaded]);

  const entries = useMemo<Entry[]>(() => {
    const pages = [
      ["Table", "/table"],
      ["Changes", "/changes"],
      ["Accounts and API keys", "/accounts"],
      ["Decks", "/decks"],
      ["Your profile", "/profile"],
      ["Help", "/help"],
    ] as const;
    return [
      ...pages.map(([label, to]) => ({ kind: "Page", label, to })),
      ...Object.entries(TODO).map(([key, label]) => ({
        kind: "To do",
        label,
        to: `/table?filter=${key}`,
      })),
      ...decks.map((d) => ({
        kind: "Deck",
        label: deckName(d),
        to: `/decks/${d.id}`,
      })),
      ...languages.map((l) => ({
        kind: "Review",
        label: languageName(l.locale),
        to: `/review/${l.locale}`,
      })),
      ...(loaded ?? concepts).map((c) => ({
        kind: "Concept",
        label: c.label,
        more: [
          ...new Set(
            Object.values(c.cells)
              .flat()
              .map((w) => w.text),
          ),
        ].join(", "),
        to: `/table?concept=${c.id}`,
      })),
    ];
  }, [decks, languages, loaded, concepts]);

  const found = useMemo(() => {
    const words = plain(query).split(/\s+/).filter(Boolean);
    const score = (e: Entry) => {
      const label = plain(e.label);
      const text = `${label} ${plain(e.kind)} ${plain(e.more ?? "")}`;
      if (!words.every((w) => text.includes(w))) return -1;
      const q = plain(query.trim());
      return label === q ? 3 : label.startsWith(q) ? 2 : 1;
    };
    return entries
      .map((e, i) => ({ e, i, s: score(e) }))
      .filter((x) => x.s > 0)
      .sort((a, b) => b.s - a.s || a.i - b.i)
      .slice(0, SHOWN)
      .map((x) => x.e);
  }, [entries, query]);
  const at = Math.min(selected, found.length - 1);

  const open = (entry?: Entry) => {
    if (!entry) return;
    onClose();
    go(entry.to);
  };
  return (
    <Dialog title="Go to" onClose={onClose} wide>
      <input
        type="search"
        data-focus
        role="combobox"
        aria-expanded
        aria-controls="palette"
        aria-activedescendant={found[at] ? `palette-${at}` : undefined}
        aria-label="Page, deck, word or concept"
        placeholder="Page, deck, word or concept"
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setSelected(0);
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") setSelected(Math.min(at + 1, SHOWN - 1));
          else if (e.key === "ArrowUp") setSelected(Math.max(at - 1, 0));
          else if (e.key === "Enter") open(found[at]);
          else return;
          e.preventDefault();
        }}
      />
      <ul id="palette" ref={list} className="list" role="listbox">
        {found.map((entry, i) => (
          <li
            key={entry.to}
            id={`palette-${i}`}
            role="option"
            aria-selected={i === at}
            className="item palette"
            onMouseMove={() => setSelected(i)}
            onClick={() => open(entry)}
          >
            <b>{entry.label}</b>
            <span className="muted">{entry.more}</span>
            <span className="muted">{entry.kind}</span>
          </li>
        ))}
        {!found.length && <li className="empty">Nothing found</li>}
      </ul>
    </Dialog>
  );
}
