import type { TrailRunRecord } from "@/app/trail/types";

/**
 * Runs finished while signed out, held until there is an account to save them
 * to. The latest quiz and the latest trail are kept.
 *
 * sessionStorage rather than localStorage on purpose. It survives the trip to
 * Google and back, but not the tab: on a shared classroom computer the next
 * person to sign in must not be given the last person's run.
 */
export interface RunAnswer {
  questionId: string;
  selectedAnswer: string;
}

export type FinishedRun =
  | { kind: "quiz"; answers: RunAnswer[] }
  | { kind: "trail"; answers: RunAnswer[]; trail: TrailRunRecord };

export type PendingRun = FinishedRun & {
  /** Lets the server recognise the same run sent twice. */
  runId: string;
  finishedAt: number;
  /** Whose it is, once known. Null until somebody signs in. */
  userId: string | null;
};

const KINDS = ["quiz", "trail"] as const;
const keyFor = (kind: FinishedRun["kind"]) => `pending-run:${kind}`;
/** Fired on window when a run is stored. */
export const PENDING_RUN_EVENT = "pending-run";
const KEEP_MS = 24 * 60 * 60 * 1000;

export function storePendingRun(
  run: FinishedRun,
  userId: string | null = null,
  /** Given when it may have been sent already. */
  runId?: string,
): void {
  // A trail with no answers still spends the day. A quiz with none is nothing.
  if (run.kind === "quiz" && run.answers.length === 0) return;
  try {
    const pending: PendingRun = {
      ...run,
      runId: runId ?? crypto.randomUUID(),
      finishedAt: Date.now(),
      userId,
    };
    sessionStorage.setItem(keyFor(run.kind), JSON.stringify(pending));
    window.dispatchEvent(new Event(PENDING_RUN_EVENT));
  } catch {
    // Storage is blocked or full. The run is graded either way.
  }
}

function isPendingRun(
  value: unknown,
  kind: FinishedRun["kind"],
): value is PendingRun {
  if (typeof value !== "object" || value === null) return false;
  const run = value as Partial<Record<string, unknown>>;
  return (
    run.kind === kind &&
    typeof run.runId === "string" &&
    typeof run.finishedAt === "number" &&
    Date.now() - run.finishedAt < KEEP_MS &&
    Array.isArray(run.answers) &&
    run.answers.every(
      (answer: Partial<RunAnswer> | null) =>
        typeof answer?.questionId === "string" &&
        typeof answer.selectedAnswer === "string",
    ) &&
    (kind === "quiz" || (typeof run.trail === "object" && run.trail !== null))
  );
}

export function readPendingRuns(): PendingRun[] {
  return KINDS.flatMap((kind) => {
    try {
      const stored: unknown = JSON.parse(
        sessionStorage.getItem(keyFor(kind)) ?? "null",
      );
      return isPendingRun(stored, kind) ? [stored] : [];
    } catch {
      return [];
    }
  });
}

/**
 * The runs to save for this person, now marked as theirs: one that fails to
 * save must not go to whoever signs in next. Somebody else's are dropped.
 */
export function claimPendingRuns(userId: string): PendingRun[] {
  return readPendingRuns().flatMap((run) => {
    if (run.userId && run.userId !== userId) {
      clearPendingRun(run.runId);
      return [];
    }
    const claimed = { ...run, userId };
    try {
      sessionStorage.setItem(keyFor(run.kind), JSON.stringify(claimed));
    } catch {
      // It was readable, so it can still be sent.
    }
    return [claimed];
  });
}

/** By id, so that a run finished in the meantime is not cleared with it. */
export function clearPendingRun(runId: string): void {
  for (const run of readPendingRuns()) {
    if (run.runId !== runId) continue;
    try {
      sessionStorage.removeItem(keyFor(run.kind));
    } catch {
      // Sending it again saves nothing more, so a leftover does no harm.
    }
  }
}

export function clearAllPendingRuns(): void {
  for (const run of readPendingRuns()) clearPendingRun(run.runId);
}
