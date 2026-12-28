/** Actions with a word, for the table and for the panel of a concept. */
import { useState, type ReactNode } from "react";
import { messageOf } from "../lib/api";
import { languageName, languageOf, textIn } from "../lib/app";
import { editText, findWord } from "../lib/edit";
import { t } from "../lib/i18n";
import { pair, parts } from "../lib/text";
import type { IssueKind, Op, TableWord } from "../lib/types";
import { TextForm } from "../review/Repair";
import { audioPath, playSound } from "../review/player";
import { SoundPanel } from "../review/SoundPanel";
import { Dialog } from "../ui/Dialog";
import { toast } from "../ui/toast";
import { edit } from "./store";

export interface Place {
  locale: string;
  concept: string;
  /** All concepts of the word */
  concepts: { id: string; label: string }[];
}

export function say(word?: TableWord): void {
  if (!word) return;
  if (!word.audio) return toast(t("No audio"));
  playSound(audioPath(word.audio)).catch((e) => toast(messageOf(e)));
}

export async function correctText(
  word: TableWord,
  place: Place,
  text: string,
): Promise<boolean> {
  const result = await editText({ ...word, ...place }, place.concept, text);
  if (!result) return false;
  const next = String(result.op.text);
  edit(
    result.existing
      ? `Connected to the existing word “${next}”`
      : `${word.text} → ${next}`,
    [result.op],
  );
  return true;
}

export async function addWord(
  concept: string,
  locale: string,
  value: string,
): Promise<boolean> {
  const text = value.normalize("NFC").trim();
  if (!text) return false;
  const found = await findWord(locale, text, "");
  if (!found) return false;
  edit(`New word: ${text}`, [
    { op: "add_word", concept, locale, text, existing: found.choice },
  ]);
  return true;
}

export const stillRight = (word: TableWord, aspect: "audio" | "ipa") =>
  edit(`${aspect === "ipa" ? "IPA" : "Audio"} of ${word.text} is right`, [
    {
      op: "confirm",
      aspect,
      word: word.id,
      value: pair(word.text, word[aspect] ?? ""),
      still_right: true,
    },
  ]);

export const textRight = (word: TableWord, concept: string) =>
  edit(`Checked: ${word.text}`, [
    { op: "confirm", aspect: "word", concept, word: word.id, value: word.text },
  ]);

/** Marks for the admin. To correct a word at once, there are other buttons. */
export function WrongDialog({
  word,
  concept,
  onClose,
}: {
  word: TableWord;
  concept: string;
  onClose: () => void;
}) {
  const [text, setText] = useState("");
  const mark = (kind: IssueKind, title: string) => {
    edit(title, [{ op: "open_issue", kind, concept, word: word.id, text }]);
    onClose();
  };
  const unclear = `Something is wrong: ${word.text}`;
  return (
    <Dialog title={t("What is wrong?")} onClose={onClose}>
      <label>
        {t("Comment (optional)")}
        <input
          type="text"
          maxLength={2000}
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
      </label>
      <div className="stack">
        {word.audio && (
          <button
            type="button"
            className="btn"
            onClick={() => mark("audio", `Audio is wrong: ${word.text}`)}
          >
            {t("The sound")}
          </button>
        )}
        <button
          type="button"
          className="btn"
          onClick={() => mark("text", unclear)}
        >
          {t("The text")}
        </button>
        <button
          type="button"
          className="btn"
          onClick={() => mark("concept", unclear)}
        >
          {t("It does not fit the meaning")}
        </button>
      </div>
    </Dialog>
  );
}

/** “el barco; el buque” → the main word and an extra word */
export function splitText(word: TableWord, place: Place): void {
  const [first = "", ...others] = parts(word.text);
  const ops: Op[] = [
    {
      op: "set_word",
      concept: place.concept,
      word: word.id,
      text: first,
      old: word.text,
      scope: "all",
    },
  ];
  for (const { id: concept } of place.concepts)
    for (const text of others)
      ops.push({ op: "add_word", concept, locale: place.locale, text });
  edit(`Split: ${word.text}`, ops);
}

/** “el actor / la actriz” is one card on purpose. */
export const canSplit = (word: TableWord) =>
  word.text.includes(";") && parts(word.text).length > 1;

export const TextDialog = ({
  word,
  place,
  onClose,
}: {
  word: TableWord;
  place: Place;
  onClose: () => void;
}) => (
  <Dialog title={word.text} onClose={onClose}>
    <TextForm
      label={t("Correct text")}
      value={word.text}
      attributes={textIn(place.locale)}
      onSave={(text) => {
        onClose();
        void correctText(word, place, text);
      }}
      onCancel={onClose}
    />
  </Dialog>
);

/** For words that the person cannot change, and for a language without a word */
export function CommentDialog({
  concept,
  word,
  locale,
  onClose,
}: {
  concept: { id: string; label: string };
  word?: TableWord;
  locale: string;
  onClose: () => void;
}) {
  return (
    <Dialog
      title={`${concept.label}: ${word?.text ?? languageName(locale)}`}
      onClose={onClose}
    >
      <TextForm
        label={t("Your comment for the admin")}
        value=""
        long
        onSave={(value) => {
          edit("Comment sent. Thank you!", [
            {
              op: "open_issue",
              kind: "comment",
              concept: concept.id,
              word: word?.id ?? "",
              text: aboutLanguage(value, word, locale),
            },
          ]);
          onClose();
        }}
        onCancel={onClose}
      />
    </Dialog>
  );
}

/** Without a word, the text must say which language it is about. */
export const aboutLanguage = (
  text: string,
  word: TableWord | undefined,
  locale: string,
): string => (word ? text : `${languageOf(locale).name}: ${text}`);

export type WordDialogKind = "sound" | "ipa";

export function WordDialog({
  kind,
  word,
  locale,
  onClose,
  children,
}: {
  kind: WordDialogKind;
  word: TableWord;
  locale: string;
  onClose: () => void;
  /** More settings for the audio */
  children?: ReactNode;
}) {
  const [old] = useState(word);
  if (kind === "sound")
    return (
      <Dialog
        title={t("Audio of {word}", { word: old.text })}
        onClose={onClose}
      >
        <p>
          <b {...textIn(locale)}>{old.text}</b>{" "}
          <span className="ipa">{old.ipa}</span>
        </p>
        <SoundPanel
          onUse={({ blob, upload }) => {
            const op = {
              op: "set_audio",
              word: old.id,
              upload: upload ?? "",
              old: old.audio ?? "",
            };
            edit(
              `New recording: ${old.text}`,
              [op],
              upload ? undefined : { 0: blob },
            );
            onClose();
          }}
          onCancel={onClose}
        />
        {children}
      </Dialog>
    );
  return (
    <Dialog
      title={`${t("IPA")}, ${languageName(locale)}: ${old.text}`}
      onClose={onClose}
    >
      <TextForm
        label={t("IPA")}
        value={old.ipa ?? ""}
        ipa
        onSave={(value) => {
          edit(`IPA of ${old.text}`, [
            {
              op: "update_word",
              word: old.id,
              field: "ipa",
              value,
              old: old.ipa ?? "",
            },
          ]);
          onClose();
        }}
        onCancel={onClose}
      />
    </Dialog>
  );
}
