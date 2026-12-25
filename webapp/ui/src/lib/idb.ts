import type { Change, Storage } from "./queue";

/** Small key-value tables in the browser: changes that wait, and the state of a review. */
const NAME = "ankilangs";
const TABLES = ["queue", "progress"] as const;
type Table = (typeof TABLES)[number];

let opened: Promise<IDBDatabase> | null = null;

const open = (): Promise<IDBDatabase> =>
  (opened ??= new Promise((resolve, reject) => {
    const request = indexedDB.open(NAME, 1);
    request.onupgradeneeded = () => {
      for (const table of TABLES) request.result.createObjectStore(table);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => {
      opened = null;
      reject(request.error ?? new Error("no storage"));
    };
  }));

async function run<T>(
  table: Table,
  mode: IDBTransactionMode,
  action: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const database = await open();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(table, mode);
    const request = action(transaction.objectStore(table));
    transaction.oncomplete = () => resolve(request.result);
    transaction.onerror = transaction.onabort = () =>
      reject(transaction.error ?? new Error("storage failed"));
  });
}

export const read = <T>(table: Table, key: string): Promise<T | undefined> =>
  run<T | undefined>(
    table,
    "readonly",
    (s) => s.get(key) as IDBRequest<T | undefined>,
  );
export const write = (table: Table, key: string, value: unknown) =>
  run(table, "readwrite", (s) => s.put(value, key));
export const remove = (table: Table, key: string) =>
  run(table, "readwrite", (s) => s.delete(key));

interface Saved {
  order: number;
  change: Change;
}

let order = Date.now();
const orders = new Map<string, number>();

export const queueStorage: Storage = {
  async load(account) {
    const all = await run<Saved[]>(
      "queue",
      "readonly",
      (s) => s.getAll() as IDBRequest<Saved[]>,
    );
    all.sort((a, b) => a.order - b.order);
    for (const s of all) orders.set(s.change.id, s.order);
    return all.map((s) => s.change).filter((c) => c.account === account);
  },
  async save(change) {
    const place = orders.get(change.id) ?? ++order;
    orders.set(change.id, place);
    await write("queue", change.id, { order: place, change } satisfies Saved);
  },
  async remove(id) {
    await remove("queue", id);
  },
};
