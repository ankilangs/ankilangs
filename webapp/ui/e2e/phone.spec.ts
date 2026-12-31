import { expect, test, type Locator } from "@playwright/test";
import { info, saved, signIn } from "./helpers";

/** The word of a line, without its IPA */
const wordOf = (line: Locator): Promise<string> =>
  line.locator(".text").evaluate((e) => e.firstChild?.textContent ?? "");

test("login link → listen → mark → record → confirm", async ({ page }) => {
  const reviewer = info().reviewers[0]!;
  await page.goto(reviewer.link);
  await expect(
    page.getByRole("link", { name: "What is this app for?" }),
  ).toHaveAttribute("href", "https://ankilangs.org/app/");
  await page.getByRole("button", { name: "Start" }).click();
  await expect(page.getByLabel("English", { exact: true })).toBeChecked();
  await page.getByLabel("Name for the credits").fill("Ana M.");
  const accept = page.getByRole("button", { name: "Accept and continue" });
  await accept.click();
  await expect(accept).toBeVisible(); // not without the checkbox
  await page.getByLabel("I have the right to share them").check();
  await accept.click();

  // Nothing plays before the reviewer wants it.
  await page.getByRole("button", { name: /^Start \(/ }).click();
  const lines = page.locator(".stream li");
  await expect(page.getByRole("button", { name: "Pause" })).toBeVisible();
  await expect(lines.nth(2)).toHaveClass(/now/, { timeout: 15_000 });
  const second = lines.nth(1);
  const text = await wordOf(second);
  await second.locator(".line").tap();
  await expect(second).toHaveClass(/marked/);
  await expect(lines.nth(3)).toHaveClass(/now/, { timeout: 15_000 });
  await page.getByRole("button", { name: /^Stop/ }).click();

  await expect(page.locator(".head .word")).toHaveText(text);
  await page.getByRole("button", { name: "Record the word" }).click();
  await page.getByRole("button", { name: "Record it" }).click();
  await page.waitForTimeout(1500);
  await page.getByRole("button", { name: /Recording/ }).click();
  await page.getByRole("button", { name: "Use it" }).click();

  await expect(page.getByText("heard, 1 marked")).toBeVisible();
  await expect(
    page.getByRole("region", { name: "Your marked words" }),
  ).toContainText(`${text}corrected`);
  await page.getByRole("button", { name: /Yes, confirm/ }).click();
  await expect(page.getByText(/Thank you! \d+ words confirmed/)).toBeVisible();
  await saved(page);

  await expect(page.getByText("not saved")).toHaveCount(0);
  const changes = (await (await page.request.get("/api/changes")).json()) as {
    title: string;
  }[];
  expect(changes.map((c) => c.title)).toEqual([
    expect.stringMatching(/words checked/),
    `New recording: ${text}`,
  ]);
  await page.getByRole("button", { name: "Finish" }).click();
  await expect(page.getByText(/[1-9]\d* of \d+ words checked/)).toBeVisible();
});

test("corrections survive a lost connection and a reload", async ({
  page,
  context,
}) => {
  await signIn(page, info().reviewers[1]!);
  await page.goto("/review/es_es");
  await page.getByRole("button", { name: /^Start/ }).click();
  const line = page.locator(".stream li").nth(3);
  await line.locator(".line").tap();
  const old = await wordOf(line);
  await page.getByRole("button", { name: /^Stop/ }).click();
  await context.setOffline(true);
  await page
    .getByRole("button", { name: "With a comment: It does not fit" })
    .click();
  await page.getByLabel(/Why does it not fit/).fill("only for animals");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByText("1 change waiting")).toBeVisible();
  await context.setOffline(false);
  await page.reload();
  await saved(page);
  const issues = (await (await page.request.get("/api/issues")).json()) as {
    word_text: string;
    text: string;
  }[];
  expect(issues).toMatchObject([{ word_text: old, text: "only for animals" }]);
});

test("a corrected text asks for which meaning", async ({ page }) => {
  await signIn(page, info().reviewers[2]!);
  await page.goto("/review/es_es");
  await page.getByRole("button", { name: /^Start/ }).click();
  const cielo = page.locator(".stream li", { hasText: "el cielo" });
  await cielo.locator(".line").tap();
  await page.getByRole("button", { name: /^Stop/ }).click();
  await page.getByRole("button", { name: "The text" }).click();
  await page.getByLabel("Correct text").fill("el paraíso");
  const save = page.getByRole("button", { name: "Save", exact: true });
  await save.click();
  // "Cancel" keeps what the person wrote.
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Cancel" })
    .click();
  await expect(page.getByLabel("Correct text")).toHaveValue("el paraíso");
  await save.click();
  await page.getByRole("button", { name: /Only for/ }).click();
  // No question about the audio: the next step comes at once.
  await page.getByRole("button", { name: "Undo: el cielo" }).click();
  await expect(page.getByText("1 marked word")).toBeVisible();
  await saved(page);
  const words = await page.request.get(
    "/api/words?locale=es_es&text=el%20cielo",
  );
  expect(((await words.json()) as { labels: string[] }[])[0]?.labels).toEqual([
    "heaven",
    "the sky",
  ]);
});

