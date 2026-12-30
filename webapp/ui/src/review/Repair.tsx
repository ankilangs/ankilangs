import { tx } from "../i18n/known";
import { plural, rich, t } from "../lib/i18n";
import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import {
  change,
  languageName,
  textIn,
  useAccount,
  useConceptDecks,
} from "../lib/app";
import { editText } from "../lib/edit";
import { useStore } from "../lib/store";
import { pair } from "../lib/text";
import type { IssueKind, Op, Review, ReviewWord } from "../lib/types";
import { Icon, IconButton, type IconName } from "../ui/Icon";
import { IpaKeys } from "../ui/IpaKeys";
import { HelpTip } from "../ui/HelpTip";
import { Key } from "../ui/Shortcuts";
import { useKeys, type Action } from "../ui/keys";
import {
  clearMessages,
  MessageLine,
  toastError,
  toastUndo,
  undoLast,
} from "../ui/toast";
import { undoHandled } from "./handled";
import { knownText } from "./Listen";
import { audioPath, playSound } from "./player";
import type { Handled, ReviewSession } from "./session";
import { Steps } from "./Steps";
import { SoundPanel, type Sound } from "./SoundPanel";

/** The marked words, one after the other. */
export function Repair({
  session,
  review,
  onFinish,
  onBack,
}: {
  session: ReviewSession;
  review: Review;
  onFinish: () => void;
  onBack: () => void;
}) {
  const { words, marks } = useStore(session.state);
  const [total] = useState(marks.size);
  const word = words.find((w) => marks.has(w.id));
  const nothingLeft = !word;
  useEffect(() => {
    if (nothingLeft) onFinish();
  }, [nothingLeft, onFinish]);
  // The next page has its own list to undo this.
  useEffect(() => clearMessages, []);
  useKeys({ undo: undoLast });
  if (!word) return null;
  const done = total - marks.size;
  return (
    <div className="full">
      <Steps now={2} />
      <header className="top">
        <button type="button" className="btn small" onClick={onBack}>
          {t("Listen")}
        </button>
        <div className="info">
          {t("Marked word {n} of {all}", {
            n: Math.min(done + 1, total),
            all: total,
          })}
          <progress max={total} value={done} aria-label={t("Progress")} />
        </div>
        <button type="button" className="btn small" onClick={onFinish}>
          {t("Later")}
        </button>
      </header>
      <RepairWord key={word.id} word={word} review={review} session={session} />
      <footer className="messages">
        <MessageLine />
      </footer>
    </div>
  );
}

type Panel =
  "choices" | "text" | "ipa" | "meaning" | "sound" | "new sound" | IssueNote;
/** Leave it to the admin, and say why. The names are kinds of issues. */
type IssueNote = "unclear" | "audio";

