import { LanguageSelect } from "./LanguageSelect";
import { guideUrl, msg, rich, t } from "../lib/i18n";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { messageOf, post } from "../lib/api";
import { loadSession, session } from "../lib/app";
import { go, link } from "../lib/router";
import { useStore } from "../lib/store";
import { FeedbackForm } from "../public/FeedbackForm";
import { unlockSound } from "../review/player";

const ERRORS: Record<string, string> = {
  browser: msg("The login did not start in this browser. Try again."),
  github: msg("GitHub did not answer. Try again."),
  not_admin: msg("This GitHub account is not an admin here."),
};

export const LoginPage = ({ error }: { error: string }) => {
  const [token, setToken] = useState(() => location.hash.slice(1));
  useEffect(() => {
    // A link that somebody opens on this page does not load the page again.
    const listener = () => setToken(location.hash.slice(1));
    window.addEventListener("hashchange", listener);
    return () => window.removeEventListener("hashchange", listener);
  }, []);
  return token ? (
    <LinkLogin key={token} token={token} />
  ) : (
    <OtherLogin error={error} />
  );
};

/** With enough room, the text is next to what the person does. */
const Page = ({
  intro,
  more,
  children,
}: {
  intro: ReactNode;
  more?: ReactNode;
  children?: ReactNode;
}) => (
  <main className="page setup double login">
    <div className="intro">
      <h1>AnkiLangs</h1>
      {intro}
    </div>
    <div className="do">{children}</div>
    {more && <div className="more">{more}</div>}
    <footer>
      <LanguageSelect />
      <p className="muted">
        <a {...link("/about")}>{t("About")}</a> ·{" "}
        <a {...link("/privacy")}>{t("Privacy")}</a>
      </p>
    </footer>
  </main>
);

/** A preview of a chat app opens this page too. Only the button uses the link. */
function LinkLogin({ token }: { token: string }) {
  const [found, setFound] = useState<{
    name: string;
    confirms_email: string;
  } | null>(null);
  const [problem, setProblem] = useState("");
  useEffect(() => {
    post<{ name: string; confirms_email: string }>("/api/login/look", { token })
      .then(setFound)
      .catch((e) => setProblem(messageOf(e)));
  }, [token]);
  const start = async () => {
    unlockSound();
    try {
      await post("/api/login/link", { token });
      await loadSession();
      go("/", true);
    } catch (e) {
      setProblem(messageOf(e));
    }
  };
  return (
    <Page
      intro={
        <>
          {problem && <p role="alert">{problem}</p>}
          {found && !problem && (
            <>
              <p className="huge">{t("Hello {name}!", { name: found.name })}</p>
              <p>
                {found.confirms_email
                  ? t("Use {email} for your account?", {
                      email: found.confirms_email,
                    })
                  : t(
                      "You help to check the words, the sound and the cards of AnkiLangs. Thank you!",
                    )}
              </p>
              {!found.confirms_email && (
                <p>
                  {rich(
                    "This is not a course: you check words that you know already. <a>What is this app for?</a>",
                    {
                      a: (x) => (
                        <a href={guideUrl()} target="_blank" rel="noreferrer">
                          {x}
                        </a>
                      ),
                    },
                  )}
                </p>
              )}
            </>
          )}
        </>
      }
    >
      {found && !problem && (
        <button
          type="button"
          className="btn primary large"
          onClick={() => void start()}
        >
          {found.confirms_email ? t("Yes, go on") : t("Start")}
        </button>
      )}
    </Page>
  );
}

function OtherLogin({ error }: { error: string }) {
  const logins = useStore(session)?.logins;
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [writing, setWriting] = useState(false);
  const [message, setMessage] = useState(t(ERRORS[error] ?? ""));
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    try {
      if (password) {
        await post("/api/login/password", { email, password });
        await loadSession();
        go("/", true);
      } else {
        await post("/api/login/email", { email });
        setMessage(
          t("If we know this address, you get an e-mail with a link."),
        );
      }
    } catch (e) {
      setMessage(messageOf(e));
    }
  };
  return (
    <Page
      intro={
        <p>
          {t(
            "Do you have a login link? Open it again. If it is too old, ask the person who sent it for a new one.",
          )}
        </p>
      }
      more={
        <>
          <p>
            {t(
              "No account yet? If you know a language well, you can help to check it. Write to us which languages you know, and how we can reach you.",
            )}
          </p>
          <div>
            <button
              type="button"
              className="btn"
              onClick={() => setWriting(true)}
            >
              {t("Write to us")}
            </button>
          </div>
        </>
      }
    >
      {message && <p role="alert">{message}</p>}
      {logins?.email && (
        <form className="panel" onSubmit={(e) => void submit(e)}>
          <label>
            {t("E-mail address")}
            <input
              type="email"
              autoComplete="username"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </label>
          <label>
            {t("Password (without one, you get a link by e-mail)")}
            <input
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </label>
          <button className="btn primary">
            {password ? t("Sign in") : t("Send me a link")}
          </button>
        </form>
      )}
      {logins?.github && (
        <a className="btn" href="/auth/github">
          {t("Admins: sign in with GitHub")}
        </a>
      )}
      {writing && <FeedbackForm onClose={() => setWriting(false)} />}
    </Page>
  );
}
