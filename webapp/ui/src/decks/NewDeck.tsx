import { useState } from "react";
import { messageOf, post } from "../lib/api";
import {
  languageName,
  loadSession,
  session,
  useConceptDecks,
  useLanguages,
} from "../lib/app";
import { t } from "../lib/i18n";
import { newId } from "../lib/queue";
import { go } from "../lib/router";
import { useStore } from "../lib/store";
import { Dialog } from "../ui/Dialog";

/** The other lists are small. Their decks are made with the API. */
const LIST = "625_words";
const code = (locale: string) => locale.split("_")[0];

/** A deck with the 625 words. `al-tools pull` makes its files in Git later. */
export function NewDeck({ onClose }: { onClose: () => void }) {
  const languages = useLanguages();
  const decks = useConceptDecks().filter((d) => d.list === LIST);
  const sources = useStore(session)?.deck_sources ?? [];
  const [source, setSource] = useState("");
  const [target, setTarget] = useState("");
  const [problem, setProblem] = useState("");
  const [saving, setSaving] = useState(false);
  const targets = languages
    .map((l) => l.locale)
    .filter(
      (l) =>
        l !== source &&
        !decks.some((d) => d.source === source && d.target === l),
    );

  const save = async () => {
    const id = `${code(source)}_to_${code(target)}_625`;
    setSaving(true);
    setProblem("");
    try {
      await post("/api/changes", {
        id: newId(),
        title: `New deck: ${id}`,
        ops: [
          {
            op: "create_deck",
            id,
            list: LIST,
            source_locale: source,
            target_locale: target,
          },
        ],
      });
      await loadSession(); // it has the list of decks
      go(`/decks/${id}`);
    } catch (error) {
      setSaving(false);
      setProblem(messageOf(error));
    }
  };

  return (
    <Dialog title={t("New deck")} onClose={onClose}>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <Choice
          label={t("Learners speak")}
          locales={sources}
          value={source}
          onChange={(locale) => {
            setSource(locale);
            setTarget("");
          }}
        />
        <Choice
          label={t("They learn")}
          locales={source ? targets : []}
          value={target}
          onChange={setTarget}
        />
        <p className="muted">
          {t(
            "The deck has the list of 625 words, with all words and audio that the app has already. It comes to the website with the next update of the data.",
          )}
        </p>
        {problem && (
          <p role="alert" className="problem">
            {problem}
          </p>
        )}
        <div className="row">
          <button className="btn primary" disabled={saving}>
            {t("Create the deck")}
          </button>
          <button type="button" className="btn quiet" onClick={onClose}>
            {t("Cancel")}
          </button>
        </div>
      </form>
    </Dialog>
  );
}

const Choice = ({
  label,
  locales,
  value,
  onChange,
}: {
  label: string;
  locales: string[];
  value: string;
  onChange: (locale: string) => void;
}) => (
  <label>
    {label}
    <select
      required
      value={value}
      disabled={!locales.length}
      onChange={(e) => onChange(e.target.value)}
    >
      <option value="" />
      {locales
        .map((locale) => ({ locale, name: languageName(locale) }))
        .sort((a, b) => a.name.localeCompare(b.name))
        .map(({ locale, name }) => (
          <option key={locale} value={locale}>
            {name}
          </option>
        ))}
    </select>
  </label>
);
