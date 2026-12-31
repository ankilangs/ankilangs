import { Store } from "../lib/store";
import { pair, plain } from "../lib/text";
import type { Op, Priority, Review, ReviewWord } from "../lib/types";

/** The logic of the listening screen, without sound and without pages. */

export type Phase = "playing" | "gap" | "paused" | "end";

export interface Options {
  pause: number; // seconds after a word
  speed: number;
  late: number; // a tap in the first seconds of a word is meant for the word before
}
export const DEFAULTS: Options = { pause: 1.5, speed: 1, late: 0.4 };

export interface State {
  words: ReviewWord[];
  index: number;
  phase: Phase;
  marks: ReadonlySet<string>;
  heard: ReadonlySet<string>;
  /** Changes when the current word starts, for the bar of the time */
  turn: number;
  /** Since the review started or went on, for the summary at the end */
  handled: readonly Handled[];
}

/** A marked word that the person finished. `right`: only the mark is gone, it can still be confirmed. */
export interface Handled {
  word: ReviewWord;
  result: "corrected" | "sent" | "right";
  /** The changes for it, to undo them. Several words can share one. */
  changes: string[];
  heard: boolean;
}

/** What stays on the device between two visits. */
export interface Progress {
  current: string;
  heard: string[];
  marks: string[];
}

export interface Player {
  /** Resolves true if the word played to the end, false if something else came first. */
  play(word: ReviewWord, speed: number): Promise<boolean>;
  stop(): void;
  prepare(words: ReviewWord[]): void;
}

export interface Clock {
  now(): number;
  after(ms: number, action: () => void): () => void;
}

const realClock: Clock = {
  now: () => performance.now(),
  after: (ms, action) => {
    const timer = setTimeout(action, ms);
    return () => clearTimeout(timer);
  },
};

const PRELOAD = 8;

export type Notice =
  | { kind: "marked"; word: ReviewWord; before: boolean; canMove: boolean }
  | { kind: "unmarked"; word: ReviewWord }
  | { kind: "offline" };

export interface MarkChange {
  word: ReviewWord;
  marked: boolean;
}

export class ReviewSession {
  readonly state: Store<State>;
  private cancelGap: () => void = () => undefined;
  private startedAt = 0;
  private automatic = false;
  /** The first word that the reviewer did not want to confirm. The next visit starts there. */
  private dismissed = "";
  /** The marks before each change of a mark, for undo */
  private marksBefore: ReadonlySet<string>[] = [];
  /** The marks that somebody took back, for redo */
  private marksAfter: ReadonlySet<string>[] = [];
  private lastMark: { index: number } | null = null;

  constructor(
    words: ReviewWord[],
    private player: Player,
    public options: Options = DEFAULTS,
    saved?: Progress,
    private notice: (notice: Notice) => void = () => undefined,
    private clock: Clock = realClock,
  ) {
    const ids = new Set(words.map((w) => w.id));
    const known = (list: string[] = []) =>
      new Set(list.filter((id) => ids.has(id)));
    const at = words.findIndex((w) => w.id === saved?.current);
    this.state = new Store<State>({
      words,
      index: Math.max(0, at),
      phase: "paused",
      marks: known(saved?.marks),
      heard: known(saved?.heard),
      turn: 0,
      handled: [],
    });
    player.prepare(words.slice(Math.max(0, at), Math.max(0, at) + 4));
  }

  get word(): ReviewWord | undefined {
    const { words, index } = this.state.get();
    return words[index];
  }
  get running(): boolean {
    const { phase } = this.state.get();
    return phase === "playing" || phase === "gap";
  }

  setOptions = (options: Options): void => {
    this.options = options;
  };

  play = (index = this.state.get().index, automatic = false): void => {
    void this.playNow(index, automatic);
  };

  private async playNow(index: number, automatic: boolean): Promise<void> {
    const { words, turn } = this.state.get();
    const word = words[index];
    if (!word) return;
    this.dismissed = "";
    this.cancelGap();
    this.player.stop();
    const mine = turn + 1;
    this.automatic = automatic;
    this.startedAt = this.clock.now();
    this.patch({ index, phase: "playing", turn: mine });
    this.player.prepare(words.slice(index + 1, index + 1 + PRELOAD));
    let complete: boolean;
    try {
      complete = await this.player.play(word, this.options.speed);
    } catch {
      if (this.state.get().turn !== mine) return;
      this.patch({ phase: "paused" });
      this.notice({ kind: "offline" });
      return;
    }
    const now = this.state.get();
    if (now.turn !== mine || now.phase !== "playing") return;
    if (!complete) return this.patch({ phase: "paused" });
    this.patch({ heard: new Set([...now.heard, word.id]) });
    if (index === words.length - 1) return this.patch({ phase: "end" });
    this.patch({ phase: "gap" });
    this.cancelGap = this.clock.after(this.options.pause * 1000, () =>
      this.play(index + 1, true),
    );
  }

