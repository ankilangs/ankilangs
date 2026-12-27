import { t } from "../lib/i18n";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Store, useStore } from "../lib/store";

/** Opens at once. Esc and a click outside close it. */
export function Dialog({
  title,
  onClose,
  wide,
  children,
}: {
  title: string;
  onClose: () => void;
  wide?: boolean;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const before = document.activeElement;
    // After a click, a button with the focus would take the space key.
    const goBack = before?.matches(":focus-visible, :not(button)");
    ref.current?.showModal();
    // The browser selects the first field, and React does not write `autofocus` into the page.
    ref.current?.querySelector<HTMLElement>("[data-focus]")?.focus();
    return () => {
      if (goBack && before instanceof HTMLElement) before.focus();
    };
  }, []);
  return (
    <dialog
      ref={ref}
      className={wide ? "wide" : ""}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onMouseDown={(e) => {
        if (e.target === ref.current) onClose();
      }}
    >
      <div className="dialog">
        <h2>{title}</h2>
        {children}
      </div>
    </dialog>
  );
}

// ---------------------------------------------------------------- Questions

interface Question {
  title: string;
  text?: ReactNode;
  choices: { value: string; label: ReactNode; bad?: boolean }[];
  input?: { label: string; value: string };
  answer: (value: string | null, text: string) => void;
}
const question = new Store<Question | null>(null);

/** Asks with buttons. The answer is null if the person closes the question. */
export const ask = (
  title: string,
  choices: Question["choices"],
  text?: ReactNode,
): Promise<string | null> =>
  new Promise((resolve) =>
    question.set({ title, text, choices, answer: (value) => resolve(value) }),
  );

/** Asks for a text. */
export const askText = (
  title: string,
  label: string,
  button: string,
  value = "",
): Promise<string | null> =>
  new Promise((resolve) =>
    question.set({
      title,
      choices: [{ value: "ok", label: button }],
      input: { label, value },
      answer: (choice, text) => resolve(choice ? text : null),
    }),
  );

/** One place in the app shows the questions. */
export function Questions() {
  const current = useStore(question);
  if (!current) return null;
  return <QuestionDialog key={current.title} question={current} />;
}

function QuestionDialog({ question: q }: { question: Question }) {
  const [text, setText] = useState(q.input?.value ?? "");
  const answer = (value: string | null) => {
    question.set(null);
    q.answer(value, text);
  };
  return (
    <Dialog title={q.title} onClose={() => answer(null)}>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault();
          answer(q.choices[0]?.value ?? null);
        }}
      >
        {q.text}
        {q.input && (
          <label>
            {q.input.label}
            <input
              type="text"
              value={text}
              data-focus
              onChange={(e) => setText(e.target.value)}
            />
          </label>
        )}
        {q.choices.map((c, i) => (
          <button
            key={c.value}
            type={i ? "button" : "submit"}
            className={`btn ${c.bad ? "bad" : i ? "" : "primary"}`}
            onClick={i ? () => answer(c.value) : undefined}
          >
            {c.label}
          </button>
        ))}
        <button
          type="button"
          className="btn quiet"
          onClick={() => answer(null)}
        >
          {t("Cancel")}
        </button>
      </form>
    </Dialog>
  );
}
