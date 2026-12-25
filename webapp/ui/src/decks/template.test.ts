import { expect, it } from "vitest";
import { render, withMedia } from "./template";

const fields = { Text: "el gato", Hint: "", Audio: "[sound:a.mp3]" };

it("fills fields and shows sections only if the field has a value", () => {
  const template =
    "{{#Text}}<b>{{Text}}</b>{{#Hint}}({{Hint}}){{/Hint}}{{/Text}}";
  expect(render(template, fields)).toBe("<b>el gato</b>");
  expect(render(template, { ...fields, Hint: "animal" })).toBe(
    "<b>el gato</b>(animal)",
  );
  expect(render("{{^Hint}}no hint{{/Hint}}", fields)).toBe("no hint");
  expect(render("{{#Hint}}{{#Text}}x{{/Text}}{{/Hint}}y", fields)).toBe("y");
});

it("shows sounds as buttons and finds pictures", () => {
  expect(render("{{Audio}}", fields)).toContain('data-sound="a.mp3"');
  expect(withMedia('<img src="al_cat.jpg">')).toBe(
    '<img alt="" src="/media/images/al_cat.jpg">',
  );
});
