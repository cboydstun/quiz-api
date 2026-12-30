import "server-only";

/**
 * Guarantees for the server-side reads behind the public pages.
 *
 * **A deadline.** `neon()` retries a failed connection, so an unreachable
 * database does not throw — it hangs, past Next's 60-second per-page budget,
 * and takes the build or the request down with it.
 *
 * **Failure is not emptiness.** A read that fails rejects with
 * `ReadUnavailableError`; it never resolves to an empty result. These used to
 * return `[]` on a timeout, and /practice/[domain] took "no domains" to mean
 * "no such page" — so a slow database served crawlers a 404 for pages that
 * exist. Callers that can render without the data opt in with `orNull`.
 *
 * **A short memo.** Fluid Compute reuses instances, so an in-process TTL cache
 * absorbs most repeat reads. Only successes are stored, and the last good value
 * outlives its TTL as the answer to fall back on when a refresh fails.
 */

/** Long enough for a suspended database to wake, well inside Next's budget. */
const DEFAULT_TIMEOUT_MS = 8_000;
const DEFAULT_TTL_MS = 60_000;

export class ReadUnavailableError extends Error {
  constructor(label: string, options?: ErrorOptions) {
    super(`${label}: the database could not be read`, options);
    this.name = "ReadUnavailableError";
  }
}

export async function withTimeout<T>(
  work: () => Promise<T>,
  label: string,
  timeoutMs = DEFAULT_TIMEOUT_MS,
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;

  try {
    return await Promise.race([
      work(),
      new Promise<never>((_resolve, reject) => {
        timer = setTimeout(
          () => reject(new Error(`timed out after ${timeoutMs}ms`)),
          timeoutMs,
        );
      }),
    ]);
  } catch (error) {
    console.error(`${label}:`, error);
    throw new ReadUnavailableError(label, { cause: error });
  } finally {
    if (timer) clearTimeout(timer);
  }
}

const entries = new Map<string, { value: unknown; expiresAt: number }>();
const inFlight = new Map<string, Promise<unknown>>();

/**
 * Concurrent callers share one read: a page and its generateMetadata both ask
 * for the domain list, and should not wait on it separately.
 */
export async function cached<T>(
  key: string,
  ttlMs: number = DEFAULT_TTL_MS,
  work: () => Promise<T>,
): Promise<T> {
  const hit = entries.get(key);
  if (hit && hit.expiresAt > Date.now()) return hit.value as T;

  let read = inFlight.get(key) as Promise<T> | undefined;
  if (!read) {
    read = work()
      .then((value) => {
        entries.set(key, { value, expiresAt: Date.now() + ttlMs });
        return value;
      })
      .finally(() => inFlight.delete(key));
    inFlight.set(key, read);
  }

  try {
    return await read;
  } catch (error) {
    if (hit) return hit.value as T;
    throw error;
  }
}

/** For callers that can render without the value. Null means "not known". */
export async function orNull<T>(read: Promise<T>): Promise<T | null> {
  try {
    return await read;
  } catch (error) {
    if (error instanceof ReadUnavailableError) return null;
    throw error;
  }
}
