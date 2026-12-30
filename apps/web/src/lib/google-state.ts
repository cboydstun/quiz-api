/**
 * Ties a return from Google to the tab that left for it.
 *
 * Google sends people back to `/login?code=`, and that address used to sign in
 * whoever opened it. A link carrying somebody else's unused code would have put
 * the visitor into that person's account, and recorded their practice there.
 */
const KEY = "google-state";

/**
 * Where to send somebody who pressed the Google button: Google's address, with
 * a one-time mark that this tab keeps a copy of.
 *
 * Google returns everybody to one site. From any other address of this app,
 * such as a preview, the copy would be left behind, so those visitors go to the
 * same page there first and press the button again.
 */
export function withGoogleState(url: string): string {
  const target = new URL(url);
  const back = target.searchParams.get("redirect_uri");
  const home = back ? new URL(back).origin : window.location.origin;
  if (home !== window.location.origin) return home + window.location.pathname;

  const state = crypto.randomUUID();
  sessionStorage.setItem(KEY, state);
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
