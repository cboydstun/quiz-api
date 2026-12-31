/**
 * The question bank as it was reviewed, and the only way it may change.
 *
 * `bank-lock.json` holds a hash of every question as it stood when the bank was
 * checked against its sources. It is never regenerated. A later change is an
 * entry in `bank-changes.json` with the words of the source it relies on, and
 * undoing every entry has to lead back to the lock exactly.
 *
 * Imports nothing but node, because the web app's tests use it too.
 */
import { createHash } from "node:crypto";

export const SEED_FILES = [
  "seed-questions.json",
  "seed-questions-authored.json",
];

export interface BankQuestion {
  prompt: string;
  questionText: string;
  answers: string[];
  correctAnswer: string;
  hint?: string | null;
  explanation?: string | null;
  points: number;
  domain?: string | null;
}

/** No `before` adds a question, no `after` removes one. */
export interface BankChange {
  /** A link, or a document and its section. */
  source?: string;
  /** The words of that source that the change relies on, copied exactly. */
  quote?: string;
  reason?: string;
  before?: Partial<BankQuestion> & { questionText: string };
  after?: Partial<BankQuestion>;
}

const FIELDS = [
  "prompt",
  "questionText",
  "answers",
  "correctAnswer",
  "hint",
  "explanation",
  "points",
  "domain",
] as const;

export const same = (a: unknown, b: unknown): boolean =>
  JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

export const hashQuestion = (question: BankQuestion): string =>
  createHash("sha256")
    .update(JSON.stringify(FIELDS.map((field) => question[field] ?? null)))
    .digest("hex");

/** Whether a prompt says where its question comes from. */
export const namesSource = (prompt: string): boolean =>
  /https?:\/\/\S+/.test(prompt) ||
  // The chapters are those of the FAA study guide, FAA-G-8082-22.
  /^Chapter \d[ab]?: \S/.test(prompt) ||
  /FAA-[HG]-\d{4}-\d+/.test(prompt);

/** What an entry lacks before anybody could check it. */
export const missingEvidence = (change: BankChange): string[] =>
  (["source", "quote", "reason"] as const).filter(
    (field) => !change[field]?.trim(),
  );

/** Every way the bank departs from the lock without an entry to account for it. */
export function bankProblems(
  questions: BankQuestion[],
  lock: Record<string, string>,
  changes: BankChange[],
): string[] {
  const problems: string[] = [];
  const bank = new Map(questions.map((q) => [q.questionText, q]));
  if (bank.size !== questions.length)
    problems.push("Two questions have the same wording");

  // Newest first, so that a question changed twice is taken back in order.
  for (const change of [...changes].reverse()) {
    const { before, after } = change;
    const wording = after?.questionText ?? before?.questionText;
    const fail = (why: string) =>
      problems.push(`${why}: ${wording ?? "an entry without a question"}`);

    const lacking = missingEvidence(change);
    if (lacking.length > 0) fail(`Change without ${lacking.join(", ")}`);
    if (!wording) {
      fail("Change that names no question");
      continue;
    }
    if (!after) {
      if (bank.has(wording)) fail("Removed, but still in the bank");
      bank.set(wording, before as BankQuestion);
      continue;
    }
    const current = bank.get(wording);
    const fields = Object.keys(after) as (keyof BankQuestion)[];
    if (!current || !fields.every((f) => same(current[f], after[f]))) {
      fail("Change that the bank does not show");
      continue;
    }
    bank.delete(wording);
    if (!before) continue;
    if (
      !fields.every((f) => f in before) ||
      !Object.keys(before).every((f) => f === "questionText" || f in after)
    )
      fail("Change whose before and after name different fields");
    bank.set(before.questionText, { ...current, ...before });
  }

  for (const [wording, question] of bank) {
    if (!Object.hasOwn(lock, wording))
      problems.push(`Not in the lock: ${wording}`);
    else if (lock[wording] !== hashQuestion(question))
      problems.push(`Changed without an entry: ${wording}`);
  }
  for (const wording of Object.keys(lock))
    if (!bank.has(wording)) problems.push(`Missing: ${wording}`);
  return problems;
}
