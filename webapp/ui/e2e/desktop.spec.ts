import { expect, test } from "@playwright/test";
import { info, saved, send, signIn } from "./helpers";

test("deck review: a hint for all decks, then the next card", async ({
  page,
}) => {
  await signIn(page, info().reviewers[3]!, true);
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
  await expect(
    reading.getByLabel("For all decks from this language: English"),
  ).toBeChecked();
  await reading.getByRole("button", { name: "Save" }).click();
  await expect(reading.getByText("where gods live")).toBeVisible();
  await page.keyboard.press("c");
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
  await signIn(page, info().admin, true);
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
  await signIn(page, info().admin, true);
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
  await signIn(page, info().admins[1]!);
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

test("sentence deck: edit, undo, comment, confirm, record", async ({
  page,
}) => {
  await signIn(page, info().reviewers[4]!, true);
  await page.goto("/decks");
  await page.getByRole("link", { name: /Grammar in Sentences/ }).click();
  const title = page.getByRole("heading", { level: 1 });
  await expect(title).toHaveText("Madrid es la capital de España.");
  await expect(page.getByRole("button", { name: "Delete" })).toHaveCount(0);

  await page.keyboard.press("e");
  const form = page.getByRole("form", { name: "Note" });
  const sentence = form.getByLabel("Sentence, Spanish");
  await sentence.fill("Lima es la capital de Perú.");
  await form.getByRole("button", { name: "Save" }).click();
  await expect(form.getByRole("alert")).toContainText("in braces");
  await sentence.fill("Lima {es} la capital de Perú.");
  await form.getByRole("button", { name: "Save" }).click();
  await expect(title).toHaveText("Lima es la capital de Perú.");
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(title).toHaveText("Madrid es la capital de España.");

  const card = page.getByRole("region", { name: "Gap" });
  await expect(card.locator("hr")).toHaveCount(1);
  await page.keyboard.press("h");
  await expect(card.getByText("…", { exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Comment", exact: true }).click();
  await page.getByLabel("Your comment for the admin").fill("Too easy");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByText("Too easy")).toBeVisible();

  await page.getByRole("button", { name: "Add audio" }).click();
  // The recorder gets the space key, not the button of the card.
  await page.keyboard.press("r");
  const live = page.getByRole("button", { name: /Recording/ });
  await expect(live).toBeVisible();
  await page.waitForTimeout(1200);
  await page.keyboard.press("Space");
  await expect(live).toBeHidden();
  await expect(page.getByText("Listen to it. Is it right?")).toBeVisible();
  await expect(page.getByRole("button", { name: "Use it" })).toBeEnabled();
  await page.keyboard.press("Space");
  await expect(page.getByText("Listen to it. Is it right?")).toBeVisible();
  await page.getByRole("button", { name: "Cancel" }).click();
  await page.getByRole("button", { name: /Record it/ }).click();
  await page.waitForTimeout(1200);
  await page.getByRole("button", { name: /Recording/ }).click();
  await page.getByRole("button", { name: "Use it" }).click();
  await expect(
    page.getByRole("button", { name: "Change audio" }),
  ).toBeVisible();

  await page.keyboard.press("c");
  await expect(title).toHaveText("La sopa está fría.");
  await saved(page);
  await page.reload();
  await expect(title).toHaveText("La sopa está fría.");

  // Only the message about the last confirmation stays.
  await page.keyboard.press("c");
  await expect(page.getByText("Checked: La sopa está fría.")).toBeVisible();
  await page.keyboard.press("c");
  await expect(page.getByText(/^Checked: La fiesta/)).toBeVisible();
  await expect(page.getByText(/^Checked: /)).toHaveCount(1);

  await page.getByLabel("Filter").selectOption("comments");
  await expect(page.getByText("checked", { exact: true })).toBeVisible();
});

test("sentence deck: the admin adds and deletes a note", async ({ page }) => {
  await signIn(page, info().admins[1]!);
  await page.goto("/decks/en_to_en_natural_english");
  await page.getByRole("button", { name: "Add a word" }).click();
  const form = page.getByRole("form", { name: "Note" });
  await form.getByLabel("Word or expression").fill("to give up");
  await form.getByLabel("Explanation").fill("to stop trying");
  await form.getByLabel("Sentence 1").fill("Don't {give up} now.");
  await form.getByLabel("Sentence 2").fill("She never {gave up}.");
  await form.getByLabel(/^Hint on the question/).fill("two words");
  await form.getByRole("button", { name: "Save" }).click();
  const title = page.getByRole("heading", { level: 1 });
  await expect(title).toHaveText("to give up");

  const meaning = page.getByRole("region", { name: "Meaning" });
  // One card in Anki, with another sentence from day to day
  await expect(meaning.getByText("One card, 2 versions")).toBeVisible();
  const versions = meaning.getByRole("listitem");
  for (const [i, text] of [
    "Don't give up now.",
    "She never gave up.",
  ].entries())
    await expect(
      versions.nth(i).locator(".value--top").getByText(text),
    ).toBeVisible();

  // The card "Word" does not show its answer, but the hint.
  await page.getByLabel("Show the answers").uncheck();
  const word = page.getByRole("region", { name: "Word", exact: true });
  await expect(word.locator(".gap:visible").first()).toHaveText("…");
  await expect(word.getByText("two words").first()).toBeVisible();
  await page.getByLabel("Show the answers").check();

  // Next to each other, also in a small window
  await page.setViewportSize({ width: 1024, height: 700 });
  const [one, two] = [
    await versions.nth(0).boundingBox(),
    await versions.nth(1).boundingBox(),
  ];
  expect(two!.y).toBe(one!.y);

  await page.getByRole("button", { name: "Delete" }).click();
  const question = page.getByRole("dialog", { name: "Delete this note?" });
  await question.getByRole("button", { name: "Delete" }).click();
  await expect(title).not.toHaveText("to give up");
  await page.getByRole("button", { name: "Undo" }).first().click();
  await page.getByLabel("Search").fill("give up");
  await expect(title).toHaveText("to give up");
});

test("decks: search, letters, answers stay, the list follows", async ({
  page,
}) => {
  await signIn(page, info().admins[0]!);
  await page.goto("/decks");
  await expect(page.getByRole("region", { name: "Spanish" })).toBeVisible();
  await page.getByLabel("Find a deck").fill("alphabet arabic");
  await expect(page.locator(".deckline")).toHaveCount(1);
  await page.keyboard.press("Enter");

  const title = page.getByRole("heading", { level: 1 });
  await expect(title).toHaveText("ل");
  const card = page.getByRole("region", { name: "Letter", exact: true });
  await expect(card.locator("hr")).toHaveCount(1);
  // No shortcuts yet: neither the keys nor the signs on the buttons.
  await expect(page.locator(".bottom kbd")).toHaveCount(0);
  await page.keyboard.press("h");
  await page.keyboard.press("j");
  await expect(title).toHaveText("ل");
  await expect(card.locator("hr")).toHaveCount(1);

  await page.getByRole("button", { name: "Shortcuts: off" }).click();
  await page.getByRole("switch").check();
  await page.getByRole("button", { name: "Done" }).click();
  await expect(page.locator(".bottom kbd")).toHaveCount(2);
  await page.keyboard.press("h");
  await expect(card.locator("hr")).toHaveCount(0);
  for (let i = 0; i < 25; i++) await page.keyboard.press("j");
  await expect(title).not.toHaveText("ل");
  await expect(card.locator("hr")).toHaveCount(0);
  await expect(page.locator(".list [aria-current]")).toBeInViewport();
  for (let i = 0; i < 25; i++) await page.keyboard.press("k");
  await expect(title).toHaveText("ل");
  await expect(page.locator(".list [aria-current]")).toBeInViewport();

  await page.waitForTimeout(1200); // the setting is saved a moment later
  await page.reload();
  await expect(card).toBeVisible();
  await expect(card.locator("hr")).toHaveCount(0);
  expect((await card.boundingBox())!.width).toBeLessThan(400);
});

test("help: on hover, on click, and the central page", async ({ page }) => {
  await signIn(page, info().reviewers[5]!);
  await page.goto("/decks/en_to_es_625");
  const button = page.getByRole("button", { name: "Help: how to check cards" });
  const tip = page.getByText("Is the question clear", { exact: false });
  await button.hover();
  await expect(tip).toBeVisible();
  await page.mouse.move(600, 600);
  await expect(tip).toBeHidden();
  await button.click();
  await page.mouse.move(600, 600);
  await page.waitForTimeout(500);
  await expect(tip).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(tip).toBeHidden();

  await page.getByRole("link", { name: "Help", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Work faster with the keyboard" }),
  ).toBeVisible();
  await expect(page.getByRole("switch")).toBeHidden();
  await page.getByText("Work faster with the keyboard").click();
  await page.getByRole("switch").check();
  await expect(
    page.getByRole("heading", { name: "You use shortcuts" }),
  ).toBeVisible();
});

test("the admin switches shortcuts for a person; no play button without audio", async ({
  page,
}) => {
  await signIn(page, info().admins[1]!);
  await page.goto("/accounts");
  const pari = page.getByRole("listitem").filter({ hasText: "Pari" });
  await pari.getByRole("button", { name: "Edit" }).click();
  await page.getByLabel(/Keyboard shortcuts/).check();
  await page.getByRole("button", { name: "Save" }).click();
  await expect(pari).toContainText("uses shortcuts");

  await page.goto("/table?concept=c0702");
  const spanish = page.getByRole("group", { name: "Spanish" });
  await expect(spanish.getByLabel("Text, Spanish")).toHaveValue(
    "Un café, por favor.",
  );
  await expect(spanish.getByRole("button", { name: /^Play/ })).toHaveCount(0);
});

test("a reviewer adds a word to a deck", async ({ page }) => {
  await signIn(page, info().reviewers[5]!);
  await page.goto("/decks/en_to_es_625");
  await page.getByRole("button", { name: "Add a word" }).click();
  const dialog = page.getByRole("dialog", { name: "Add a word" });
  await dialog.getByRole("button", { name: /^Help/ }).click();
  await expect(dialog.getByText("la orilla")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeVisible();

  await dialog.getByLabel("English", { exact: true }).fill("the dog");
  await dialog.getByLabel("Spanish").fill("el can");
  await dialog.getByRole("button", { name: "Add" }).click();
  await expect(dialog.getByRole("alert")).toContainText("“the dog” already");
  await dialog.getByLabel("English", { exact: true }).fill("the hedgehog");
  await dialog.getByLabel("Spanish").fill("el erizo");
  await dialog.getByRole("button", { name: "Add" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "the hedgehog ↔ el erizo",
  );
  await expect(page.locator(".list [aria-current]")).toBeInViewport();
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await page.getByLabel("Search").fill("hedgehog");
  await expect(page.getByText("No cards here.")).toBeVisible();
});

test("letters: edit an example word, move, and see what does not fit", async ({
  page,
}) => {
  await signIn(page, info().admins[1]!);
  await page.goto("/decks/en_to_ar_alphabet");
  await page.getByLabel("Search").fill("consonant");
  const title = page.getByRole("heading", { level: 1 });
  await page.locator(".list .item", { hasText: "ب" }).click();
  await expect(title).toHaveText("ب");
  await page.getByRole("button", { name: "Edit" }).click();
  const form = page.getByRole("form", { name: "Note" });
  await form.getByLabel("Example word 2").fill("the unicorn");
  await form.getByRole("button", { name: "Save" }).click();
  await expect(form.getByRole("alert")).toContainText("there is no concept");
  await form.getByRole("button", { name: "Cancel" }).click();

  await page.getByRole("button", { name: "Move" }).click();
  const last = page
    .getByLabel(/^Learners get/)
    .locator("option")
    .last();
  await page
    .getByLabel(/^Learners get/)
    .selectOption(await last.getAttribute("value"));
  await page
    .getByRole("form", { name: "Move" })
    .getByRole("button", { name: "Move" })
    .click();
  // Other letters have words with this one, and now it comes too late.
  const problems = page.getByLabel("Filter").locator('[value="problems"]');
  await expect(problems).not.toHaveText("Problems (0)");
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(problems).toHaveText("Problems (0)");
});

test("cards: undo with the button and the key, step by step", async ({
  page,
}) => {
  await signIn(page, info().reviewers[8]!, true);
  await page.goto("/decks/en_to_es_625");
  const title = page.getByRole("heading", { level: 1 });
  const line = page.locator(".messageline");
  const items = page.locator(".list .item");
  await items.nth(20).click();
  const first = await title.innerText();
  await page.getByRole("button", { name: "Mark as correct" }).click();
  await expect(title).not.toHaveText(first);
  const second = await title.innerText();
  await page.keyboard.press("c");
  await expect(line).toContainText(`Checked: ${second}`);
  await expect(items.nth(21)).toContainText("✓");

  // The person sees again what is open now.
  await line.getByRole("button", { name: "Undo" }).click();
  await expect(title).toHaveText(second);
  await expect(items.nth(21)).not.toContainText("✓");
  await page.keyboard.press("u");
  await expect(title).toHaveText(first);
  await expect(items.nth(20)).not.toContainText("✓");
  await page.keyboard.press("u");
  await expect(line).toContainText("Nothing to undo here");
});

test("a pair has two recordings", async ({ page }) => {
  await signIn(page, info().admins[1]!);
  await page.goto("/decks/en_to_de_minimal_pairs");
  await expect(page.getByRole("button", { name: /^Play “/ })).toHaveCount(2);
  await page.getByRole("button", { name: "Edit" }).click();
  const meaning = page.getByLabel(/^Meaning of the first word/);
  await meaning.fill("of a lot of");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.locator(".cardbox").first()).toContainText("of a lot of");
});

test("the app in German: help, cards, history", async ({ page }) => {
  await signIn(page, info().admins[2]!);
  await page.goto("/profile");
  await page.getByLabel(/^Language of the app/).selectOption("de");
  await expect(page.getByText("Tastenkürzel benutzen")).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("lang", "de");

  await page.goto("/decks/en_to_de_minimal_pairs");
  // Another test changes the first pair at the same time.
  await page.getByRole("button", { name: "bieten / bitten" }).click();
  await expect(page.locator(".cardbox").first()).toContainText("bitten");
  await page.getByRole("button", { name: "Als richtig markieren" }).click();
  await expect(page.locator(".messageline")).toContainText("Geprüft:");
  await saved(page);
  await page.goto("/changes");
  const checks = page.locator(".changes li", { hasText: "1 Prüfung" }).first();
  await checks.getByRole("button", { expanded: false }).click();
  await expect(checks).toContainText("geprüft: Karte");

  await page.goto("/profile");
  await page.getByLabel(/ · Language/).selectOption("en");
  await expect(page.getByText("Use keyboard shortcuts")).toBeVisible();
});

test.describe("a browser in Spanish", () => {
  test.use({ locale: "es-MX" });
  test("login page in Spanish, and another choice stays", async ({ page }) => {
    await page.goto("/login");
    await expect(page.getByText(/enlace de acceso/).first()).toBeVisible();
    await page.getByLabel(/ · Language/).selectOption("fr");
    await expect(page.getByText(/lien de connexion/).first()).toBeVisible();
    await page.reload();
    await expect(page.getByText(/lien de connexion/).first()).toBeVisible();
  });
});

test("without an account: find a deck and read it", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator(".deckline").first()).toBeVisible();
  await page.getByLabel("Find a deck").fill("alphabet arabic");
  await page.getByLabel("Find a deck").press("Enter");
  await page.getByLabel("Search").fill("ب");
  await page.locator(".list .item", { hasText: "ب" }).first().click();
  await expect(page).toHaveURL(/note=s\d+/);
  await expect(page.getByRole("region", { name: "Shape 2" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Edit" })).toHaveCount(0);

  await page.goto("/n/en_to_es_625/c9999");
  await expect(page.getByText("does not exist any more")).toBeVisible();
  await page.getByRole("link", { name: "Sign in" }).click();
  await expect(page.getByText("Do you have a login link?")).toBeVisible();
});

test("without an account: the website links to the decks of one language", async ({
  page,
}) => {
  await page.goto("/decks?language=ar");
  await expect(page.locator(".deckline").first()).toBeVisible();
  await expect(page.locator("section.box")).toHaveCount(1);
  await expect(page.getByRole("region", { name: "Arabic" })).toBeVisible();
  await page.getByRole("link", { name: "All decks" }).click();
  await expect(page.getByRole("region", { name: "Spanish" })).toBeVisible();
});

test("without an account: shortcuts and IPA stay in the browser", async ({
  page,
}) => {
  await page.goto("/decks/en_to_es_625");
  const title = page.getByRole("heading", { level: 1 });
  const first = await title.innerText();
  const card = page.getByRole("region", { name: "Pronunciation" });
  await expect(card.locator("pre")).toContainText("/");
  await page.keyboard.press("j");
  await expect(title).toHaveText(first);

  // "?" explains how to switch them on, but not while somebody types.
  const hint = page.getByText("Keyboard shortcuts are off.");
  await page.getByLabel("Search").press("?");
  await expect(page.getByLabel("Search")).toHaveValue("?");
  await expect(hint).toHaveCount(0);
  await page.getByLabel("Search").fill("");
  await page.getByLabel("Search").blur();
  await page.keyboard.press("?");
  await expect(hint).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(hint).toHaveCount(0, { timeout: 7000 });

  await page.getByRole("button", { name: "Shortcuts: off" }).click();
  await expect(page.getByText("Add a word")).toHaveCount(0);
  await page.getByRole("switch").check();
  await page.getByRole("button", { name: "Done" }).click();
  await page.keyboard.press("j");
  await expect(title).not.toHaveText(first);
  await page.getByLabel("Show the IPA").uncheck();
  await expect(card.locator("pre")).toBeHidden();

  await page.reload();
  await expect(page.locator(".bottom kbd")).toHaveCount(2);
  await expect(page.getByLabel("Show the IPA")).not.toBeChecked();
  await page.keyboard.press("h");
  await expect(card.locator("hr")).toHaveCount(1);
  await expect(page.getByLabel(/Show the answers/)).not.toBeChecked();
});

test("without an account: the table is only to read", async ({ page }) => {
  const refused: string[] = [];
  page.on("response", (r) => {
    if (r.status() >= 400) refused.push(r.url());
  });
  await page.goto("/about");
  await page.getByRole("main").getByRole("link", { name: "Table" }).click();
  await page.getByLabel("Search").fill("arbol");
  await expect(page.getByText(/^1 of \d+$/)).toBeVisible();
  await page.keyboard.press("Enter");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  const cell = page.getByRole("gridcell", { selected: true });
  await expect(cell).toContainText("el árbol");
  await page.keyboard.press("Enter");
  await cell.dblclick();
  await expect(cell.getByRole("textbox")).toHaveCount(0);
  await expect(page.getByRole("button", { name: /Play/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /Record|New/ })).toHaveCount(0);
  await expect(page.locator("optgroup[label='To do']")).toHaveCount(0);

  await page.getByRole("button", { name: "Report a mistake" }).click();
  await page.getByLabel("What is wrong or missing?").fill("Or el palo?");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByText("Thank you! An admin")).toBeVisible();
  await page.getByRole("button", { name: "Close" }).click();

  await page.getByRole("button", { name: "Languages" }).click();
  await page.getByLabel("French").uncheck();
  await page.getByRole("button", { name: "Done" }).click();
  await page.reload();
  await expect(page.getByRole("columnheader")).toHaveCount(4);
  await page.getByRole("button", { name: "Languages" }).click();
  await page.getByRole("button", { name: "All", exact: true }).click();
  await page.getByRole("button", { name: /^Only / }).click();
  await page.getByRole("button", { name: "Done" }).click();
  await expect(page.getByRole("columnheader")).toHaveCount(2);
  expect(refused).toEqual([]);
});

test("a reviewer corrects their words in the table, and comments on others", async ({
  page,
}) => {
  await signIn(page, info().reviewers[5]!);
  await page.goto("/table");
  await page.getByLabel("Search").fill("the lamp");
  await expect(page.getByText(/^1 of \d+$/)).toBeVisible();
  await page.keyboard.press("Enter");
  const cell = page.getByRole("gridcell", { selected: true });
  await page.keyboard.press("Enter");
  await expect(cell.getByRole("textbox")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Edit" })).toHaveCount(0);
  await page.getByRole("button", { name: "Comment" }).click();
  await page.getByLabel("Your comment for the admin").fill("Or the light?");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByText(/^Comment sent: /)).toBeVisible();

  await page.getByRole("gridcell").nth(2).dblclick();
  await page.keyboard.type("la lamparita");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("gridcell").nth(2)).toContainText("la lamparita");
  await saved(page);
  await expect(page.getByText("not saved")).toHaveCount(0);
  // Another message does not take the "Undo" away.
  await page.keyboard.press("?");
  await page.keyboard.press("?");
  await expect(page.getByText("Keyboard shortcuts are off.")).toHaveCount(1);
  // The message about the shortcuts goes away, and the "Undo" comes back.
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.getByRole("gridcell").nth(2)).toContainText("la lámpara");
});

test("a reviewer opens the link on a card and goes on to correct it", async ({
  page,
}) => {
  await signIn(page, info().admins[1]!);
  await page.goto("/n/en_to_es_625/c0002");
  const title = await page.getByRole("heading", { level: 1 }).innerText();
  await page.getByRole("link", { name: "Check or correct it" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText(
    title.split(" ↔ ")[0]!,
  );
});

test("a reviewer from before confirms their rights once", async ({ page }) => {
  await signIn(page, info().reviewers[3]!);
  await page.route("**/api/session", async (route) => {
    if (route.request().method() !== "GET") return route.continue();
    const response = await route.fetch();
    const json = (await response.json()) as { account: object };
    json.account = { ...json.account, rights_confirmed_at: null };
    await route.fulfill({ response, json });
  });
  await page.goto("/profile");
  const accept = page.getByRole("button", { name: "Accept and continue" });
  await accept.click();
  await expect(accept).toBeVisible();
  await page.getByLabel("I have the right to share them").check();
  await accept.click();
  await expect(page.getByLabel("Name for the credits")).toBeVisible();
});

test("a reviewer checks and marks words in the table", async ({ page }) => {
  await signIn(page, info().reviewers[5]!, true);
  await page.goto("/table");
  await page.getByLabel("Search").fill("the chair");
  await expect(page.getByText(/^1 of \d+$/)).toBeVisible();
  // Not in a language of somebody else
  await page.getByRole("gridcell").nth(1).click();
  await expect(page.getByRole("button", { name: "Text is right" })).toHaveCount(
    0,
  );
  const cell = page.getByRole("gridcell").nth(2);
  await cell.click();
  await page.getByRole("button", { name: "Text is right" }).click();
  await expect(cell.getByLabel("partly checked")).toBeVisible();
  await page.keyboard.press("a");
  await expect(cell.getByLabel("checked", { exact: true })).toBeVisible();
  await page.keyboard.press("x");
  const dialog = page.getByRole("dialog", { name: "What is wrong?" });
  await dialog.getByLabel("Comment (optional)").fill("too quiet");
  await dialog.getByRole("button", { name: "The sound" }).click();
  await expect(page.getByText(/^Audio is wrong/)).toBeVisible();
  await saved(page);
  await page.reload();
  await expect(page.getByText("not saved")).toHaveCount(0);
});

test("an admin marks changes as read", async ({ page }) => {
  await signIn(page, info().admins[1]!);
  for (const [n, text] of ["first", "second", "third"].entries())
    await send(page, {
      op: "open_issue",
      kind: "comment",
      concept: `c000${n + 1}`,
      text: `Comment ${text}`,
    });
  await page.goto("/changes");
  const line = (text: string) =>
    page.locator(".changes > li", { hasText: `Comment ${text}` });
  await line("second").getByRole("button", { name: "Read up to here" }).click();
  await expect(line("third")).toBeVisible();
  await expect(line("second")).toHaveCount(0);
  await expect(line("first")).toHaveCount(0);
  await page.getByRole("button", { name: "Undo", exact: true }).last().click();
  await expect(line("first")).toBeVisible();

  await page.getByRole("button", { name: "Mark all as read" }).click();
  await expect(line("third")).toHaveCount(0);
  await page.getByRole("button", { name: "Show the changes" }).click();
  await expect(line("first")).toBeVisible();

  // The mark says which word it is about.
  await page.goto("/table?concept=c0001");
  const comments = page.getByRole("region", { name: "Comments of reviewers" });
  await expect(comments).toContainText("first");
  await comments.screenshot({});
});

test("changes: checks do not hide a correction, and the keys work", async ({
  page,
}) => {
  await signIn(page, info().reviewers[7]!, true);
  const { words } = (await (
    await page.request.get("/api/review/es_es")
  ).json()) as {
    words: { id: string; text: string; ipa: string; concepts: string[] }[];
  };
  const word = words[29]!;
  await send(page, {
    op: "update_word",
    word: word.id,
    field: "ipa",
    value: "/first/",
    old: word.ipa,
  });
  await send(page, {
    op: "update_word",
    word: word.id,
    field: "ipa",
    value: "/second/",
    old: "/first/",
  });
  for (const w of words.slice(30, 34))
    await send(page, {
      op: "confirm",
      aspect: "word",
      word: w.id,
      concept: w.concepts[0],
      value: w.text,
    });

  await page.goto("/changes");
  const items = page.locator(".changes > li");
  await expect(items).toHaveCount(3);
  await expect(items.nth(0)).toContainText("/second/");
  await expect(items.nth(2)).toContainText("4 checks");

  await page.keyboard.press("x"); // nothing is selected
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.keyboard.press("j");
  await expect(items.nth(0)).toHaveAttribute("aria-current", "true");
  await page.keyboard.press("j");
  await page.keyboard.press("k");
  await page.keyboard.press("x");
  const question = page.getByRole("dialog", { name: "Undo this change?" });
  await question.getByRole("button", { name: "Undo" }).click();
  await expect(page.locator(".messageline")).toContainText("Undone");
  await expect(items.filter({ hasText: "undone" })).toHaveCount(1);

  await page.getByLabel("What").selectOption("checks");
  await expect(items).toHaveCount(1);
  await page.keyboard.press("j");
  await page.keyboard.press("o");
  await expect(items.locator(".onecheck")).toHaveCount(4);
});

test("an admin makes a new deck", async ({ page }) => {
  await signIn(page, info().admins[1]!);
  await page.goto("/decks");
  await page.getByRole("button", { name: "New deck" }).click();
  const dialog = page.getByRole("dialog", { name: "New deck" });
  await dialog.getByLabel("Learners speak").selectOption("Italian");
  await dialog.getByLabel("They learn").selectOption("Spanish");
  await dialog.getByRole("button", { name: "Create the deck" }).click();
  await expect(page).toHaveURL(/\/decks\/it_to_es_625/);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("↔");

  // It exists now, so nobody can make it again.
  await page.goto("/decks");
  await page.getByRole("button", { name: "New deck" }).click();
  await dialog.getByLabel("Learners speak").selectOption("Italian");
  const targets = dialog.getByLabel("They learn").getByRole("option");
  await expect(targets.filter({ hasText: "German" })).toHaveCount(1);
  await expect(targets.filter({ hasText: "Spanish" })).toHaveCount(0);
});

test("play the audio of a card, and stay there", async ({ page }) => {
  await page.addInitScript(() => {
    const log: string[] = [];
    Object.assign(window, { sounds: log });
    window.Audio = class extends Audio {
      constructor() {
        super();
        for (const name of ["pause", "ended"])
          this.addEventListener(name, () => {
            // Not the short silence of `unlockSound`.
            if (this.duration > 0.1) log.push(name);
          });
      }
    };
  });
  await signIn(page, info().reviewers[7]!, true);
  const title = page.getByRole("heading", { level: 1 });
  const start = page.getByRole("button", {
    name: "Play the audio of this card",
  });
  const stop = page.getByRole("button", { name: "Stop", exact: true });
  const ended = () =>
    page.evaluate(
      () =>
        (window as unknown as { sounds: string[] }).sounds.filter(
          (x) => x === "ended",
        ).length,
    );

  // Space plays this card, and stays there.
  await page.goto("/decks/en_to_es_625");
  const items = page.locator(".list .item");
  await expect(items.first()).toHaveAttribute("aria-current", "true");
  const selected = await title.innerText();
  await page.keyboard.press("Space");
  await expect(
    page.getByRole("region", { name: "Listening" }).locator(".sound.now"),
  ).toBeVisible();
  await expect.poll(ended).toBe(1);
  await expect(start).toBeVisible();
  await page.waitForTimeout(700);
  await expect(title).toHaveText(selected);
  await page.keyboard.press("g");
  await expect.poll(ended).toBe(2);

  // Only with the switch, a card plays when somebody goes to it.
  const auto = page.getByLabel("Play automatically");
  await expect(auto).not.toBeChecked();
  await page.keyboard.press("j");
  await expect(title).not.toHaveText(selected);
  await page.waitForTimeout(700);
  expect(await ended()).toBe(2);
  await auto.check();
  await page.keyboard.press("j");
  await expect.poll(ended).toBe(3);
  await page.keyboard.press("ArrowLeft");
  await expect.poll(ended).toBe(4);
  await items.nth(20).click();
  await expect.poll(ended).toBe(5);
  await expect(items.nth(20)).toHaveAttribute("aria-current", "true");

  // Not at the start, and not after a search.
  await page.reload();
  await expect(auto).toBeChecked();
  await page.getByLabel("Search").fill("dog");
  await expect(title).toContainText("dog");
  await page.waitForTimeout(700);
  expect(await ended()).toBe(0);
  await page.getByLabel("Search").fill("");
  await page.getByLabel("Search").blur();

  // The speed is the one of the listening page.
  await page.getByRole("button", { name: "Speed" }).click();
  const dialog = page.getByRole("dialog", { name: "Speed" });
  await dialog.getByLabel("Speed").fill("1.2");
  await dialog.getByRole("button", { name: "Done" }).click();
  await page.keyboard.press("-");
  await expect
    .poll(async () => {
      const answer = await page.request.get("/api/session");
      const { account } = (await answer.json()) as {
        account: { settings: { autoplay: boolean; speed: number } };
      };
      return account.settings;
    })
    .toMatchObject({ autoplay: true, speed: 1.1 });

  // Both words of a pair.
  await page.goto("/decks/en_to_de_minimal_pairs");
  const buttons = page.getByRole("button", { name: /^Play “/ });
  await start.click();
  await expect(buttons.nth(0)).toHaveClass(/now/);
  await expect(buttons.nth(1)).toHaveClass(/now/);
  await expect(start).toBeVisible();

  // Another sound stops it, and is not stopped itself.
  await start.click();
  await expect(stop).toBeVisible();
  await buttons.nth(1).click();
  await expect(start).toBeVisible();
  const log = () =>
    page.evaluate(() => (window as unknown as { sounds: string[] }).sounds);
  await expect.poll(async () => (await log()).at(-1)).toBe("ended");

  // The same key plays on the other pages.
  const pause = page.getByRole("button", { name: "Pause", exact: true });
  await page.goto("/table");
  await page.getByLabel("Search").fill("the chair");
  await expect(page.getByText(/^1 of \d+$/)).toBeVisible();
  await page.getByRole("gridcell").nth(2).click();
  await page.keyboard.press("Space");
  await expect.poll(async () => (await log()).at(-1)).toBe("ended");
  await page.goto("/review/es_es");
  await page.getByRole("button", { name: /^Start/ }).click();
  await expect(pause).toBeVisible();
  await page.keyboard.press("Space");
  await expect(pause).toBeHidden();
  await page.keyboard.press("Space");
  await expect(pause).toBeVisible();

  // What is wrong? T is the text, as in the table, and C says that it is right.
  await page.keyboard.press("x");
  await page.getByRole("button", { name: /^Stop/ }).click();
  await expect(page.getByText("What is wrong?")).toBeVisible();
  await page.keyboard.press("t");
  await expect(page.getByLabel("Correct text")).toBeVisible();
  await page.keyboard.press("Escape");
  await page.keyboard.press("c");
  await expect(page.getByText("What is wrong?")).toBeHidden();
});

test("an admin makes an API key with limited rights", async ({
  page,
  playwright,
}) => {
  await signIn(page, info().admins[1]!);
  await page.goto("/profile");
  const keys = page.getByRole("region", { name: "API keys" });
  await keys.getByRole("button", { name: "New key" }).click();
  const dialog = page.getByRole("dialog", { name: "New API key" });
  await dialog.getByLabel("For what?").fill("Correct a word");
  await dialog.getByRole("button", { name: "Make the key" }).click();
  await expect(dialog.getByRole("alert")).toContainText("one language");
  await dialog.getByRole("button", { name: "Select all" }).click();
  await expect(dialog.getByLabel("French")).toBeChecked();
  await dialog.getByRole("button", { name: "Unselect all" }).click();
  await expect(dialog.getByLabel("French")).not.toBeChecked();
  await dialog.getByRole("button", { name: "Select all" }).click();
  await dialog.getByLabel("How long does it work?").selectOption("1 day");
  await dialog.getByRole("button", { name: "Make the key" }).click();
  const key = await page.getByRole("textbox", { name: "API key" }).inputValue();
  await page.getByRole("button", { name: "Done" }).click();
  const line = keys.getByRole("listitem");
  await expect(line).toContainText(/reviewer.*Spanish.*French/);
  // Also a long list of languages is not cut off.
  await page.setViewportSize({ width: 390, height: 800 });
  const cut = () =>
    page.locator("main").evaluate((m) => m.scrollWidth - m.clientWidth);
  expect(await cut()).toBe(0);
  await page.setViewportSize({ width: 1280, height: 800 });
  expect(await cut()).toBe(0);
  await expect(line).toContainText("Ends:");

  const agent = await playwright.request.newContext({
    baseURL: info().url,
    extraHTTPHeaders: { Authorization: `Bearer ${key}` },
  });
  const status = async (path: string) => (await agent.get(path)).status();
  expect(await status("/api/audio/needed/fr_fr")).toBe(200);
  expect(await status("/api/accounts")).toBe(403);
  await line.getByRole("button", { name: "Delete" }).click();
  await expect(line).toHaveCount(0);
  expect(await status("/api/audio/needed/fr_fr")).toBe(401);
  await agent.dispose();
});

test("the Tab key reaches everything, also with shortcuts", async ({
  page,
}) => {
  test.slow(); // many pages
  await signIn(page, info().admins[1]!, true);
  await page.addInitScript(() =>
    window.addEventListener("focusin", (e) =>
      (e.target as Element).classList.add("reached"),
    ),
  );
  /** All controls that somebody sees, without the ones that the Tab key visited */
  const missing = () =>
    page.evaluate(() => {
      const root = document.querySelector("dialog[open]") ?? document;
      return [
        ...root.querySelectorAll<HTMLElement>(
          "a[href], button, input, select, textarea, summary",
        ),
      ]
        .filter((e) => e.checkVisibility() && !e.matches(":disabled, .reached"))
        .filter((e) => !e.matches("[type=radio]:not(:checked)"))
        .filter((e) => !e.closest("[role=grid]")) // the arrows move there
        .map((e) => e.outerHTML.slice(0, 120));
    });
  const walk = async () => {
    for (let i = 0; i < 12 && (await missing()).length; i++)
      for (let k = 0; k < 20; k++) await page.keyboard.press("Tab");
    expect(await missing()).toEqual([]);
  };
  for (const path of [
    "/decks/en_to_es_625",
    "/decks/en_to_ar_alphabet",
    "/changes",
    "/accounts",
    "/table",
    "/table?concept=c0001",
    "/profile",
    "/review/es_es",
  ]) {
    await page.goto(path);
    await page.waitForLoadState("networkidle");
    await walk();
  }

  // The words of the listening page, and the characters of the IPA
  await page.getByRole("button", { name: /^Start/ }).focus();
  await page.keyboard.press("Enter");
  await expect(page.locator(".stream li").first()).toBeVisible();
  await page.keyboard.press("Space");
  await walk();
  await page.goto("/table");
  await page.getByLabel("Search").fill("the chair");
  await expect(page.getByText(/^1 of \d+$/)).toBeVisible();
  await page.getByLabel("Search").press("Enter");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("i");
  const ipa = page.getByRole("dialog").locator("input[type=text]").first();
  await ipa.fill("");
  await page.keyboard.press("Tab");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Enter");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Enter");
  await expect(ipa).toHaveValue("ˌː");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "Save" })).toBeFocused();

  // Space presses the selected button. It is not the button of the card.
  await page.goto("/decks/en_to_es_625");
  const settings = page.getByRole("button", { name: "Speed" });
  await settings.focus();
  await page.keyboard.press("Space");
  await expect(page.getByRole("dialog")).toBeVisible();
  await walk();
  await page.keyboard.press("Escape");
  await expect(settings).toBeFocused();
  const answers = page.getByLabel(/Show the answers/);
  const before = await answers.isChecked();
  await answers.focus();
  await page.keyboard.press("Space");
  await expect(answers).toBeChecked({ checked: !before });
  await expect(
    page.getByRole("button", { name: "Stop", exact: true }),
  ).toHaveCount(0);
});

test("the review: undo at each step, and two columns", async ({ page }) => {
  await signIn(page, info().reviewers[8]!);
  await page.goto("/review/es_es");
  const choose = page.getByRole("combobox", { name: "Which words" });
  const start = page.getByRole("button", { name: /^Start \(/ });
  const left = await start.boundingBox();
  const right = await choose.boundingBox();
  expect(right!.x).toBeGreaterThan(left!.x + left!.width);
  // The steps with two columns are equally wide.
  const width = async () => (await page.locator("main").boundingBox())!.width;
  const wide = await width();

  await start.click();
  const undo = page.getByRole("button", { name: "Undo", exact: true });
  await expect(undo).toBeDisabled();
  const line = page.locator(".stream li").nth(3);
  await line.locator(".line").click();
  await expect(line).toHaveClass(/marked/);
  await undo.click();
  await expect(line).not.toHaveClass(/marked/);
  await expect(undo).toBeDisabled();
  await expect(page.locator(".messageline")).toContainText(
    /^“.+” is not marked as wrong any more/,
  );
  await page
    .locator(".transport")
    .getByRole("button", { name: "Redo" })
    .click();
  await expect(line).toHaveClass(/marked/);
  await page.keyboard.press("Control+z"); // also without shortcuts
  await expect(line).not.toHaveClass(/marked/);
  await page.keyboard.press("Control+Shift+z");
  await expect(line).toHaveClass(/marked/);
  await page.keyboard.press("Control+z");
  await line.locator(".line").click();
  await expect(page.locator(".stream li").nth(1)).toHaveClass(/now/, {
    timeout: 15_000,
  });
  await page.getByRole("button", { name: /^Stop/ }).click();

  await expect(page.getByText("What is wrong?")).toBeVisible();
  expect(await width()).toBe(wide);
  await page.getByRole("button", { name: "Nothing, it is right" }).click();
  const list = page.getByRole("region", { name: "Your marked words" });
  await expect(list).toContainText("not marked any more");
  await list.getByRole("button", { name: /^Undo/ }).click();
  await expect(page.getByText("1 marked word")).toBeVisible();
  await page.getByRole("button", { name: "Remove the marks" }).click();
  await undo.click();
  await expect(page.getByText("1 marked word")).toBeVisible();

  expect(await width()).toBe(wide);
  const confirm = page.getByRole("button", { name: /^Yes, confirm/ });
  await page.getByRole("button", { name: "No, don't confirm" }).click();
  await expect(confirm).toBeHidden();
  await undo.click();
  await confirm.click();
  await expect(page.getByText(/^Thank you!/)).toBeVisible();
  await saved(page);
  await undo.click();
  await expect(confirm).toBeVisible();
  await page.getByRole("button", { name: "Redo" }).click();
  await expect(page.getByText(/^Thank you!/)).toBeVisible();
  await undo.click(); // the server can undo it a second time
  await expect(confirm).toBeVisible();
  await saved(page);
  const words = await page.request.get("/api/changes");
  expect(JSON.stringify(await words.json())).toContain("Undo");
});

test("the list and the cards get another size, and keep it", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await signIn(page, info().reviewers[8]!);
  await page.goto("/decks/en_to_es_625");
  const list = page.getByRole("complementary", { name: "Cards" });
  const handle = page.getByRole("separator", { name: "Width of the list" });
  const width = async () => (await list.boundingBox())!.width;
  expect(await width()).toBe(352);
  const at = (await handle.boundingBox())!;
  await page.mouse.move(at.x + 4, 400);
  await page.mouse.down();
  await page.mouse.move(at.x + 4 - 100, 400, { steps: 4 });
  await page.mouse.up();
  expect(await width()).toBe(252);
  await handle.focus();
  await page.keyboard.press("ArrowRight");
  expect(await width()).toBe(268);

  await page.getByRole("slider", { name: "Card size" }).fill("0.75");
  const cards = page.locator(".cardbox");
  await expect(cards).toHaveCount(4);
  for (const card of await cards.all())
    await expect(card).toBeInViewport({ ratio: 1 });
  await page.reload();
  await expect(cards).toHaveCount(4);
  expect(await width()).toBe(268);
  await expect(page.getByText("75 %")).toBeVisible();
  await handle.dblclick();
  expect(await width()).toBe(352);
});

test("the way back to the current word", async ({ page }) => {
  await signIn(page, info().reviewers[8]!);
  await page.goto("/review/es_es");
  await page.getByRole("button", { name: /^Start \(/ }).click();
  await page.getByRole("button", { name: "Pause" }).click();
  const button = page.getByRole("button", { name: "To the current word" });
  const now = page.locator(".stream li.now");
  await page.locator(".stream ol").hover();
  await page.mouse.wheel(0, 40);
  await expect(now).toBeInViewport();
  await expect(button).toBeHidden(); // it is still there
  await page.mouse.wheel(0, 1500);
  await expect(button).toBeVisible();
  const hint = await page.locator(".stream .messageline").boundingBox();
  const at = await button.boundingBox();
  expect(at!.y + at!.height).toBeLessThan(hint!.y);
  await page.mouse.wheel(0, -1500);
  await expect(button).toBeHidden();
  await page.mouse.wheel(0, 1500);
  await button.click();
  await expect(button).toBeHidden();
  await expect(now).toBeInViewport();
});

test("a dropdown works with the keyboard", async ({ page }) => {
  await signIn(page, info().reviewers[8]!, true);
  await page.goto("/changes");
  const what = page.getByRole("combobox", { name: "What" });
  await what.focus();
  await page.keyboard.press("Space");
  const options = what.getByRole("option");
  await expect(options.first()).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(options.nth(1)).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(what).toHaveValue("changes");
  await expect(what).toBeFocused();
  await page.keyboard.press("Space");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Escape"); // no change
  await expect(what).toHaveValue("changes");
});

test("the last step stays short after many corrections", async ({ page }) => {
  await signIn(page, info().reviewers[8]!);
  await page.goto("/review/es_es");
  await page.getByRole("button", { name: /^Start/ }).click();
  for (let i = 1; i <= 8; i++)
    await page.locator(".stream li .line").nth(i).click();
  await page.getByRole("button", { name: /^Stop/ }).click();
  for (let i = 1; i <= 8; i++) {
    await expect(page.getByText(`Marked word ${i} of 8`)).toBeVisible();
    await page
      .getByRole("button", { name: "I do not know", exact: true })
      .click();
  }
  const list = page.getByRole("region", { name: "Your marked words" });
  await expect(list.getByRole("listitem")).toHaveCount(5);
  const newest = await list.locator("li b").first().innerText();
  await list.getByRole("button", { name: "Show all 8" }).click();
  await expect(list.getByRole("listitem")).toHaveCount(8);
  await list.getByRole("button", { name: `Undo: ${newest}` }).click();
  await expect(page.locator(".messageline")).toContainText(
    `“${newest}” is marked as wrong again`,
  );
  await saved(page);
});
