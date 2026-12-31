/**
 * Applies a reviewed set of corrections to questions already in the bank.
 *
 *   pnpm correct:questions scripts/bank-changes.json
 *   pnpm correct:questions scripts/bank-changes.json --apply
 *
 * Without --apply it only reports. This is the only way to change a question
 * that is live, and every change needs the words of its source (see bank.ts).
 * An added question is inserted by `seed:questions` instead.
 *
 * Each correction carries the text it expects to replace. A row that differs,
 * because somebody has edited it since, is left alone and named. The rows as
 * they were are written beside the corrections before anything changes, in the
 * same format, so running the script on that file puts them back.
 */
import { writeFileSync, readFileSync } from "node:fs";
import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import { and, eq } from "drizzle-orm";
import { questions } from "../packages/db/src/schema.js";
import {
  missingEvidence,
  same,
  type BankChange,
  type BankQuestion,
} from "./bank.js";

type Correction = Required<Pick<BankChange, "before" | "after">>;

/** Written before quotes were asked for, or by this script to undo a change. */
const EXEMPT =
  /(^|\/)corrections-2026-12-30(\.undo-\d+)?\.json$|\.undo-\d+\.json$/;

async function main(): Promise<void> {
  const args = process.argv.slice(2).filter((arg) => arg !== "--");
  const apply = args.includes("--apply");
  const file = args.find((arg) => !arg.startsWith("--"));
  if (!file) throw new Error("Usage: correct:questions <file.json> [--apply]");
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");

  const changes = JSON.parse(readFileSync(file, "utf8")) as BankChange[];
  if (!EXEMPT.test(file))
    for (const change of changes) {
      const lacking = missingEvidence(change);
      if (lacking.length > 0)
        throw new Error(
          `No ${lacking.join(", ")} for: ${(change.before ?? change.after)?.questionText}`,
        );
    }
  const corrections = changes.filter(
    (change): change is Correction => !!change.before && !!change.after,
  );
  const db = drizzle(neon(url));
  const bank = await db.select().from(questions);

  for (const { before, after } of changes) {
    const live = bank.some(
      (row) => row.questionText === (before ?? after)?.questionText,
    );
    if (!before && !live)
      console.warn(`  ! add with seed:questions: ${after?.questionText}`);
    // Deleting takes every answer given to it along, so that is done by hand.
    if (!after && live)
      console.warn(`  ! still live, delete by hand: ${before?.questionText}`);
  }

  const todo: { id: string; correction: Correction }[] = [];
  let done = 0;
  for (const correction of corrections) {
    const { before, after } = correction;
    const fields = Object.keys(after) as (keyof BankQuestion)[];
    const name = before.questionText.slice(0, 80);

    const finished = bank.find(
      (row) =>
        row.questionText === (after.questionText ?? before.questionText) &&
        fields.every((field) => same(row[field], after[field])),
    );
    if (finished) {
      done += 1;
      continue;
    }
    const rows = bank.filter((r) => r.questionText === before.questionText);
    const [row] = rows;
    if (!row || rows.length > 1) {
      console.warn(`  ! ${rows.length} rows match, skipped: ${name}`);
      continue;
    }
    const changed = fields.filter((field) => !same(row[field], before[field]));
    if (changed.length > 0) {
      console.warn(
        `  ! edited since (${changed.join(", ")}), skipped: ${name}`,
      );
      continue;
    }
    const next = { ...row, ...after };
    if (!next.answers.includes(next.correctAnswer))
      throw new Error(`The right answer is not among the answers: ${name}`);
    todo.push({ id: row.id, correction });
  }

  console.log(
    `${corrections.length} corrections: ${todo.length} to make, ${done} already made, ` +
      `${corrections.length - todo.length - done} skipped.`,
  );
  if (!apply || todo.length === 0) {
    if (!apply) console.log("Nothing written. Add --apply to write.");
    return;
  }

  const undo = file.replace(/\.json$/, `.undo-${Date.now()}.json`);
  writeFileSync(
    undo,
    JSON.stringify(
      todo.map(({ correction: { before, after } }) => {
        const fields = Object.keys(after) as (keyof BankQuestion)[];
        return {
          before: { questionText: before.questionText, ...after },
          after: Object.fromEntries(fields.map((f) => [f, before[f] ?? null])),
        };
      }),
      null,
      2,
    ),
  );
  console.log(`To put them back, run this script on ${undo}`);

  let written = 0;
  for (const { id, correction } of todo) {
    const rows = await db
      .update(questions)
      .set({ ...correction.after, updatedAt: new Date() })
      // The wording again, in case it was edited since the read above.
      .where(
        and(
          eq(questions.id, id),
          eq(questions.questionText, correction.before.questionText),
        ),
      )
      .returning({ id: questions.id });
    written += rows.length;
  }
  console.log(`${written} questions corrected.`);
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
