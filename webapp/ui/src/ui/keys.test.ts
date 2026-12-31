import { readdirSync, readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { KEYS } from "./keys";

const ROOT = `${import.meta.dirname}/..`;
const filesWith = (code: RegExp): string[] =>
  readdirSync(ROOT, { recursive: true, encoding: "utf8" })
    .filter((f) => /\.tsx?$/.test(f) && !f.includes("test"))
    .filter((f) => code.test(readFileSync(`${ROOT}/${f}`, "utf8")))
    .sort();

test("a key has one meaning", () => {
  const keys = Object.values(KEYS).flat();
  expect(keys.filter((key, i) => keys.indexOf(key) !== i)).toEqual([]);
});

test("no page has its own shortcuts", () => {
  expect(filesWith(/["']key(down|up|press)["']/)).toEqual([
    "ui/keys.ts",
    "ui/select.ts", // the usual keys of a list
  ]);
  expect(filesWith(/useGridKeys\(/)).toEqual(["admin/Table.tsx"]);
});

test("each action is used", () => {
  const code = filesWith(/useKeys\(/)
    .filter((f) => f !== "ui/keys.ts")
    .map((f) => readFileSync(`${ROOT}/${f}`, "utf8"))
    .join("\n");
  const unused = Object.keys(KEYS).filter(
    (action) => !new RegExp(`\\b${action}\\b["']?[:,]`).test(code),
  );
  expect(unused).toEqual([]);
});
