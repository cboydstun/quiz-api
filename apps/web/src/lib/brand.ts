/**
 * The brand, for everything that cannot reach the stylesheet or the DOM: the
 * preview cards, the manifest and the generated icon files. The name is
 * SITE_NAME in `site.ts`.
 *
 * After changing the mark or a colour here, regenerate the icon files with
 * `pnpm --filter @quiz/web brand:assets`.
 */

export const MARK_VIEWBOX = "0 0 16 16";

/**
 * A quadcopter from above, on a 16-unit grid so rotors and body land on whole
 * pixels in a browser tab. Every subpath winds clockwise: reversing one would
 * cut a hole where an arm crosses the body.
 */
export const MARK_PATH =
  "M1 1h4v4H1z M11 1h4v4h-4z M1 11h4v4H1z M11 11h4v4h-4z M6 6h4v4H6z " +
  "M4.7 3.3L12.7 11.3L11.3 12.7L3.3 4.7z M11.3 3.3L12.7 4.7L4.7 12.7L3.3 11.3z";

/** Copies of the `--color-*` tokens in global.css; brand.test.ts compares them. */
export const BRAND_COLORS = {
  "ink-900": "#0a0c0d",
  "ink-600": "#1f2427",
  "bone-100": "#f4f3f0",
  "mute-400": "#9aa1a6",
  signal: "#ff6a00",
  go: "#2fd37a",
  abort: "#ff3b30",
} as const;
