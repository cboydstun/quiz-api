import { MAX_RUN_SIZE } from "../run-size";
import { randomUUID } from "node:crypto";
import { asc, desc, eq, inArray, isNotNull, sql, type SQL } from "drizzle-orm";
import { questions, userResponses, users, type Database } from "@quiz/db";
import type { Resolvers } from "../generated/types";
import {
  claimedUserId,
  requireAuth,
  requireRole,
  requireWithinRateLimit,
  QUESTION_EDITOR_ROLES,
} from "../auth/guards";
import { dealAnswers } from "../answer-order";
import { examRecord } from "../exam-estimate";
import { drawExam, EXAM_MINUTES, EXAM_PASS_PERCENT } from "../exam";
import { PUBLIC_RULE } from "../rate-limit";
import { badInput, notFound } from "../errors";
import type { QuestionModel } from "../models";

/** Matches the ten-item run the landing page offers. */
const DEFAULT_RUN_SIZE = 10;
/** Ceiling on one page of the bank. Has to stay above the size of the bank. */
const MAX_QUESTION_PAGE = 500;
/** How many questions a published study page shows. */
const DEFAULT_PUBLISHED_SIZE = 25;
const MAX_PUBLISHED_SIZE = 100;

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

/**
 * The answer list must actually contain the correct answer, or the question is
 * unanswerable and `submitAnswer` can never return isCorrect: true.
 */
function assertAnswerable({
  answers,
  correctAnswer,
  points,
}: {
  answers: string[];
  correctAnswer: string;
  points?: number | null;
}): void {
  // At 0 a correct answer earns nothing, and an emptied box sends 0.
  if (points != null && points < 1) {
    throw badInput("Points must be at least 1");
  }
  if (answers.length < 2) {
    throw badInput("A question needs at least two answers");
  }
  if (!answers.includes(correctAnswer)) {
    throw badInput("The correct answer must be one of the answers");
  }
}

/** One row per question a user has answered: how it went the last time. */
function latestResponses(db: Database, userId: string) {
  return db
    .selectDistinctOn([userResponses.questionId], {
      questionId: userResponses.questionId,
      isCorrect: userResponses.isCorrect,
    })
    .from(userResponses)
    .where(eq(userResponses.userId, userId))
    .orderBy(userResponses.questionId, desc(userResponses.createdAt))
    .as("latest");
}

/**
 * The order questions are dealt in. At random for a visitor; for somebody with
 * a history, those they have never seen, then those seen longest ago.
 *
 * By the day, so that the questions of one run are shuffled among themselves. A
 * flash card counts: it showed the answer.
 */
function dealOrder(userId: string | null): SQL[] {
  if (!userId) return [sql`random()`];
  return [
    sql`(
      select date_trunc('day', max(seen.created_at))
      from user_responses seen
      where seen.question_id = ${questions}.id
        and seen.user_id = ${userId}::uuid
    ) asc nulls first`,
    sql`random()`,
  ];
}

/** Questions with their answers, in a stable order. Never the author. */
async function published(
  db: Database,
  domain: string | null | undefined,
  limit: number,
) {
  const rows = await db
    .select({
      id: questions.id,
      questionText: questions.questionText,
      answers: questions.answers,
      correctAnswer: questions.correctAnswer,
      explanation: questions.explanation,
      hint: questions.hint,
      domain: questions.domain,
    })
    .from(questions)
    .where(domain ? eq(questions.domain, domain) : undefined)
    .orderBy(asc(questions.createdAt))
    .limit(limit);

  return rows.map((row) => ({
    ...row,
    answers: dealAnswers(row.answers, row.id),
  }));
}

