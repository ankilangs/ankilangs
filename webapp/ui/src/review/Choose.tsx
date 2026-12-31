import { useState } from "react";
import { deckName, useAccount, useConceptDecks } from "../lib/app";
import { msg, number, plural, rich, t } from "../lib/i18n";
import { HelpTip } from "../ui/HelpTip";
import type { Priority, Review } from "../lib/types";
import {
  filterWords,
  isFiltered,
  isSoundMixed,
  NO_FILTER,
  selectWords,
  type Filter,
  type Selection,
} from "./session";

const WHICH: [Selection, string][] = [
  ["open", msg("New or changed")],
  ["audio", msg("Only the audio is not checked")],
  ["ipa", msg("The IPA is not checked")],
  ["second", msg("Checked by one other person")],
  ["all", msg("All, also those that are checked")],
];

/** Which words to hear. Closed at first where the room is small: most people take all open words. */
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
  const isChanged =
    isFiltered(filter) || !["open", "again"].includes(selection);
  const { can_read_ipa } = useAccount();
  const [open, setOpen] = useState(
    () => isChanged || matchMedia("(min-width: 900px)").matches,
  );
  // A filter is for the review. "Hear again" has only a few words.
  const base = selection === "again" ? "open" : selection;
  const withSound = (sound: Filter["sound"]): string =>
    number(
      filterWords(selectWords(review, base, undefined, can_read_ipa), review, {
        ...filter,
        sound,
      }).length,
    );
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
        <div className="withtip">
          <label>
            {t("Which words")}
            <select
              value={base}
              onChange={(e) => onChoose(e.target.value as Selection, filter)}
            >
              {WHICH.filter(([key]) => key !== "ipa" || can_read_ipa).map(
                ([key, label]) => (
                  <option key={key} value={key}>
                    {t(label)} (
                    {number(
                      selectWords(review, key, undefined, can_read_ipa).length,
                    )}
                    )
                  </option>
                ),
              )}
            </select>
          </label>
          <HelpTip about={t("which words")}>
            <p>
              {rich(
                "<b>New or changed:</b> the usual choice. Nobody checked these words, or something changed after the check.",
              )}
            </p>
            <p>
              {rich(
                "<b>Only the audio is not checked:</b> the text is right already. Listen only to the voice.",
              )}
            </p>
            <p>
              {rich(
                "<b>Checked by one other person:</b> for a second opinion.",
              )}
            </p>
          </HelpTip>
        </div>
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
        {isSoundMixed(review) && (
          <label>
            {t("Audio")}
            <select
              value={filter.sound}
              onChange={(e) =>
                set({ sound: e.target.value as Filter["sound"] })
              }
            >
              <option value="">{t("With and without audio")}</option>
              <option value="with">
                {t("Only with audio")} ({withSound("with")})
              </option>
              <option value="without">
                {t("Only without audio")} ({withSound("without")})
              </option>
            </select>
          </label>
        )}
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
