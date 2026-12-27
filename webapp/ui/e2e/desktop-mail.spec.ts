import { expect, test } from "@playwright/test";
import { info, mailTo, saved, signIn } from "./helpers";

const linkIn = (text: string) => /http\S+\/login#\S+/.exec(text)?.[0] ?? "";

test.describe("a browser in German", () => {
  test.use({ locale: "de-DE" });
  test("confirm an address, then sign in with a link by e-mail", async ({
    page,
  }) => {
    const address = "dieter@example.org";
    await signIn(page, info().german);
    await page.goto("/profile");
    const form = page.locator("form", {
      has: page.locator("input[type=email]"),
    });
    await form.getByLabel("E-Mail-Adresse").fill(address);
    await form.getByRole("button", { name: "Speichern" }).click();

    const confirm = await mailTo(page, address, "bestätigen");
    expect(confirm.Subject).toBe("AnkiLangs: E-Mail-Adresse bestätigen");
    await page.goto(linkIn(confirm.Text));
    await expect(page.getByText(`${address} für dein Konto`)).toBeVisible();
    await page.getByRole("button", { name: "Ja, weiter" }).click();
    await page.goto("/profile");
    await expect(page.getByText(`Deine Adresse: ${address}`)).toBeVisible();
    await page.getByRole("button", { name: "Abmelden" }).click();
    await page.waitForURL("**/login");

    await page.getByLabel("E-Mail-Adresse").fill(address);
    await page.getByRole("button", { name: "Link schicken" }).click();
    await expect(page.getByRole("alert")).toContainText(
      "E-Mail mit einem Link",
    );
    const signInMail = await mailTo(page, address, "anzumelden");
    await page.goto(linkIn(signInMail.Text));
    await page.getByRole("button", { name: "Start" }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Deutsch");
  });
});

test("an unknown address gets the same answer, and no e-mail", async ({
  page,
}) => {
  await page.goto("/login");
  await page.getByLabel("E-mail address").fill("nobody@example.org");
  await page.getByRole("button", { name: "Send me a link" }).click();
  await expect(page.getByRole("alert")).toContainText(
    "If we know this address",
  );
  const found = await page.request.get(
    `${info().mail}/api/v1/search?query=to:nobody@example.org`,
  );
  expect(((await found.json()) as { messages: unknown[] }).messages).toEqual(
    [],
  );
});

test("the admin gets an e-mail about a comment", async ({ page }) => {
  await signIn(page, info().reviewers[5]!);
  await page.goto("/decks/en_to_es_625");
  await page.getByRole("button", { name: /^Comment/ }).click();
  await page
    .getByLabel("Your comment for the admin")
    .fill("This sounds like a robot");
  await page.getByRole("button", { name: "Send" }).click();
  await saved(page);
  const mail = await mailTo(page, info().admin_mail, "sounds like a robot");
  expect(mail.Text).toContain("Ana 5");
});
