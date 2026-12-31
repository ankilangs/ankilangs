import { beforeEach, expect, test, vi } from "vitest";
import { OfflineError } from "../lib/api";
import {
  clearMessages,
  message,
  problems,
  redoLast,
  toast,
  toastError,
  toastUndo,
  undoLast,
} from "./toast";

const text = () => message.get()?.text;
const done = () => new Promise((r) => setTimeout(r));
let undone: string[];
let redone: string[];
const change = (name: string) =>
  toastUndo(
    name,
    () => Promise.resolve(undone.push(name)),
    () => Promise.resolve(redone.push(name)),
  );

beforeEach(() => {
  clearMessages();
  problems.set([]);
  undone = [];
  redone = [];
});

test("only the last message shows", () => {
  toast("a");
  toast("b");
  expect(text()).toBe("b");
});

test("undo goes back step by step, also after another message", async () => {
  change("a");
  change("b");
  toast("speed");
  undoLast();
  await done();
  expect(text()).toBe("Undone: b");
  undoLast();
  await done();
  expect(undone).toEqual(["b", "a"]);
  undoLast();
  expect(text()).toMatch(/^Nothing to undo/);
});

test("after a short message, the last undo is there again", () => {
  vi.useFakeTimers();
  change("a");
  toast("speed");
  expect(text()).toBe("speed");
  vi.advanceTimersByTime(5000);
  expect(text()).toBe("a");
  vi.advanceTimersByTime(60_000);
  expect(text()).toBe("a");
  vi.useRealTimers();
});

test("a button for the next moment goes away too", () => {
  vi.useFakeTimers();
  toast("Marked: a", ["No, the one before", () => undefined], false);
  vi.advanceTimersByTime(4900);
  expect(text()).toBe("Marked: a");
  vi.advanceTimersByTime(200);
  expect(message.get()).toBeNull();
  vi.useRealTimers();
});

test("two clicks on the button undo only one change", async () => {
  change("a");
  change("b");
  const press = message.get()!.action![1];
  press();
  press();
  await done();
  expect(undone).toEqual(["b"]);
});

test("redo goes forward step by step, until there is a new change", async () => {
  change("a");
  change("b");
  undoLast();
  await done();
  message.get()!.action![1](); // the button "Redo"
  await done();
  expect(redone).toEqual(["b"]);
  expect(text()).toBe("b");
  undoLast();
  await done();
  undoLast();
  await done();
  redoLast();
  await done();
  redoLast();
  await done();
  expect(redone).toEqual(["b", "a", "b"]);
  undoLast();
  await done();
  change("c");
  redoLast();
  expect(text()).toMatch(/^Nothing to redo/);
});

test("after another page, there is nothing to undo", () => {
  change("a");
  clearMessages();
  undoLast();
  expect(undone).toEqual([]);
});

test("without a connection, the undo is still possible", async () => {
  let online = false;
  toastUndo(
    "a",
    () => {
      if (!online) return Promise.reject(new OfflineError());
      return Promise.resolve(undone.push("a"));
    },
    () => Promise.resolve(),
  );
  undoLast();
  await done();
  expect(problems.get()).toHaveLength(1);
  online = true;
  undoLast();
  await done();
  expect(undone).toEqual(["a"]);
});

test("a problem shows once and stays", () => {
  toastError(new Error("broken"));
  toastError(new Error("broken"));
  toast("other");
  expect(problems.get()).toEqual(["broken"]);
});
