import { plural } from "../lib/i18n";
import { useCallback, useEffect, useState } from "react";
import { api, get, messageOf, post } from "../lib/api";
import {
  languageName,
  loadSession,
  useAccount,
  useLanguages,
} from "../lib/app";
import { link } from "../lib/router";
import { when } from "../lib/text";
import type { AccountRow } from "../lib/types";
import { ask, Dialog } from "../ui/Dialog";
import { Frame } from "../ui/Frame";
import { toast } from "../ui/toast";

const DAYS = 14;

async function copy(text: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
    toast("Copied");
  } catch {
    toast("Select the text and copy it");
  }
}

export default function AccountsPage() {
  const me = useAccount();
  const [accounts, setAccounts] = useState<AccountRow[]>();
  const [problem, setProblem] = useState("");
  const [editing, setEditing] = useState<AccountRow | "new" | null>(null);
  const [message, setMessage] = useState<{ name: string; link: string }>();

  const load = useCallback(
    () =>
      get<AccountRow[]>("/api/accounts")
        .then(setAccounts)
        .catch((e) => setProblem(messageOf(e))),
    [],
  );
  useEffect(() => {
    void load();
  }, [load]);
  const attempt = async (action: () => Promise<unknown>) => {
    try {
      await action();
    } catch (error) {
      toast(messageOf(error));
    }
    await load();
  };

  const newLink = (a: AccountRow) =>
    attempt(async () => {
      const answer = await post<{ link: string }>(`/api/accounts/${a.id}/link`);
      setMessage({ name: a.name, link: answer.link });
    });
  const cancel = async (a: AccountRow) => {
    const answer = await ask(
      `Cancel the access of ${a.name}?`,
      [{ value: "yes", label: "Cancel the access", bad: true }],
      <p>
        All devices are signed out, and old links do not work any more. The
        changes stay. A new link gives the access back.
      </p>,
    );
    if (answer)
      await attempt(async () => {
        await post(`/api/accounts/${a.id}/cancel`);
        toast(`${a.name} has no access`);
      });
  };
  const remove = async (a: AccountRow) => {
    const answer = await ask(
      `Delete the account of ${a.name}?`,
      [
        { value: "keep", label: "Delete, the name stays in the credits" },
        { value: "remove", label: "Delete, and remove the name" },
      ],
      <p>
        This cannot be undone. The changes stay. To take them back, use “Undo
        all” in the changes first.
      </p>,
    );
    if (answer)
      await attempt(() =>
        api(
          "DELETE",
          `/api/accounts/${a.id}?remove_name=${String(answer === "remove")}`,
        ),
      );
  };

  return (
    <Frame>
      <main className="page wide">
        <div className="row">
          <h1 className="grow">Accounts</h1>
          <button
            type="button"
            className="btn primary"
            onClick={() => setEditing("new")}
          >
            Invite a reviewer
          </button>
        </div>
        {problem && <p role="alert">{problem}</p>}
        <ul className="accounts">
          {accounts?.map((a) => (
            <li key={a.id} className="panel">
              <div className="row">
                <b className="grow">
                  {a.name}{" "}
                  {a.role === "admin" && <span className="badge">admin</span>}
                  {a.role !== "admin" && !a.sessions && (
                    <span className="badge warn">not signed in</span>
                  )}
                </b>
                <span className="muted">Last visit: {when(a.last_visit)}</span>
              </div>
              <div className="muted">
                {a.locales.map(languageName).join(", ") || "No language"} ·{" "}
                {plural(a.checked, "check")} ·{" "}
                <a {...link(`/changes?account=${a.id}`)}>
                  {plural(a.changes, "change")}
                </a>
                {a.settings.shortcuts && " · uses shortcuts"}
              </div>
              <div className="row">
                {a.role !== "admin" && (
                  <button
                    type="button"
                    className="btn small"
                    onClick={() => void newLink(a)}
                  >
                    New login link
                  </button>
                )}
                {(a.role !== "admin" || a.id === me.id) && (
                  <button
                    type="button"
                    className="btn small"
                    onClick={() => setEditing(a)}
                  >
                    Edit
                  </button>
                )}
                {a.role !== "admin" && (
                  <>
                    <button
                      type="button"
                      className="btn small"
                      onClick={() => void cancel(a)}
                    >
                      Cancel access
                    </button>
                    <button
                      type="button"
                      className="btn small quiet"
                      onClick={() => void remove(a)}
                    >
                      Delete
                    </button>
                  </>
                )}
              </div>
            </li>
          ))}
        </ul>
        <ApiKeys />
      </main>
      {editing && (
        <AccountForm
          account={editing === "new" ? null : editing}
          onClose={() => setEditing(null)}
          onSave={async (name, locales, shortcuts) => {
            if (editing === "new") {
              const made = await post<{ id: string; link: string }>(
                "/api/accounts",
                { name, locales },
              );
              if (shortcuts)
                await api("PATCH", `/api/accounts/${made.id}`, { shortcuts });
              setMessage({ name, link: made.link });
            } else {
              await api("PATCH", `/api/accounts/${editing.id}`, {
                name,
                locales,
                shortcuts,
              });
              if (editing.id === me.id) await loadSession();
            }
            setEditing(null);
            await load();
          }}
        />
      )}
      {message && (
        <Dialog
          title={`Login link for ${message.name}`}
          onClose={() => setMessage(undefined)}
        >
          <p>
            Send it, for example in a chat. It works for {DAYS} days, and only
            for {message.name}. The app does not show it again.
          </p>
          <textarea
            readOnly
            rows={4}
            aria-label="Login link"
            value={message.link}
            onFocus={(e) => e.target.select()}
          />
          <div className="row">
            <button
              type="button"
              className="btn primary"
              onClick={() => void copy(message.link)}
            >
              Copy the link
            </button>
            <button
              type="button"
              className="btn"
              onClick={() => setMessage(undefined)}
            >
              Done
            </button>
          </div>
        </Dialog>
      )}
    </Frame>
  );
}

