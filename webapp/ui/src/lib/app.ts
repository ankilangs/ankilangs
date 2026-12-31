import { plural, setLanguage, uiLanguage, wantedLanguage } from "./i18n";
import { api, get, post } from "./api";
import { queueStorage } from "./idb";
import { newId, Queue, type Change } from "./queue";
import { Store, useStore } from "./store";
import type { Account, Deck, Language, Op, Session, Settings } from "./types";

/** The state that all pages share. */
export const session = new Store<Session | null>(null);
export const queue = new Queue(queueStorage);

export async function loadSession(): Promise<Session> {
  const loaded = await get<Session>("/api/session");
  await setLanguage(wantedLanguage(loaded.account?.settings.language)).catch(
    () => undefined,
  );
  setSession(loaded);
  return loaded;
}

export function setSession(next: Session): void {
  const before = ready(session.get());
  session.set(next);
  const id = ready(next);
  if (id && id !== before) void queue.open(id);
}

/** Before that, the server refuses each change. */
export const mustConfirm = (account: Account): boolean =>
  account.role !== "admin" && !account.rights_confirmed_at;

/** The account that can send changes */
const ready = (s: Session | null): string | undefined =>
  s?.account && !mustConfirm(s.account) ? s.account.id : undefined;

/** Inside of the pages, somebody is always signed in. */
export function useAccount(): Account {
  const account = useStore(session)?.account;
  if (!account) throw new Error("not signed in");
  return account;
}

export const useLanguages = (): Language[] =>
  useStore(session)?.languages ?? [];
export const useDecks = (): Deck[] => useStore(session)?.decks ?? [];
/** The decks that use the words of the table */
export const useConceptDecks = (): Deck[] =>
  useDecks().filter((d) => d.kind === "concepts");

export const languageOf = (locale: string): Language =>
  session.get()?.languages?.find((l) => l.locale === locale) ?? {
    locale,
    name: locale,
    rtl: false,
    tag: locale.split("_")[0] ?? "",
  };
/** In the language of the app. English has the names of the server. */
export function languageName(locale: string): string {
  const { name, tag } = languageOf(locale);
  const ui = uiLanguage();
  if (ui === "en") return name;
  const code = tag.split("-")[0] ?? "";
  // "Norwegian", without the kind
  const names = new Intl.DisplayNames([ui], { type: "language" });
  const found = names.of(code === "nb" ? "no" : code || "und") ?? name;
  return found.charAt(0).toLocaleUpperCase(ui) + found.slice(1);
}
/** Attributes for a text in this language: font, direction, voice of a screen reader. */
export const textIn = (locale: string) => {
  const { tag, rtl } = languageOf(locale);
  return { lang: tag, dir: rtl ? ("rtl" as const) : ("ltr" as const) };
};
/** "625 words" is a name that somebody entered, but all people should understand it. */
const listName = (name: string): string => {
  const n = /^(\d+) words$/.exec(name)?.[1];
  return n ? plural(Number(n), "word") : name;
};
export const deckName = (deck: Deck): string =>
  deck.kind === "concepts"
    ? `${languageName(deck.source)} → ${languageName(deck.target)} · ${listName(deck.list_name)}`
    : deck.list_name.replace(/ \| AnkiLangs\.org$/, "");

/** Puts a change in the queue. Returns its ID for the undo. */
export function change(
  title: string,
  ops: Op[],
  more: Pick<Change, "files" | "after" | "partial"> = {},
): string {
  const account = session.get()?.account?.id;
  if (!account) throw new Error("not signed in");
  const id = newId();
  queue.add({ id, account, title, ops, ...more });
  return id;
}

/** For `redoChange`: a change that was never sent, or the ID of its undo on the server */
const undone = new Map<string, Change | string>();

/** Takes the change back if it still waits, or undoes it on the server. */
export async function undoChange(id: string): Promise<void> {
  const waiting = queue.takeBack(id);
  if (waiting) return void undone.set(id, waiting);
  await queue.flush();
  const undo = newId();
  await post(`/api/changes/${id}/undo`, { id: undo });
  undone.set(id, undo);
}

/** After `undoChange`. The change counts again, so another undo with the same ID works. */
export async function redoChange(id: string): Promise<void> {
  const found = undone.get(id);
  if (!found) return;
  if (typeof found === "string") {
    await queue.flush();
    await post(`/api/changes/${found}/undo`, { id: newId() });
  } else queue.add(found);
  undone.delete(id);
}

const DEVICE = "settings";
function readDevice(): Settings {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(DEVICE) ?? "{}");
    return saved && typeof saved === "object" ? saved : {};
  } catch {
    return {};
  }
}
/** The settings of visitors stay in their browser. */
const device = new Store<Settings>(readDevice());

/** Of the account, or of this browser if nobody is signed in */
export const currentSettings = (): Settings =>
  session.get()?.account?.settings ?? device.get();
export function useSettings(): Settings {
  const visitor = useStore(device);
  return useStore(session)?.account?.settings ?? visitor;
}

let settingsTimer: ReturnType<typeof setTimeout> | undefined;
let unsaved: Settings = {};
/** Shows a setting at once, and saves it a moment later. */
export function saveSettings(change: Settings): void {
  const current = session.get();
  if (!current?.account) {
    device.set((old) => ({ ...old, ...change }));
    try {
      localStorage.setItem(DEVICE, JSON.stringify(device.get()));
    } catch {
      // Without storage, the settings are only for this visit.
    }
    return;
  }
  const settings = { ...current.account.settings, ...change };
  session.set({ ...current, account: { ...current.account, settings } });
  unsaved = { ...unsaved, ...change };
  clearTimeout(settingsTimer);
  settingsTimer = setTimeout(() => {
    const body = { settings: unsaved };
    unsaved = {};
    // Not important: without a connection, the settings are only for this visit.
    void api<Session>("PATCH", "/api/session", body)
      .then((saved) => {
        setSession(saved);
        // A newer change waits already. The answer must not take it back.
        if (saved.account && Object.keys(unsaved).length) {
          const settings = { ...saved.account.settings, ...unsaved };
          session.set({ ...saved, account: { ...saved.account, settings } });
        }
      })
      .catch(() => undefined);
  }, 800);
}
