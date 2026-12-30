import { eq, inArray, sql } from "drizzle-orm";
import { questions } from "@quiz/db";
import type { Resolvers } from "../generated/types";
import { requireAuth, requireWithinRateLimit } from "../auth/guards";
import { PUBLIC_RULE, SAVE_RUN_RULE, SUBMIT_RULE } from "../rate-limit";
import { badInput, notFound } from "../errors";
import { assertPlausibleRun, assertRecordableDate } from "./trail";

/** Matches the largest run the configuration screen offers. */
const MAX_GRADED_RUN = 200;

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/**
 * The streak moves with every answer as well as in updateLoginStreak.
 *
 * It used to advance only when /profile was opened, so somebody who answered
 * questions every day and never visited their record had a streak of zero.
 * Expressed in SQL rather than read-modify-write because a run fires these
 * concurrently, and expressed as calendar-day comparisons to match
 * nextStreak(): same day is a no-op, yesterday increments, anything older
 * starts again at one.
 */
const ADVANCE_STREAK = sql.raw(`consecutive_login_days = case
            when last_login_date is null then 1
            when last_login_date::date = now()::date then greatest(consecutive_login_days, 1)
            when last_login_date::date = (now() - interval '1 day')::date then consecutive_login_days + 1
            else 1
          end,
          last_login_date     = now()`);

interface SavedRunRow extends Record<string, unknown> {
  answered: number;
  correct: number;
  points: number;
  days: number;
}

