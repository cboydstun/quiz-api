import { currentStreak } from "../streak";
import { users, type UserRow } from "@quiz/db";
import type { GraphQLContext } from "../context";
import type { QuestionModel } from "../models";
import { displayName, publicName, toIso } from "../shared";
import { requireRole, QUESTION_EDITOR_ROLES } from "../auth/guards";
import { eq } from "drizzle-orm";
import type { Resolvers } from "../generated/types";

/**
 * Field resolvers shared by every query that returns a User or a Question.
 * Rows go out of the resolvers untouched; the shape conversions (nullable
 * username, Date -> ISO string) all happen here, in one place.
 */
export const typeResolvers: Resolvers = {
  User: {
    username: (user) => displayName(user),
    hasPassword: (user) => user.password !== null,
    consecutiveLoginDays: (user, _args, context) =>
      currentStreak(user, context.timeZone),
    lastLoginDate: (user) => toIso(user.lastLoginDate),
    createdAt: (user) => user.createdAt.toISOString(),
    updatedAt: (user) => user.updatedAt.toISOString(),
  },

  // Its own resolver, not User's: the column is nullable and the field is not,
  // so an author with no username would otherwise null the whole list.
  QuestionAuthor: {
    username: (user) => publicName(user),
  },

  Question: {
    createdAt: (question) => question.createdAt.toISOString(),
    updatedAt: (question) => question.updatedAt.toISOString(),

    /**
     * The answer key, refused in bulk to anyone who is not an editor.
     *
     * This keeps the key out of queries that have no need of it. It is not a
     * secret: `publishedQuestions` and `flashCards` give every answer to anyone,
     * so it does not stop somebody from farming the leaderboard.
     */
    correctAnswer: async (question: QuestionModel, _args, context) => {
      if (question.fromBulkList) {
        await requireRole(context, QUESTION_EDITOR_ROLES);
      }
      return question.correctAnswer;
    },

    createdBy: async (
      question: QuestionModel,
      _args,
      context: GraphQLContext,
    ): Promise<UserRow> => {
      // Populated by the joins in questions.ts for list and single fetches.
      if (question.creator) return question.creator;

      const [creator] = await context.db
        .select()
        .from(users)
        .where(eq(users.id, question.createdBy))
        .limit(1);

      if (!creator) {
        // The FK is ON DELETE RESTRICT, so this is unreachable short of
        // manual surgery on the database.
        throw new Error(`Question ${question.id} has no author`);
      }
      return creator;
    },
  },
};
