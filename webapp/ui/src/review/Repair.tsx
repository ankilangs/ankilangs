import { plural, rich, t } from "../lib/i18n";
import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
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
import type { Op, Review, ReviewWord } from "../lib/types";
import { Icon, IconButton, type IconName } from "../ui/Icon";
import { IpaKeys } from "../ui/IpaKeys";
import { HelpTip } from "../ui/HelpTip";
import { Key } from "../ui/Shortcuts";
import { useKeys, type Action } from "../ui/keys";
import {
  clearMessages,
  MessageLine,
  toastError,
  redoLast,
  undoLast,
} from "../ui/toast";
import { offerUndo, sayMarks } from "./handled";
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
  useKeys({ undo: undoLast, redo: redoLast });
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

type Panel = "choices" | "text" | "ipa" | "sound" | "new sound" | IssueNote;
/** What goes to the admin, with or without a comment. The names are kinds of issues. */
type IssueNote = "unclear" | "audio" | "concept";
type Target = IssueNote | "text" | "ipa" | "sound" | "right";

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
  const [audioFits, setAudioFits] = useState(false);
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
    offerUndo(session, `${original.text}: ${text}`, ids);
  };
  /** One tap is enough: the text is optional. */
  const report = (kind: IssueNote, text = "") => {
    const concept = word.concepts.length === 1 ? word.concepts[0] : "";
    const title =
      kind === "audio"
        ? `Audio is wrong: ${word.text}`
        : kind === "concept" && text
          ? `Comment on ${word.text}`
          : `Something is wrong: ${word.text}`;
    send(title, [{ op: "open_issue", kind, word: word.id, concept, text }]);
    finish(
      kind === "audio"
        ? t("The admin will make new audio")
        : t("Left to the admin"),
      "sent",
    );
  };

  const saveText = async (text: string, record = false) => {
    const concepts = word.concepts.map((id) => ({
      id,
      label: review.concepts[id]?.text ?? id,
    }));
    const edit = await editText(
      { ...word, locale, concepts },
      word.concepts[0] ?? "",
      text,
    );
    if (!edit) return; // the form still has the text
    send(`${word.text} → ${String(edit.op.text)}`, [edit.op]);
    const next = { ...word, text: String(edit.op.text), audio_old: true };
    if (edit.inPlace) session.update(word.id, next);
    if (edit.existing?.audio) {
      playSound(audioPath(edit.existing.audio)).catch(() => undefined);
      return finish(
        t("Corrected. “{text}” has audio already.", { text: next.text }),
      );
    }
    if (record) {
      setInPlace(edit.inPlace);
      setWord(next);
      return setPanel("new sound");
    }
    // Another word for one meaning does not have this audio.
    if (audioFits && edit.inPlace && word.audio) {
      send(`Audio of ${next.text} is right`, [
        {
          op: "confirm",
          aspect: "audio",
          word: word.id,
          value: pair(next.text, word.audio),
          still_right: true,
        },
      ]);
      return finish(t("Text corrected."));
    }
    finish(t("Text corrected. The admin will make new audio."));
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

  const choose = (target: Target) => {
    if (target === "right") {
      const none: string[] = [];
      session.right(original, none);
      offerUndo(
        session,
        t("Not marked any more: {text}", { text: original.text }),
        none,
        sayMarks([{ word: original, marked: true }]),
      );
    } else if (target === "text" || target === "ipa" || target === "sound")
      setPanel(target);
    else report(target);
  };
  const count = decks.filter(
    (d) => d.source === locale || d.target === locale,
  ).length;

  useKeys({
    play: say,
    ...(panel === "choices"
      ? {
          audio: () => word.audio && choose("audio"),
          meaning: () => choose("concept"),
          text: () => choose("text"),
          record: () => choose("sound"),
          ipa: () => account.can_read_ipa && choose("ipa"),
          right: () => choose("right"),
        }
      : { close: () => setPanel("choices") }),
  });

  return (
    <main className="page double">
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
                  "<b>The sound:</b> the voice says the word wrong, or it sounds bad.",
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
          <div className="columns">
            <div className="choices">
              <h3>{t("Tell the admin")}</h3>
              <p className="muted">
                {t("One tap sends it. A comment is optional.")}
              </p>
              {word.audio && (
                <Choice
                  icon="sound"
                  label={t("The sound")}
                  shortcut="audio"
                  onChoose={() => choose("audio")}
                  onNote={() => setPanel("audio")}
                />
              )}
              <Choice
                icon="notEqual"
                label={t("It does not fit the meaning")}
                shortcut="meaning"
                onChoose={() => choose("concept")}
                onNote={() => setPanel("concept")}
              />
              <Choice
                icon="question"
                label={t("I do not know")}
                onChoose={() => choose("unclear")}
                onNote={() => setPanel("unclear")}
              />
            </div>
            <div className="choices">
              <h3>{t("Correct it yourself")}</h3>
              <p className="muted">{t("Nothing changes before you save.")}</p>
              <Choice
                icon="text"
                label={t("The text")}
                shortcut="text"
                onChoose={() => choose("text")}
              />
              <Choice
                icon="mic"
                label={t("Record the word")}
                shortcut="record"
                onChoose={() => choose("sound")}
              />
              {account.can_read_ipa && (
                <Choice
                  icon="text"
                  label={t("The IPA")}
                  shortcut="ipa"
                  onChoose={() => choose("ipa")}
                />
              )}
            </div>
          </div>
          <div className="nothing">
            <Choice
              icon="check"
              label={t("Nothing, it is right")}
              shortcut="right"
              onChoose={() => choose("right")}
            />
          </div>
        </div>
      )}
      {panel === "text" && (
        <TextForm
          label={t("Correct text")}
          value={word.text}
          attributes={textIn(locale)}
          onSave={(text) => void saveText(text)}
          second={{
            label: t("Save and record"),
            onSave: (text) => void saveText(text, true),
          }}
          onCancel={() => setPanel("choices")}
        >
          {word.audio && (
            <div className="withtip">
              <label className="check">
                <input
                  type="checkbox"
                  checked={audioFits}
                  onChange={(e) => setAudioFits(e.target.checked)}
                />
                {t("The audio is right for the new text")}
              </label>
              <HelpTip about={t("the audio after a correction")}>
                {t(
                  "Select this if the voice already says the new text, for example after you corrected only a typing error. If not, the admin makes new audio.",
                )}
              </HelpTip>
            </div>
          )}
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
      {(panel === "unclear" || panel === "audio" || panel === "concept") && (
        <TextForm
          label={
            panel === "concept"
              ? t("Why does it not fit “{known}”?", { known })
              : t("What should the admin know?")
          }
          value=""
          long
          optional
          placeholder={
            panel === "concept"
              ? t("For example: this word is only for animals.")
              : panel === "audio"
                ? t("For example: the stress is on the wrong syllable.")
                : t("For example: nobody says this in my region.")
          }
          onSave={(text) => report(panel, text)}
          onCancel={() => setPanel("choices")}
        />
      )}
      {(panel === "sound" || panel === "new sound") && (
        <SoundPanel
          onUse={saveSound}
          onCancel={() =>
            panel === "sound"
              ? setPanel("choices")
              : finish(t("Text corrected. The admin will make new audio."))
          }
          note={
            panel === "new sound" &&
            (inPlace && word.audio
              ? t("Saved: {text}. The audio belongs to the old text.", {
                  text: word.text,
                })
              : t("Saved: {text}. It has no audio yet.", { text: word.text }))
          }
        />
      )}
    </main>
  );
}

