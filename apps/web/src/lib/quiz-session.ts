import type { QuizQuestion } from "@/types";

/**
 * A quiz run in progress, written after every answer. A refresh, a tab the
 * phone put away, or a change of language used to throw it out, two hundred
 * questions or not. sessionStorage for the reason `pending-run.ts` gives.
 */
export interface QuizSession {
  /** Lets the server recognise the same run sent twice, refresh or not. */
  runId: string;
  savedAt: number;
  /** Null for a signed-out visitor, until somebody signs in in this tab. */
  userId: string | null;
  difficulty: "EASY" | "MEDIUM" | "HARD";
  questionCount: number | "infinite";
  questions: QuizQuestion[];
  /** Questions missed a moment ago, whose answers had just been on screen. */
  retry: boolean;
  /** A review of past mistakes, whatever address it is resumed from. */
  missed: boolean;
  domain: string | null;
  answers: Record<string, string>;
  /** Answers the server has already, which it will not change. */
  recorded: Record<string, string>;
  index: number;
}

const KEY = "quiz-run";
const KEEP_MS = 24 * 60 * 60 * 1000;

export function saveQuizSession(session: Omit<QuizSession, "savedAt">): void {
  try {
    sessionStorage.setItem(
      KEY,
      JSON.stringify({ ...session, savedAt: Date.now() }),
    );
  } catch {
    // Storage is blocked or full: the run lasts until a refresh.
  }
}

export function readQuizSession(userId: string | null): QuizSession | null {
  try {
    const kept = JSON.parse(
      sessionStorage.getItem(KEY) ?? "null",
    ) as Partial<QuizSession> | null;
    const whole =
      typeof kept?.runId === "string" &&
      typeof kept.savedAt === "number" &&
      Date.now() - kept.savedAt < KEEP_MS &&
      (kept.userId === null || kept.userId === userId) &&
      ["EASY", "MEDIUM", "HARD"].includes(kept.difficulty ?? "") &&
      Array.isArray(kept.questions) &&
      typeof kept.answers === "object" &&
      kept.answers !== null &&
      typeof kept.index === "number" &&
      kept.questions[kept.index] !== undefined;
    return whole ? (kept as QuizSession) : null;
  } catch {
    return null;
  }
}

/** With an id, only that run: another may have begun in the meantime. */
export function clearQuizSession(runId?: string): void {
  try {
    if (runId) {
      const kept = JSON.parse(
        sessionStorage.getItem(KEY) ?? "null",
      ) as Partial<QuizSession> | null;
      if (kept?.runId !== runId) return;
    }
    sessionStorage.removeItem(KEY);
  } catch {
    // Nothing was stored.
  }
}
