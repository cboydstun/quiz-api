import { sql } from "drizzle-orm";
import type { Database } from "@quiz/db";
import { EXAM_AREAS } from "./exam";

interface DomainRow extends Record<string, unknown> {
  domain: string;
  answered: number;
  correct: number;
}

/**
 * How somebody would do on questions they have not just been shown.
 *
 * Each question counts once, by its latest answer. An answer given within a day
 * of the one before it is left out: a run ends by showing the right answers, so
 * getting one right a minute later says nothing about the exam. A flash card
 * shows the answer too, so it starts that day, but as the reader's own verdict
 * it never counts itself.
 */
export async function examRecord(db: Database, userId: string) {
  const result = await db.execute<DomainRow>(sql`
    with answers as (
      select
        question_id,
        is_correct,
        selected_answer,
        created_at,
        lag(created_at) over (
          partition by question_id order by created_at
        ) as seen_at
      from user_responses
      where user_id = ${userId}::uuid
    ),
    latest as (
      select distinct on (question_id) question_id, is_correct
      from answers
      where selected_answer <> ''
        and (seen_at is null or created_at - seen_at >= interval '1 day')
      order by question_id, created_at desc
    )
    select
      q.domain as domain,
      count(*)::int as answered,
      count(*) filter (where latest.is_correct)::int as correct
    from latest
    join questions q on q.id = latest.question_id
    where q.domain is not null
    group by q.domain
  `);
  const rows: DomainRow[] = Array.isArray(result)
    ? (result as DomainRow[])
    : ((result as { rows: DomainRow[] }).rows ?? []);

  return EXAM_AREAS.map(({ name, items, domains }) => {
    const own = rows.filter((row) => domains.includes(row.domain));
    return {
      area: name,
      items,
      answered: own.reduce((sum, row) => sum + row.answered, 0),
      correct: own.reduce((sum, row) => sum + row.correct, 0),
    };
  });
}