function RepairWord({
  word: original,
  review,
  session,
}: {
  word: ReviewWord;
  review: Review;
  session: ReviewSession;
}) {
  const account = useAccount();
  const decks = useConceptDecks();
  const { locale } = review;
  const [word, setWord] = useState(original);
  const [panel, setPanel] = useState<Panel>("choices");
  const [inPlace, setInPlace] = useState(true);
  // All changes of this repair, so that one undo takes back everything.
  const changes = useRef<string[]>([]);
  const known = knownText(review, word);

  const say = () => {
    if (word.audio) playSound(audioPath(word.audio)).catch(toastError);
  };
  const played = useRef(false);
  useEffect(() => {
    if (played.current) return;
    played.current = true;
    if (original.audio)
      playSound(audioPath(original.audio)).catch(() => undefined);
  }, [original.audio]);

  const send = (title: string, ops: Op[], files?: Record<number, Blob>) => {
    const after = changes.current[0];
    changes.current.push(change(title, ops, { after, files }));
  };
  const finish = (text: string, result: Handled["result"] = "corrected") => {
    const ids = [...changes.current];
    session.handle([original], result, ids);
    toastUndo(`${original.text}: ${text}`, () => undoHandled(session, ids));
  };
  /** `title` is for the history, `answer` is for the person now. */
  const report = (
    kind: IssueKind,
    title: string,
    text = "",
    answer = title,
  ) => {
    const concept = word.concepts.length === 1 ? word.concepts[0] : "";
    send(title, [{ op: "open_issue", kind, word: word.id, concept, text }]);
    finish(tx(answer), "sent");
  };

  const saveText = async (text: string) => {
    const concepts = word.concepts.map((id) => ({
      id,
      label: review.concepts[id]?.text ?? id,
    }));
    const edit = await editText(
      { ...word, locale, concepts },
      word.concepts[0] ?? "",
      text,
    );
    if (!edit) return setPanel("choices");
    send(`${word.text} → ${String(edit.op.text)}`, [edit.op]);
    const next = { ...word, text: String(edit.op.text), audio_old: true };
    if (edit.inPlace) session.update(word.id, next);
    if (edit.existing?.audio) {
      playSound(audioPath(edit.existing.audio)).catch(() => undefined);
      return finish(
        t("Corrected. “{text}” has audio already.", { text: next.text }),
      );
    }
    setInPlace(edit.inPlace);
    setWord(next);
    setPanel("new sound");
  };

  const saveSound = ({ blob, upload }: Sound) => {
    const op = {
      op: "set_audio",
      word: word.id,
      upload: upload ?? "",
      old: inPlace ? (word.audio ?? "") : "",
    };
    send(`New recording: ${word.text}`, [op], upload ? undefined : { 0: blob });
    finish(t("Recording saved. Thank you!"));
  };

  const choices: [Action, IconName, string, () => void][] = [
    ["audio", "sound", t("The sound"), () => setPanel("sound")],
    ["text", "text", t("The text"), () => setPanel("text")],
    [
      "meaning",
      "notEqual",
      t("It does not fit the meaning"),
      () => setPanel("meaning"),
    ],
  ];
  if (account.can_read_ipa)
    choices.push(["ipa", "text", t("The IPA"), () => setPanel("ipa")]);
  choices.push([
    "right",
    "check",
    t("Nothing, it is right"),
    () => session.unmark(word.id),
  ]);
  const count = decks.filter(
    (d) => d.source === locale || d.target === locale,
  ).length;

  useKeys({
    play: say,
    ...(panel === "choices"
      ? Object.fromEntries(choices.map(([key, , , action]) => [key, action]))
      : { close: () => setPanel("choices") }),
  });

  return (
    <main className="page">
      <div className="head">
        {word.audio && (
          <IconButton
            icon="play"
            label={t("Play")}
            shortcut="play"
            className="big"
            onClick={say}
          />
        )}
        <div>
          <div className="word" {...textIn(locale)}>
            {word.text}
          </div>
          {word.ipa && !word.ipa_old && !word.audio_old && (
            <div className="ipa">{word.ipa}</div>
          )}
          <div className="muted">{known}</div>
        </div>
      </div>
      {original.issues?.some((i) => i.text) && (
        <p className="muted">
          {t("Your comment: {text}", {
            text: original.issues.map((i) => i.text).join("; "),
          })}
        </p>
      )}

      {panel === "choices" && (
        <div className="choices">
          <h2 className="row">
            {t("What is wrong?")}
            <HelpTip about={t("what is wrong")}>
              <p>
                {rich(
                  "<b>The sound:</b> record the word, or leave it to the admin.",
                )}
              </p>
              <p>
                {rich(
                  "<b>The text:</b> a typing error, or another word is better.",
                )}
              </p>
              <p>
                {rich(
                  "<b>The meaning:</b> the word is right, but not for this translation.",
                )}
              </p>
            </HelpTip>
          </h2>
          {choices.map(([key, icon, label, action]) => (
            <button key={key} type="button" className="choice" onClick={action}>
              <Icon name={icon} />
              <b>{label}</b>
              <Key action={key} />
            </button>
          ))}
          <button
            type="button"
            className="btn quiet"
            onClick={() => setPanel("unclear")}
          >
            {t("I do not know, leave it to the admin")}
          </button>
        </div>
      )}
      {panel === "text" && (
        <TextForm
          label={t("Correct text")}
          value={word.text}
          attributes={textIn(locale)}
          onSave={(text) => void saveText(text)}
          onCancel={() => setPanel("choices")}
        >
          <p className="muted">
            {t(
              "{count} with this language: {language}. The correction is for all of them.",
              {
                language: languageName(locale),
                count: plural(count, "deck"),
              },
            )}
          </p>
        </TextForm>
      )}
      {panel === "ipa" && (
        <TextForm
          label={t("Correct IPA")}
          value={word.ipa ?? ""}
          ipa
          onSave={(value) => {
            const old = word.ipa ?? "";
            send(`IPA of ${word.text}`, [
              { op: "update_word", word: word.id, field: "ipa", value, old },
            ]);
            session.update(word.id, { ipa: value, ipa_old: false });
            finish(t("IPA saved. Thank you!"));
          }}
          onCancel={() => setPanel("choices")}
        />
      )}
      {panel === "meaning" && (
        <TextForm
          label={t("Why does it not fit “{known}”?", { known })}
          value=""
          long
          placeholder={t("For example: this word is only for animals.")}
          onSave={(text) =>
            report(
              "concept",
              `Comment on ${word.text}`,
              text,
              "Comment sent. Thank you!",
            )
          }
          onCancel={() => setPanel("choices")}
        />
      )}
      {(panel === "unclear" || panel === "audio") && (
        <TextForm
          label={t("What should the admin know? (optional)")}
          value=""
          long
          optional
          placeholder={
            panel === "audio"
              ? t("For example: the stress is on the wrong syllable.")
              : t("For example: nobody says this in my region.")
          }
          onSave={(text) =>
            panel === "audio"
              ? report(
                  "audio",
                  `Audio is wrong: ${word.text}`,
                  text,
                  "The admin will make new audio",
                )
              : report(
                  "unclear",
                  `Something is wrong: ${word.text}`,
                  text,
                  "Left to the admin",
                )
          }
          onCancel={() => setPanel("choices")}
        />
      )}
      {(panel === "sound" || panel === "new sound") && (
        <SoundPanel
          onUse={saveSound}
          onCancel={() =>
            panel === "sound"
              ? setPanel("choices")
              : finish(t("Text corrected."))
          }
          note={
            panel === "new sound" &&
            (inPlace && word.audio
              ? t("Saved: {text}. The audio belongs to the old text.", {
                  text: word.text,
                })
              : t("Saved: {text}. It has no audio yet.", { text: word.text }))
          }
        >
          {panel === "new sound" && inPlace && word.audio && (
            <button
              type="button"
              className="btn"
              onClick={() => {
                const value = pair(word.text, word.audio ?? "");
                send(`Audio of ${word.text} is right`, [
                  {
                    op: "confirm",
                    aspect: "audio",
                    word: word.id,
                    value,
                    still_right: true,
                  },
                ]);
                finish(t("Text corrected."));
              }}
            >
              {t("The audio is right for the new text")}
            </button>
          )}
          <button
            type="button"
            className="btn"
            onClick={() =>
              panel === "sound"
                ? setPanel("audio")
                : finish(t("Text corrected. The admin will make new audio."))
            }
          >
            {t("Leave it to the admin")}
          </button>
        </SoundPanel>
      )}
    </main>
  );
}

