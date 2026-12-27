import { t } from "../lib/i18n";
import { useEffect, useState } from "react";
import { get } from "../lib/api";
import { PublicFrame } from "../public/PublicFrame";

export function Privacy() {
  const [who, setWho] = useState({ operator: "", contact: "" });
  useEffect(() => {
    get<typeof who>("/api/privacy")
      .then(setWho)
      .catch(() => undefined);
  }, []);
  return (
    <PublicFrame>
      <main className="page">
        <h1>{t("Privacy")}</h1>
        <p>
          <b>{t("Who is responsible:")}</b>{" "}
          {who.operator || t("the person who runs this server")}
          {who.contact && `, ${who.contact}`}
        </p>
        <h2>{t("If you have no account")}</h2>
        <p>
          {t(
            "You can read everything here without cookies and without tracking. Your browser sends its IP address, because the server needs it for the answer. The app does not save it.",
          )}
        </p>
        <p>
          {t(
            "If you change a setting, for example the language or the shortcuts, only your browser saves it. It is not sent to us.",
          )}
        </p>
        <p>
          {t(
            "If you send feedback, we save your text, the time, the card that it is about, and your contact if you write one. We use the contact only to answer you. Your IP address stays only in memory, for a short time, to limit the number of messages. Only the admins read your message, also as an e-mail. They delete it when they are done, at the latest after 12 months. Backups keep it for up to 14 more days.",
          )}
        </p>
        <p>
          {t(
            "The reason is our interest to correct mistakes (GDPR, article 6.1.f). You can object to this.",
          )}
        </p>
        <h2>{t("What we save if you have an account")}</h2>
        <ul>
          <li>
            {t(
              "The name that the admin or you entered, your languages, your settings, and the day of your last visit.",
            )}
          </li>
          <li>
            {t("Your e-mail address and password, only if you enter them.")}
          </li>
          <li>
            {t(
              "Your corrections, recordings, comments, and which words you checked, with your name and the time. Admins and other reviewers can see them.",
            )}
          </li>
          <li>
            {t(
              "One cookie that keeps you signed in. Your browser also saves changes that are not sent yet.",
            )}
          </li>
        </ul>
        <h2>{t("What is public")}</h2>
        <p>
          {t(
            "Corrections and recordings become a part of AnkiLangs, with the license CC BY-SA 4.0. If you enter a name for the credits, it is public too: with your recordings and in the list of people who helped. Nothing else about you is public.",
          )}
        </p>
        <h2>{t("For how long")}</h2>
        <p>
          {t(
            "Until you delete your account in your profile. Then your e-mail address and logins go at once, and your name too if you want. Backups keep them for up to 14 more days. Copies of AnkiLangs that other people downloaded before do not change.",
          )}
        </p>
        <h2>{t("Why, and your rights")}</h2>
        <p>
          {t(
            "We need the data to work with you on the language decks, because you asked for that (GDPR, article 6.1.b), and to undo abuse (article 6.1.f). We give it to nobody, and there is no tracking. You can ask what we know about you, and have it corrected, deleted or exported. You can also complain to a data protection authority.",
          )}
        </p>
      </main>
    </PublicFrame>
  );
}
