import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { ApiError, get, messageOf } from "../lib/api";
import {
  deckName,
  languageName,
  queue,
  session,
  textIn,
  useConceptDecks,
  useLanguages,
} from "../lib/app";
import { go, link } from "../lib/router";
import { useStore } from "../lib/store";
import { when } from "../lib/text";
import type { ConceptDetails, ConceptWord, Op, Role } from "../lib/types";
import { ask, Dialog } from "../ui/Dialog";
import { ConceptTip } from "../ui/ConceptHelp";
import { Icon, IconButton } from "../ui/Icon";
import { Key } from "../ui/Shortcuts";
import { edit, rows } from "./store";
import { PRIORITIES } from "./table";
import { addWord, correctText, say, splitText, WordDialog } from "./words";
import { Dot, WordActions } from "./Table";

/** One concept with all its languages, over the table. */
export function ConceptPanel({
  id,
  onClose,
}: {
  id: string;
  onClose: () => void;
}) {
  const [details, setDetails] = useState<ConceptDetails>();
  const [problem, setProblem] = useState("");
  const [dialog, setDialog] = useState<"" | "split" | "merge">("");
  const sources = [...new Set(useConceptDecks().map((d) => d.source))];

  const load = useCallback(async () => {
    try {
      const next = await get<ConceptDetails>(`/api/concepts/${id}`);
      if (queue.state.get().waiting.length) return;
      setDetails(next);
      setProblem("");
    } catch (error) {
      // For example after "undo" of a new concept
      if (error instanceof ApiError && error.status === 404)
        setDetails(undefined);
      setProblem(messageOf(error));
    }
  }, [id]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- it waits for the server first
    void load();
    // The table loads after each change and each undo.
    return rows.subscribe(() => {
      if (!queue.state.get().waiting.length) void load();
    });
  }, [load]);
  const top = useRef<HTMLDivElement>(null);
  useEffect(() => top.current?.focus(), []);

  const remove = async () => {
    if (!details) return;
    const answer = await ask(
      `Delete “${details.label}”?`,
      [{ value: "yes", label: "Delete the concept", bad: true }],
      <p>
        Its cards disappear from all decks. The words stay for other concepts.
        You can undo this.
      </p>,
    );
    if (!answer) return;
    onClose();
    edit(`Deleted: ${details.label}`, [{ op: "delete_concept", concept: id }]);
  };

  return (
    <div
      ref={top}
      tabIndex={-1}
      className="over"
      role="dialog"
      aria-label={details?.label ?? "Concept"}
    >
      <div className="tools">
        <button type="button" className="btn small" onClick={onClose}>
          <Icon name="left" /> Back <Key action="close" />
        </button>
        <span className="grow" />
        {details && (
          <>
            <button
              type="button"
              className="btn small"
              onClick={() => setDialog("split")}
            >
              Split
            </button>
            <button
              type="button"
              className="btn small"
              onClick={() => setDialog("merge")}
            >
              Merge
            </button>
            <a className="btn small" {...link(`/changes?about=${id}`)}>
              History
            </a>
            <button
              type="button"
              className="btn small quiet"
              onClick={() => void remove()}
            >
              Delete
            </button>
          </>
        )}
      </div>
      <div className="detail">
        {problem && <p role="alert">{problem}</p>}
        {details && (
          <div>
            <Meaning details={details} sources={sources} />
            <Issues details={details} />
            <Words details={details} />
            <Decks details={details} />
          </div>
        )}
      </div>
      {details && dialog === "split" && (
        <Split
          details={details}
          sources={sources}
          onClose={() => setDialog("")}
        />
      )}
      {details && dialog === "merge" && (
        <Merge details={details} onClose={() => setDialog("")} />
      )}
    </div>
  );
}

