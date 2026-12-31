import { expect, test } from "@playwright/test";
import { info, signIn } from "./helpers";

test("our list of a dropdown works with the mouse", async ({ page }) => {
  await signIn(page, info().admins[1]!);
  await page.goto("/changes");
  const what = page.getByRole("combobox", { name: "What" });
  const list = page.getByRole("listbox", { name: "What" });
  await what.click();
  await expect(list.getByRole("option", { selected: true })).toHaveCount(1);
  await list.getByRole("option").nth(1).click();
  await expect(list).toBeHidden();
  await expect(what).toHaveValue("changes");
  await expect(page).toHaveURL(/changes/);
  await what.click();
  await what.click(); // a second click closes it
  await expect(list).toBeHidden();
  await what.click();
  await page.getByRole("heading", { name: "Changes", exact: true }).click();
  await expect(list).toBeHidden();
});

test("our list of a dropdown works with the keyboard", async ({ page }) => {
  await signIn(page, info().admins[1]!);
  await page.goto("/changes");
  const what = page.getByRole("combobox", { name: "What" });
  const list = page.getByRole("listbox", { name: "What" });
  await what.focus();
  await page.keyboard.press("Space");
  await expect(list).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(list).toHaveAttribute("aria-activedescendant", /-1$/);
  await page.keyboard.press("Escape"); // no change
  await expect(list).toBeHidden();
  await expect(what).toHaveValue("");
  await expect(what).toBeFocused();
  await page.keyboard.press("Alt+ArrowDown");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(what).toHaveValue("changes");
  await expect(what).toBeFocused();

  const language = page.getByRole("combobox", { name: "Language" });
  await language.focus();
  await page.keyboard.press("Enter");
  await page.keyboard.type("sp");
  await page.keyboard.press("Tab"); // chooses, and goes to the next field
  await expect(language).toHaveValue("es_es");
  await expect(what).toBeFocused();
});

test("our list of a dropdown works in a dialog", async ({ page }) => {
  await signIn(page, info().admins[1]!);
  await page.goto("/decks");
  await page.getByRole("button", { name: "New deck" }).click();
  const dialog = page.getByRole("dialog");
  const speak = dialog.getByLabel("Learners speak");
  await speak.click();
  const list = page.getByRole("listbox");
  await expect(list).toBeVisible();
  await page.keyboard.press("Escape"); // only the list
  await expect(list).toBeHidden();
  await expect(dialog).toBeVisible();
  await speak.click();
  await list.getByRole("option", { name: "Spanish" }).click();
  await expect(speak.locator("option:checked")).toHaveText("Spanish");
});
