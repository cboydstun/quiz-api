import "server-only";
import { asc, eq, isNotNull, sql } from "drizzle-orm";
import { getDb, questions } from "@quiz/db";
import { dealAnswers, drawExam, seededRandom } from "@quiz/graphql";
import { cached, withTimeout, type ReadOptions } from "./cache";

/**
 * Server-side reads for the pages that have to be rendered as HTML rather than
 * fetched by Apollo in the browser.
 *
 * These talk to the database directly instead of posting to our own /v1/graphql
 * route. A server component calling its own HTTP API means a second round trip
 * and a second cold start to produce the same rows, and it needs an absolute
 * URL to itself — which is exactly the sort of thing that works locally and
 * fails on a preview deployment.
 *
 * Every function is bounded by `withTimeout` and rejects on failure, so an
 * empty result always means the bank really holds nothing. See `./cache` for
 * why that distinction matters.
 */

export interface PublishedQuestion {
  id: string;
  questionText: string;
  answers: string[];
  correctAnswer: string;
  explanation: string | null;
  hint: string | null;
}

export function listDomains(options?: ReadOptions): Promise<string[]> {
  return cached(
    "domains",
    60_000,
    () =>
      withTimeout(async () => {
        const rows = await getDb()
          .selectDistinct({ domain: questions.domain })
          .from(questions)
          .where(isNotNull(questions.domain))
          .orderBy(asc(questions.domain));

        return rows
          .map((row) => row.domain)
          .filter((domain): domain is string => domain !== null);
      }, "listDomains"),
    options,
  );
}

export function listPublishedQuestions(
  domain: string,
): Promise<PublishedQuestion[]> {
  return cached(`questions:${domain}`, 60_000, () =>
    withTimeout(async () => {
      const rows = await getDb()
        .select({
          id: questions.id,
          questionText: questions.questionText,
          answers: questions.answers,
          correctAnswer: questions.correctAnswer,
          explanation: questions.explanation,
          hint: questions.hint,
        })
        .from(questions)
        .where(eq(questions.domain, domain))
        // Stable order: a crawler that sees a different page every visit
        // cannot decide the page is about anything. The id settles ties, which
        // questions added together have: a page break could fall inside them.
        .orderBy(asc(questions.createdAt), asc(questions.id));

      // The stored order often has the right answer first.
      return rows.map((row) => ({
        ...row,
        answers: dealAnswers(row.answers, row.id),
      }));
    }, `listPublishedQuestions(${domain})`),
  );
}

/**
 * The questions of /practice-test: one exam in the FAA's mix, and always the same
 * one, so that a printed copy agrees with the page. Each question's place comes
 * from its own id, so adding or removing one moves at most one other.
 */
export function practiceTest(): Promise<PublishedQuestion[]> {
  return cached("practiceTest", 60_000, () =>
    withTimeout(async () => {
      const rows = await getDb()
        .select({
          id: questions.id,
          domain: questions.domain,
          questionText: questions.questionText,
          answers: questions.answers,
          correctAnswer: questions.correctAnswer,
          explanation: questions.explanation,
          hint: questions.hint,
        })
        .from(questions)
        .where(isNotNull(questions.domain));
      const pool = rows
        .map((row) => ({ row, place: seededRandom(row.id, "practice-test")() }))
        .sort((a, b) => a.place - b.place)
        .map(({ row }) => row);
      const drawn = new Set(drawExam(pool).drawn.map(({ id }) => id));
      return pool
        .filter(({ id }) => drawn.has(id))
        .map((row) => ({
          ...row,
          answers: dealAnswers(row.answers, row.id),
        }));
    }, "practiceTest"),
  );
}

/**
 * Every domain's count in one query.
 *
 * The practice index needs a count per domain and was calling countQuestions()
 * once per domain — twelve round trips to produce what one GROUP BY returns,
 * every time a cold instance rendered the page.
 */
export function countByDomain(): Promise<Record<string, number>> {
  return cached("countByDomain", 60_000, () =>
    withTimeout(async () => {
      const rows = await getDb()
        .select({
          domain: questions.domain,
          total: sql<number>`count(*)::int`,
        })
        .from(questions)
        .where(isNotNull(questions.domain))
        .groupBy(questions.domain);

      return Object.fromEntries(
        rows.map((row) => [row.domain as string, row.total]),
      );
    }, "countByDomain"),
  );
}

export function countQuestions(domain?: string): Promise<number> {
  return cached(`count:${domain ?? "all"}`, 60_000, () =>
    withTimeout(async () => {
      const [row] = await getDb()
        .select({ total: sql<number>`count(*)::int` })
        .from(questions)
        .where(domain ? eq(questions.domain, domain) : undefined);
      return row?.total ?? 0;
    }, "countQuestions"),
  );
}