function Choice({
  icon,
  label,
  shortcut,
  onChoose,
  onNote,
}: {
  icon: IconName;
  label: string;
  shortcut?: Action;
  onChoose: () => void;
  /** The same, but with a comment */
  onNote?: () => void;
}) {
  return (
    <div className="choiceline">
      <button
        type="button"
        className="choice"
        onClick={(e) => {
          // The next word is in the same place, so a double tap would answer for it too.
          if (e.detail < 2) onChoose();
        }}
      >
        <Icon name={icon} />
        <b>{label}</b>
        {shortcut && <Key action={shortcut} />}
      </button>
      {onNote && (
        <button
          type="button"
          className="btn"
          aria-label={`${t("With a comment")}: ${label}`}
          onClick={onNote}
        >
          {t("With a comment")}
        </button>
      )}
    </div>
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
  second,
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
  /** A comment: it can be sent without a text, and Enter sends it */
  optional?: boolean;
  /** Another way to save */
  second?: { label: string; onSave: (value: string) => void };
  ipa?: boolean;
  placeholder?: string;
  children?: ReactNode;
}) {
  const [text, setText] = useState(value);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => input.current?.select(), []);
  const save = (how: (value: string) => void) => {
    const next = text.trim();
    if (!optional && (!next || next === value)) return onCancel();
    how(next);
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    save(onSave);
  };
  const shared = {
    placeholder,
    onKeyDown: (e: KeyboardEvent) => {
      if (e.key === "Escape") onCancel();
      // Not the Enter that ends a word in an input method, as for Hindi or Japanese
      if (
        optional &&
        e.key === "Enter" &&
        !e.shiftKey &&
        !e.nativeEvent.isComposing
      ) {
        e.preventDefault();
        save(onSave);
      }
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
            enterKeyHint={optional ? "send" : undefined}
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
        {second && (
          <button
            type="button"
            className="btn"
            onClick={() => save(second.onSave)}
          >
            {second.label}
          </button>
        )}
        <button type="button" className="btn quiet" onClick={onCancel}>
          {optional ? t("Back") : t("Cancel")}
        </button>
      </div>
    </form>
  );
}
