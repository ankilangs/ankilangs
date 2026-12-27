import { useState, type ReactNode } from "react";
import { session } from "../lib/app";
import { t } from "../lib/i18n";
import { link, usePath } from "../lib/router";
import { useStore } from "../lib/store";
import { Icon } from "../ui/Icon";
import { Footer } from "../ui/Footer";
import { ShortcutsButton, type KeyGroup } from "../ui/Shortcuts";
import { FeedbackForm } from "./FeedbackForm";

/** The pages that need no account. */
export function PublicFrame({
  children,
  full,
  keys = "cards",
}: {
  children: ReactNode;
  /** The page scrolls inside, not as a whole */
  full?: boolean;
  /** Which shortcuts the button shows first */
  keys?: KeyGroup;
}) {
  const account = useStore(session)?.account;
  const path = usePath();
  const [writing, setWriting] = useState(false);
  return (
    <div className={full ? "full" : ""}>
      <header className="nav">
        <nav aria-label={t("Pages")}>
          <a {...link("/")}>
            <b>AnkiLangs</b>
          </a>
          <a
            {...link("/decks")}
            aria-current={
              path === "/" || path.startsWith("/decks") ? "page" : undefined
            }
          >
            {t("Decks")}
          </a>
          <a
            {...link("/table")}
            aria-current={path.startsWith("/table") ? "page" : undefined}
          >
            {t("Table")}
          </a>
          <a
            {...link("/about")}
            className="notphone"
            aria-current={path.startsWith("/about") ? "page" : undefined}
          >
            {t("About")}
          </a>
        </nav>
        <ShortcutsButton group={keys} />
        <button
          type="button"
          className="btn small quiet"
          aria-label={t("Feedback")}
          onClick={() => setWriting(true)}
        >
          <Icon name="comment" />{" "}
          <span className="notphone">{t("Feedback")}</span>
        </button>
        {!account && (
          <a {...link("/login")} className="btn small">
            {t("Sign in")}
          </a>
        )}
      </header>
      {children}
      {!full && <Footer />}
      {writing && <FeedbackForm onClose={() => setWriting(false)} />}
    </div>
  );
}
