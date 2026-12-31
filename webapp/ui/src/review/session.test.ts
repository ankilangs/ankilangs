import { beforeEach, describe, expect, it } from "vitest";
import type { Review, ReviewWord } from "../lib/types";
import {
  confirmOps,
  filterWords,
  groups,
  isSoundMixed,
  mergeProgress,
  NO_FILTER,
  ReviewSession,
  selectWords,
  startOf,
  type Notice,
} from "./session";

const word = (n: number, more: Partial<ReviewWord> = {}): ReviewWord => ({
  id: `w${n}`,
  text: `word ${n}`,
  audio: `${n}.mp3`,
  concepts: [`c${n}`],
  ...more,
});

class FakeTime {
  time = 0;
  timers: { at: number; action: () => void }[] = [];
  now = () => this.time;
  after = (ms: number, action: () => void) => {
    const timer = { at: this.time + ms, action };
    this.timers.push(timer);
    return () => {
      this.timers = this.timers.filter((t) => t !== timer);
    };
  };
  wait(ms: number) {
    this.time += ms;
    const due = this.timers.filter((t) => t.at <= this.time);
    this.timers = this.timers.filter((t) => t.at > this.time);
    for (const t of due) t.action();
  }
}

class FakePlayer {
  played: string[] = [];
  private finish: ((complete: boolean) => void) | null = null;
  private refuse: ((error: Error) => void) | null = null;
  play = (w: ReviewWord) =>
    new Promise<boolean>((resolve, reject) => {
      this.played.push(w.id);
      this.finish = resolve;
      this.refuse = reject;
    });
  stop = () => this.finish?.(false);
  prepare = () => undefined;
  async end() {
    this.finish?.(true);
    await new Promise((r) => setTimeout(r));
  }
  async breaks() {
    this.refuse?.(new Error("no connection"));
    await new Promise((r) => setTimeout(r));
  }
}

let time: FakeTime, player: FakePlayer, session: ReviewSession;
let notices: Notice[];
const marks = () => [...session.state.get().marks];
const heard = () => [...session.state.get().heard];

beforeEach(() => {
  time = new FakeTime();
  player = new FakePlayer();
  notices = [];
  session = new ReviewSession(
    [word(1), word(2), word(3)],
    player,
    { pause: 1.5, speed: 1, late: 0.4 },
    undefined,
    (n) => notices.push(n),
    time,
  );
});

describe("play", () => {
  it("goes through all words, with a pause after each", async () => {
    session.play();
    await player.end();
    expect(session.state.get().phase).toBe("gap");
    time.wait(1400);
    expect(player.played).toEqual(["w1"]);
    time.wait(100);
    await player.end();
    time.wait(1500);
    await player.end();
    expect(session.state.get().phase).toBe("end");
    expect(heard()).toEqual(["w1", "w2", "w3"]);
  });

  it("counts a word as heard only if it played to the end", () => {
    session.play();
    session.next();
    session.pause();
    expect(heard()).toEqual([]);
    expect(session.state.get().phase).toBe("paused");
  });

  it("goes on with the next word after a pause between two words", async () => {
    session.play();
    await player.end();
    session.toggle();
    time.wait(5000);
    session.toggle();
    expect(player.played).toEqual(["w1", "w2"]);
  });

  it("plays the word again after a pause in the middle of it", () => {
    session.play();
    session.toggle();
    session.toggle();
    expect(player.played).toEqual(["w1", "w1"]);
  });

  it("stops without a connection", async () => {
    session.play();
    await player.breaks();
    expect(session.state.get().phase).toBe("paused");
    expect(notices).toEqual([{ kind: "offline" }]);
  });
});

