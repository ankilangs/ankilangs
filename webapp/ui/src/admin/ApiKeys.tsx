import { useCallback, useEffect, useState } from "react";
import { api, get, messageOf, post } from "../lib/api";
import { languageName } from "../lib/app";
import { when } from "../lib/text";
import { Dialog } from "../ui/Dialog";
import { toast } from "../ui/toast";
import { copy, LanguageChips } from "./parts";

interface Key {
  id: string;
  label: string;
  created_at: string;
  expires_at: string | null;
  role: "admin" | "reviewer";
  locales: string[];
}

const KEY_DAYS = [1, 7, 30, 365];

/** On the profile of an admin: the keys are their own. */
export default function ApiKeys() {
  const [keys, setKeys] = useState<Key[]>([]);
  const [adding, setAdding] = useState(false);
  const [secret, setSecret] = useState("");
  const load = useCallback(
    () =>
      get<Key[]>("/api/keys")
        .then(setKeys)
        .catch((e) => toast(messageOf(e))),
    [],
  );
  useEffect(() => {
    void load();
  }, [load]);
  return (
    <section className="panel" aria-label="API keys">
      <div className="row">
        <h2 className="grow">Your API keys</h2>
        <button type="button" className="btn" onClick={() => setAdding(true)}>
          New key
        </button>
      </div>
      <p className="muted">
        For `al-tools audio` and for agents. What a key writes counts as “not
        checked”, and is in the changes with your name. No key can manage
        accounts or make other keys.
      </p>
      <ul className="stack plainlist">
        {keys.map((k) => (
          <li key={k.id} className="row">
            <span className="grow">
              {k.label}{" "}
              <span className="badge">
                {k.role === "admin"
                  ? "admin"
                  : `reviewer: ${k.locales.map(languageName).join(", ")}`}
              </span>{" "}
              <span className="muted">
                Made: {when(k.created_at)} ·{" "}
                {k.expires_at ? `Ends: ${when(k.expires_at)}` : "No end"}
              </span>
            </span>
            <button
              type="button"
              className="btn small"
              onClick={() =>
                void api("DELETE", `/api/keys/${k.id}`)
                  .catch((e) => toast(messageOf(e)))
                  .then(load)
              }
            >
              Delete
            </button>
          </li>
        ))}
      </ul>
      {adding && (
        <KeyForm
          onClose={() => setAdding(false)}
          onMade={(key) => {
            setAdding(false);
            setSecret(key);
            void load();
          }}
        />
      )}
      {secret && (
        <Dialog title="Your new API key" onClose={() => setSecret("")}>
          <p>Copy it now. The app does not show it again.</p>
          <input
            type="text"
            readOnly
            aria-label="API key"
            value={secret}
            onFocus={(e) => e.target.select()}
          />
          <div className="row">
            <button
              type="button"
              className="btn primary"
              onClick={() => void copy(secret)}
            >
              Copy
            </button>
            <button type="button" className="btn" onClick={() => setSecret("")}>
              Done
            </button>
          </div>
        </Dialog>
      )}
    </section>
  );
}

/** The safe choices first: only some languages, and not forever. */
function KeyForm({
  onMade,
  onClose,
}: {
  onMade: (key: string) => void;
  onClose: () => void;
}) {
  const [label, setLabel] = useState("");
  const [role, setRole] = useState<Key["role"]>("reviewer");
  const [locales, setLocales] = useState<string[]>([]);
  const [days, setDays] = useState(30);
  const [problem, setProblem] = useState("");
  const choice = (value: Key["role"], name: string, text: string) => (
    <label className="check">
      <input
        type="radio"
        name="role"
        checked={role === value}
        onChange={() => setRole(value)}
      />
      <span>
        <b>{name}</b>: {text}
      </span>
    </label>
  );
  return (
    <Dialog title="New API key" onClose={onClose} wide>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault();
          const limited = role === "reviewer";
          if (limited && !locales.length)
            return setProblem("Select at least one language.");
          post<{ key: string }>("/api/keys", {
            label,
            role,
            locales: limited ? locales : [],
            days: days || null,
          })
            .then(({ key }) => onMade(key))
            .catch((error) => setProblem(messageOf(error)));
        }}
      >
        <label>
          For what?
          <input
            type="text"
            required
            maxLength={100}
            data-focus
            value={label}
            onChange={(e) => setLabel(e.target.value)}
          />
        </label>
        <fieldset>
          <legend>What can it do?</legend>
          {choice(
            "reviewer",
            "Reviewer",
            "the same as a reviewer of some languages, and `al-tools audio` with the text for the voice. It cannot undo changes or close comments.",
          )}
          {choice(
            "admin",
            "Admin",
            "all that you can do with the data, for example delete and merge concepts, make decks and undo the changes of others.",
          )}
        </fieldset>
        {role === "reviewer" && (
          <fieldset>
            <legend>Which languages?</legend>
            <LanguageChips selected={locales} onChange={setLocales} />
          </fieldset>
        )}
        <label>
          How long does it work?
          <select
            value={days}
            onChange={(e) => setDays(Number(e.target.value))}
          >
            {KEY_DAYS.map((n) => (
              <option key={n} value={n}>
                {n === 1 ? "1 day" : `${n} days`}
              </option>
            ))}
            <option value={0}>Until you delete it</option>
          </select>
        </label>
        {problem && <p role="alert">{problem}</p>}
        <div className="row">
          <button className="btn primary">Make the key</button>
          <button type="button" className="btn quiet" onClick={onClose}>
            Cancel
          </button>
        </div>
      </form>
    </Dialog>
  );
}
