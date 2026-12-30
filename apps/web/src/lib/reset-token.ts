declare global {
  interface Window {
    __resetToken?: string;
  }
}

/**
 * Takes the token out of the address bar before anything that reports page
 * addresses can load. It is then in memory only: a refresh forgets it, and the
 * emailed link still works.
 */
export const STASH_RESET_TOKEN = `(function () {
  var found = /^#token=(.+)$/.exec(location.hash);
  if (!found) return;
  window.__resetToken = found[1];
  history.replaceState(null, "", location.pathname);
})();`;

/** For useSyncExternalStore: it is set before React starts, and then stays. */
export const subscribeResetToken = () => () => {};

export function readResetToken(): string {
  return window.__resetToken ?? "";
}
