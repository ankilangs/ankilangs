/** Actions with a word, for the table and for the panel of a concept. */
import { useState, type ReactNode } from "react";
import { messageOf } from "../lib/api";
import { languageName, textIn } from "../lib/app";
import { editText, findWord } from "../lib/edit";
import { pair, parts } from "../lib/text";
import type { Op, TableWord } from "../lib/types";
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
  if (!word.audio) return toast("No audio");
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
      <Dialog title={`Audio of ${old.text}`} onClose={onClose}>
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
      title={`IPA, ${languageName(locale)}: ${old.text}`}
      onClose={onClose}
    >
      <TextForm
        label="IPA"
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
