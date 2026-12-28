import { beforeEach, expect, test } from "vitest";
import { messages, toast } from "./toast";

const texts = () => messages.get().map((m) => m.text);
const undo: [string, () => void] = ["Undo", () => undefined];

beforeEach(() => messages.set([]));

test("messages stack, the newest first, and never more than three", () => {
  for (const text of ["a", "b", "c", "d"]) toast(text);
  expect(texts()).toEqual(["d", "c", "b"]);
});

test("the same message shows once, but each action stays", () => {
  toast("saved", undo);
  toast("off");
  toast("saved", undo);
  toast("off");
  expect(texts()).toEqual(["off", "saved", "saved"]);
});

test("a message replaces the one in its slot", () => {
  toast("marked: a", undo, "listen");
  toast("other");
  toast("marked: b", undo, "listen");
  expect(texts()).toEqual(["marked: b", "other"]);
});
