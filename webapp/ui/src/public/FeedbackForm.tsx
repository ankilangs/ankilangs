import { useState, type FormEvent } from "react";
import { messageOf, post } from "../lib/api";
import { t } from "../lib/i18n";
import { Dialog } from "../ui/Dialog";

export interface About {
  deck: string;
  note: string;
  title: string;
}

/** For people who send many messages. Only until they close the page. */
const last = { contact: "" };

/** A message that only the admins read. It changes nothing. */
export function FeedbackForm({
  about,
  prefix = "",
  onClose,
}: {
  about?: About;
  /** Comes before the text, for example the language */
  prefix?: string;
  onClose: () => void;
}) {
  const [text, setText] = useState("");
  const [contact, setContact] = useState(last.contact);
  const [state, setState] = useState<"open" | "sending" | "sent">("open");
  const [problem, setProblem] = useState("");
  const send = async (e: FormEvent) => {
    e.preventDefault();
    if (state !== "open" || !text.trim()) return;
    setState("sending");
    setProblem("");
    try {
      const { deck = "", note = "" } = about ?? {};
      await post("/api/feedback", {
        deck,
        note,
        text: prefix + text,
        contact,
      });
      last.contact = contact;
      setState("sent");
    } catch (error) {
      setProblem(messageOf(error));
      setState("open");
    }
  };
  const title = about ? t("Report a mistake") : t("Send feedback");
  if (state === "sent")
    return (
      <Dialog title={title} onClose={onClose}>
        <p role="status">{t("Thank you! An admin will read your message.")}</p>
        <button type="button" className="btn primary" onClick={onClose}>
          {t("Close")}
        </button>
      </Dialog>
    );
  return (
    <Dialog title={title} onClose={onClose}>
      <form className="stack" onSubmit={(e) => void send(e)}>
        {about?.title && <p className="muted">{about.title}</p>}
        <label>
          {about ? t("What is wrong or missing?") : t("Your message")}
          <textarea
            data-focus
            required
            rows={5}
            maxLength={2000 - prefix.length}
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
        </label>
        <label>
          {t("How can we reach you, if we have a question? (optional)")}
          <input
            type="text"
            autoComplete="email"
            maxLength={200}
            value={contact}
            onChange={(e) => setContact(e.target.value)}
          />
        </label>
        <p className="muted">
          {t("Only the admins read this.")}{" "}
          <a href="/privacy" target="_blank">
            {t("Privacy")}
          </a>
        </p>
        {problem && <p role="alert">{problem}</p>}
        <button className="btn primary" aria-disabled={state === "sending"}>
          {t("Send")}
        </button>
        <button type="button" className="btn quiet" onClick={onClose}>
          {t("Cancel")}
        </button>
      </form>
    </Dialog>
  );
}
