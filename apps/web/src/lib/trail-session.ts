import type { DebriefEntry } from "@/app/trail/types";
import type { TrailState } from "@/app/trail/engine";
import type { RunAnswer } from "./pending-run";

/**
 * Today's trail in progress, written after every answer. Each answer is graded
 * and recorded as it is given, so a refresh that forgot the run handed out a
 * second attempt at questions whose answers had just been shown, and cost
 * anyone who refreshed by accident their place. sessionStorage for the reason
 * `pending-run.ts` gives.
 */
export interface TrailSession {
  date: string;
  /** Null for a signed-out visitor, until somebody signs in in this tab. */
  userId: string | null;
  run: TrailState;
  debrief: DebriefEntry[];
  chosen: RunAnswer[];
}

const KEY = "trail-run";

export function saveTrailSession(session: TrailSession): void {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(session));
  } catch {
    // Storage is blocked: the run lasts until a refresh.
  }
}

export function readTrailSession(
  date: string,
  userId: string | null,
): TrailSession | null {
  try {
    const kept = JSON.parse(
      sessionStorage.getItem(KEY) ?? "null",
    ) as Partial<TrailSession> | null;
    const whole =
      kept?.date === date &&
      (kept.userId === null || kept.userId === userId) &&
      typeof kept.run?.legIndex === "number" &&
      typeof kept.run.questionIndex === "number" &&
      Array.isArray(kept.debrief) &&
      Array.isArray(kept.chosen);
    return whole ? (kept as TrailSession) : null;
  } catch {
    return null;
  }
}

export function clearTrailSession(): void {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    // Nothing was stored.
  }
}