export function TextForm({
  label,
  value,
  onSave,
  onCancel,
  attributes,
  long,
  optional,
  ipa,
  placeholder,
  children,
}: {
  label: string;
  value: string;
  onSave: (value: string) => void;
  onCancel: () => void;
  attributes?: ReturnType<typeof textIn>;
  long?: boolean;
  /** It can be sent without a text */
  optional?: boolean;
  ipa?: boolean;
  placeholder?: string;
  children?: ReactNode;
}) {
  const [text, setText] = useState(value);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => input.current?.select(), []);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const next = text.trim();
    if (!optional && (!next || next === value)) return onCancel();
    onSave(next);
  };
  const shared = {
    placeholder,
    onKeyDown: (e: { key: string }) => {
      if (e.key === "Escape") onCancel();
    },
    ...attributes,
  };
  return (
    <form className="panel" onSubmit={submit}>
      <label>
        {label}
        {long ? (
          <textarea
            rows={3}
            autoFocus
            value={text}
            onChange={(e) => setText(e.target.value)}
            {...shared}
          />
        ) : (
          <input
            ref={input}
            type="text"
            className={ipa ? "ipa" : ""}
            value={text}
            onChange={(e) => setText(e.target.value)}
            autoFocus
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="done"
            {...shared}
          />
        )}
      </label>
      {ipa && <IpaKeys input={input} onChange={setText} />}
      {children}
      <div className="row">
        <button className="btn primary">{long ? t("Send") : t("Save")}</button>
        <button type="button" className="btn quiet" onClick={onCancel}>
          {t("Cancel")}
        </button>
      </div>
    </form>
  );
}
