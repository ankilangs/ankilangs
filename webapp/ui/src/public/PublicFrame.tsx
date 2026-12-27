import { useState, type ReactNode } from "react";
import { session } from "../lib/app";
import { t } from "../lib/i18n";
import { link, usePath } from "../lib/router";
import { useStore } from "../lib/store";
import { Icon } from "../ui/Icon";
import { LanguageSelect } from "../ui/LanguageSelect";
import { FeedbackForm } from "./FeedbackForm";

/** The pages that need no account. */
export function PublicFrame({
  children,
  full,
}: {
  children: ReactNode;
  /** The page scrolls inside, not as a whole */
  full?: boolean;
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
        </nav>
        <button
          type="button"
          className="btn small quiet"
          onClick={() => setWriting(true)}
        >
          <Icon name="comment" /> {t("Feedback")}
        </button>
        {!account && (
          <a {...link("/login")} className="btn small">
            {t("Sign in")}
          </a>
        )}
      </header>
      {children}
      {!full && (
        <footer className="publicfooter">
          <LanguageSelect />
          <a {...link("/privacy")}>{t("Privacy")}</a>
          <a href="https://ankilangs.org">ankilangs.org</a>
        </footer>
      )}
      {writing && <FeedbackForm onClose={() => setWriting(false)} />}
    </div>
  );
}
