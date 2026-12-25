import { expect, test } from "@playwright/test";
import { info, saved, send, signIn } from "./helpers";

test("deck review: a hint for all decks, then the next card", async ({
  page,
}) => {
  await signIn(page, info().reviewers[3]!);
  await page.goto("/decks");
  await page
    .getByRole("link", { name: /English → Spanish · 625 words/ })
    .click();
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

test("table: edit with the keyboard, undo, and the panel of a concept", async ({
  page,
}) => {
  await signIn(page, info().admin);
  await page.goto("/table");
  await expect(page.getByText(/of \d+$/)).toBeVisible();
  await page.getByLabel("Search").fill("arbol");
  await page.keyboard.press("Enter");
  // English, German, Spanish
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  const cell = page.getByRole("gridcell", { selected: true });
  await expect(cell).toContainText("el árbol");
  await page.keyboard.press("Enter");
  await page.keyboard.type("el arbolito");
  await page.keyboard.press("Enter");
  await expect(cell).toContainText("el arbolito");
  await expect(cell).toContainText("old");
  await page.keyboard.press("u");
  await expect(cell).toContainText("el árbol");
  await saved(page);
  await expect(page.getByText("not saved")).toHaveCount(0);

  await page.keyboard.press("o");
  const panel = page.getByRole("dialog", { name: "the tree" });
  await panel.getByLabel("Description").fill("a plant");
  await page.keyboard.press("Enter");
  await expect(page.getByText("the tree: description")).toBeVisible();
  await saved(page);
  await page.keyboard.press("Escape");
  await expect(panel).toBeHidden();
});

test("split a concept, then merge it back", async ({ page }) => {
  await signIn(page, info().admin);
  await page.goto("/table");
  await expect(page.getByText(/of \d+$/)).toBeVisible();
  await page.keyboard.press("Control+k");
  await page.getByRole("combobox", { name: /Page, deck/ }).fill("the clock");
  await page.keyboard.press("Enter");
  const panel = page.getByRole("dialog", { name: "the clock" });
  await panel.getByRole("button", { name: "Split", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Split “the clock”" });
  await dialog
    .getByLabel("New concept", { exact: true })
    .fill("the wristwatch");
  await dialog
    .getByRole("group", { name: "el reloj" })
    .getByRole("button", { name: "new" })
    .click();
  await dialog.getByRole("button", { name: "Split" }).click();
  await expect(dialog).toBeHidden();
  await expect(panel.getByRole("group", { name: "Spanish" })).toContainText(
    "has no own word",
  );
  await panel.getByRole("button", { name: "Merge" }).click();
  await page.getByLabel("Which concept disappears?").fill("the wristwatch");
  await expect(page.getByText("become extra words")).toBeVisible();
  await page.getByRole("button", { name: "Merge", exact: true }).last().click();
  await expect(panel.getByLabel("Text, Spanish")).toHaveValue("el reloj");
});

test("invite a reviewer, and undo all their changes", async ({
  page,
  browser,
}) => {
  await signIn(page, info().admin);
  await page.goto("/accounts");
  await page.getByRole("button", { name: "Invite a reviewer" }).click();
  await page.getByLabel("Name", { exact: true }).fill("Bea");
  await page.getByLabel("French").check();
  await page.getByRole("button", { name: "Create the login link" }).click();
  const link = await page
    .getByRole("textbox", { name: "Login link" })
    .inputValue();
  await page.getByRole("button", { name: "Done" }).click();

  const other = await browser.newPage();
  await signIn(other, { id: "", link });
  const words = (await (
    await other.request.get("/api/words?locale=fr_fr&text=le%20chien")
  ).json()) as { id: string; ipa: string }[];
  await send(other, {
    op: "update_word",
    word: words[0]!.id,
    field: "ipa",
    value: "/nonsense/",
    old: words[0]!.ipa,
  });
  await other.close();

  await page.reload();
  await page
    .getByRole("listitem")
    .filter({ hasText: "Bea" })
    .getByRole("link", { name: "1 change" })
    .click();
  await expect(page.getByText("/nonsense/")).toBeVisible();
  await page.getByRole("button", { name: "Undo all" }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Undo all" })
    .click();
  await expect(page.getByText("1 change undone")).toBeVisible();
});
