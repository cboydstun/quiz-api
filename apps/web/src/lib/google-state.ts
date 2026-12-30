/**
 * Ties a return from Google to the tab that left for it.
 *
 * Google sends people back to `/login?code=`, and that address used to sign in
 * whoever opened it. A link carrying somebody else's unused code would have put
 * the visitor into that person's account, and recorded their practice there.
 */
const KEY = "google-state";

/** Adds a one-time mark to Google's address, and keeps a copy in this tab. */
export function withGoogleState(url: string): string {
  const state = crypto.randomUUID();
  sessionStorage.setItem(KEY, state);
  const target = new URL(url);
  target.searchParams.set("state", state);
  return target.href;
}

/** Whether this tab asked for the code in the address. Good for one answer. */
export function claimGoogleState(search: string): boolean {
  try {
    const kept = sessionStorage.getItem(KEY);
    sessionStorage.removeItem(KEY);
    return kept !== null && kept === new URLSearchParams(search).get("state");
  } catch {
    return false;
  }
}
