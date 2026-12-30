/**
 * Where the session token lives: `localStorage` for a device somebody asked to
 * be remembered on, `sessionStorage` for one they did not, which forgets it
 * when the tab closes.
 */
const KEY = "token";
const FORGET = "forget-device";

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

/** Calls back when another tab signs in or out. */
export function subscribeToken(onChange: () => void): () => void {
  const onStorage = (event: StorageEvent) => {
    // A null key is a whole clear, as from the browser's settings.
    if (event.key === KEY || event.key === null) onChange();
  };
  window.addEventListener("storage", onStorage);
  return () => window.removeEventListener("storage", onStorage);
}
