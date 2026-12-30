/**
 * Whether a quiz run is under way. It lives only in the page, so changing
 * language mid-run would throw it away; the language link asks first.
 */
let active = false;

export function setRunActive(value: boolean): void {
  active = value;
}

export function isRunActive(): boolean {
  return active;
}
