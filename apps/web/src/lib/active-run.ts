/**
 * Whether a quiz run is under way. Changing language stops
 * it, clock and all, until it is taken up again; the language link asks first.
 */
let active = false;

export function setRunActive(value: boolean): void {
  active = value;
}

export function isRunActive(): boolean {
  return active;
}
