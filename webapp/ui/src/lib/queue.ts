import { api, ApiError, OfflineError } from "./api";
import { Store } from "./store";
import type { ChangeResult, Op, ServerError } from "./types";

/**
 * Changes wait here until the server accepts them, also if the page was closed or there is no
 * connection. They are sent in order, one after the other.
 */
export interface Change {
  id: string;
  account: string;
  title: string;
  ops: Op[];
  /** Recordings that are sent first: index of the operation → file */
  files?: Record<number, Blob>;
  /** Part of the repair of the same word as this earlier change */
  after?: string;
  /** If the server refuses some operations, send the others. For "confirm these 50 words" */
  partial?: boolean;
}

export interface Failed {
  change: Change;
  errors: ServerError[];
}

export interface QueueState {
  waiting: Change[];
  failed: Failed[];
  offline: boolean;
}

export interface Storage {
  load(account: string): Promise<Change[]>;
  save(change: Change): Promise<void>;
  remove(id: string): Promise<void>;
}

type Send = <T>(method: string, path: string, body?: unknown) => Promise<T>;
type Listener = (change: Change, result: ChangeResult) => void;

const RETRY_MS = [1000, 3000, 10_000, 30_000];

export class Queue {
  readonly state = new Store<QueueState>({
    waiting: [],
    failed: [],
    offline: false,
  });
  private running: Promise<void> | null = null;
  private retry = 0;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private listeners = new Set<Listener>();

  constructor(
    private storage: Storage,
    private send: Send = api,
  ) {}

  /** After the start of the app: what the last visit did not send. */
  async open(account: string): Promise<void> {
    const saved = await this.storage.load(account).catch(() => []);
    this.patch((s) => ({
      waiting: [
        ...saved.filter((c) => !s.waiting.some((w) => w.id === c.id)),
        ...s.waiting,
      ],
    }));
    void this.flush();
  }

  /** Calls the listener for each change that the server accepted. */
  onSent(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  add(change: Change): void {
    this.patch((s) => ({ waiting: [...s.waiting, change] }));
    void this.storage.save(change).catch(() => undefined);
    void this.flush();
  }

  /** The same change again, for example after the user has seen the other value. */
  tryAgain(id: string, ops: Op[]): void {
    const failed = this.state.get().failed.find((f) => f.change.id === id);
    if (!failed) return;
    this.discard(id);
    this.add({ ...failed.change, id: newId(), ops });
  }

  discard(id: string): void {
    this.patch((s) => ({ failed: s.failed.filter((f) => f.change.id !== id) }));
    void this.storage.remove(id).catch(() => undefined);
  }

  /** Takes back a change that is not sent yet, and gives it back. */
  takeBack(id: string): Change | null {
    const { waiting } = this.state.get();
    const index = waiting.findIndex((c) => c.id === id);
    if (index < 0 || (index === 0 && this.running)) return null;
    this.patch(() => ({ waiting: waiting.filter((c) => c.id !== id) }));
    void this.storage.remove(id).catch(() => undefined);
    return waiting[index] ?? null;
  }

  /** Resolves when everything is sent, refused, or there is no connection. */
  flush = (): Promise<void> => {
    clearTimeout(this.timer);
    this.running ??= this.run().finally(() => {
      this.running = null;
    });
    return this.running;
  };

  private async run(): Promise<void> {
    for (;;) {
      const change = this.state.get().waiting[0];
      if (!change) {
        // At once: a change that comes now must start a new run.
        this.running = null;
        return;
      }
      try {
        const result = await this.sendOne(change);
        this.retry = 0;
        this.finish(change);
        this.followUp(change, result);
        for (const listener of [...this.listeners]) listener(change, result);
      } catch (error) {
        if (error instanceof ApiError && !isTemporary(error)) {
          if (change.partial && this.sendRest(change, error)) {
            void this.storage.remove(change.id).catch(() => undefined);
            continue;
          }
          // It stays in the storage: after a reload, the person sees it again.
          this.patch((s) => ({
            waiting: s.waiting.filter((c) => c.id !== change.id),
            offline: false,
          }));
          this.patch((s) => ({
            failed: [...s.failed, { change, errors: error.errors }],
          }));
          continue;
        }
        if (!(error instanceof OfflineError) && !(error instanceof ApiError))
          throw error;
        this.patch(() => ({ offline: true }));
        const wait = RETRY_MS[Math.min(this.retry++, RETRY_MS.length - 1)];
        this.timer = setTimeout(() => void this.flush(), wait);
        return;
      }
    }
  }

  /** Somebody changed a word in the meantime: it comes again in the next review. */
  private sendRest(change: Change, error: ApiError): boolean {
    const refused = new Set(error.errors.map((e) => e.op));
    if (refused.has(null) || error.status === 403) return false;
    const ops = change.ops.filter((_, i) => !refused.has(i));
    if (ops.length === change.ops.length) return false;
    const others = this.state.get().waiting.filter((c) => c.id !== change.id);
    if (!ops.length) {
      this.patch(() => ({ waiting: others, offline: false }));
      return true;
    }
    const rest = { ...change, id: newId(), ops };
    this.patch(() => ({ waiting: [rest, ...others], offline: false }));
    void this.storage.save(rest).catch(() => undefined);
    return true;
  }

  private async sendOne(change: Change): Promise<ChangeResult> {
    const ops = [...change.ops];
    for (const [index, file] of Object.entries(change.files ?? {})) {
      const { upload } = await this.send<{ upload: string }>(
        "POST",
        "/api/audio",
        file,
      );
      ops[Number(index)] = { op: "set_audio", ...ops[Number(index)], upload };
    }
    const { id, title } = change;
    return this.send<ChangeResult>("POST", "/api/changes", { id, title, ops });
  }

  private finish(change: Change): void {
    this.patch((s) => ({
      waiting: s.waiting.filter((c) => c.id !== change.id),
      offline: false,
    }));
    void this.storage.remove(change.id).catch(() => undefined);
  }

  /** The server gave a word another ID or a new audio file: waiting changes must know that. */
  private followUp(change: Change, result: ChangeResult): void {
    const { waiting } = this.state.get();
    const next = waiting.map((later) => {
      let { ops } = later;
      change.ops.forEach((op, i) => {
        const answer = result.results[i];
        if (!answer) return;
        if (op.op === "set_word" && later.after === change.id) {
          ops = ops.map((o) =>
            o.word === op.word
              ? {
                  ...o,
                  word: answer.word,
                  ...(o.op === "set_audio" ? { old: answer.audio ?? "" } : {}),
                }
              : o,
          );
        }
        if (op.op === "set_audio")
          ops = ops.map((o) =>
            o.op === "set_audio" && o.word === op.word
              ? { ...o, old: answer.audio ?? "" }
              : o,
          );
      });
      return ops === later.ops ? later : { ...later, ops };
    });
    if (next.every((c, i) => c === waiting[i])) return;
    this.patch(() => ({ waiting: next }));
    for (const c of next) void this.storage.save(c).catch(() => undefined);
  }

  private patch(change: (state: QueueState) => Partial<QueueState>): void {
    this.state.set((s) => ({ ...s, ...change(s) }));
  }
}

/** The person can sign in again, or wait. The change is not wrong. */
const isTemporary = (error: ApiError): boolean =>
  error.status === 401 || error.status === 429 || error.status === 408;

export const newId = (): string =>
  Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
