import { expect, test } from "@playwright/test";
import { info, saved, signIn } from "./helpers";

test("deck review: a hint for all decks, then the next card", async ({
  page,
}) => {
  await signIn(page, info().reviewers[3]!);
  await page.goto("/decks");
  await page.getByRole("link", { name: /English → Spanish/ }).click();
  await page.getByLabel("Search").fill("heaven");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "heaven ↔ el cielo",
  );
  const reading = page.getByRole("region", { name: "Reading" });
  await expect(reading.getByText("el cielo", { exact: true })).toBeVisible();
  await reading.getByRole("button", { name: "Edit hint" }).click();
  await reading.getByRole("textbox").fill("where gods live");
  await expect(reading.getByLabel("For all decks from English")).toBeChecked();
  await reading.getByRole("button", { name: "Save" }).click();
  await expect(reading.getByText("where gods live")).toBeVisible();
  await page.keyboard.press("c");
  await expect(page.getByText("No cards here.")).toBeVisible();
  await page.getByLabel("Filter").selectOption("all");
  await expect(page.getByText("checked", { exact: true })).toBeVisible();
  await saved(page);
  const history = (await (await page.request.get("/api/changes")).json()) as {
    title: string;
  }[];
  expect(history).toHaveLength(2);
});
