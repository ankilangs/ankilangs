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
  setSession(loaded);
  return loaded;
}

export function setSession(next: Session): void {
  const before = session.get()?.account?.id;
  session.set(next);
  if (next.account && next.account.id !== before)
    void queue.open(next.account.id);
}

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
export const languageName = (locale: string): string => languageOf(locale).name;
/** Attributes for a text in this language: font, direction, voice of a screen reader. */
export const textIn = (locale: string) => {
  const { tag, rtl } = languageOf(locale);
  return { lang: tag, dir: rtl ? ("rtl" as const) : ("ltr" as const) };
};
export const deckName = (deck: Deck): string =>
  deck.kind === "concepts"
    ? `${languageName(deck.source)} → ${languageName(deck.target)} · ${deck.list_name}`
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

/** Takes the change back if it still waits, or undoes it on the server. */
export async function undoChange(id: string): Promise<void> {
  if (queue.takeBack(id)) return;
  await queue.flush();
  await post(`/api/changes/${id}/undo`, { id: newId() });
}

let settingsTimer: ReturnType<typeof setTimeout> | undefined;
let unsaved: Settings = {};
/** Shows a setting at once, and saves it a moment later. */
export function saveSettings(change: Settings): void {
  const current = session.get();
  if (!current?.account) return;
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
