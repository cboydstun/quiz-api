/**
 * Where the session token lives: `localStorage` for a device somebody asked to
 * be remembered on, `sessionStorage` for one they did not, which forgets it
 * when the tab closes.
 */
const KEY = "token";
const FORGET = "forget-device";
const SIGNED_OUT = "signed-out";

/** The untrusted contents: only the server can say whether it is any good. */
export function readToken(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return sessionStorage.getItem(KEY) ?? localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

export function storeToken(token: string): void {
  try {
    const forget = !remembersDevice();
    clearToken();
    (forget ? sessionStorage : localStorage).setItem(KEY, token);
  } catch {
    // Storage is blocked, so the session lasts until a refresh.
  }
}

/** A new token for the same session, kept wherever the old one was. */
export function replaceToken(token: string): void {
  try {
    const store =
      sessionStorage.getItem(KEY) === null ? localStorage : sessionStorage;
    store.setItem(KEY, token);
  } catch {
    // Storage is blocked, so there was no session to keep.
  }
}

export function clearToken(): void {
  try {
    sessionStorage.removeItem(KEY);
    localStorage.removeItem(KEY);
  } catch {
    // Nothing was stored.
  }
}

/**
 * Removes a token the server refused, and only that one: another tab may have
 * signed in, or been given a new token, since it was sent. Says whether it was
 * still here.
 */
export function dropToken(refused: string | null): boolean {
  let found = false;
  try {
    for (const store of [sessionStorage, localStorage]) {
      if (refused === null || store.getItem(KEY) !== refused) continue;
      store.removeItem(KEY);
      found = true;
    }
  } catch {
    // Nothing was stored.
  }
  return found;
}

/** Whether a failure means the session is over: see `auth-contract.test.ts`. */
export function isSessionRefused(message: string): boolean {
  return /unauthorized|unauthenticated/i.test(message);
}

/**
 * Tells other tabs that somebody chose to leave. A token that merely vanishes
 * has expired or been refused, and its owner is expected back.
 */
export function announceSignOut(userId: string): void {
  try {
    localStorage.setItem(SIGNED_OUT, userId);
    localStorage.removeItem(SIGNED_OUT);
  } catch {
    // Storage is blocked, so no other tab shares this session.
  }
}

/** Kept in the tab rather than in the page, to survive the trip to Google. */
export function rememberDevice(remember: boolean): void {
  try {
    if (remember) sessionStorage.removeItem(FORGET);
    else sessionStorage.setItem(FORGET, "1");
  } catch {
    // Then nothing can be remembered in any case.
  }
}

export function remembersDevice(): boolean {
  try {
    return sessionStorage.getItem(FORGET) === null;
  } catch {
    return false;
  }
}

/** Read, not verified: only good for telling one account from another. */
export function userIdOf(token: string | null): string | null {
  try {
    const { _id } = JSON.parse(
      atob(token!.split(".")[1]!.replace(/-/g, "+").replace(/_/g, "/")),
    ) as { _id?: unknown };
    return typeof _id === "string" ? _id : null;
  } catch {
    return null;
  }
}

/**
 * Calls back when another tab changes the stored token, and separately when
 * somebody there pressed Sign Out. A tab holding a token of its own did not
 * share that session, so it is not told.
 */
export function subscribeToken(
  onChange: () => void,
  onSignOut: (userId: string) => void,
): () => void {
  const onStorage = (event: StorageEvent) => {
    if (event.key === SIGNED_OUT) {
      if (event.newValue && sessionStorage.getItem(KEY) === null)
        onSignOut(event.newValue);
      return;
    }
    // A null key is a whole clear, as from the browser's settings.
    if (event.key === KEY || event.key === null) onChange();
  };
  window.addEventListener("storage", onStorage);
  return () => window.removeEventListener("storage", onStorage);
}
