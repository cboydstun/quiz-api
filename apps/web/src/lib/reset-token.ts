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

/**
 * Opening the link in a tab already on the page changes only the fragment, so
 * nothing reloads and the script above does not run.
 */
export function subscribeResetToken(onChange: () => void): () => void {
  const onHash = () => {
    const found = /^#token=(.+)$/.exec(window.location.hash);
    if (!found) return;
    window.__resetToken = found[1];
    window.history.replaceState(
      window.history.state,
      "",
      window.location.pathname,
    );
    onChange();
  };
  window.addEventListener("hashchange", onHash);
  return () => window.removeEventListener("hashchange", onHash);
}

export function readResetToken(): string {
  return window.__resetToken ?? "";
}