  pause = (): void => {
    if (!this.running) return;
    this.cancelGap();
    this.patch({ phase: "paused", turn: this.state.get().turn + 1 });
    this.player.stop();
  };

  toggle = (): void => {
    if (this.running) return this.pause();
    const { index, heard, words } = this.state.get();
    // In the pause after a word: go on. In the middle of a word: play it from the start.
    const over = heard.has(words[index]?.id ?? "") && this.cameToTheEnd();
    this.play(over && index < words.length - 1 ? index + 1 : index);
  };

  private endedAt = -1;
  private cameToTheEnd = (): boolean => this.endedAt >= this.startedAt;

  repeat = (): void => this.play();
  next = (): void => this.play(this.state.get().index + 1);

  /** Never changes a mark. Only the button in the message moves one. */
  back = (): void => this.play(Math.max(0, this.state.get().index - 1));

  /** The key or button "wrong", for the word that plays. */
  markCurrent = (): void => {
    const { index, phase, marks, words } = this.state.get();
    const late =
      phase === "playing" &&
      this.automatic &&
      index > 0 &&
      this.clock.now() - this.startedAt < this.options.late * 1000;
    const target = late ? index - 1 : index;
    const word = words[target];
    if (!word) return;
    if (!late && marks.has(word.id)) return this.toggleMark(target);
    this.setMark(target, true);
    this.lastMark = { index: target };
    this.notice({ kind: "marked", word, before: late, canMove: target > 0 });
  };

  /** A tap on a line. */
  toggleMark = (index: number): void => {
    const { words, marks } = this.state.get();
    const word = words[index];
    if (!word) return;
    const on = !marks.has(word.id);
    this.setMark(index, on);
    this.lastMark = null;
    this.notice(
      on
        ? { kind: "marked", word, before: false, canMove: false }
        : { kind: "unmarked", word },
    );
  };

  get canUndoMark(): boolean {
    return this.marksBefore.length > 0;
  }

  /** Which marks are different now. Empty if there is nothing to undo. */
  undoMark = (): MarkChange[] => this.step(this.marksBefore, this.marksAfter);

  get canRedoMark(): boolean {
    return this.marksAfter.length > 0;
  }

  /** As `undoMark`, in the other direction. */
  redoMark = (): MarkChange[] => this.step(this.marksAfter, this.marksBefore);

  private step(
    from: ReadonlySet<string>[],
    to: ReadonlySet<string>[],
  ): MarkChange[] {
    const next = from.pop();
    if (!next) return [];
    const { marks, words } = this.state.get();
    to.push(marks);
    this.lastMark = null;
    this.patch({ marks: next });
    return words
      .filter((w) => marks.has(w.id) !== next.has(w.id))
      .map((word) => ({ word, marked: next.has(word.id) }));
  }

  moveMark = (step: 1 | -1): void => {
    const last = this.lastMark;
    const word = this.state.get().words[(last?.index ?? 0) + step];
    if (!last || !word) return;
    this.setMark(last.index, false);
    this.setMark(last.index + step, true);
    this.marksBefore.pop(); // one step for a person
    this.lastMark = { index: last.index + step };
    this.notice({ kind: "marked", word, before: false, canMove: false });
  };

  /** The mark was a mistake. The word stays in the list, so that `restore` can bring the mark back. */
  right = (word: ReviewWord, changes: string[]): void => {
    const { heard, handled } = this.state.get();
    const marks = new Set(this.state.get().marks);
    marks.delete(word.id);
    this.marksBefore = []; // as in `done`
    this.marksAfter = [];
    this.patch({
      marks,
      handled: [
        ...handled,
        { word, result: "right", changes, heard: heard.has(word.id) },
      ],
    });
  };

  /** Undo of `done` and `dismiss` */
  bringBack = (heard: string[], marks: string[] = []): void => {
    const now = this.state.get();
    this.dismissed = "";
    this.patch({
      heard: new Set([...now.heard, ...heard]),
      marks: new Set([...now.marks, ...marks]),
    });
  };

