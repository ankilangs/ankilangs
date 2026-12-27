import { t } from "../lib/i18n";
import { languageName, useAccount, useLanguages } from "../lib/app";
import { link } from "../lib/router";
import { ReviewPage } from "../review/ReviewPage";
import { Frame } from "./Frame";

/** One language: its review. Several: a list. */
export function Home() {
  const account = useAccount();
  const all = useLanguages().map((l) => l.locale);
  const locales = account.locales.length ? account.locales : all;
  const [only] = locales;
  if (locales.length === 1 && only)
    return <ReviewPage locale={only} selection="open" startNow={false} />;
  return (
    <Frame>
      <main className="page wide">
        <h1>{t("Which language do you want to check?")}</h1>
        <div className="choices many">
          {locales.map((locale) => (
            <a key={locale} className="choice" {...link(`/review/${locale}`)}>
              <b>{languageName(locale)}</b>
            </a>
          ))}
        </div>
      </main>
    </Frame>
  );
}
