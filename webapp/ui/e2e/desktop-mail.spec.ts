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
    // Without this, the next page stops the request.
    await page.waitForURL((url) => url.pathname === "/");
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
  // Somebody without an account can ask for one.
  await page.getByRole("button", { name: "Write to us" }).click();
  await expect(page.getByLabel("Your message")).toBeVisible();
  await page.getByRole("button", { name: "Cancel" }).click();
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
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await saved(page);
  const mail = await mailTo(page, info().admin_mail, "sounds like a robot");
  expect(mail.Text).toContain("Ana 5");
});

test("a learner follows the link on a card and reports a mistake", async ({
  page,
  browser,
}) => {
  await page.goto("/n/en_to_es_625/c0002");
  await expect(page.getByRole("region", { name: "Reading" })).toBeVisible();
  await page.getByRole("button", { name: "Report a mistake" }).click();
  await page.getByLabel("What is wrong or missing?").fill("The hint is wrong");
  await page.getByLabel(/^How can we reach you/).fill("eve@example.org");
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await expect(page.getByText("An admin will read your message")).toBeVisible();

  const mail = await mailTo(page, info().admin_mail, "The hint is wrong");
  expect(mail.Text).toContain("eve@example.org");
  expect(mail.Text).toContain("/n/en_to_es_625/c0002");

  for (const text of ["Number 1", "Number 2", "Number 3"])
    await expect(async () => {
      const data = { deck: "en_to_es_625", note: "c0003", text, contact: "" };
      const answer = await page.request.post("/api/feedback", { data });
      expect(answer.status()).toBe(204);
    }).toPass();

  const admin = await (await browser.newContext()).newPage();
  await signIn(admin, info().admins[1]!);
  await admin.goto("/feedback");
  const list = admin.getByRole("main", { name: "Messages" });
  await expect(list).toContainText("The hint is wrong");
  await expect(list.getByRole("listitem")).toHaveCount(4);

  // A range with Shift, then all that the search finds.
  await list.getByLabel("Select: Number 3").check();
  await list.getByLabel("Select: Number 2").click({ modifiers: ["Shift"] });
  await admin.getByRole("button", { name: "Delete selected (2)" }).click();
  await admin.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(list.getByRole("listitem")).toHaveCount(2);
  await admin.getByLabel("Search").fill("hint");
  await admin.getByLabel("Select all 1").check();
  await admin.getByRole("button", { name: "Delete selected (1)" }).click();
  await admin.getByRole("button", { name: "Delete", exact: true }).click();
  await admin.getByLabel("Search").fill("");
  await expect(list.getByRole("listitem")).toHaveCount(1);
  await expect(list.getByRole("listitem")).toHaveText(/Number 1/);
  await admin.getByLabel("Select all 1").check();
  await admin.getByRole("button", { name: "Delete selected (1)" }).click();
  await admin.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(admin.getByText("No messages.")).toBeVisible();
  await admin.context().close();
});