/** Saves with Enter or when it loses the focus. Esc takes the old value. */
function Field({
  value,
  label,
  onSave,
  ...more
}: {
  value: string;
  label: string;
  /** False: it was not saved, show the old value */
  onSave: (value: string) => unknown;
  placeholder?: string;
  className?: string;
  lang?: string;
  dir?: string;
}) {
  const save = async (input: HTMLInputElement) => {
    const next = input.value.trim();
    if (next === value) return;
    if ((await onSave(next)) === false) input.value = value;
  };
  return (
    <input
      // A new value of the server replaces the text.
      key={value}
      type="text"
      defaultValue={value}
      aria-label={label}
      autoComplete="off"
      spellCheck={false}
      onBlur={(e) => void save(e.target)}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
        if (e.key === "Escape") {
          e.currentTarget.value = value;
          e.currentTarget.blur();
          e.stopPropagation();
        }
      }}
      {...more}
    />
  );
}

const FIELDS = {
  label: "name",
  clarification: "description",
  priority: "priority",
};

function Meaning({
  details: d,
  sources,
}: {
  details: ConceptDetails;
  sources: string[];
}) {
  const lists = useStore(session)?.lists ?? [];
  const update = (field: keyof typeof FIELDS, value: string) => {
    if (field === "label" && !value) return false;
    edit(`${d.label}: ${FIELDS[field]}`, [
      { op: "update_concept", concept: d.id, field, value, old: d[field] },
    ]);
  };
  return (
    <section className="box" aria-label="Meaning">
      <h2>
        <span className="row">
          Meaning <ConceptTip />
        </span>
        {d.picture && (
          <img
            src={`/media/images/${encodeURIComponent(d.picture)}`}
            alt=""
            height={44}
          />
        )}
      </h2>
      <div className="kv">
        <span className="muted">Name</span>
        <Field
          label="Name"
          value={d.label}
          onSave={(v) => update("label", v)}
        />
        <span className="muted">Description</span>
        <Field
          label="Description"
          value={d.clarification}
          placeholder="Only in the app, for reviewers"
          onSave={(v) => update("clarification", v)}
        />
        <span className="muted">Priority</span>
        <select
          aria-label="Priority"
          title="How soon a beginner needs this word. Learners get it as a tag."
          value={d.priority}
          onChange={(e) => update("priority", e.target.value)}
        >
          {PRIORITIES.map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
        {sources.map((locale) => (
          <div key={locale} className="pairrow">
            <span className="muted">Hint, {languageName(locale)}</span>
            <Field
              label={`Hint, ${languageName(locale)}`}
              value={d.explanations[locale] ?? ""}
              placeholder="No hint"
              {...textIn(locale)}
              onSave={(value) =>
                edit(`Hint of ${d.label}, ${languageName(locale)}`, [
                  {
                    op: "set_explanation",
                    concept: d.id,
                    locale,
                    value,
                    old: d.explanations[locale] ?? "",
                  },
                ])
              }
            />
          </div>
        ))}
        <span className="muted">Lists</span>
        <div className="row">
          {lists.map((list) => (
            <label key={list.id} className="check">
              <input
                type="checkbox"
                checked={d.lists.includes(list.id)}
                onChange={(e) =>
                  edit(`${d.label}: list ${list.name}`, [
                    {
                      op: "set_in_list",
                      list: list.id,
                      concept: d.id,
                      value: e.target.checked,
                    },
                  ])
                }
              />
              {list.name}
            </label>
          ))}
        </div>
      </div>
      <p className="muted note">
        A hint appears only on cards where another card asks the same question.
      </p>
    </section>
  );
}

const KINDS: Record<string, string> = {
  text: "Text is wrong",
  audio: "Audio is wrong",
  concept: "Does not fit the meaning",
  comment: "Comment",
  unclear: "Something is wrong",
};

function Issues({ details: d }: { details: ConceptDetails }) {
  const open = d.issues.filter((i) => i.state === "open");
  if (!open.length) return null;
  return (
    <section className="box" aria-label="Comments of reviewers">
      <h2>Comments of reviewers</h2>
      <ul className="issues">
        {open.map((i) => (
          <li key={i.id} className="row">
            <span className="grow">
              {i.locale && `${languageName(i.locale)}: `}
              {i.word_text && <b {...textIn(i.locale)}>{i.word_text}</b>}{" "}
              <span className="badge warn">{KINDS[i.kind]}</span>
              {i.text && <q className="plaintext">{i.text}</q>}
              <br />
              <span className="muted">
                from {i.name}, {when(i.at)}
              </span>
            </span>
            {d.words.some((w) => w.id === i.word_id && w.audio) && (
              <button
                type="button"
                className="btn small"
                onClick={() => say(d.words.find((w) => w.id === i.word_id))}
              >
                Play
              </button>
            )}
            <button
              type="button"
              className="btn small"
              onClick={() =>
                edit(`Done: comment of ${i.name}`, [
                  { op: "close_issue", issue: i.id },
                ])
              }
            >
              Done
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Words({ details: d }: { details: ConceptDetails }) {
  const languages = useLanguages();
  const [adding, setAdding] = useState("");
  const [dialog, setDialog] = useState<["sound" | "ipa", string] | null>(null);
  const selected = d.words.find((w) => w.id === dialog?.[1]);
  return (
    <section className="box" aria-label="Words">
      <h2>Words</h2>
      {languages.map(({ locale, name }) => {
        const words = d.words.filter((w) => w.locale === locale);
        const none = d.no_own_word.includes(locale);
        return (
          <div key={locale} role="group" aria-label={name}>
            {words.map((w, i) => (
              <WordRow
                key={w.id}
                details={d}
                word={w}
                name={i ? "" : name}
                onAdd={i ? undefined : () => setAdding(locale)}
                onDialog={(kind) => setDialog([kind, w.id])}
              />
            ))}
            {(!words.length || adding === locale) && (
              <div className="wordrow">
                <span className="loc">{words.length ? "" : name}</span>
                <span />
                <NewWord
                  concept={d.id}
                  locale={locale}
                  focus={adding === locale}
                  onDone={() => setAdding("")}
                />
                {!words.length && (
                  <label className="check">
                    <input
                      type="checkbox"
                      checked={none}
                      onChange={() =>
                        edit(`${d.label}: no own word in ${name}`, [
                          {
                            op: "set_no_own_word",
                            concept: d.id,
                            locale,
                            value: !none,
                            old: none,
                          },
                        ])
                      }
                    />
                    has no own word
                  </label>
                )}
              </div>
            )}
          </div>
        );
      })}
      {dialog && selected && (
        <WordDialog
          kind={dialog[0]}
          word={selected}
          locale={selected.locale}
          onClose={() => setDialog(null)}
        >
          <Voice word={selected} onRemoved={() => setDialog(null)} />
        </WordDialog>
      )}
    </section>
  );
}

function NewWord({
  concept,
  locale,
  focus,
  onDone,
}: {
  concept: string;
  locale: string;
  focus: boolean;
  onDone: () => void;
}) {
  const [text, setText] = useState("");
  const save = async () => {
    if (text.trim() && (await addWord(concept, locale, text))) setText("");
    onDone();
  };
  return (
    <input
      type="text"
      autoFocus={focus}
      placeholder={focus ? "Another word" : "Add a word"}
      aria-label={`New word, ${languageName(locale)}`}
      value={text}
      {...textIn(locale)}
      onChange={(e) => setText(e.target.value)}
      onBlur={() => void save()}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
        if (e.key === "Escape") {
          e.stopPropagation();
          setText("");
          onDone();
        }
      }}
    />
  );
}

const ROLES: Record<Role, string> = {
  main: "Main word",
  extra: "Extra word",
  rare: "Rare, no cards",
};

const ASPECTS: Record<string, string> = {
  word: "text",
  audio: "audio",
  ipa: "IPA",
};

/** An own correction counts as checked, but nobody else looked at it yet. */
const Checks = ({ checks }: { checks: ConceptWord["checks"] }) =>
  checks.length > 0 && (
    <p className="muted checks">
      {checks
        .map(
          (c) =>
            `${c.author ? "Own change of" : "Checked by"} ${c.name}, ${when(c.at)}: ${c.aspects.map((a) => ASPECTS[a]).join(", ")}`,
        )
        .join(" · ")}
    </p>
  );

function WordRow({
  details: d,
  word: w,
  name,
  onAdd,
  onDialog,
}: {
  details: ConceptDetails;
  word: ConceptWord;
  name: string;
  onAdd?: () => void;
  onDialog: (kind: "sound" | "ipa") => void;
}) {
  const place = {
    locale: w.locale,
    concept: d.id,
    concepts: [{ id: d.id, label: d.label }, ...w.also],
  };
  const setRole = (role: Role | "") =>
    edit(
      role ? `${w.text}: ${ROLES[role].toLowerCase()}` : `Removed: ${w.text}`,
      [{ op: "set_role", concept: d.id, word: w.id, role, old: w.role }],
    );
  const onlyWord = d.words.filter((x) => x.locale === w.locale).length === 1;
  return (
    <div className={`wordrow ${w.role}`}>
      <span className="loc">
        <Dot word={w} /> {name}
      </span>
      {w.audio ? (
        <IconButton
          icon="play"
          label={`Play ${w.text}`}
          className="plain small"
          onClick={() => say(w)}
        />
      ) : (
        <span />
      )}
      <Field
        label={`Text, ${languageName(w.locale)}`}
        value={w.text}
        {...textIn(w.locale)}
        onSave={(text) => correctText(w, place, text)}
      />
      <button
        type="button"
        className="btn small quiet ipa"
        aria-label={`IPA of ${w.text}`}
        title="Edit the IPA"
        onClick={() => onDialog("ipa")}
      >
        {w.ipa ?? "no IPA"}
      </button>
      <div className="more">
        {w.also.map((x) => (
          <button
            key={x.id}
            type="button"
            className="btn small"
            title="The same word. Go to this concept"
            onClick={() => go(`/table?concept=${x.id}`)}
          >
            also: {x.label}
          </button>
        ))}
        <WordActions
          word={w}
          concept={d.id}
          split={() => splitText(w, place)}
        />
        <button
          type="button"
          className="btn small"
          title={w.audio_source ? `Now: ${w.audio_source}` : "No audio"}
          onClick={() => onDialog("sound")}
        >
          <Icon name="mic" /> {w.audio ? "New audio" : "Add audio"}
        </button>
        {!onlyWord && w.role !== "main" && (
          <select
            aria-label={`Role of ${w.text}`}
            value={w.role}
            onChange={(e) => setRole(e.target.value as Role | "")}
          >
            {Object.entries(ROLES).map(([role, label]) => (
              <option key={role} value={role}>
                {label}
              </option>
            ))}
            <option value="">Remove from this concept</option>
          </select>
        )}
        {onlyWord && (
          <button
            type="button"
            className="btn small quiet"
            aria-label={`Remove ${w.text} from this concept`}
            title="Remove from this concept"
            onClick={() => setRole("")}
          >
            ✕
          </button>
        )}
        {onAdd && (
          <button
            type="button"
            className="btn small quiet"
            title="Another word with the same meaning"
            aria-label={`Add a word, ${languageName(w.locale)}`}
            onClick={onAdd}
          >
            <Icon name="plus" />
          </button>
        )}
      </div>
      <Checks checks={w.checks} />
    </div>
  );
}

/** What the voice of Google says, if it makes the audio */
function Voice({
  word: w,
  onRemoved,
}: {
  word: ConceptWord;
  onRemoved: () => void;
}) {
  return (
    <details className="voice">
      <summary>Audio from `al-tools audio`</summary>
      <label>
        Text for the voice, if it says “{w.text}” wrong
        <Field
          label={`Text for the voice, ${w.text}`}
          value={w.tts_text}
          placeholder={w.text}
          onSave={(value) =>
            edit(`Text for the voice: ${w.text}`, [
              {
                op: "update_word",
                word: w.id,
                field: "tts_text",
                value,
                old: w.tts_text,
              },
            ])
          }
        />
      </label>
      <label className="check">
        <input
          type="checkbox"
          checked={w.tts_is_ssml}
          onChange={() =>
            edit(`SSML: ${w.text}`, [
              {
                op: "update_word",
                word: w.id,
                field: "tts_is_ssml",
                value: !w.tts_is_ssml,
                old: w.tts_is_ssml,
              },
            ])
          }
        />
        This text is SSML
      </label>
      {w.audio && (
        <button
          type="button"
          className="btn small"
          onClick={() => {
            edit(`Removed the audio of ${w.text}`, [
              { op: "set_audio", word: w.id, upload: "", old: w.audio },
            ]);
            onRemoved();
          }}
        >
          Remove the audio, so that `al-tools audio` makes it again
        </button>
      )}
    </details>
  );
}

function Decks({ details: d }: { details: ConceptDetails }) {
  if (!d.decks.length) return null;
  return (
    <section className="box" aria-label="Decks">
      <h2>Decks</h2>
      {d.decks.map((deck) => {
        const at = { deck: deck.id, concept: d.id };
        const name = deckName(deck);
        return (
          <div key={deck.id} className="deckrow">
            <a {...link(`/decks/${deck.id}`)}>{name}</a>
            <Field
              label={`Note, ${name}`}
              value={deck.notes}
              placeholder="Note under the answer"
              onSave={(value) =>
                edit(`Note of ${d.label}, ${name}`, [
                  { op: "set_notes", ...at, value, old: deck.notes },
                ])
              }
            />
            <Field
              label={`Reason to leave it out, ${name}`}
              value={deck.excluded}
              placeholder="In the deck. A reason here leaves it out"
              onSave={(reason) =>
                edit(`${d.label}: ${reason ? "not in" : "in"} ${name}`, [
                  { op: "exclude", ...at, reason, old: deck.excluded },
                ])
              }
            />
            <label className="check">
              <input
                type="checkbox"
                checked={deck.keep_separate}
                onChange={() =>
                  edit(`${d.label}: separate card in ${name}`, [
                    {
                      op: "keep_separate",
                      ...at,
                      value: !deck.keep_separate,
                      old: deck.keep_separate,
                    },
                  ])
                }
              />
              own card, also if the words are the same
            </label>
            {deck.hints.map((h) => (
              <span key={`${h.card} ${h.word}`} className="muted">
                {h.card}: {h.replacement || `+ ${h.addition}`}
              </span>
            ))}
          </div>
        );
      })}
    </section>
  );
}

// ---------------------------------------------------------------- Split, merge, new

type Side = "old" | "both" | "new";

/** Each word stays, goes to the new concept, or belongs to both. */
function Split({
  details: d,
  sources,
  onClose,
}: {
  details: ConceptDetails;
  sources: string[];
  onClose: () => void;
}) {
  const [label, setLabel] = useState(d.label);
  const [newLabel, setNewLabel] = useState("");
  const [sides, setSides] = useState<Record<string, Side>>({});
  const [hints, setHints] = useState<Record<string, [string, string]>>(
    Object.fromEntries(
      sources.map((l) => [l, [d.explanations[l] ?? "", ""]] as const),
    ),
  );
  const [problem, setProblem] = useState("");
  const side = (word: string): Side => sides[word] ?? "both";
  const names = [label || "old", "both", newLabel || "new"];
  // The same question on two cards: only a hint can help.
  const shared = sources.filter((l) =>
    d.words.some((w) => w.locale === l && side(w.id) === "both"),
  );
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const pick = (s: Side) =>
      d.words.filter((w) => side(w.id) === s).map((w) => w.id);
    if (label.trim() === newLabel.trim())
      return setProblem("The two concepts need different names.");
    const ops: Op[] = [
      {
        op: "split_concept",
        concept: d.id,
        label: newLabel.trim(),
        explanations: Object.fromEntries(
          shared
            .map((l) => [l, hints[l]?.[1].trim() ?? ""])
            .filter(([, text]) => text),
        ),
        new_only: pick("new"),
        old_only: pick("old"),
      },
    ];
    if (label.trim() !== d.label)
      // Before the split, so that the new concept can have the old name.
      ops.unshift({
        op: "update_concept",
        concept: d.id,
        field: "label",
        value: label.trim(),
        old: d.label,
      });
    for (const locale of shared) {
      const old = d.explanations[locale] ?? "";
      const value = hints[locale]?.[0].trim() ?? "";
      if (value !== old)
        ops.push({ op: "set_explanation", concept: d.id, locale, value, old });
    }
    edit(`Split: ${label.trim()} and ${newLabel.trim()}`, ops);
    onClose();
  };
  return (
    <Dialog title={`Split “${d.label}”`} onClose={onClose} wide>
      <form className="stack" onSubmit={submit}>
        <p className="muted">
          Learners keep their progress for the old concept. The new one gives
          them new cards.
        </p>
        <div className="two">
          <label>
            Old concept
            <input
              type="text"
              required
              value={label}
              onChange={(e) => setLabel(e.target.value)}
            />
          </label>
          <label>
            New concept
            <input
              type="text"
              required
              data-focus
              value={newLabel}
              onChange={(e) => setNewLabel(e.target.value)}
            />
          </label>
        </div>
        <div className="assign">
          {d.words.map((w) => (
            <div key={w.id} className="pairrow">
              <span className="muted">{languageName(w.locale)}</span>
              <b {...textIn(w.locale)}>{w.text}</b>
              <span className="seg" role="group" aria-label={w.text}>
                {(["old", "both", "new"] as const).map((s, i) => (
                  <button
                    key={s}
                    type="button"
                    title={names[i]}
                    aria-pressed={side(w.id) === s}
                    onClick={() => setSides({ ...sides, [w.id]: s })}
                  >
                    {s}
                  </button>
                ))}
              </span>
            </div>
          ))}
        </div>
        {shared.length > 0 && (
          <fieldset>
            <legend>Hints for the words that belong to both</legend>
            {shared.map((l) => (
              <div key={l} className="two">
                {[0, 1].map((i) => (
                  <input
                    key={i}
                    type="text"
                    aria-label={`Hint of the ${i ? "new" : "old"} concept, ${languageName(l)}`}
                    placeholder={`${languageName(l)}, ${i ? "new" : "old"}`}
                    value={hints[l]?.[i] ?? ""}
                    {...textIn(l)}
                    onChange={(e) => {
                      const [a = "", b = ""] = hints[l] ?? [];
                      const { value } = e.target;
                      setHints({ ...hints, [l]: i ? [a, value] : [value, b] });
                    }}
                  />
                ))}
              </div>
            ))}
          </fieldset>
        )}
        {problem && <p role="alert">{problem}</p>}
        <div className="row">
          <button className="btn primary">Split</button>
          <button type="button" className="btn quiet" onClick={onClose}>
            Cancel
          </button>
        </div>
      </form>
    </Dialog>
  );
}

function Merge({
  details: d,
  onClose,
}: {
  details: ConceptDetails;
  onClose: () => void;
}) {
  const all = useStore(rows) ?? [];
  const [name, setName] = useState("");
  const [other, setOther] = useState<ConceptDetails>();
  const found = all.find((c) => c.label === name.trim() && c.id !== d.id);
  const id = found?.id;
  useEffect(() => {
    let current = true;
    if (id)
      get<ConceptDetails>(`/api/concepts/${id}`)
        .then((next) => current && setOther(next))
        .catch(() => undefined);
    return () => {
      current = false;
    };
  }, [id]);
  const ready = other && other.id === id ? other : undefined;
  const locales = useMemo(
    () => [
      ...new Set([...d.words, ...(ready?.words ?? [])].map((w) => w.locale)),
    ],
    [d, ready],
  );
  const wordsOf = (c: ConceptDetails, l: string) =>
    c.words
      .filter((w) => w.locale === l)
      .map((w) => w.text)
      .join(", ");
  return (
    <Dialog title={`Merge into “${d.label}”`} onClose={onClose} wide>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault();
          if (!ready) return;
          edit(`Merged: ${ready.label} into ${d.label}`, [
            { op: "merge_concepts", concept: d.id, other: ready.id },
          ]);
          onClose();
        }}
      >
        <label>
          Which concept disappears?
          <input
            type="text"
            list="concepts"
            data-focus
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        <datalist id="concepts">
          {all
            .filter((c) => c.id !== d.id)
            .map((c) => (
              <option key={c.id} value={c.label} />
            ))}
        </datalist>
        {ready && (
          <>
            <p className="muted">
              Different words of “{ready.label}” become extra words. Learners
              keep the cards of “{d.label}”.
            </p>
            <div className="assign merge">
              {locales.map((l) => {
                const [a, b] = [wordsOf(d, l), wordsOf(ready, l)];
                return (
                  <div key={l} className="pairrow">
                    <span className="muted">{languageName(l)}</span>
                    <b {...textIn(l)}>{a || "–"}</b>
                    <span {...textIn(l)}>
                      {a === b ? "the same" : b || "–"}
                    </span>
                  </div>
                );
              })}
            </div>
          </>
        )}
        <div className="row">
          <button className="btn primary" disabled={!ready}>
            Merge
          </button>
          <button type="button" className="btn quiet" onClick={onClose}>
            Cancel
          </button>
        </div>
      </form>
    </Dialog>
  );
}

export function NewConcept({
  onClose,
  onCreated,
}: {
  onClose: () => void;
  onCreated: () => void;
}) {
  const lists = useStore(session)?.lists ?? [];
  const languages = useLanguages();
  const [label, setLabel] = useState("");
  const [description, setDescription] = useState("");
  const [inLists, setInLists] = useState(lists.map((l) => l.id).slice(0, 1));
  const [words, setWords] = useState<Record<string, string>>({});
  return (
    <Dialog title="New concept" onClose={onClose} wide>
      <p className="row nowrap">
        <span>One meaning, with its word in each language.</span>
        <ConceptTip />
      </p>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault();
          edit(`New concept: ${label.trim()}`, [
            {
              op: "create_concept",
              label: label.trim(),
              clarification: description,
              lists: inLists,
              words: Object.fromEntries(
                Object.entries(words).filter(([, text]) => text.trim()),
              ),
            },
          ]);
          onCreated();
        }}
      >
        <div className="two">
          <label>
            Name, in English
            <input
              type="text"
              required
              data-focus
              value={label}
              onChange={(e) => setLabel(e.target.value)}
            />
          </label>
          <label>
            Description (only in the app)
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </label>
        </div>
        <div className="row">
          {lists.map((l) => (
            <label key={l.id} className="check">
              <input
                type="checkbox"
                checked={inLists.includes(l.id)}
                onChange={(e) =>
                  setInLists(
                    e.target.checked
                      ? [...inLists, l.id]
                      : inLists.filter((x) => x !== l.id),
                  )
                }
              />
              {l.name}
            </label>
          ))}
        </div>
        <div className="wordgrid">
          {languages.map(({ locale, name }) => (
            <label key={locale}>
              {name}
              <input
                type="text"
                value={words[locale] ?? ""}
                {...textIn(locale)}
                onChange={(e) =>
                  setWords({ ...words, [locale]: e.target.value })
                }
              />
            </label>
          ))}
        </div>
        <div className="row">
          <button className="btn primary">Create</button>
          <button type="button" className="btn quiet" onClick={onClose}>
            Cancel
          </button>
        </div>
      </form>
    </Dialog>
  );
}
