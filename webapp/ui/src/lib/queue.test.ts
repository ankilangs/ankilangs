import { beforeEach, describe, expect, it } from "vitest";
import { ApiError, OfflineError } from "./api";
import { Queue, type Change, type Storage } from "./queue";
import type { ChangeResult, OpResult } from "./types";

class FakeStorage implements Storage {
  saved = new Map<string, Change>();
  load = (account: string) =>
    Promise.resolve(
      [...this.saved.values()].filter((c) => c.account === account),
    );
  save = (change: Change) => {
    this.saved.set(change.id, change);
    return Promise.resolve();
  };
  remove = (id: string) => {
    this.saved.delete(id);
    return Promise.resolve();
  };
}

type Body = { id: string; ops: Record<string, unknown>[] };

/** Answers in order: an error, or the result of the operations. */
class FakeServer {
  bodies: unknown[] = [];
  answers: (Error | OpResult[])[] = [];
  send = <T>(_method: string, path: string, body?: unknown): Promise<T> => {
    if (path === "/api/audio") return Promise.resolve({ upload: "sha" } as T);
    this.bodies.push(body);
    const answer = this.answers.shift() ?? [];
    if (answer instanceof Error) return Promise.reject(answer);
    const result: ChangeResult = { id: (body as Body).id, results: answer };
    return Promise.resolve(result as T);
  };
}

const change = (id: string, ...ops: Change["ops"]): Change => ({
  id,
  account: "ana",
  title: id,
  ops,
});
const refused = (code: string, status = 409) =>
  new ApiError(status, [{ op: 0, field: "", code, message: code }]);

let storage: FakeStorage, server: FakeServer, queue: Queue;
beforeEach(() => {
  storage = new FakeStorage();
  server = new FakeServer();
  queue = new Queue(storage, server.send);
});

describe("queue", () => {
  it("sends changes in order and forgets them", async () => {
    queue.add(change("one"));
    queue.add(change("two"));
    await queue.flush();
    expect(server.bodies.map((b) => (b as Body).id)).toEqual(["one", "two"]);
    expect(storage.saved.size).toBe(0);
  });

  it("keeps a change without a connection and sends the same one later", async () => {
    server.answers = [new OfflineError()];
    queue.add(change("one"));
    await queue.flush();
    expect(queue.state.get()).toMatchObject({ offline: true });
    const reopened = new Queue(storage, server.send);
    await reopened.open("ana");
    await reopened.flush();
    expect(server.bodies.map((b) => (b as Body).id)).toEqual(["one", "one"]);
    expect(reopened.state.get()).toEqual({
      waiting: [],
      failed: [],
      offline: false,
    });
  });

  it("does not send the changes of another account", async () => {
    storage.saved.set("one", change("one"));
    await queue.open("ben");
    await queue.flush();
    expect(server.bodies).toEqual([]);
  });

  it("shows a refused change and goes on with the next one", async () => {
    server.answers = [refused("conflict")];
    queue.add(change("one", { op: "set_word", old: "a" }));
    queue.add(change("two"));
    await queue.flush();
    expect(server.bodies).toHaveLength(2);
    const { failed } = queue.state.get();
    expect(failed.map((f) => f.errors[0]?.code)).toEqual(["conflict"]);
    expect(storage.saved.has("one")).toBe(true);
    queue.tryAgain("one", [{ op: "set_word", old: "b" }]);
    await queue.flush();
    expect(queue.state.get().failed).toEqual([]);
    expect(server.bodies[2]).toMatchObject({
      ops: [{ op: "set_word", old: "b" }],
    });
  });

  it("waits if the person must sign in again", async () => {
    server.answers = [refused("login_required", 401)];
    queue.add(change("one"));
    await queue.flush();
    expect(queue.state.get().waiting).toHaveLength(1);
  });

  it("sends a recording before its change", async () => {
    queue.add({
      ...change("one", { op: "set_audio", word: "w1", upload: "" }),
      files: { 0: new Blob(["x"]) },
    });
    await queue.flush();
    expect(server.bodies[0]).toMatchObject({ ops: [{ upload: "sha" }] });
  });

  it("uses the word that the server connected, only for the same repair", async () => {
    server.answers = [[{ word: "w9", audio: "old.mp3" }]];
    queue.add(change("text", { op: "set_word", word: "w1", text: "x" }));
    queue.add({
      ...change("sound", { op: "set_audio", word: "w1", old: "1.mp3" }),
      after: "text",
    });
    queue.add(change("other", { op: "open_issue", word: "w1" }));
    await queue.flush();
    expect(server.bodies[1]).toMatchObject({
      ops: [{ word: "w9", old: "old.mp3" }],
    });
    expect(server.bodies[2]).toMatchObject({ ops: [{ word: "w1" }] });
  });

  it("knows the new file name after two recordings of one word", async () => {
    server.answers = [[{ audio: "new.mp3" }]];
    const op = { op: "set_audio", word: "w1", old: "1.mp3" };
    queue.add(change("one", op));
    queue.add(change("two", op));
    await queue.flush();
    expect(server.bodies[1]).toMatchObject({ ops: [{ old: "new.mp3" }] });
  });

  it("confirms the other words if one of them changed in the meantime", async () => {
    server.answers = [
      new ApiError(409, [
        { op: 1, field: "text", code: "conflict", message: "" },
      ]),
    ];
    const ops = ["w1", "w2", "w3"].map((word) => ({ op: "confirm", word }));
    queue.add({ ...change("one", ...ops), partial: true });
    await queue.flush();
    expect(server.bodies[1]).toMatchObject({
      ops: [{ word: "w1" }, { word: "w3" }],
    });
    expect(queue.state.get()).toMatchObject({ waiting: [], failed: [] });
  });

  it("takes back a change that is not sent", async () => {
    server.answers = [new OfflineError()];
    queue.add(change("one"));
    queue.add(change("two"));
    await queue.flush();
    expect(queue.takeBack("two")?.id).toBe("two");
    expect(queue.takeBack("two")).toBeNull();
    expect(queue.state.get().waiting.map((c) => c.id)).toEqual(["one"]);
  });
});
