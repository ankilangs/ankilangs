import { join } from "node:path";
import {
  request,
  type Browser,
  type BrowserContext,
  type Locator,
  type Page,
} from "@playwright/test";
import de from "../src/i18n/de";
import es from "../src/i18n/es";
import fr from "../src/i18n/fr";
import type { Messages } from "../src/lib/i18n";
import { info, signIn } from "../e2e/helpers";

const CONTENT = join(import.meta.dirname, "../../../website/content");

/** The reader of a guide sees a reviewer who checks the language of the guide. */
export interface Language {
  code: string;
  messages: Messages;
  name: string;
  locale: string;
  known: string;
}
export const LANGUAGES: Language[] = [
  { code: "en", messages: {}, name: "Ana", locale: "es_es", known: "en_us" },
  { code: "de", messages: de, name: "Jana", locale: "de_de", known: "en_us" },
  { code: "es", messages: es, name: "Ana", locale: "es_es", known: "en_us" },
  { code: "fr", messages: fr, name: "Claire", locale: "fr_fr", known: "en_us" },
];

/** The text of a button in the language of the guide */
export function text(language: Language, english: string): string {
  if (language.code === "en") return english;
  const found = language.messages[english];
  if (typeof found !== "string") throw new Error(`No text: ${english}`);
  return found;
}
/** Only the part before the first value, for texts such as "Yes, confirm the {n}" */
export const start = (language: Language, english: string): RegExp =>
  new RegExp(
    "^" +
      (text(language, english).split("{")[0] ?? "").replace(
        /[.*+?^${}()|[\]\\]/g,
        "\\$&",
      ),
  );

/** A new person, so that the work of one language does not change the next pictures. */
export async function invite(language: Language): Promise<string> {
  const api = await request.newContext({ baseURL: info().url });
  const token = info().admin.link.split("#")[1];
  await api.post("/api/login/link", { data: { token } });
  const answer = await api.post("/api/accounts", {
    data: { name: language.name, locales: [language.locale] },
  });
  if (!answer.ok()) throw new Error(await answer.text());
  const { link } = (await answer.json()) as { link: string };
  await api.dispose();
  return link;
}

/** The app in this language, also before somebody signs in */
export async function open(
  browser: Browser,
  language: Language,
): Promise<{ page: Page; context: BrowserContext }> {
  const context = await browser.newContext();
  await context.addInitScript(
    (code) => localStorage.setItem("language", code),
    language.code,
  );
  return { page: await context.newPage(), context };
}

export async function signInAs(
  page: Page,
  language: Language,
  link: string,
  settings: Record<string, unknown> = {},
): Promise<void> {
  await signIn(page, { id: "", link });
  await page.request.patch("/api/session", {
    data: {
      known_locales: [language.known],
      settings: { language: language.code, ...settings },
    },
  });
}

/** `listen.png` for the English guide, `listen.de.png` for the German one */
export async function shoot(
  what: Page | Locator,
  file: string,
  language: Language,
): Promise<void> {
  const name = language.code === "en" ? file : `${file}.${language.code}`;
  await what.screenshot({
    path: join(CONTENT, `${name}.png`),
    animations: "disabled",
    caret: "hide",
  });
}
