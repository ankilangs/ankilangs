import { readFileSync } from "node:fs";
import { expect, type Page } from "@playwright/test";

interface Person {
  id: string;
  link: string;
}
export interface Info {
  url: string;
  /** Mailpit has all e-mails of the server. */
  mail: string;
  admin_mail: string;
  /** Tests run at the same time, and `signIn` changes the settings. This one has shortcuts. */
  admin: Person;
  /** 0: switches shortcuts on. 1: no shortcuts, in English. 2: changes the language. */
  admins: Person[];
  reviewers: Person[];
  persian: Person;
  german: Person;
}

export const info = (): Info =>
  JSON.parse(readFileSync(process.env.E2E_INFO ?? "", "utf8")) as Info;

/** Without the welcome page and without the queue of the app. */
export async function signIn(
  page: Page,
  person: Person,
  shortcuts = false,
): Promise<void> {
  const token = person.link.split("#")[1];
  await page.request.post("/api/login/link", { data: { token } });
  await page.request.patch("/api/session", {
    data: {
      accept_license: true,
      known_locales: ["en_us"],
      settings: { shortcuts },
    },
  });
}

/** Waits until the server has all changes of the page. */
export async function saved(page: Page): Promise<void> {
  const waiting = () =>
    page.evaluate(
      () =>
        new Promise<number>((resolve) => {
          const open = indexedDB.open("ankilangs");
          open.onsuccess = () => {
            const count = open.result
              .transaction("queue")
              .objectStore("queue")
              .count();
            count.onsuccess = () => {
              open.result.close();
              resolve(count.result);
            };
          };
        }),
    );
  await expect.poll(waiting).toBe(0);
}

export async function send(
  page: Page,
  ...ops: Record<string, unknown>[]
): Promise<{ word?: string; concept?: string }[]> {
  const id = `e2e-${Math.random().toString(16).slice(2, 14)}`;
  const answer = await page.request.post("/api/changes", {
    data: { id, title: "Test", ops },
  });
  if (!answer.ok()) throw new Error(await answer.text());
  return ((await answer.json()) as { results: { word?: string }[] }).results;
}

/** The newest e-mail to this address with this text. Waits until it is there. */
export async function mailTo(
  page: Page,
  address: string,
  text: string,
): Promise<{ Subject: string; Text: string }> {
  const query = encodeURIComponent(`to:${address} "${text}"`);
  let id = "";
  await expect
    .poll(async () => {
      const found = await page.request.get(
        `${info().mail}/api/v1/search?query=${query}`,
      );
      const { messages } = (await found.json()) as {
        messages: { ID: string }[];
      };
      id = messages[0]?.ID ?? "";
      return id;
    })
    .not.toBe("");
  const mail = await page.request.get(`${info().mail}/api/v1/message/${id}`);
  return (await mail.json()) as { Subject: string; Text: string };
}
