import { useEffect } from "react";
import { tx } from "../i18n/known";
import { get, messageOf } from "../lib/api";
import {
  change,
  currentSettings,
  queue,
  session,
  undoChange,
} from "../lib/app";
import { t } from "../lib/i18n";
import { Store } from "../lib/store";
import type { Op, TableConcept } from "../lib/types";
import { toast } from "../ui/toast";
import { applyLocally, type Todo } from "./table";

/** Shared by the table, the panel of a concept, and the command palette. */
export const rows = new Store<TableConcept[] | null>(null);
export const todo = new Store<Todo>({});
export const problem = new Store("");
export const columns = new Store<string[]>([]);

const WANTED = ["en_us", "de_de", "es_es", "fr_fr"];

let owner: string | undefined;
export function startColumns(): void {
  // After a sign-in, the columns of the account replace the ones of the visitor.
  const account = session.get()?.account?.id ?? "";
  if (columns.get().length && owner === account) return;
  owner = account;
  const all = session.get()?.languages?.map((l) => l.locale) ?? [];
  const saved = currentSettings().table_locales?.split(",");
  const found = (saved ?? WANTED).filter((l) => all.includes(l));
  columns.set(found.length ? found : all.slice(0, 4));
}

let number = 0;
/** The newest state of the server. An older answer never replaces a newer one. */
export async function loadTable(): Promise<void> {
  const mine = ++number;
  const locales = columns.get().join(",");
  // A change that still waits would disappear for a moment.
  const isNewest = () => mine === number && !queue.state.get().waiting.length;
  try {
    // The to-do lists are for admins.
    const lists =
      session.get()?.account?.role === "admin"
        ? get<Todo>(`/api/todo?locales=${locales}`)
        : Promise.resolve({});
    // If the table fails, nobody waits for the lists.
    lists.catch(() => undefined);
    const table = await get<{ concepts: TableConcept[] }>(
      `/api/concepts?locales=${locales}`,
    );
    if (isNewest()) rows.set(table.concepts);
    const loaded = await lists;
    if (isNewest()) {
      todo.set(loaded);
      problem.set("");
    }
  } catch (error) {
    if (mine === number) problem.set(messageOf(error));
  }
}

/** Loads now, and after each change. */
export function useTableData(): void {
  useEffect(() => {
    startColumns();
    void loadTable();
    const stop = columns.subscribe(() => void loadTable());
    let waiting = queue.state.get().waiting.length;
    const stopQueue = queue.state.subscribe(() => {
      const next = queue.state.get().waiting.length;
      if (waiting && !next) void loadTable();
      waiting = next;
    });
    return () => {
      stop();
      stopQueue();
    };
  }, []);
}

const mine: string[] = [];

/** Sends a change, shows it at once, and remembers it for the key U. */
export function edit(title: string, ops: Op[], files?: Record<number, Blob>) {
  for (const op of ops) rows.set((old) => old && applyLocally(old, op));
  const id = change(title, ops, { files });
  mine.push(id);
  toast(tx(title), [t("Undo"), () => void undo(id)]);
}

export async function undo(id = mine.at(-1)): Promise<void> {
  if (!id)
    return toast(t("Nothing to undo here. Older changes: page “Changes”"));
  try {
    await undoChange(id);
    mine.splice(mine.indexOf(id), 1);
    toast(t("Undone"));
  } catch (error) {
    toast(messageOf(error));
  }
  await loadTable();
}