  /** After "confirm" or "repair": nothing more to do for these words. */
  done = (ids: Iterable<string>): void => {
    const gone = new Set(ids);
    const { heard, marks, handled } = this.state.get();
    this.marksBefore = []; // they could bring back a mark that is finished
    this.marksAfter = [];
    this.patch({
      heard: new Set([...heard].filter((id) => !gone.has(id))),
      marks: new Set([...marks].filter((id) => !gone.has(id))),
      handled: handled.filter(
        (h) => h.result !== "right" || !gone.has(h.word.id),
      ),
    });
  };

  /** The marked words are corrected or sent. The summary still counts them. */
  handle = (
    words: ReviewWord[],
    result: Handled["result"],
    changes: string[],
  ): void => {
    const { heard, handled } = this.state.get();
    const now = words.map((word) => ({
      word,
      result,
      changes,
      heard: heard.has(word.id),
    }));
    this.patch({ handled: [...handled, ...now] });
    this.done(words.map((w) => w.id));
  };

  /** The summary was shown, and the review goes on. */
  forgetHandled = (): void => this.patch({ handled: [] });

  /** The person only wanted to listen. The words stay open, as if they did not play. */
  dismiss = (ids: Iterable<string>): void => {
    const gone = new Set(ids);
    const first = this.state
      .get()
      .words.find((w) => gone.has(w.id) || w.id === this.dismissed);
    this.dismissed = first?.id ?? "";
    this.done(gone);
  };

  /** Shows a correction at once, before the server answers. */
  update = (id: string, change: Partial<ReviewWord>): void => {
    this.patch({
      words: this.state
        .get()
        .words.map((w) => (w.id === id ? { ...w, ...change } : w)),
    });
  };

  /** After the undo of a repair, the word is marked again. The result does the repair again. */
  restore = (changes: string[]): (() => void) => {
    const all = this.state.get().handled;
    const back = all.filter((h) => h.changes === changes);
    const ids = new Set(back.map((h) => h.word.id));
    const corrected = this.state.get().words.filter((w) => ids.has(w.id));
    for (const { word } of back) this.update(word.id, word);
    const { marks, heard } = this.state.get();
    const wasHeard = back.filter((h) => h.heard);
    this.patch({
      handled: all.filter((h) => h.changes !== changes),
      marks: new Set([...marks, ...back.map((h) => h.word.id)]),
      heard: new Set([...heard, ...wasHeard.map((h) => h.word.id)]),
    });
    return () => {
      for (const word of corrected) this.update(word.id, word);
      for (const h of back)
        if (h.result === "right") this.right(h.word, changes);
        else this.handle([h.word], h.result, changes);
    };
  };

  get progress(): Progress {
    const { heard, marks } = this.state.get();
    return {
      current: this.dismissed || (this.word?.id ?? ""),
      heard: [...heard],
      marks: [...marks],
    };
  }

  private setMark(index: number, on: boolean): void {
    const word = this.state.get().words[index];
    if (!word) return;
    this.marksBefore.push(this.state.get().marks);
    this.marksAfter = [];
    const marks = new Set(this.state.get().marks);
    if (on) marks.add(word.id);
    else marks.delete(word.id);
    const handled = this.state
      .get()
      .handled.filter((h) => h.result !== "right" || h.word.id !== word.id);
    this.patch({ marks, handled });
  }

  private patch(change: Partial<State>): void {
    if (change.phase === "gap" || change.phase === "end")
      this.endedAt = this.clock.now();
    this.state.set((s) => ({ ...s, ...change }));
  }
}

// ---------------------------------------------------------------- Which words, and what to confirm

const isChecked = (word: ReviewWord): boolean =>
  !!word.checked?.includes("word") &&
  (!word.audio || word.checked.includes("audio"));

/**
 * `open`: what nobody checked, or what changed since then. `audio`, `ipa`: only these are not checked.
 * `second`: one other person checked it. `again`: marked by this person, and corrected now.
 */
export type Selection = "open" | "audio" | "ipa" | "second" | "all" | "again";

/** These words are only a part, so they must not change the place of the normal review. */
export const isPart = (selection: Selection): boolean =>
  selection !== "open" && selection !== "all";

const isIpaOpen = (w: ReviewWord): boolean =>
  !!w.ipa && !w.ipa_old && !w.checked?.includes("ipa");