export const questionResolvers: Resolvers = {
  Query: {
    // Joined rather than resolved per row: `createdBy { id username }` on a
    // list of questions would otherwise be one query per question.
    questions: async (
      _parent,
      { domain, limit, offset },
      context,
    ): Promise<QuestionModel[]> => {
      await requireAuth(context);

      const rows = await context.db
        .select({ question: questions, creator: users })
        .from(questions)
        .innerJoin(users, eq(questions.createdBy, users.id))
        .where(domain ? eq(questions.domain, domain) : undefined)
        .orderBy(asc(questions.createdAt))
        .limit(clamp(limit ?? MAX_QUESTION_PAGE, 1, MAX_QUESTION_PAGE))
        .offset(Math.max(offset ?? 0, 0));

      return rows.map((row) => ({
        ...row.question,
        creator: row.creator,
        fromBulkList: true,
      }));
    },

    questionCount: async (_parent, { domain }, context): Promise<number> => {
      await requireWithinRateLimit(context, "question-count", PUBLIC_RULE);
      const [row] = await context.db
        .select({ total: sql<number>`count(*)::int` })
        .from(questions)
        .where(domain ? eq(questions.domain, domain) : undefined);

      return row?.total ?? 0;
    },

    /**
     * The run feed. Public, so the ten-item run the landing page advertises
     * actually works without an account, and randomised, because the bank's
     * own `createdAt` order made every run identical: the same first ten rows
     * for every visitor, every time, drawn from only the two oldest domains.
     *
     * Selects columns explicitly rather than the whole row — `correctAnswer`
     * must not leave the server on this path, and `RunQuestion` has no field
     * for it either way.
     */
    sampleQuestions: async (_parent, { limit, domain }, context) => {
      await requireWithinRateLimit(context, "sample", PUBLIC_RULE);
      const size = clamp(limit ?? DEFAULT_RUN_SIZE, 1, MAX_RUN_SIZE);

      const rows = await context.db
        .select({
          id: questions.id,
          prompt: questions.prompt,
          questionText: questions.questionText,
          answers: questions.answers,
          hint: questions.hint,
          points: questions.points,
          domain: questions.domain,
        })
        .from(questions)
        .where(domain ? eq(questions.domain, domain) : undefined)
        .orderBy(...dealOrder(claimedUserId(context)))
        .limit(size);

      const run = randomUUID();
      return rows.map((row) => ({
        ...row,
        answers: dealAnswers(row.answers, row.id, run),
      }));
    },

    missedQuestions: async (_parent, { limit }, context) => {
      const viewer = await requireAuth(context);
      const latest = latestResponses(context.db, viewer.id);

      const rows = await context.db
        .select({
          id: questions.id,
          prompt: questions.prompt,
          questionText: questions.questionText,
          answers: questions.answers,
          hint: questions.hint,
          points: questions.points,
          domain: questions.domain,
        })
        .from(latest)
        .innerJoin(questions, eq(questions.id, latest.questionId))
        .where(eq(latest.isCorrect, false))
        .orderBy(sql`random()`)
        .limit(clamp(limit ?? DEFAULT_RUN_SIZE, 1, MAX_RUN_SIZE));

      const run = randomUUID();
      return rows.map((row) => ({
        ...row,
        answers: dealAnswers(row.answers, row.id, run),
      }));
    },

    missedCount: async (_parent, _args, context): Promise<number> => {
      const viewer = await requireAuth(context);
      const latest = latestResponses(context.db, viewer.id);
      const [row] = await context.db
        .select({ total: sql<number>`count(*)::int` })
        .from(latest)
        .where(eq(latest.isCorrect, false));
      return row?.total ?? 0;
    },

    seenCount: async (_parent, _args, context): Promise<number> => {
      const viewer = await requireAuth(context);
      const [row] = await context.db
        .select({
          total: sql<number>`count(distinct ${userResponses.questionId})::int`,
        })
        .from(userResponses)
        .where(eq(userResponses.userId, viewer.id));
      return row?.total ?? 0;
    },

    /**
     * Two reads: the draw needs every question's domain, but only the sixty
     * drawn need their text.
     */
    practiceExam: async (_parent, _args, context) => {
      await requireWithinRateLimit(context, "exam", PUBLIC_RULE);

      const pool = await context.db
        .select({ id: questions.id, domain: questions.domain })
        .from(questions)
        .where(isNotNull(questions.domain))
        .orderBy(...dealOrder(claimedUserId(context)));
      const { drawn, standIns } = drawExam(pool);

      const rows = drawn.length
        ? await context.db
            .select({
              id: questions.id,
              questionText: questions.questionText,
              answers: questions.answers,
              points: questions.points,
              domain: questions.domain,
            })
            .from(questions)
            .where(
              inArray(
                questions.id,
                drawn.map((item) => item.id),
              ),
            )
            // Again, so the areas are mixed and stand-ins are not all last.
            .orderBy(sql`random()`)
        : [];

      const areaOf = new Map(drawn.map((item) => [item.id, item.area]));
      const run = randomUUID();
      return {
        minutes: EXAM_MINUTES,
        passPercent: EXAM_PASS_PERCENT,
        standIns,
        questions: rows.map((row) => ({
          ...row,
          answers: dealAnswers(row.answers, row.id, run),
          area: areaOf.get(row.id)!,
        })),
      };
    },

    examEstimate: async (_parent, _args, context) => {
      const viewer = await requireAuth(context);
      return examRecord(context.db, viewer.id);
    },

    /**
     * The study content behind /practice/[domain]. Public, ordered, and
     * complete with answers and explanations: the point of these pages is that
     * a search engine can read them, and a run's worth of withheld answers is
     * no use to a reader who arrived from a search result.
     */
    publishedQuestions: async (_parent, { domain, limit }, context) => {
      await requireWithinRateLimit(context, "published", PUBLIC_RULE);
      return published(
        context.db,
        domain,
        clamp(limit ?? DEFAULT_PUBLISHED_SIZE, 1, MAX_PUBLISHED_SIZE),
      );
    },

    flashCards: async (_parent, { domain }, context) => {
      await requireWithinRateLimit(context, "flash-cards", PUBLIC_RULE);
      return published(context.db, domain, MAX_QUESTION_PAGE);
    },

    // Drives the flash-card domain filter and the study-page index. Public:
    // it is the list of pages to link to. Unclassified questions have no
    // domain to offer, so they contribute nothing here.
    questionDomains: async (_parent, _args, context): Promise<string[]> => {
      // Public like its neighbours, and rate-limited like them too — it was
      // the one public query that dropped the guard, and it runs a distinct
      // scan of the whole table on every flash-cards mount.
      await requireWithinRateLimit(context, "domains", PUBLIC_RULE);

      const rows = await context.db
        .selectDistinct({ domain: questions.domain })
        .from(questions)
        .where(isNotNull(questions.domain))
        .orderBy(asc(questions.domain));

      return rows
        .map((row) => row.domain)
        .filter((domain): domain is string => domain !== null);
    },

    question: async (
      _parent,
      { id },
      context,
    ): Promise<QuestionModel | null> => {
      await requireAuth(context);

      const [row] = await context.db
        .select({ question: questions, creator: users })
        .from(questions)
        .innerJoin(users, eq(questions.createdBy, users.id))
        .where(eq(questions.id, id))
        .limit(1);

      return row ? { ...row.question, creator: row.creator } : null;
    },
  },

  Mutation: {
    createQuestion: async (_parent, { input }, context) => {
      const viewer = await requireRole(context, QUESTION_EDITOR_ROLES);
      assertAnswerable(input);

      const [created] = await context.db
        .insert(questions)
        .values({
          prompt: input.prompt,
          questionText: input.questionText,
          answers: input.answers,
          correctAnswer: input.correctAnswer,
          // The client sends "" for an empty hint; store that as absent.
          hint: input.hint?.trim() ? input.hint.trim() : null,
          explanation: input.explanation?.trim()
            ? input.explanation.trim()
            : null,
          points: input.points ?? 1,
          domain: input.domain?.trim() ? input.domain.trim() : null,
          createdBy: viewer.id,
        })
        .returning();

      if (!created) throw new Error("Failed to create question");
      return created;
    },

    updateQuestion: async (_parent, { id, input }, context) => {
      await requireRole(context, QUESTION_EDITOR_ROLES);
      assertAnswerable(input);

      const [updated] = await context.db
        .update(questions)
        .set({
          prompt: input.prompt,
          questionText: input.questionText,
          answers: input.answers,
          correctAnswer: input.correctAnswer,
          hint: input.hint?.trim() ? input.hint.trim() : null,
          explanation: input.explanation?.trim()
            ? input.explanation.trim()
            : null,
          points: input.points ?? 1,
          domain: input.domain?.trim() ? input.domain.trim() : null,
          updatedAt: new Date(),
        })
        .where(eq(questions.id, id))
        .returning();

      if (!updated) throw notFound("Question not found");
      return updated;
    },

    deleteQuestion: async (_parent, { id }, context) => {
      await requireRole(context, QUESTION_EDITOR_ROLES);

      const deleted = await context.db
        .delete(questions)
        .where(eq(questions.id, id))
        .returning({ id: questions.id });

      if (deleted.length === 0) throw notFound("Question not found");
      return true;
    },
  },
};
