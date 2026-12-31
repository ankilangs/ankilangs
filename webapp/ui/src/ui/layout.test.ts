import { expect, test } from "vitest";
import { readLayout, SIDE } from "./layout";

const standard = { side: 352, card: 1 };

test("without saved sizes, or with broken ones, the standard sizes count", () => {
  for (const text of [null, "", "{", "null", "3", '{"side":"x","card":null}'])
    expect(readLayout(text)).toEqual(standard);
});

test("the sizes stay possible to use", () => {
  expect(readLayout('{"side":5000,"card":0}')).toEqual({
    side: SIDE.max,
    card: 0.5,
  });
  expect(readLayout('{"card":0.8}')).toEqual({ ...standard, card: 0.8 });
});