export function selectWords(
  review: Review,
  selection: Selection,
  progress?: Progress,
  readsIpa = false,
): ReviewWord[] {
  const again = (w: ReviewWord) =>
    !!w.issues?.some((i) => i.state === "replaced");
  if (selection === "again") return review.words.filter(again);
  if (selection === "all") return review.words;
  const isMarked = (w: ReviewWord) =>
    !!w.issues?.some((i) => i.state === "open");
  if (selection === "audio")
    return review.words.filter(
      (w) =>
        !!w.audio &&
        !!w.checked?.includes("word") &&
        !w.checked.includes("audio") &&
        !isMarked(w),
    );
  if (selection === "ipa")
    return review.words.filter((w) => isIpaOpen(w) && !isMarked(w));
  if (selection === "second")
    return review.words.filter(
      (w) => w.people === 1 && !w.mine && !isMarked(w),
    );
  // Words of the last visit stay in the list until they are confirmed.
  const last = new Set([
    ...(progress?.heard ?? []),
    ...(progress?.marks ?? []),
  ]);
  return review.words.filter(
    (w) =>
      last.has(w.id) ||
      ((!isChecked(w) || (readsIpa && !!w.changed?.includes("ipa"))) &&
        !isMarked(w)),
  );
}

/** Fewer words, if somebody wants only some of them. Empty: all. */
export interface Filter {
  deck: string;
  priority: Priority;
  query: string;
  sound: "" | "with" | "without";
}
export const NO_FILTER: Filter = {
  deck: "",
  priority: "",
  query: "",
  sound: "",
};
export const isFiltered = (filter: Filter): boolean =>
  !!(filter.deck || filter.priority || filter.query.trim() || filter.sound);

export function filterWords(
  words: ReviewWord[],
  review: Review,
  { deck, priority, query, sound }: Filter,
): ReviewWord[] {
  const inDeck = deck && new Set(review.decks[deck]);
  const q = plain(query.trim());
  return words.filter((w) => {
    const concepts = w.concepts.map((id) => review.concepts[id]);
    return (
      (!inDeck || inDeck.has(w.id)) &&
      (!sound || (sound === "with") === !!w.audio) &&
      (!priority || concepts.some((c) => c?.priority === priority)) &&
      (!q ||
        [w.text, ...concepts.map((c) => c?.text ?? "")].some((x) =>
          plain(x).includes(q),
        ))
    );
  });
}

/** False if all words have audio, or none, as in Latin. Then nobody has to choose. */
export const isSoundMixed = ({ words }: Review): boolean =>
  words.some((w) => w.audio) && words.some((w) => !w.audio);

/** With a filter, the review starts at the first word that did not play yet. */
export const startOf = (
  words: ReviewWord[],
  saved: Progress | undefined,
): Progress | undefined =>
  saved && {
    ...saved,
    current: words.find((w) => !saved.heard.includes(w.id))?.id ?? "",
  };

/** A review with a filter must not lose the place and the other words of the last visit. */
export function mergeProgress(
  before: Progress | undefined,
  words: ReviewWord[],
  now: Progress,
): Progress {
  const ids = new Set(words.map((w) => w.id));
  const others = (list: string[] = []) => list.filter((id) => !ids.has(id));
  return {
    current: before?.current ?? "",
    heard: [...others(before?.heard), ...now.heard],
    marks: [...others(before?.marks), ...now.marks],
  };
}

/** The operations for "yes, this word is right". */
export function confirmOps(word: ReviewWord, withIpa: boolean): Op[] {
  const ops: Op[] = word.concepts.map((concept) => ({
    op: "confirm",
    aspect: "word",
    concept,
    word: word.id,
    value: word.text,
  }));
  // The reviewer heard the audio and saw the text, so an old audio is right for the new text.
  if (word.audio)
    ops.push({
      op: "confirm",
      aspect: "audio",
      word: word.id,
      value: pair(word.text, word.audio),
      still_right: true,
    });
  if (withIpa && word.ipa && !word.ipa_old)
    ops.push({
      op: "confirm",
      aspect: "ipa",
      word: word.id,
      value: pair(word.text, word.ipa),
    });
  return ops;
}

/** Groups that are small enough for one request, so that one conflict stops only a few words. */
export function groups<T>(list: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
}

export const secondsLeft = (
  state: Pick<State, "words" | "index" | "heard">,
  options: Options,
  secondsPerWord = 1,
): number =>
  state.words.filter((w, i) => i >= state.index && !state.heard.has(w.id))
    .length *
  (secondsPerWord / options.speed + options.pause);
