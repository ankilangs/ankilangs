import { t } from "../lib/i18n";
import { link } from "../lib/router";
import { LanguageSelect } from "./LanguageSelect";

export const Footer = () => (
  <footer className="publicfooter">
    <nav aria-label={t("More")}>
      <a {...link("/about")}>{t("About")}</a>
      <a {...link("/privacy")}>{t("Privacy")}</a>
      <a href="https://ankilangs.org">ankilangs.org</a>
    </nav>
    <LanguageSelect />
  </footer>
);
