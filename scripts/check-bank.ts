/**
 * Compares the live question bank with the reviewed files. Only reads.
 *
 *   pnpm check:bank
 */
import { readFileSync } from "node:fs";
import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import { questions } from "../packages/db/src/schema.js";
import { SEED_FILES, same, type BankQuestion } from "./bank.js";

async function main(): Promise<void> {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");

  const files = SEED_FILES.flatMap(
    (file) =>
      JSON.parse(
        readFileSync(new URL(file, import.meta.url), "utf8"),
      ) as BankQuestion[],
  );
  const live = await drizzle(neon(url)).select().from(questions);
  const found: string[] = [];

  for (const question of files) {
    const rows = live.filter((r) => r.questionText === question.questionText);
    const [row] = rows;
    if (!row || rows.length > 1) {
      found.push(`${rows.length} live copies: ${question.questionText}`);
      continue;
    }
    const fields = (Object.keys(question) as (keyof BankQuestion)[]).filter(
      // The study-guide set has no topic of its own: the seeder worked it out.
      (field) => field !== "domain" || question.domain,
    );
    const differ = fields.filter((f) => !same(row[f], question[f]));
    if (differ.length > 0)
      found.push(`${differ.join(", ")} differs: ${question.questionText}`);
  }
  const known = new Set(files.map((q) => q.questionText));
  for (const { questionText } of live)
    if (!known.has(questionText)) found.push(`Only live: ${questionText}`);

  for (const line of found) console.warn(`  ! ${line}`);
  console.log(
    `${live.length} live, ${files.length} in the files, ${found.length} differences.`,
  );
  if (found.length > 0) process.exitCode = 1;
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
