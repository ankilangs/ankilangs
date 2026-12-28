import { expect, test, type Page } from "@playwright/test";
import { info, signIn } from "../e2e/helpers";
import {
  invite,
  LANGUAGES,
  open,
  shoot,
  signInAs,
  text,
  type Language,
} from "./helpers";

/** A deck for people who speak the language of the guide, and a word with two meanings in it */
const DECKS: Record<string, { deck: string; word: string }> = {
  en: { deck: "en_to_es_625", word: "nice" },
  de: { deck: "de_to_es_625", word: "alt" },
  es: { deck: "es_to_en_625", word: "bajo" },
  fr: { deck: "en_to_fr_625", word: "nice" },
};
const COMMENTS: Record<string, string> = {
  en: "This word also means something else.",
  de: "Das Wort bedeutet auch etwas anderes.",
  es: "Esta palabra también significa otra cosa.",
  fr: "Ce mot veut aussi dire autre chose.",
};
const COLUMNS = "en_us,de_de,es_es,fr_fr";

for (const language of LANGUAGES) {
  const t = (english: string) => text(language, english);
  const { deck, word } = DECKS[language.code]!;

  test(`without an account, ${language.code}`, async ({ browser }) => {
    const { page, context } = await open(browser, language);
    await page.goto("/decks");
    await expect(page.locator(".deckline").first()).toBeVisible();
    await shoot(page, "app/decks", language);

    await openCard(page, deck, word);
    const report = page.getByRole("button", { name: t("Report a mistake") });
    await expect(report).toBeVisible();
    await shoot(page, "app/report/card", language);
    await report.click();
    await shoot(page.getByRole("dialog"), "app/report/report", language);
    await context.close();
  });

  test(`cards and table, ${language.code}`, async ({ browser }) => {
    const link = await invite(language);
    const { page, context } = await open(browser, language);
    await signInAs(page, language, link, {
      show_answers: true,
      table_locales: COLUMNS,
    });
    await openCard(page, deck, word);
    await shoot(page, "app/cards/deck", language);
    await page
      .getByRole("button", { name: t("Edit hint") })
      .first()
      .click();
    const form = page.locator("form.panel");
    await shoot(form, "app/cards/hint", language);
    await form.getByRole("button", { name: t("Cancel") }).click();
    await page.getByRole("button", { name: t("Add a word") }).click();
    await shoot(page.getByRole("dialog"), "app/cards/add", language);
    await page.keyboard.press("Escape");

    await page.goto("/table");
    const column = 1 + COLUMNS.split(",").indexOf(language.locale);
    await page
      .locator(".gridrow:not(.headrow)")
      .nth(10)
      .locator(".cell")
      .nth(column)
      .click();
    await expect(
      page.getByRole("button", { name: t("Text is right") }),
    ).toBeVisible();
    await shoot(page, "app/table/table", language);

    await makeChanges(page, language);
    await page.goto("/changes");
    await expect(page.locator(".changes li").nth(2)).toBeVisible();
    await shoot(page, "app/table/history", language);
    await context.close();
  });
}

/** With the list of all words next to it, so not with the search */
async function openCard(page: Page, deck: string, word: string) {
  const answer = await page.request.get(`/api/decks/${deck}/cards`);
  const { notes } = (await answer.json()) as {
    notes: { id: string; source_text: string; hints: object }[];
  };
  const note = notes.find(
    (n) => n.source_text === word && Object.values(n.hints).some(Boolean),
  );
  if (!note) throw new Error(`No card with a hint: ${word}`);
  await page.goto(`/decks/${deck}?note=${note.id}`);
  await expect(page.getByRole("heading", { level: 1 })).toContainText(word);
}

/** Some typical work of a reviewer */
async function makeChanges(
  page: Page,
  { locale, code }: Language,
  from = 20,
): Promise<void> {
  const rows = (await (
    await page.request.get(`/api/review/${locale}?known=en_us`)
  ).json()) as { words: { id: string; text: string; concepts: string[] }[] };
  const [first, second, third] = rows.words.slice(from);
  if (!first || !second || !third) throw new Error("No words");
  const title = (id: string, title: string, ops: object[]) =>
    page.request.post("/api/changes", { data: { id, title, ops } });
  const id = () => `shots-${Math.random().toString(16).slice(2, 14)}`;
  for (const [name, op] of [
    [
      "1 word checked",
      {
        op: "confirm",
        aspect: "word",
        word: first.id,
        concept: first.concepts[0],
        value: first.text,
      },
    ],
    [
      `Audio is wrong: ${second.text}`,
      {
        op: "open_issue",
        kind: "audio",
        word: second.id,
        concept: "",
        text: "",
      },
    ],
    [
      `Comment on ${third.text}`,
      {
        op: "open_issue",
        kind: "concept",
        word: third.id,
        concept: third.concepts[0],
        text: COMMENTS[code],
      },
    ],
  ] as const) {
    const answer = await title(id(), name, [op]);
    if (!answer.ok()) throw new Error(await answer.text());
  }
}

// The pages for admins are in English, so all guides use the same pictures.
test("admin", async ({ browser }) => {
  const english = LANGUAGES[0]!;
  const { page, context } = await open(browser, english);
  await signIn(page, info().admin);
  await page.request.patch("/api/session", {
    data: { settings: { table_locales: COLUMNS } },
  });
  await page.goto("/accounts");
  await page.getByRole("button", { name: "Invite a reviewer" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Name", { exact: true }).fill("Ana");
  await dialog.getByLabel("Spanish").check();
  await shoot(dialog, "app/admins/invite", english);
  await page.keyboard.press("Escape");
  const keys = page.getByRole("region", { name: "API keys" });
  await keys.getByLabel("Name of the new key").fill("audio, laptop");
  await shoot(keys, "audio/key", english);

  const link = await invite(english);
  const other = await open(browser, english);
  await signInAs(other.page, english, link);
  await makeChanges(other.page, english, 30);
  await other.context.close();
  await page.goto("/changes");
  await expect(page.locator(".changes li").nth(2)).toBeVisible();
  await shoot(page, "app/admins/changes", english);

  await page.goto("/table?filter=comments");
  await expect(page.locator(".sheet .cell.marked").first()).toBeVisible();
  await page.getByRole("button", { name: "Next" }).click();
  await shoot(page, "app/admins/todo", english);

  await page.goto("/table");
  await page.getByLabel("Search").fill("the dog");
  await page.getByRole("rowheader", { name: "the dog" }).click();
  const spanish = page.getByRole("group", { name: "Spanish" });
  await spanish.getByTitle(/^Now: /).click();
  await page.locator("details.voice summary").click();
  await shoot(page.getByRole("dialog").last(), "audio/voice", english);
  await context.close();
});
