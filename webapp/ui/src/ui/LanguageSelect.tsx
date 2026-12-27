import { saveSettings } from "../lib/app";
import {
  setLanguage,
  t,
  UI_LANGUAGES,
  uiLanguage,
  type UiLanguage,
} from "../lib/i18n";
import { messageOf } from "../lib/api";
import { toast } from "./toast";

/** The languages have their own names, so that everybody finds theirs. */
export const LanguageSelect = () => (
  <label className="language">
    {t("Language of the app")}
    {uiLanguage() === "en" ? "" : " · Language"}
    <select
      value={uiLanguage()}
      onChange={(e) => {
        const language = e.target.value as UiLanguage;
        setLanguage(language, true)
          .then(() => saveSettings({ language }))
          .catch((error) => toast(messageOf(error)));
      }}
    >
      {Object.entries(UI_LANGUAGES).map(([code, name]) => (
        <option key={code} value={code} lang={code}>
          {name}
        </option>
      ))}
    </select>
  </label>
);
