import { useEffect, useRef } from "react";

/**
 * Starts a new screen at its top, for pages that swap one screen for another
 * without a change of address. The browser leaves the scroll position alone
 * then, so on a phone a quiz ended below its own score, and the button that was
 * pressed goes, taking the keyboard's place with it.
 *
 * Pass null for a screen that sees to this itself, and undefined until it is
 * known which one it is. Nothing happens on arrival, which is the browser's
 * business.
 */
export function useScreenTop(screen: string | null | undefined): void {
  const last = useRef(screen);
  useEffect(() => {
    if (last.current === screen) return;
    const arriving = last.current === undefined;
    last.current = screen;
    if (arriving || !screen) return;
    window.scrollTo(0, 0);
    const heading = document.querySelector<HTMLElement>("main h1, h1");
    if (!heading) return;
    heading.tabIndex = -1;
    heading.style.outline = "none";
    heading.focus({ preventScroll: true });
  }, [screen]);
}