describe("marks", () => {
  const second = async () => {
    session.play();
    await player.end();
    time.wait(1500); // the second word starts
  };

  it("marks the word before if the tap comes in the first 0.4 seconds", async () => {
    await second();
    time.wait(300);
    session.markCurrent();
    expect(marks()).toEqual(["w1"]);
    expect(notices[0]).toMatchObject({ before: true });
    session.moveMark(1); // "No, this one"
    expect(marks()).toEqual(["w2"]);
  });

  it("marks the current word later, or in the pause after it", async () => {
    await second();
    time.wait(500);
    session.markCurrent();
    expect(marks()).toEqual(["w2"]);
    session.markCurrent();
    expect(marks()).toEqual([]);
    await player.end();
    session.markCurrent();
    expect(marks()).toEqual(["w2"]);
  });

  it("does not move the mark if the person started the word", () => {
    session.play(1);
    time.wait(100);
    session.markCurrent();
    expect(marks()).toEqual(["w2"]);
  });

  it("back plays the word before and keeps the mark, also just after it", async () => {
    await second();
    time.wait(500);
    session.markCurrent();
    session.back();
    expect(marks()).toEqual(["w2"]);
    expect(player.played).toEqual(["w1", "w2", "w1"]);
  });

  it("moves the mark to the word before only when the person asks", async () => {
    await second();
    time.wait(500);
    session.markCurrent();
    session.moveMark(-1); // "No, the one before"
    expect(marks()).toEqual(["w1"]);
  });

  it("goes on with the same state after a reload", () => {
    session.play(1);
    session.toggleMark(0);
    const next = new ReviewSession(
      [word(1), word(2), word(3)],
      player,
      undefined,
      JSON.parse(JSON.stringify(session.progress)) as typeof session.progress,
    );
    expect(next.word?.id).toBe("w2");
    expect([...next.state.get().marks]).toEqual(["w1"]);
  });
});

describe("selection", () => {
  const review: Review = {
    locale: "es_es",
    concepts: {
      c1: { text: "the first", priority: "1" },
      c2: { text: "Café" },
    },
    decks: { en_es: ["w1", "w3"] },
    words: [
      word(1, { checked: ["word", "audio"] }),
      word(2, { checked: ["word"] }),
      word(3, {
        issues: [{ id: "i", kind: "audio", text: "", state: "open" }],
      }),
      word(4, {
        issues: [{ id: "i", kind: "audio", text: "", state: "replaced" }],
      }),
      { ...word(5, { checked: ["word"] }), audio: "" },
    ],
  };
  const ids = (words: ReviewWord[]) => words.map((w) => w.id);

  it("starts with the words that nobody checked", () => {
    expect(ids(selectWords(review, "open"))).toEqual(["w2", "w4"]);
    expect(ids(selectWords(review, "all"))).toHaveLength(5);
    expect(ids(selectWords(review, "again"))).toEqual(["w4"]);
  });

  it("keeps words of the last visit", () => {
    const progress = { current: "", heard: ["w1"], marks: [] };
    expect(ids(selectWords(review, "open", progress))).toContain("w1");
  });

  it("filters by deck, importance and text", () => {
    const found = (change: object) =>
      ids(filterWords(review.words, review, { ...NO_FILTER, ...change }));
    expect(found({})).toHaveLength(5);
    expect(found({ deck: "en_es" })).toEqual(["w1", "w3"]);
    expect(found({ deck: "gone" })).toEqual([]);
    expect(found({ priority: "1" })).toEqual(["w1"]);
    expect(found({ sound: "with" })).toEqual(["w1", "w2", "w3", "w4"]);
    expect(found({ sound: "without" })).toEqual(["w5"]);
    expect(isSoundMixed(review)).toBe(true);
    expect(isSoundMixed({ ...review, words: [word(1)] })).toBe(false);
    expect(found({ query: " cafe " })).toEqual(["w2"]);
    expect(found({ query: "WORD 4" })).toEqual(["w4"]);
    expect(found({ query: "first", deck: "en_es" })).toEqual(["w1"]);
  });

  it("keeps the place and the other words while a filter is on", () => {
    const before = { current: "w4", heard: ["w1", "w4"], marks: ["w5"] };
    const words = [word(1), word(2)];
    expect(startOf(words, before)?.current).toBe("w2");
    const now = { current: "w2", heard: ["w2"], marks: ["w1"] };
    expect(mergeProgress(before, words, now)).toEqual({
      current: "w4",
      heard: ["w4", "w2"],
      marks: ["w5", "w1"],
    });
  });
});

it("starts again at the words that the reviewer did not confirm", async () => {
  session.play();
  await player.end();
  time.wait(1500);
  await player.end();
  session.pause();
  expect(heard()).toEqual(["w1", "w2"]);
  session.dismiss(["w2", "w1"]);
  expect(session.progress).toEqual({ current: "w1", heard: [], marks: [] });
  session.play(2);
  expect(session.progress.current).toBe("w3");
});

