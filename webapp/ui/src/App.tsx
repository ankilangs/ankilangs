import { t, ui } from "./lib/i18n";
import { lazy, Suspense, useEffect, useState, type ReactNode } from "react";
import { messageOf } from "./lib/api";
import { loadSession, mustConfirm, queue, session, useDecks } from "./lib/app";
import { usePath } from "./lib/router";
import { useStore } from "./lib/store";
import { ReviewPage } from "./review/ReviewPage";
import { Questions } from "./ui/Dialog";
import { Loading } from "./ui/Frame";
import { Home } from "./ui/Home";
import { LoginPage } from "./ui/Login";
import { Privacy } from "./ui/Privacy";
import { ConfirmAgain, ProfilePage, Welcome } from "./ui/Profile";
import { useKeys } from "./ui/keys";
import { clearMessages, Toasts } from "./ui/toast";

// A reviewer on a phone does not load these.
const DeckList = lazy(() => import("./decks/DeckList"));
const DeckReview = lazy(() => import("./decks/DeckReview"));
const SentenceReview = lazy(() => import("./decks/SentenceReview"));
const ChangesPage = lazy(() => import("./admin/Changes"));
const AccountsPage = lazy(() => import("./admin/Accounts"));
const FeedbackPage = lazy(() => import("./admin/Feedback"));
const About = lazy(() => import("./public/About"));
const NotePage = lazy(() => import("./public/NotePage"));
const PublicDeck = lazy(() => import("./public/PublicDeck"));
const PublicDecks = lazy(() => import("./public/PublicDecks"));
const HelpPage = lazy(() => import("./ui/Help"));
const Palette = lazy(() => import("./admin/Palette"));
const TablePage = lazy(() => import("./admin/Table"));

export function App() {
  const current = useStore(session);
  // All texts are new after a change of the language.
  const { language } = useStore(ui);
  const [problem, setProblem] = useState("");
  const { pathname } = new URL(usePath(), location.origin);
  useEffect(() => clearMessages, [pathname]);
  useEffect(() => {
    const load = () =>
      loadSession()
        .then(() => setProblem(""))
        .catch((e) => setProblem(messageOf(e)));
    void load();
    const online = () => {
      void queue.flush();
      if (!session.get()) void load();
    };
    window.addEventListener("online", online);
    return () => window.removeEventListener("online", online);
  }, []);
  // The browser asks before it closes a page with changes that are not sent.
  useEffect(() => {
    const listener = (event: BeforeUnloadEvent) => {
      if (queue.state.get().failed.length) event.preventDefault();
    };
    window.addEventListener("beforeunload", listener);
    return () => window.removeEventListener("beforeunload", listener);
  }, []);
  return (
    <>
      {current ? (
        <Suspense fallback={<Loading />}>
          <Page key={language} />
        </Suspense>
      ) : problem ? (
        <main className="page">
          <p role="alert">{problem}</p>
          <button
            type="button"
            className="btn primary"
            onClick={() => location.reload()}
          >
            {t("Try again")}
          </button>
        </main>
      ) : (
        <Loading />
      )}
      <Questions />
      <Toasts />
    </>
  );
}

function Page(): ReactNode {
  const account = useStore(session)?.account;
  const url = new URL(usePath(), location.origin);
  const [, page = "", id = "", note = ""] = url.pathname.split("/");
  if (page === "privacy") return <Privacy />;
  if (page === "about") return <About />;
  if (page === "n") return <NotePage key={id + note} deck={id} note={note} />;
  if (!account && (page === "" || page === "decks"))
    return id ? <PublicDeck key={id} deckId={id} /> : <PublicDecks />;
  if (!account && page === "table") return <TablePage />;
  if (page === "login" || !account)
    return (
      <LoginPage
        key={location.hash}
        error={url.searchParams.get("error") ?? ""}
      />
    );
  if (mustConfirm(account))
    return account.license_accepted_at ? <ConfirmAgain /> : <Welcome />;
  return (
    <>
      {account.role === "admin" && <PaletteKey />}
      <CurrentPage url={url} isAdmin={account.role === "admin"} />
    </>
  );
}

function PaletteKey() {
  const [open, setOpen] = useState(false);
  useKeys({ palette: () => setOpen(true) });
  return open && <Palette onClose={() => setOpen(false)} />;
}

function CurrentPage({ url, isAdmin }: { url: URL; isAdmin: boolean }) {
  const [, page = "", id = ""] = url.pathname.split("/");
  switch (page) {
    case "":
      return <Home />;
    case "review":
      return (
        <ReviewPage
          key={id}
          locale={id}
          selection={url.searchParams.has("again") ? "again" : "open"}
        />
      );
    case "decks":
      return id ? <DeckPage key={id} id={id} /> : <DeckList />;
    case "help":
      return <HelpPage />;
    case "profile":
      return <ProfilePage />;
    case "changes":
      return <ChangesPage />;
    case "accounts":
      return isAdmin ? <AccountsPage /> : <NotFound />;
    case "feedback":
      return isAdmin ? <FeedbackPage /> : <NotFound />;
    case "table":
      return <TablePage />;
    default:
      return <NotFound />;
  }
}

function DeckPage({ id }: { id: string }) {
  const deck = useDecks().find((d) => d.id === id);
  return !deck || deck.kind === "concepts" ? (
    <DeckReview deckId={id} />
  ) : (
    <SentenceReview deckId={id} />
  );
}

const NotFound = () => (
  <main className="page">
    <h1>{t("Not found")}</h1>
    <a href="/">{t("To the start")}</a>
  </main>
);