export const responseResolvers: Resolvers = {
  Mutation: {
    /**
     * The quiz page submits every answered question at once through
     * Promise.all, so several of these run concurrently for the same user.
     *
     * The write is a single statement for two reasons: the counters are
     * relative increments rather than read-modify-write (so concurrent
     * submissions cannot clobber each other), and the neon-http driver has no
     * transactions — the response row and the counter bump have to land or
     * fail together within one statement or not at all.
     */
    submitAnswer: async (_parent, { questionId, selectedAnswer }, context) => {
      const viewer = await requireAuth(context);
      await requireWithinRateLimit(context, "submit", SUBMIT_RULE);

      const [question] = await context.db
        .select()
        .from(questions)
        .where(eq(questions.id, questionId))
        .limit(1);

      if (!question) throw notFound("Question not found");

      // An answer that was never on offer cannot have been chosen by anyone
      // using the app. Without this the mutation is a free-text oracle: submit
      // guesses until one grades true, then submit the winner for points.
      if (!question.answers.includes(selectedAnswer)) {
        throw badInput("That answer is not one of the options");
      }

      const isCorrect = question.correctAnswer === selectedAnswer;

      await context.db.execute(sql`
        with response as (
          insert into user_responses (user_id, question_id, selected_answer, is_correct)
          values (
            ${viewer.id}::uuid,
            ${question.id}::uuid,
            ${selectedAnswer},
            ${isCorrect}
          )
          returning 1
        )
        update users set
          questions_answered  = questions_answered  + 1,
          questions_correct   = questions_correct   + ${isCorrect ? 1 : 0},
          questions_incorrect = questions_incorrect + ${isCorrect ? 0 : 1},
          score               = score               + ${isCorrect ? question.points : 0},
          ${ADVANCE_STREAK},
          updated_at          = now()
        where id = ${viewer.id}::uuid
          and exists (select 1 from response)
      `);

      return {
        success: true,
        isCorrect,
        correctAnswer: question.correctAnswer,
        explanation: question.explanation,
      };
    },

    /**
     * A run finished while signed out, saved once there is an account.
     *
     * One statement, for the reasons submitAnswer gives, and because half a
     * saved run could not be told from a whole one. Repeating it is harmless:
     * every response id is derived from the run, the account and the question,
     * so a second insert conflicts, and only rows that went in are counted.
     *
     * A trail run hangs off its day. If the account already flew it, the day
     * row conflicts and the answers are left out too — otherwise signing out
     * and flying again would be worth points.
     */
    saveRun: async (_parent, { input }, context) => {
      const viewer = await requireAuth(context);
      await requireWithinRateLimit(context, "save-run", SAVE_RUN_RULE);

      const { runId, answers, trail } = input;
      if (!UUID.test(runId)) throw badInput("runId must be a UUID");
      if (answers.length > MAX_GRADED_RUN) {
        throw badInput(`A run cannot exceed ${MAX_GRADED_RUN} answers`);
      }
      if (trail) {
        assertRecordableDate(trail.trailDate, new Date());
        assertPlausibleRun(trail);
      }

      // The first answer to a question stands.
      const chosen = new Map<string, string>();
      for (const { questionId, selectedAnswer } of answers) {
        const id = questionId.toLowerCase();
        if (UUID.test(id) && !chosen.has(id)) chosen.set(id, selectedAnswer);
      }

      const rows = chosen.size
        ? await context.db
            .select({
              id: questions.id,
              answers: questions.answers,
              correctAnswer: questions.correctAnswer,
              points: questions.points,
            })
            .from(questions)
            .where(inArray(questions.id, [...chosen.keys()]))
        : [];

      // The bank can change between the run and the sign-up. A question that
      // is gone, or no longer offers that answer, is left out; the rest stand.
      const incoming = rows.flatMap((question) => {
        const answer = chosen.get(question.id);
        if (answer === undefined || !question.answers.includes(answer)) {
          return [];
        }
        const isCorrect = answer === question.correctAnswer;
        return [
          sql`(${question.id}::uuid, ${answer}::text, ${isCorrect}::boolean, ${question.points}::int)`,
        ];
      });

      const result = await context.db.execute<SavedRunRow>(sql`
        with day as (
          ${
            trail
              ? sql`insert into trail_runs (
                  user_id, trail_date, legs_reached, completed,
                  battery_left, airframe_left, correct, total
                ) values (
                  ${viewer.id}::uuid, ${trail.trailDate}::date,
                  ${trail.legsReached}, ${trail.completed},
                  ${trail.batteryLeft}, ${trail.airframeLeft},
                  ${trail.correct}, ${trail.total}
                )
                on conflict (user_id, trail_date) do nothing
                returning 1`
              : sql`select 1 where false`
          }
        ),
        incoming (question_id, selected_answer, is_correct, points) as (
          ${
            incoming.length > 0
              ? sql`values ${sql.join(incoming, sql`, `)}`
              : sql`select null::uuid, null::text, null::boolean, null::int where false`
          }
        ),
        response as (
          insert into user_responses (id, user_id, question_id, selected_answer, is_correct)
          select
            md5(${`${runId.toLowerCase()}:${viewer.id}:`}::text || question_id::text)::uuid,
            ${viewer.id}::uuid, question_id, selected_answer, is_correct
          from incoming
          where ${trail ? sql`exists (select 1 from day)` : sql`true`}
          on conflict (id) do nothing
          returning question_id
        ),
        totals as (
          select
            count(*)::int as answered,
            count(*) filter (where i.is_correct)::int as correct,
            coalesce(sum(i.points) filter (where i.is_correct), 0)::int as points
          from response r
          join incoming i on i.question_id = r.question_id
        ),
        credited as (
          update users set
            questions_answered  = questions_answered  + totals.answered,
            questions_correct   = questions_correct   + totals.correct,
            questions_incorrect = questions_incorrect + totals.answered - totals.correct,
            score               = score               + totals.points,
            ${ADVANCE_STREAK},
            updated_at          = now()
          from totals
          where users.id = ${viewer.id}::uuid
            and totals.answered > 0
        )
        select answered, correct, points, (select count(*) from day)::int as days
        from totals
      `);

      const [saved] = Array.isArray(result)
        ? (result as SavedRunRow[])
        : (result as { rows: SavedRunRow[] }).rows;
      if (!saved) throw new Error("saveRun returned no totals");

      return {
        saved: saved.answered > 0 || saved.days > 0,
        correct: saved.correct,
        points: saved.points,
      };
    },

    /**
     * A flash-card verdict, recorded but unscored.
     *
     * Before this, a whole deck worked through left no trace at all: the
     * verdicts lived in component state and a refresh erased them, so studying
     * never reached domain accuracy or the streak. It deliberately does not
     * touch `score` — points come from runs, and a card you flipped until you
     * knew it is not evidence of answering it cold.
     *
     * `selected_answer` carries the correct answer for a known card and an
     * empty string otherwise. Nothing reads that column for a review; the
     * verdict is `is_correct`.
     */
    recordReview: async (_parent, { questionId, known }, context) => {
      const viewer = await requireAuth(context);
      await requireWithinRateLimit(context, "review", SUBMIT_RULE);

      const [question] = await context.db
        .select()
        .from(questions)
        .where(eq(questions.id, questionId))
        .limit(1);

      if (!question) throw notFound("Question not found");

      await context.db.execute(sql`
        with response as (
          insert into user_responses (user_id, question_id, selected_answer, is_correct)
          values (
            ${viewer.id}::uuid,
            ${question.id}::uuid,
            ${known ? question.correctAnswer : ""},
            ${known}
          )
          returning 1
        )
        update users set
          questions_answered  = questions_answered  + 1,
          questions_correct   = questions_correct   + ${known ? 1 : 0},
          questions_incorrect = questions_incorrect + ${known ? 0 : 1},
          ${ADVANCE_STREAK},
          updated_at          = now()
        where id = ${viewer.id}::uuid
          and exists (select 1 from response)
      `);

      return {
        success: true,
        isCorrect: known,
        correctAnswer: question.correctAnswer,
        explanation: question.explanation,
      };
    },

    /**
     * Grades a whole run in one round trip and writes nothing.
     *
     * Public: without it a signed-out visitor can play the run `sampleQuestions`
     * serves but never learn how they did, which is the moment the sign-up
     * prompt has to land on. Nothing here touches `user_responses` or any
     * counter — recording a run is what `submitAnswer` is for, and that still
     * requires a token.
     *
     * One query for the whole set rather than one per answer: this is the
     * anonymous path, so it is also the unauthenticated-traffic path, and it
     * should cost a single round trip no matter how long the run was.
     */
    gradeAnswers: async (_parent, { answers }, context) => {
      if (answers.length === 0) return [];
      await requireWithinRateLimit(context, "grade", PUBLIC_RULE);

      if (answers.length > MAX_GRADED_RUN) {
        throw badInput(`A run cannot exceed ${MAX_GRADED_RUN} answers`);
      }

      const ids = [...new Set(answers.map((answer) => answer.questionId))];

      const rows = await context.db
        .select({
          id: questions.id,
          correctAnswer: questions.correctAnswer,
          explanation: questions.explanation,
        })
        .from(questions)
        .where(inArray(questions.id, ids));

      const byId = new Map(rows.map((row) => [row.id, row]));

      return answers.map((answer) => {
        const question = byId.get(answer.questionId);
        return {
          questionId: answer.questionId,
          // An id that is not in the bank grades as wrong rather than
          // throwing: one stale question must not fail the whole run.
          isCorrect: question?.correctAnswer === answer.selectedAnswer,
          correctAnswer: question?.correctAnswer ?? "",
          explanation: question?.explanation ?? null,
        };
      });
    },
  },
};
