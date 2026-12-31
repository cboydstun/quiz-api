/**
 * Applies a reviewed set of corrections to questions already in the bank.
 *
 *   pnpm correct:questions scripts/corrections-2026-12-30.json
 *   pnpm correct:questions scripts/corrections-2026-12-30.json --apply
 *
 * Without --apply it only reports. `seed:questions --update` cannot do this
 * job: it matches on the question's wording, and some of these change it.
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

interface Fields {
  prompt?: string;
  questionText?: string;
  answers?: string[];
  correctAnswer?: string;
  hint?: string | null;
  explanation?: string | null;
}
interface Correction {
  before: Fields & { questionText: string };
  after: Fields;
}

const same = (a: unknown, b: unknown) =>
  JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

async function main(): Promise<void> {
  const args = process.argv.slice(2).filter((arg) => arg !== "--");
  const apply = args.includes("--apply");
  const file = args.find((arg) => !arg.startsWith("--"));
  if (!file) throw new Error("Usage: correct:questions <file.json> [--apply]");
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");

  const corrections = JSON.parse(readFileSync(file, "utf8")) as Correction[];
  const db = drizzle(neon(url));
  const bank = await db.select().from(questions);

  const todo: { id: string; correction: Correction }[] = [];
  let done = 0;
  for (const correction of corrections) {
    const { before, after } = correction;
    const fields = Object.keys(after) as (keyof Fields)[];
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
        const fields = Object.keys(after) as (keyof Fields)[];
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
