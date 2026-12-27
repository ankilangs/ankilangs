import { useState, type FormEvent } from "react";
import { api, messageOf, post } from "../lib/api";
import {
  languageName,
  queue,
  session,
  setSession,
  useAccount,
  useLanguages,
} from "../lib/app";
import { go, link } from "../lib/router";
import { useStore } from "../lib/store";
import type { Session } from "../lib/types";
import { unlockSound } from "../review/player";
import { ask } from "./Dialog";
import { Frame } from "./Frame";
import { ShortcutSwitch } from "./Shortcuts";
import { toast } from "./toast";

const LICENSE = "https://creativecommons.org/licenses/by-sa/4.0/";

const save = async (body: object): Promise<void> =>
  setSession(await api<Session>("PATCH", "/api/session", body));

function KnownLanguages({
  value,
  onChange,
}: {
  value: string[];
  onChange: (value: string[]) => void;
}) {
  const { locales } = useAccount();
  const languages = useLanguages().filter((l) => !locales.includes(l.locale));
  return (
    <fieldset>
      <legend>Which languages do you also know?</legend>
      <p className="muted">
        The app shows the meaning of the words in the first one that you select.
      </p>
      <div className="chips">
        {languages.map(({ locale, name }) => {
          const place = value.indexOf(locale);
          return (
            <label key={locale} className="chip">
              <input
                type="checkbox"
                checked={place >= 0}
                onChange={(e) =>
                  onChange(
                    e.target.checked
                      ? [...value, locale]
                      : value.filter((l) => l !== locale),
                  )
                }
              />
              {name}
              {value.length > 1 && place === 0 && " (first)"}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

/** The first visit. Short: the first word should play in less than a minute. */
export function Welcome() {
  const account = useAccount();
  const [known, setKnown] = useState<string[]>(
    account.known_locales.length
      ? account.known_locales
      : account.locales.includes("en_us")
        ? []
        : ["en_us"],
  );
  const [credit, setCredit] = useState(account.credit_name);
  const [ipa, setIpa] = useState(account.can_read_ipa);
  const [problem, setProblem] = useState("");
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    unlockSound();
    try {
      await save({
        known_locales: known,
        credit_name: credit,
        can_read_ipa: ipa,
        accept_license: true,
      });
      const [first] = account.locales;
      go(first ? `/review/${first}?start` : "/", true);
    } catch (e) {
      setProblem(messageOf(e));
    }
  };
  return (
    <main className="page setup">
      <h1>Hello {account.name}!</h1>
      {account.locales.length > 0 && (
        <p>
          You check {account.locales.map(languageName).join(" and ")}. The words
          play one after the other. Tap a word when something is wrong.
        </p>
      )}
      <form className="stack" onSubmit={(e) => void submit(e)}>
        <KnownLanguages value={known} onChange={setKnown} />
        <label className="check">
          <input
            type="checkbox"
            checked={ipa}
            onChange={(e) => setIpa(e.target.checked)}
          />
          <span>
            I can read IPA, the phonetic alphabet, for example{" "}
            <span className="ipa">/ˈwɔtɚ/</span>
          </span>
        </label>
        <label>
          Name for the credits (optional, public)
          <input
            type="text"
            maxLength={100}
            value={credit}
            onChange={(e) => setCredit(e.target.value)}
          />
        </label>
        {problem && <p role="alert">{problem}</p>}
        <button className="btn primary large">Accept and start</button>
        <p className="muted">
          With this, you accept that your corrections and recordings are public
          with the license{" "}
          <a href={LICENSE} target="_blank" rel="noreferrer">
            CC BY-SA 4.0
          </a>
          , as all of AnkiLangs. <a {...link("/privacy")}>Privacy</a>
        </p>
      </form>
    </main>
  );
}

export function ProfilePage() {
  const account = useAccount();
  const logins = useStore(session)?.logins;
  const [credit, setCredit] = useState(account.credit_name);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const attempt = async (action: Promise<unknown>, success: string) => {
    try {
      await action;
      toast(success);
    } catch (e) {
      toast(messageOf(e));
    }
  };
  const signOut = async () => {
    await queue.flush();
    if (queue.state.get().waiting.length)
      return toast("Some changes are not sent yet. Connect first.");
    await post("/api/logout").catch(() => undefined);
    location.assign("/login");
  };
  const remove = async () => {
    const answer = await ask(
      "Delete your account?",
      [
        { value: "keep", label: "Delete it, my name stays in the credits" },
        { value: "remove", label: "Delete it, and remove my name" },
      ],
      <p>
        Your e-mail address and logins are deleted. Your corrections and
        recordings stay in AnkiLangs.
      </p>,
    );
    if (!answer) return;
    try {
      await api(
        "DELETE",
        `/api/session?remove_name=${String(answer === "remove")}`,
      );
      location.assign("/login");
    } catch (e) {
      toast(messageOf(e));
    }
  };
  return (
    <Frame>
      <main className="page">
        <h1>{account.name}</h1>
        {account.locales.length > 0 && (
          <p>Your languages: {account.locales.map(languageName).join(", ")}</p>
        )}
        <section className="panel">
          <KnownLanguages
            value={account.known_locales}
            onChange={(known_locales) =>
              void attempt(save({ known_locales }), "Saved")
            }
          />
          <label className="check">
            <input
              type="checkbox"
              checked={account.can_read_ipa}
              onChange={(e) =>
                void attempt(save({ can_read_ipa: e.target.checked }), "Saved")
              }
            />
            I can read IPA
          </label>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void attempt(save({ credit_name: credit }), "Saved");
            }}
          >
            <label>
              Name for the credits (public)
              <span className="row nowrap">
                <input
                  type="text"
                  maxLength={100}
                  value={credit}
                  onChange={(e) => setCredit(e.target.value)}
                />
                <button className="btn">Save</button>
              </span>
            </label>
          </form>
        </section>
        <section className="panel onlykeyboard">
          <h2>Keyboard shortcuts</h2>
          <p className="muted">
            One key instead of a click: a lot faster if you check many words.{" "}
            <a {...link("/help#shortcuts")}>Which keys?</a>
          </p>
          <ShortcutSwitch />
        </section>
        {logins?.email && account.role !== "admin" && (
          <section className="panel">
            <h2>Come back later or on another device</h2>
            <p className="muted">
              {account.email
                ? `Your address: ${account.email}`
                : "Optional. With an e-mail address, you can always get a new login link."}
            </p>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void attempt(
                  save({ email }),
                  "Open the link in the e-mail that we sent you",
                );
              }}
            >
              <label>
                {account.email ? "New e-mail address" : "E-mail address"}
                <span className="row nowrap">
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                  <button className="btn">Save</button>
                </span>
              </label>
            </form>
            {account.email && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void attempt(save({ password }), "Password saved").then(() =>
                    setPassword(""),
                  );
                }}
              >
                <label>
                  {account.has_password ? "New password" : "Password"} (at least
                  10 characters)
                  <span className="row nowrap">
                    <input
                      type="password"
                      autoComplete="new-password"
                      minLength={10}
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                    />
                    <button className="btn">Save</button>
                  </span>
                </label>
              </form>
            )}
          </section>
        )}
        <div className="row">
          <a className="btn" {...link("/changes")}>
            Your changes
          </a>
          <button type="button" className="btn" onClick={() => void signOut()}>
            Sign out
          </button>
          {account.role !== "admin" && (
            <button
              type="button"
              className="btn quiet"
              onClick={() => void remove()}
            >
              Delete account
            </button>
          )}
        </div>
        <p className="muted">
          <a {...link("/help")}>Help</a> · <a {...link("/privacy")}>Privacy</a>
        </p>
      </main>
    </Frame>
  );
}
