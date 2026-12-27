import { tx } from "../i18n/known";
import type { ServerError } from "./types";

/** The server answered, but said no. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly errors: ServerError[],
  ) {
    super(errors[0]?.message ?? `Error ${status}`);
  }
  get code(): string {
    return this.errors[0]?.code ?? "";
  }
}

/** No answer: no connection, or the server is not there. Trying later makes sense. */
export class OfflineError extends Error {
  constructor() {
    super("No connection to the server.");
  }
}

const TIMEOUT_MS = 30_000;

export async function api<T>(
  method: string,
  path: string,
  body?: unknown,
): Promise<T> {
  const isFile = body instanceof Blob;
  let response: Response;
  try {
    response = await fetch(path, {
      method,
      body:
        body === undefined ? undefined : isFile ? body : JSON.stringify(body),
      headers:
        body === undefined || isFile
          ? {}
          : { "Content-Type": "application/json" },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    throw new OfflineError();
  }
  // A proxy says 502 to 504 while the server restarts.
  if (response.status >= 500) throw new OfflineError();
  if (response.status === 204) return undefined as T;
  const answer: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const errors = (answer as { errors?: ServerError[] } | null)?.errors ?? [];
    throw new ApiError(response.status, errors);
  }
  return answer as T;
}

export const get = <T>(path: string) => api<T>("GET", path);
export const post = <T>(path: string, body: unknown = {}) =>
  api<T>("POST", path, body);

export const messageOf = (error: unknown): string =>
  tx(error instanceof Error ? error.message : String(error));
