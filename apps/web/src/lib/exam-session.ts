import type { GradedEntry } from "./grading";
import type { RunAnswer } from "./pending-run";

/**
 * A practice exam in progress. Kept outside React so that a refresh, or a
 * closed laptop, two hours in does not lose it. sessionStorage for the reason
 * `pending-run.ts` gives: it must not outlive the tab on a shared computer.
 */
export interface ExamQuestion {
  id: string;
  questionText: string;
  answers: string[];
  points: number;
  /** The FAA content area it counts towards. */
  area: string;
}

export interface ExamSession {
  /** Lets the server recognise the same exam saved twice. */
  runId: string;
  /** Epoch ms. The clock is worked out from this, so it runs while away. */
  startedAt: number;
  minutes: number;
  passPercent: number;
  standIns: number;
  questions: ExamQuestion[];
  /** Question id to the chosen answer. */
  answers: Record<string, string>;
  flagged: string[];
  index: number;
  /** Whose it is, once known. Nobody else may see it or have it saved. */
  userId: string | null;
  /**
   * Set once graded. The exam stays stored until the next one starts, so
   * neither a refresh nor a failed save can lose a result.
   */
  result?: {
    breakdown: GradedEntry[];
    timedOut: boolean;
    /** On somebody's record, or handed to `pending-run.ts` to get there. */
    recorded: "saved" | "held" | null;
  };
}

/**
 * The FAA's published mix, for the page before the exam starts and for the
 * order of the results. The draw itself is the server's:
 * `packages/graphql/src/exam.ts`, which gives the source. Not imported, because
 * that package would bring the API into the browser bundle; a test holds the
 * two together.
 */
export const EXAM_MIX = [
  { area: "Regulations", items: 29 },
  { area: "Airspace", items: 12 },
  { area: "Weather", items: 3 },
  { area: "Loading and performance", items: 1 },
  { area: "Operations", items: 15 },
] as const;

const KEY = "practice-exam";
const CHANGED = "practice-exam";
/** Holds the exam where storage is blocked. It then lasts until a refresh. */
let fallback: string | null = null;

/** The stored exam as text: a stable value for useSyncExternalStore. */
export function examSnapshot(): string | null {
  try {
    return sessionStorage.getItem(KEY) ?? fallback;
  } catch {
    return fallback;
  }
}

export function subscribeExam(onChange: () => void): () => void {
  window.addEventListener(CHANGED, onChange);
  return () => window.removeEventListener(CHANGED, onChange);
}

export function parseExam(stored: string | null): ExamSession | null {
  if (!stored) return null;
  try {
    const exam = JSON.parse(stored) as Partial<ExamSession> | null;
    const whole =
      typeof exam?.runId === "string" &&
      typeof exam.startedAt === "number" &&
      typeof exam.minutes === "number" &&
      typeof exam.index === "number" &&
      typeof exam.answers === "object" &&
      exam.answers !== null &&
      Array.isArray(exam.flagged) &&
      Array.isArray(exam.questions) &&
      exam.questions.length > 0 &&
      exam.index < exam.questions.length &&
      (exam.result === undefined || Array.isArray(exam.result?.breakdown));
    return whole ? (exam as ExamSession) : null;
  } catch {
    return null;
  }
}

export function saveExam(exam: ExamSession): void {
  const text = JSON.stringify(exam);
  fallback = null;
  try {
    sessionStorage.setItem(KEY, text);
  } catch {
    fallback = text;
  }
  window.dispatchEvent(new Event(CHANGED));
}

export function clearExam(): void {
  fallback = null;
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    // Nothing was stored.
  }
  window.dispatchEvent(new Event(CHANGED));
}

export function secondsLeft(exam: ExamSession, now: number): number {
  const end = exam.startedAt + exam.minutes * 60_000;
  return Math.max(0, Math.ceil((end - now) / 1000));
}

/** "1:59:05" */
export function formatClock(seconds: number): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  const minutes = Math.floor(seconds / 60);
  return `${Math.floor(minutes / 60)}:${pad(minutes % 60)}:${pad(seconds % 60)}`;
}

export function examAnswers(exam: ExamSession): RunAnswer[] {
  return Object.entries(exam.answers).map(([questionId, selectedAnswer]) => ({
    questionId,
    selectedAnswer,
  }));
}

/** Every question, blanks included, so that the review can explain those too. */
export function answersToGrade(exam: ExamSession): RunAnswer[] {
  return exam.questions.map(({ id }) => ({
    questionId: id,
    selectedAnswer: exam.answers[id] ?? "",
  }));
}

/**
 * The account requests are being sent as right now. Another tab can sign
 * somebody else in without this one hearing of it. Read, not verified: it only
 * decides whether to send.
 */
export function tokenUserId(): string | null {
  try {
    const claims = localStorage.getItem("token")!.split(".")[1]!;
    const { _id } = JSON.parse(
      atob(claims.replace(/-/g, "+").replace(/_/g, "/")),
    ) as { _id?: unknown };
    return typeof _id === "string" ? _id : null;
  } catch {
    return null;
  }
}

/** Right and total for each area, in the order the FAA lists them. */
export function scoreByArea(
  questions: readonly ExamQuestion[],
  correctIds: ReadonlySet<string>,
  order: readonly string[],
): { area: string; correct: number; total: number }[] {
  return order.flatMap((area) => {
    const items = questions.filter((question) => question.area === area);
    if (items.length === 0) return [];
    const correct = items.filter((q) => correctIds.has(q.id)).length;
    return [{ area, correct, total: items.length }];
  });
}