test("a typing error keeps its audio, in one step", async ({ page }) => {
  await signIn(page, info().reviewers[9]!);
  await page.goto("/review/es_es");
  await page.getByRole("button", { name: /^Start/ }).click();
  const line = page.locator(".stream li", { hasText: "the chair" });
  await line.locator(".line").tap();
  await page.getByRole("button", { name: /^Stop/ }).click();
  await page.getByRole("button", { name: "The text" }).click();
  const input = page.getByLabel("Correct text");
  const old = await input.inputValue();
  await input.fill(`${old}x`);
  await page.getByLabel("The audio is right for the new text").check();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(
    page.getByRole("region", { name: "Your marked words" }),
  ).toContainText("corrected");
  await saved(page);
  const titles = async () => {
    const answer = await page.request.get("/api/changes");
    return ((await answer.json()) as { title: string }[]).map((c) => c.title);
  };
  expect(await titles()).toEqual([
    `Audio of ${old}x is right`,
    `${old} → ${old}x`,
  ]);
  await page.getByRole("button", { name: `Undo: ${old}` }).click();
  await expect(page.getByText("1 marked word")).toBeVisible();
  await saved(page);
});

test("leave marked words to the admin, with a comment", async ({ page }) => {
  await signIn(page, info().reviewers[8]!);
  await page.goto("/review/es_es");
  await page.getByRole("button", { name: /^Start/ }).click();
  const lines = page.locator(".stream li");
  await expect(lines.nth(2)).toHaveClass(/now/, { timeout: 15_000 });
  await page.waitForTimeout(500);
  await page.getByRole("button", { name: "Wrong", exact: true }).click();
  await lines.nth(0).locator(".line").tap();
  await page.getByRole("button", { name: /^Stop/ }).click();

  // The message about the last mark would change it here.
  await expect(page.getByRole("button", { name: /No, th/ })).toHaveCount(0);
  await page.getByRole("button", { name: "With a comment: I do not" }).click();
  const note = page.getByLabel(/What should the admin know/);
  await note.fill("sounds odd");
  await note.press("Enter");
  // A double tap must not answer for the next word too. One tap sends it.
  await expect(page.getByText("Marked word 2 of 2")).toBeVisible();
  const sound = page.getByRole("button", { name: "The sound", exact: true });
  await sound.dispatchEvent("click", { detail: 2 });
  await expect(page.getByText("Marked word 2 of 2")).toBeVisible();
  await sound.click();
  await expect(page.getByText(/heard, 2 marked/)).toBeVisible();
  await expect(page.getByText("sent to the admin")).toHaveCount(2);
  await saved(page);
  const issues = (await (await page.request.get("/api/issues")).json()) as {
    text: string;
  }[];
  expect(issues.map((i) => i.text).sort()).toEqual(["", "sounds odd"]);
});

