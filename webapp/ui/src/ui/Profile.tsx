import { LanguageSelect } from "./LanguageSelect";
import { listOf, rich, t } from "../lib/i18n";
import { lazy, Suspense, useState, type FormEvent } from "react";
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
import { ask } from "./Dialog";
import { Frame } from "./Frame";
import { ShortcutSwitch } from "./Shortcuts";
import { toast, toastError } from "./toast";

const ApiKeys = lazy(() => import("../admin/ApiKeys"));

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
      <legend>{t("Which languages do you also know?")}</legend>
      <p className="muted">
        {t(
          "The app shows the meaning of a word in the first one that you select, so that you can say if the word is right. This does not change what you can check.",
        )}
      </p>
      <div className="chips">
        {languages.map(({ locale }) => {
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
              {languageName(locale)}
              {value.length > 1 && place === 0 && ` (${t("first")})`}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

function ConfirmRights() {
  return (
    <>
      <label className="check">
        <input type="checkbox" required />
        <span>
          {rich(
            "I made my corrections and recordings myself, or I have the right to share them. I agree that they are public with the license <a>CC BY-SA 4.0</a>, as all of AnkiLangs.",
            {
              a: (x) => (
                <a href={LICENSE} target="_blank" rel="noreferrer">
                  {x}
                </a>
              ),
            },
          )}
        </span>
      </label>
      <button className="btn primary large">{t("Accept and continue")}</button>
      <p className="muted">
        <a {...link("/privacy")}>{t("Privacy")}</a>
      </p>
    </>
  );
}

/** For people who had an account before the app asked for the rights */
export function ConfirmAgain() {
  const account = useAccount();
  const [problem, setProblem] = useState("");
  const submit = (e: FormEvent) => {
    e.preventDefault();
    save({ confirm_rights: true }).catch((e) => setProblem(messageOf(e)));
  };
  return (
    <main className="page setup">
      <h1>{t("Hello {name}!", { name: account.name })}</h1>
      <p>
        {t(
          "The app now asks everybody to confirm this once. Your earlier work stays.",
        )}
      </p>
      <form className="stack" onSubmit={submit}>
        {problem && <p role="alert">{problem}</p>}
        <ConfirmRights />
      </form>
    </main>
  );
}

/** The first visit. Short: only what the app must know. */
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
    try {
      await save({
        known_locales: known,
        credit_name: credit,
        can_read_ipa: ipa,
        confirm_rights: true,
      });
      go("/", true); // the start page explains the review, and nothing plays yet
    } catch (e) {
      setProblem(messageOf(e));
    }
  };
  return (
    <main className="page setup double login">
      <h1>{t("Hello {name}!", { name: account.name })}</h1>
      {account.locales.length > 0 && (
        <p>
          {t(
            "You check: {languages}. The words play one after the other. Tap a word when something is wrong.",
            { languages: listOf(account.locales.map(languageName)) },
          )}
        </p>
      )}
      <form className="columns" onSubmit={(e) => void submit(e)}>
        <div>
          <LanguageSelect />
          <KnownLanguages value={known} onChange={setKnown} />
        </div>
        <div>
          <label className="check">
            <input
              type="checkbox"
              checked={ipa}
              onChange={(e) => setIpa(e.target.checked)}
            />
            <span>
              {rich("I can read IPA, the phonetic alphabet, for example {x}", {
                x: <span className="ipa">/ˈwɔtɚ/</span>,
              })}
            </span>
          </label>
          <label>
            {t("Name for the credits (optional, public)")}
            <input
              type="text"
              maxLength={100}
              value={credit}
              onChange={(e) => setCredit(e.target.value)}
            />
          </label>
          {problem && <p role="alert">{problem}</p>}
          <ConfirmRights />
        </div>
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
      toastError(e);
    }
  };
  const signOut = async () => {
    await queue.flush();
    if (queue.state.get().waiting.length)
      return toast(t("Some changes are not sent yet. Connect first."));
    await post("/api/logout").catch(() => undefined);
    location.assign("/login");
  };
  const remove = async () => {
    const answer = await ask(
      t("Delete your account?"),
      [
        { value: "keep", label: t("Delete it, my name stays in the credits") },
        { value: "remove", label: t("Delete it, and remove my name") },
      ],
      <p>
        {t(
          "Your e-mail address and logins are deleted. Your corrections and recordings stay in AnkiLangs.",
        )}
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
      toastError(e);
    }
  };
  return (
    <Frame>
      <main className="page double">
        <h1>{account.name}</h1>
        {account.locales.length > 0 && (
          <p>
            {t("You check: {languages}.", {
              languages: listOf(account.locales.map(languageName)),
            })}{" "}
            {account.role !== "admin" &&
              t(
                "An admin selected this for you. You can correct and confirm the words and cards of these languages.",
              )}{" "}
            <a {...link("/help#languages")}>{t("More in the help")}</a>
          </p>
        )}
        <div className="columns">
          <div>
            <section className="panel">
              <LanguageSelect />
              <KnownLanguages
                value={account.known_locales}
                onChange={(known_locales) =>
                  void attempt(save({ known_locales }), t("Saved"))
                }
              />
              <label className="check">
                <input
                  type="checkbox"
                  checked={account.can_read_ipa}
                  onChange={(e) =>
                    void attempt(
                      save({ can_read_ipa: e.target.checked }),
                      t("Saved"),
                    )
                  }
                />
                {t("I can read IPA")}
              </label>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void attempt(save({ credit_name: credit }), t("Saved"));
                }}
              >
                <label>
                  {t("Name for the credits (public)")}
                  <span className="row nowrap">
                    <input
                      type="text"
                      maxLength={100}
                      value={credit}
                      onChange={(e) => setCredit(e.target.value)}
                    />
                    <button className="btn">{t("Save")}</button>
                  </span>
                </label>
              </form>
            </section>
          </div>
          <div>
            <section className="panel onlykeyboard">
              <h2>{t("Keyboard shortcuts")}</h2>
              <p className="muted">
                {rich(
                  "One key instead of a click: a lot faster if you check many words. <a>Which keys?</a>",
                  { a: (x) => <a {...link("/help#shortcuts")}>{x}</a> },
                )}
              </p>
              <ShortcutSwitch />
            </section>
            {logins?.email && account.role !== "admin" && (
              <section className="panel">
                <h2>{t("Come back later or on another device")}</h2>
                <p className="muted">
                  {account.email
                    ? t("Your address: {email}", { email: account.email })
                    : t(
                        "Optional. With an e-mail address, you can always get a new login link.",
                      )}
                </p>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void attempt(
                      save({ email }),
                      t("Open the link in the e-mail that we sent you"),
                    );
                  }}
                >
                  <label>
                    {account.email
                      ? t("New e-mail address")
                      : t("E-mail address")}
                    <span className="row nowrap">
                      <input
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                      />
                      <button className="btn">{t("Save")}</button>
                    </span>
                  </label>
                </form>
                {account.email && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      void attempt(
                        save({ password }),
                        t("Password saved. All other devices are signed out."),
                      ).then(() => setPassword(""));
                    }}
                  >
                    <label>
                      {account.has_password
                        ? t("New password (at least 10 characters)")
                        : t("Password (at least 10 characters)")}
                      <span className="row nowrap">
                        <input
                          type="password"
                          autoComplete="new-password"
                          minLength={10}
                          required
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                        />
                        <button className="btn">{t("Save")}</button>
                      </span>
                    </label>
                  </form>
                )}
              </section>
            )}
          </div>
        </div>
        {account.role === "admin" && (
          <Suspense fallback={null}>
            <ApiKeys />
          </Suspense>
        )}
        <div className="row">
          <a className="btn" {...link("/changes")}>
            {t("Your changes")}
          </a>
          <button type="button" className="btn" onClick={() => void signOut()}>
            {t("Sign out")}
          </button>
          {account.role !== "admin" && (
            <button
              type="button"
              className="btn quiet"
              onClick={() => void remove()}
            >
              {t("Delete account")}
            </button>
          )}
        </div>
        <p className="muted">
          <a {...link("/help")}>{t("Help")}</a> ·{" "}
          <a {...link("/about")}>{t("About")}</a> ·{" "}
          <a {...link("/privacy")}>{t("Privacy")}</a>
        </p>
      </main>
    </Frame>
  );
}
