import { useEffect, useState } from "react";
import { get } from "../lib/api";
import { link } from "../lib/router";

export function Privacy() {
  const [who, setWho] = useState({ operator: "", contact: "" });
  useEffect(() => {
    get<typeof who>("/api/privacy")
      .then(setWho)
      .catch(() => undefined);
  }, []);
  return (
    <main className="page">
      <h1>Privacy</h1>
      <p>
        <b>Who is responsible:</b>{" "}
        {who.operator || "the person who runs this server"}
        {who.contact && `, ${who.contact}`}
      </p>
      <h2>What we save</h2>
      <ul>
        <li>
          The name that the admin or you entered, your languages, your settings,
          and the day of your last visit.
        </li>
        <li>Your e-mail address and password, only if you enter them.</li>
        <li>
          Your corrections, recordings, comments, and which words you checked,
          with your name and the time. Admins and other reviewers can see them.
        </li>
        <li>
          One cookie that keeps you signed in. Your browser also saves changes
          that are not sent yet.
        </li>
      </ul>
      <h2>What is public</h2>
      <p>
        Corrections and recordings become a part of AnkiLangs, with the license
        CC BY-SA 4.0. If you enter a name for the credits, it is public too:
        with your recordings and in the list of people who helped. Nothing else
        about you is public.
      </p>
      <h2>For how long</h2>
      <p>
        Until you delete your account in your profile. Then your e-mail address
        and logins go at once, and your name too if you want. Backups keep them
        for up to 14 more days. Copies of AnkiLangs that other people downloaded
        before do not change.
      </p>
      <h2>Why, and your rights</h2>
      <p>
        We need the data to work with you on the language decks, because you
        asked for that (GDPR, article 6.1.b), and to undo abuse (article 6.1.f).
        We give it to nobody, and there is no tracking. You can ask what we know
        about you, and have it corrected, deleted or exported. You can also
        complain to a data protection authority.
      </p>
      <p>
        <a {...link("/")}>Back</a>
      </p>
    </main>
  );
}
