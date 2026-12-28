import { expect, test } from "@playwright/test";
import { invite, LANGUAGES, open, shoot, start, text } from "./helpers";

for (const language of LANGUAGES) {
  const t = (english: string) => text(language, english);

  test(`first visit and review, ${language.code}`, async ({ browser }) => {
    const link = await invite(language);
    const { page, context } = await open(browser, language);
    const button = (english: string) =>
      page.getByRole("button", { name: t(english), exact: true });

    await page.goto(link);
    await expect(button("Start")).toBeVisible();
    await shoot(page, "app/start/login", language);
    await button("Start").click();
    await expect(button("Accept and continue")).toBeVisible();
    await shoot(page.locator("main"), "app/start/welcome", language);
    await page.getByRole("checkbox").last().check();
    await button("Accept and continue").click();

    const begin = page.locator("main:has(details.choose) .btn.primary.large");
    await expect(begin).toBeVisible();
    await shoot(page, "app/listen/start", language);

    await begin.click();
    const lines = page.locator(".stream li");
    await expect(lines.nth(5)).toHaveClass(/now/, { timeout: 40_000 });
    await lines.nth(3).locator(".line").tap();
    await expect(lines.nth(3)).toHaveClass(/marked/);
    await button("Pause").click();
    // The message about the mark would cover the words.
    await expect(page.locator(".toast")).toHaveCount(0, { timeout: 20_000 });
    await shoot(page, "app/listen/listen", language);

    await button("Stop").click();
    await expect(button("The sound")).toBeVisible();
    await shoot(page, "app/listen/wrong", language);
    await button("The sound").click();
    await button("Record it").click();
    await page.waitForTimeout(1500);
    await button("Recording. Say the word, then tap here").click();
    await expect(button("Use it")).toBeEnabled();
    await shoot(page, "app/listen/record", language);
    await button("Cancel").click();
    await button("Cancel").click();
    await button("Nothing, it is right").click();
    await expect(
      page.getByRole("button", {
        name: start(language, "Yes, confirm the {n}"),
      }),
    ).toBeVisible();
    await shoot(page, "app/listen/confirm", language);
    await context.close();
  });
}