test("only listen, and choose the words", async ({ page }) => {
  await signIn(page, info().reviewers[6]!);
  await page.goto("/review/es_es");
  await page.getByRole("button", { name: /^Start/ }).click();
  const lines = page.locator(".stream li");
  await expect(lines.first().locator(".ipa")).toBeVisible();
  await expect(lines.nth(2)).toHaveClass(/now/, { timeout: 15_000 });
  await page.getByRole("button", { name: /^Stop/ }).click();
  await page.getByRole("button", { name: "No, don't confirm" }).click();
  await expect(page.getByText("Nothing to confirm.")).toBeVisible();
  await page.getByRole("button", { name: "Finish" }).click();

  await expect(page.getByText("From your last visit")).toBeHidden();
  await expect(page.getByLabel(/^Deck/)).toBeHidden();
  await page.getByText("Choose the words").click();
  await page
    .getByLabel(/^Deck/)
    .selectOption({ label: "English → Spanish · 625 words" });
  await page.getByLabel("How important").selectOption("2");
  await page.getByLabel("Search").fill("cielo");
  await page.getByRole("button", { name: /^Start \(\s*1 word,/ }).click();
  await expect(lines).toHaveCount(1);
  await expect(lines).toContainText("el cielo");

  await page.reload();
  await page.getByRole("button", { name: /^(Start|Go on)/ }).click();
  // All words again, from the start. Another test can confirm the first ones now.
  await expect(lines.first()).toHaveClass(/now/);
  expect(await lines.count()).toBeGreaterThan(50);
});

test("a long name of a deck does not move the buttons out", async ({
  page,
}) => {
  await signIn(page, info().admins[1]!);
  for (const deck of ["de_to_en_word_partners", "en_to_es_grammar"]) {
    await page.goto(`/decks/${deck}`);
    await expect(page.getByRole("button", { name: "List" })).toBeInViewport({
      ratio: 1,
    });
    await expect(page.locator(".decktitle span").last()).toBeInViewport({
      ratio: 1,
    });
    const width = await page.evaluate(
      () => document.documentElement.scrollWidth - innerWidth,
    );
    expect(width).toBeLessThanOrEqual(0);
  }
});

test("a second tap closes a help text", async ({ page }) => {
  await page.goto("/decks/en_to_es_625");
  const button = page.getByRole("button", { name: "Help: Reading" });
  const tip = page.getByText(/The learner reads it/);
  await button.tap();
  await expect(tip).toBeVisible();
  await button.tap();
  await expect(tip).toBeHidden();
  await button.tap();
  await expect(tip).toBeVisible();
});

test("the start explains the steps, and Esc closes only the help text", async ({
  page,
}) => {
  await signIn(page, info().reviewers[3]!);
  await page.goto("/review/es_es");
  await page.getByRole("button", { name: "Help: how the review works" }).tap();
  const tip = page.getByText("You cannot break anything");
  await expect(tip).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(tip).toBeHidden();

  await page.getByRole("button", { name: /^Start/ }).click();
  await page.locator(".stream li").nth(3).locator(".line").tap();
  await page.getByRole("button", { name: /^Stop/ }).click();
  await page.getByRole("button", { name: "The text" }).click();
  await page.getByLabel("Correct text").fill("something new");
  await page
    .getByRole("button", { name: "Help: the audio after a correction" })
    .tap();
  const audio = page.getByText(/if the voice already says the new text/);
  await expect(audio).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(audio).toBeHidden();
  await expect(page.getByLabel("Correct text")).toHaveValue("something new");
});

test("Persian is from right to left", async ({ page }) => {
  await signIn(page, info().persian);
  await page.goto("/review/fa_ir");
  await page.getByRole("button", { name: /^Start/ }).click();
  await expect(page.locator(".stream .text").first()).toHaveAttribute(
    "dir",
    "rtl",
  );
  // The word starts where its IPA starts, not at the other side next to the meaning.
  const [word, ipa] = await page
    .locator(".stream .text")
    .first()
    .evaluate((text) => {
      const range = document.createRange();
      range.selectNodeContents(text.firstChild!);
      const inside = document.createRange();
      inside.selectNodeContents(text.querySelector(".ipa")!);
      return [range, inside].map((r) => r.getBoundingClientRect().left);
    });
  expect(Math.abs(word! - ipa!)).toBeLessThan(6);
});

test("a word without audio says so, and its row stays aligned", async ({
  page,
}) => {
  await signIn(page, info().reviewers[2]!);
  await page.route("**/api/review/es_es*", async (route) => {
    const response = await route.fetch();
    const review = (await response.json()) as { words: { audio?: string }[] };
    // The page has another order, so this makes some of its first words silent.
    review.words.forEach((word, i) => i % 2 && delete word.audio);
    await route.fulfill({ response, json: review });
  });
  await page.goto("/review/es_es");
  await expect(page.getByText(/without audio, only to read/)).toBeVisible();
  await page.getByRole("button", { name: /^Start/ }).click();
  const lines = page.locator(".stream li");
  const silent = lines.filter({ hasText: "no audio" }).first();
  const withSound = lines.filter({ hasNotText: "no audio" }).first();
  await expect(
    withSound.getByRole("button", { name: /^Play from/ }),
  ).toHaveCount(1);
  await expect(silent).toHaveClass(/now/, { timeout: 15_000 });
  await expect(
    page.getByText("This word has no audio. Read it."),
  ).toBeVisible();
  await page.getByRole("button", { name: "Pause" }).click();
  const ends = await lines
    .locator(".line")
    .evaluateAll((all) =>
      all.map((e) => Math.round(e.getBoundingClientRect().right)),
    );
  expect(new Set(ends).size).toBe(1);

  // Or only the words with audio, or only those without
  await page.reload();
  await page.getByRole("button", { name: "Leave them out" }).click();
  await expect(page.getByText(/without audio, only to read/)).toBeHidden();
  const start = page.getByRole("button", { name: /^(Start|Go on)/ });
  await start.click();
  await expect(lines.first()).toBeVisible();
  await expect(lines.filter({ hasText: "no audio" })).toHaveCount(0);
  await page.reload();
  await page.getByText("Choose the words").click();
  await page.getByLabel(/^Audio/).selectOption("without");
  await expect(page.getByText(/^These words have no audio/)).toBeVisible();
  await start.click();
  await expect(lines.first()).toBeVisible();
  await expect(lines.filter({ hasNotText: "no audio" })).toHaveCount(0);
});