it("confirms the word for all concepts, the audio, and the IPA only on request", () => {
  const w = word(1, { concepts: ["c1", "c2"], ipa: "/a/", audio_old: true });
  const aspects = (ipa: boolean) => confirmOps(w, ipa).map((o) => o.aspect);
  expect(aspects(false)).toEqual(["word", "word", "audio"]);
  expect(aspects(true)).toEqual(["word", "word", "audio", "ipa"]);
  expect(confirmOps(w, false)[2]).toMatchObject({
    value: '["word 1","1.mp3"]',
    still_right: true,
  });
  expect(confirmOps({ ...w, ipa_old: true }, true)).toHaveLength(3);
});

it("makes groups", () => {
  expect(groups([1, 2, 3], 2)).toEqual([[1, 2], [3]]);
});

describe("the summary at the end", () => {
  it("still counts the marked words that are finished, and undo marks them again", async () => {
    session.play();
    await player.end();
    session.markCurrent();
    const changes = ["change 1"];
    session.handle([word(1)], "sent", changes);
    expect(marks()).toEqual([]);
    expect(heard()).toEqual([]);
    expect(session.state.get().handled).toHaveLength(1);

    const again = session.restore(changes);
    expect(marks()).toEqual(["w1"]);
    expect(heard()).toEqual(["w1"]);
    expect(session.state.get().handled).toEqual([]);

    again();
    expect(marks()).toEqual([]);
    expect(heard()).toEqual([]);
    expect(session.state.get().handled).toMatchObject([{ result: "sent" }]);
    session.restore(changes); // and back once more
    expect(marks()).toEqual(["w1"]);
  });

  it("brings back a mark that somebody took back, until there is a new mark", () => {
    session.toggleMark(0);
    session.toggleMark(1);
    session.undoMark();
    session.undoMark();
    expect(marks()).toEqual([]);
    expect(session.redoMark()).toMatchObject([
      { word: { id: "w1" }, marked: true },
    ]);
    expect(marks()).toEqual(["w1"]);
    session.toggleMark(2);
    expect(session.redoMark()).toEqual([]);
    expect(session.undoMark()).toMatchObject([
      { word: { id: "w3" }, marked: false },
    ]);
    expect(marks()).toEqual(["w1"]);
  });

  it("brings back a mark that was a mistake", async () => {
    session.play();
    await player.end();
    session.markCurrent();
    const changes: string[] = [];
    session.right(word(1), changes);
    expect(marks()).toEqual([]);
    expect(heard()).toEqual(["w1"]); // it can be confirmed
    expect(session.canUndoMark).toBe(false);
    session.restore(changes);
    expect(marks()).toEqual(["w1"]);
    expect(session.state.get().handled).toEqual([]);
  });

  it("a confirmed word is not in the list of marked words", () => {
    session.right(word(1), []);
    session.done(["w1"]);
    expect(session.state.get().handled).toEqual([]);
    session.bringBack(["w1"]);
    expect(heard()).toEqual(["w1"]);
    expect(marks()).toEqual([]);
  });

  it("starts again when the review goes on", () => {
    session.handle([word(1)], "corrected", ["change 1"]);
    session.forgetHandled();
    expect(session.state.get().handled).toEqual([]);
  });
});

describe("which words", () => {
  const ipa = { ipa: "/x/" };
  const words = [
    word(1),
    word(2, { checked: ["word"], changed: ["audio"] }),
    word(3, { checked: ["word", "audio"], people: 1, ...ipa }),
    word(4, { checked: ["word", "audio"], people: 1, mine: true }),
    word(5, { checked: ["word", "audio"], people: 2 }),
    word(6, { checked: ["word", "audio"], changed: ["ipa"], ...ipa }),
  ];
  const review: Review = { locale: "es_es", words, concepts: {}, decks: {} };
  const ids = (...args: [Parameters<typeof selectWords>[1], boolean?]) =>
    selectWords(review, args[0], undefined, args[1]).map((w) => w.id);

  it("a new IPA comes back only for people who can read it", () => {
    expect(ids("open")).toEqual(["w1", "w2"]);
    expect(ids("open", true)).toEqual(["w1", "w2", "w6"]);
  });
  it("only the audio, only the IPA, or a second check", () => {
    expect(ids("audio")).toEqual(["w2"]);
    expect(ids("ipa")).toEqual(["w3", "w6"]);
    expect(ids("second")).toEqual(["w3"]);
  });
});
