import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { messageOf, post } from "../lib/api";
import { loadSession, session } from "../lib/app";
import { go, link } from "../lib/router";
import { useStore } from "../lib/store";
import { unlockSound } from "../review/player";

const ERRORS: Record<string, string> = {
  browser: "The login did not start in this browser. Try again.",
  github: "GitHub did not answer. Try again.",
  not_admin: "This GitHub account is not an admin here.",
};

export const LoginPage = ({ error }: { error: string }) => {
  const [token] = useState(() => location.hash.slice(1));
  return token ? <LinkLogin token={token} /> : <OtherLogin error={error} />;
};

const Page = ({ children }: { children: ReactNode }) => (
  <main className="page setup">
    <h1>AnkiLangs</h1>
    {children}
    <p className="muted">
      <a {...link("/privacy")}>Privacy</a>
    </p>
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
    <Page>
      {problem && <p role="alert">{problem}</p>}
      {found && !problem && (
        <>
          <p className="huge">Hello {found.name}!</p>
          <p>
            {found.confirms_email
              ? `Use ${found.confirms_email} for your account?`
              : "You help to check the words, the sound and the cards of AnkiLangs. Thank you!"}
          </p>
          <button
            type="button"
            className="btn primary large"
            onClick={() => void start()}
          >
            {found.confirms_email ? "Yes, go on" : "Start"}
          </button>
        </>
      )}
    </Page>
  );
}

function OtherLogin({ error }: { error: string }) {
  const logins = useStore(session)?.logins;
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState(ERRORS[error] ?? "");
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    try {
      if (password) {
        await post("/api/login/password", { email, password });
        await loadSession();
        go("/", true);
      } else {
        await post("/api/login/email", { email });
        setMessage("If we know this address, you get an e-mail with a link.");
      }
    } catch (e) {
      setMessage(messageOf(e));
    }
  };
  return (
    <Page>
      <p>
        Do you have a login link? Open it again. If it is too old, ask the
        person who sent it for a new one.
      </p>
      {message && <p role="alert">{message}</p>}
      {logins?.email && (
        <form className="panel" onSubmit={(e) => void submit(e)}>
          <label>
            E-mail address
            <input
              type="email"
              autoComplete="username"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </label>
          <label>
            Password (without one, you get a link by e-mail)
            <input
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </label>
          <button className="btn primary">
            {password ? "Sign in" : "Send me a link"}
          </button>
        </form>
      )}
      {logins?.github && (
        <a className="btn" href="/auth/github">
          Admins: sign in with GitHub
        </a>
      )}
    </Page>
  );
}
