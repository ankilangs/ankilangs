import { useState } from "react";
import { deckName, useConceptDecks } from "../lib/app";
import { plural, t } from "../lib/i18n";
import type { Priority, Review } from "../lib/types";
import { isFiltered, NO_FILTER, type Filter, type Selection } from "./session";

/** Which words to hear. Closed at first: most people take all words that nobody checked. */
export function Choose({
  review,
  selection,
  filter,
  count,
  onChoose,
}: {
  review: Review;
  selection: Selection;
  filter: Filter;
  count: number;
  onChoose: (selection: Selection, filter?: Filter) => void;
}) {
  const decks = useConceptDecks().filter((d) => review.decks[d.id]);
  const isChanged = isFiltered(filter) || selection === "all";
  const [open, setOpen] = useState(isChanged);
  // A filter is for the review. "Hear again" has only a few words.
  const base = selection === "again" ? "open" : selection;
  const set = (change: Partial<Filter>) =>
    onChoose(base, { ...filter, ...change });
  return (
    <details
      className="panel choose"
      open={open}
      onToggle={(e) => setOpen(e.currentTarget.open)}
    >
      <summary>
        {t("Choose the words")}
        {isChanged && <span className="badge">{plural(count, "word")}</span>}
      </summary>
      <div className="stack">
        <label>
          {t("Deck")}
          <select
            value={filter.deck}
            onChange={(e) => set({ deck: e.target.value })}
          >
            <option value="">{t("All decks")}</option>
            {decks.map((d) => (
              <option key={d.id} value={d.id}>
                {deckName(d)}
              </option>
            ))}
          </select>
        </label>
        <label>
          {t("How important for beginners")}
          <select
            value={filter.priority}
            onChange={(e) => set({ priority: e.target.value as Priority })}
          >
            <option value="">{t("All words")}</option>
            <option value="1">{t("Essential words")}</option>
            <option value="2">{t("Useful words")}</option>
            <option value="3">{t("Words for later")}</option>
          </select>
        </label>
        <label>
          {t("Search")}
          <input
            type="search"
            value={filter.query}
            onChange={(e) => set({ query: e.target.value })}
          />
        </label>
        <label className="check">
          <input
            type="checkbox"
            checked={selection === "all"}
            onChange={(e) => onChoose(e.target.checked ? "all" : "open")}
          />
          {t("Also the words that are checked already")}
        </label>
        {isChanged && (
          <button
            type="button"
            className="btn quiet"
            onClick={() => onChoose("open", NO_FILTER)}
          >
            {t("Reset")}
          </button>
        )}
      </div>
    </details>
  );
}
