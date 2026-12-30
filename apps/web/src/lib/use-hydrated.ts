import { useSyncExternalStore } from "react";

const subscribe = () => () => {};

/**
 * False in the HTML the server sends, true once the page's code is running.
 *
 * A form in that HTML can be filled in and sent before then, and the browser
 * sends it itself: as a GET, with the password in the address, and so in the
 * history, the server's log and analytics. So a submit button stays disabled
 * until this is true, which stops the Enter key as well, and the form says
 * `method="post"` in case anything gets past that.
 */
export function useHydrated(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
}
