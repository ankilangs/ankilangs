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
import { plain, when } from "../lib/text";
import type { AccountRow } from "../lib/types";
import { ask, Dialog } from "../ui/Dialog";
import { Frame } from "../ui/Frame";
import { toast, toastError } from "../ui/toast";
import { copy, LanguageChips } from "./parts";

const DAYS = 14;

export default function AccountsPage() {
  const me = useAccount();
  const [accounts, setAccounts] = useState<AccountRow[]>();
  const [problem, setProblem] = useState("");
  const [editing, setEditing] = useState<AccountRow | "new" | null>(null);
  const [query, setQuery] = useState("");
  const [locale, setLocale] = useState("");
  const languages = useLanguages();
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
      toastError(error);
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

  const all = accounts ?? [];
  const q = plain(query.trim());
  const shown = all.filter(
    (a) =>
      (!locale || a.locales.includes(locale)) &&
      (!q || plain(a.name).includes(q)),
  );
  const isWaiting = (a: AccountRow) => a.role !== "admin" && !a.sessions;
  const groups: [string, AccountRow[]][] = [
    ["Not signed in", shown.filter(isWaiting)],
    ["Reviewers", shown.filter((a) => a.role !== "admin" && !isWaiting(a))],
    ["Admins", shown.filter((a) => a.role === "admin")],
  ];

  return (
    <Frame full>
      <div className="tools changetools">
        <h1>Accounts</h1>
        <select
          aria-label="Language"
          value={locale}
          onChange={(e) => setLocale(e.target.value)}
        >
          <option value="">All languages</option>
          {languages.map((l) => (
            <option key={l.locale} value={l.locale}>
              {languageName(l.locale)}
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
        <span className="grow" />
        <button
          type="button"
          className="btn small primary"
          onClick={() => setEditing("new")}
        >
          Invite a reviewer
        </button>
      </div>
      <main className="changebox">
        {problem && <p role="alert">{problem}</p>}
        {accounts && !shown.length && <p className="empty">Nobody found.</p>}
        {groups
          .filter(([, list]) => list.length)
          .map(([name, list]) => (
            <section key={name} className="changegroup" aria-label={name}>
              <h2>
                {name}
                <span className="muted">{list.length}</span>
              </h2>
              <ul className="changes people">
                {list.map((a) => (
                  <li key={a.id}>
                    <b>{a.name}</b>
                    <span>
                      {a.locales.map(languageName).join(", ") || "No language"}
                    </span>
                    <span className="muted">
                      {plural(a.checked, "check")} ·{" "}
                      <a {...link(`/changes?account=${a.id}`)}>
                        {plural(a.changes, "change")}
                      </a>
                      {a.settings.shortcuts && " · uses shortcuts"}
                    </span>
                    <span className="muted">
                      Last visit: {when(a.last_visit)}
                    </span>
                    <span className="peopleactions">
                      {a.role !== "admin" && (
                        <button
                          type="button"
                          className="btn small quiet"
                          onClick={() => void newLink(a)}
                        >
                          New login link
                        </button>
                      )}
                      {(a.role !== "admin" || a.id === me.id) && (
                        <button
                          type="button"
                          className="btn small quiet"
                          onClick={() => setEditing(a)}
                        >
                          Edit
                        </button>
                      )}
                      {a.role !== "admin" && (
                        <>
                          <button
                            type="button"
                            className="btn small quiet"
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
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          ))}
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