function AccountForm({
  account,
  onSave,
  onClose,
}: {
  account: AccountRow | null;
  onSave: (
    name: string,
    locales: string[],
    shortcuts: boolean,
  ) => Promise<void>;
  onClose: () => void;
}) {
  const [name, setName] = useState(account?.name ?? "");
  const [locales, setLocales] = useState(account?.locales ?? []);
  const [shortcuts, setShortcuts] = useState(
    account?.settings.shortcuts ?? false,
  );
  const [problem, setProblem] = useState("");
  return (
    <Dialog
      title={account ? account.name : "Invite a reviewer"}
      onClose={onClose}
      wide
    >
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault();
          if (!locales.length && account?.role !== "admin")
            return setProblem("Select at least one language.");
          onSave(name, locales, shortcuts).catch((error) =>
            setProblem(messageOf(error)),
          );
        }}
      >
        <label>
          Name
          <input
            type="text"
            required
            maxLength={100}
            data-focus
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        <fieldset>
          <legend>Which languages does this person check?</legend>
          <p className="muted">
            Select the languages that this person knows very well. They can
            correct and confirm the words of these languages, and see the decks
            that have one of them. Only an admin can change this.
          </p>
          <p className="muted">
            The person selects which languages they also know. This only decides
            in which language they see the meaning of a word.
          </p>
          <LanguageChips selected={locales} onChange={setLocales} />
        </fieldset>
        <label className="check">
          <input
            type="checkbox"
            checked={shortcuts}
            onChange={(e) => setShortcuts(e.target.checked)}
          />
          Keyboard shortcuts. This person can also switch them on and off.
        </label>
        {problem && <p role="alert">{problem}</p>}
        <div className="row">
          <button className="btn primary">
            {account ? "Save" : "Create the login link"}
          </button>
          <button type="button" className="btn quiet" onClick={onClose}>
            Cancel
          </button>
        </div>
      </form>
    </Dialog>
  );
}

function LanguageChips({
  selected,
  onChange,
}: {
  selected: string[];
  onChange: (locales: string[]) => void;
}) {
  return (
    <div className="chips">
      {useLanguages().map((l) => (
        <label key={l.locale} className="chip">
          <input
            type="checkbox"
            checked={selected.includes(l.locale)}
            onChange={(e) =>
              onChange(
                e.target.checked
                  ? [...selected, l.locale]
                  : selected.filter((x) => x !== l.locale),
              )
            }
          />
          {l.name}
        </label>
      ))}
    </div>
  );
}

interface Key {
  id: string;
  label: string;
  created_at: string;
  expires_at: string | null;
  role: "admin" | "reviewer";
  locales: string[];
}

const KEY_DAYS = [1, 7, 30, 365];

function ApiKeys() {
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
