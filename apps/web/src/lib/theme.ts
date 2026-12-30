/**
 * Dark is the design and the default. Light is a choice, kept in this browser
 * and applied as `data-theme` on <html>, which swaps the colour tokens in
 * global.css. No component knows which one is on.
 */
export type Theme = "dark" | "light";

const KEY = "theme";
const CHANGED = "theme";

/** Runs in <head>, before the first paint, so light never flashes dark. */
export const APPLY_THEME = `try {
  if (localStorage.getItem("${KEY}") === "light")
    document.documentElement.dataset.theme = "light";
} catch (e) {}`;

export function currentTheme(): Theme {
  return document.documentElement.dataset.theme === "light" ? "light" : "dark";
}

export function setTheme(theme: Theme): void {
  if (theme === "light") document.documentElement.dataset.theme = "light";
  else delete document.documentElement.dataset.theme;
  try {
    localStorage.setItem(KEY, theme);
  } catch {
    // Storage is blocked. It lasts until the page is reloaded.
  }
  window.dispatchEvent(new Event(CHANGED));
}

export function subscribeTheme(onChange: () => void): () => void {
  window.addEventListener(CHANGED, onChange);
  return () => window.removeEventListener(CHANGED, onChange);
}
