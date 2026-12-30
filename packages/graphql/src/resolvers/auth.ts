import { and, eq, isNull, or, sql } from "drizzle-orm";
import { users } from "@quiz/db";
import type { Resolvers } from "../generated/types";
import { buildAuthUrl, exchangeCode } from "../auth/google";
import { signToken } from "../auth/jwt";
import { hashPassword, verifyPassword } from "../auth/password";
import { claimedUserId, resetEmail, verifyResetToken } from "../auth/reset";
import { emailConfigured, sendEmail } from "../email";
import {
  badInput,
  forbidden,
  tooManyRequests,
  unauthenticated,
} from "../errors";
import {
  requireRole,
  requireWithinRateLimit,
  USER_ADMIN_ROLES,
} from "../auth/guards";
import {
  ACCOUNT_RULE,
  AUTH_RULE,
  checkRateLimit,
  RESET_ADDRESS_DAY_RULE,
  RESET_ADDRESS_RULE,
  RESET_CALLER_RULE,
} from "../rate-limit";
import { findUserById } from "../shared";

const MIN_PASSWORD_LENGTH = 8;
const MIN_USERNAME_LENGTH = 3;

/**
 * Deliberately permissive: something before an @, something after it, a dot in
 * the domain, no spaces. Anything stricter rejects addresses that genuinely
 * work. The client's type="email" is not a check — it is trivially bypassed by
 * anything that is not a browser — and without this "a" registered fine.
 */
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Postgres unique_violation. The check-then-insert above cannot be atomic —
 * neon-http has no transactions — so two simultaneous registrations for the
 * same address both pass the check and the loser hits the constraint. Yoga
 * masks anything that is not a GraphQLError, so without this the second caller
 * is told "Unexpected error." instead of what actually happened.
 */
function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === "23505"
  );
}

export const authResolvers: Resolvers = {
  Query: {
    getGoogleAuthUrl: () => ({ url: buildAuthUrl() }),
    passwordResetAvailable: () => emailConfigured(),
  },

  Mutation: {
    register: async (_parent, { input }, context) => {
      await requireWithinRateLimit(context, "register", AUTH_RULE, {
        by: "address",
      });

      const email = input.email.trim().toLowerCase();
      const username = input.username.trim();

      if (username.length < MIN_USERNAME_LENGTH) {
        throw badInput(
          `Username must be at least ${MIN_USERNAME_LENGTH} characters long`,
        );
      }
      if (!EMAIL_PATTERN.test(email)) {
        throw badInput("Enter a valid email address");
      }
      if (input.password.length < MIN_PASSWORD_LENGTH) {
        throw badInput(
          `Password must be at least ${MIN_PASSWORD_LENGTH} characters long`,
        );
      }

      // The previous backend trusted `input.role` from anonymous callers,
      // which let anyone self-register as an ADMIN. A role is now honoured
      // only when an existing admin is the one creating the account (the
      // management page's use of this same mutation).
      let role: "USER" | "EDITOR" | "ADMIN" | "SUPER_ADMIN" = "USER";
      if (input.role && input.role !== "USER") {
        // Checked before requireRole: an anonymous caller asking for a role
        // should get "you may not do that", not an authentication error that
        // makes the client drop its token.
        if (!context.viewer) {
          throw badInput("Cannot assign a role during self-registration");
        }
        await requireRole(context, USER_ADMIN_ROLES);
        // Same rule as changeUserRole. Nothing in the API can demote or delete
        // a SUPER_ADMIN, so an admin able to make one could not be undone.
        if (input.role === "SUPER_ADMIN") {
          throw forbidden("cannot create a SUPER_ADMIN");
        }
        role = input.role;
      }

      const [existing] = await context.db
        .select({ id: users.id })
        .from(users)
        .where(or(eq(users.email, email), eq(users.username, username)))
        .limit(1);

      if (existing) {
        throw badInput("Username or email already exists");
      }

      let created;
      try {
        [created] = await context.db
          .insert(users)
          .values({
            username,
            email,
            password: await hashPassword(input.password),
            role,
          })
          .returning();
      } catch (error) {
        if (isUniqueViolation(error)) {
          throw badInput("Username or email already exists");
        }
        throw error;
      }

      if (!created) throw new Error("Failed to create user");

      return { token: signToken(created), user: created };
    },

    login: async (_parent, { email, password }, context) => {
      await requireWithinRateLimit(context, "login", AUTH_RULE, {
        by: "address",
      });
      const address = email.trim().toLowerCase();
      const guesses = await checkRateLimit(
        "login-account",
        address,
        ACCOUNT_RULE,
      );
      if (!guesses.allowed) throw tooManyRequests(guesses.retryAfter);

      const [user] = await context.db
        .select()
        .from(users)
        .where(eq(users.email, address))
        .limit(1);

      // One message for both branches so the endpoint cannot be used to
      // enumerate which email addresses have accounts.
      const invalid = () =>
        unauthenticated("Unauthenticated: Invalid credentials");

      if (!user) throw invalid();
      if (!(await verifyPassword(password, user.password))) throw invalid();

      // Checking takes long enough for a reset to land in the meantime. Its
      // promise is that whoever knew the old password is out.
      const now = await findUserById(context.db, user.id);
      if (now?.password !== user.password) throw invalid();

      return { token: signToken(user), user };
    },

    requestPasswordReset: async (_parent, { email }, context) => {
      if (!emailConfigured()) {
        throw badInput("Password reset is not available yet");
      }
      await requireWithinRateLimit(
        context,
        "reset-request",
        RESET_CALLER_RULE,
        {
          by: "address",
        },
      );
      const address = email.trim().toLowerCase();
      for (const [scope, rule] of [
        ["reset-address", RESET_ADDRESS_RULE],
        ["reset-address-day", RESET_ADDRESS_DAY_RULE],
      ] as const) {
        const letters = await checkRateLimit(scope, address, rule);
        if (!letters.allowed) throw tooManyRequests(letters.retryAfter);
      }

      const [user] = await context.db
        .select()
        .from(users)
        .where(sql`lower(${users.email}) = ${address}`)
        .limit(1);

      if (user) {
        // After the reply, and without reporting a failure in it: both the wait
        // and the failure would tell the caller that the account exists.
        const letter = { to: user.email, ...resetEmail(user) };
        context.defer(async () => {
          try {
            await sendEmail(letter);
          } catch (error) {
            console.error("Could not send a password reset email:", error);
          }
        });
      }

      return {
        success: true,
        message:
          "If that address has an account, an email is on its way. It can take a few minutes.",
      };
    },

    resetPassword: async (_parent, { token, newPassword }, context) => {
      await requireWithinRateLimit(context, "reset", AUTH_RULE, {
        by: "address",
      });
      if (newPassword.length < MIN_PASSWORD_LENGTH) {
        throw badInput(
          `Password must be at least ${MIN_PASSWORD_LENGTH} characters long`,
        );
      }

      const refused = () =>
        badInput(
          "This reset link has expired or was already used. Request a new one.",
        );
      const id = claimedUserId(token);
      const user = id ? await findUserById(context.db, id) : null;
      if (!user?.password || !verifyResetToken(token, user)) throw refused();

      // Only while the old password still stands, so that two uses of one link
      // at the same moment cannot both succeed. Whole seconds, as `iat` is, and
      // rounded up so that a token from earlier in this second dies too.
      const [updated] = await context.db
        .update(users)
        .set({
          password: await hashPassword(newPassword),
          tokensValidFrom: new Date(Math.ceil(Date.now() / 1000) * 1000),
          updatedAt: new Date(),
        })
        .where(and(eq(users.id, user.id), eq(users.password, user.password)))
        .returning({ id: users.id });
      if (!updated) throw refused();

      return { success: true, message: "Password changed. Sign in with it." };
    },

    authenticateWithGoogle: async (_parent, { code }, context) => {
      await requireWithinRateLimit(context, "google", AUTH_RULE, {
        by: "address",
      });

      let profile;
      try {
        profile = await exchangeCode(code);
      } catch (error) {
        throw unauthenticated(
          `Unauthenticated: failed to authenticate with Google: ${
            error instanceof Error ? error.message : String(error)
          }`,
        );
      }

      // The Google id decides. An email can move to another person's Google
      // account, and then it says nothing about who owns the account here.
      const [known] = await context.db
        .select()
        .from(users)
        .where(eq(users.googleId, profile.googleId))
        .limit(1);
      if (known) return { token: signToken(known), user: known };

      const [existing] = await context.db
        .select()
        .from(users)
        .where(sql`lower(${users.email}) = ${profile.email}`)
        .limit(1);

      if (existing) {
        // Registration never verified this address, so the password may belong
        // to someone who claimed it first. Google has verified it: drop the
        // password, and refuse every token issued up to now. Whole seconds, to
        // match `iat` — otherwise the token signed below would be refused too.
        const [linked] = await context.db
          .update(users)
          .set({
            googleId: profile.googleId,
            password: null,
            tokensValidFrom: new Date(Math.floor(Date.now() / 1000) * 1000),
            updatedAt: new Date(),
          })
          .where(and(eq(users.id, existing.id), isNull(users.googleId)))
          .returning();

        if (!linked) {
          throw forbidden(
            "this email is already linked to a different Google account",
          );
        }
        return { token: signToken(linked), user: linked };
      }

      // No username. Google hands back the account holder's real full name,
      // and writing it here publishes it: /leaderboard is public, and an
      // editor's name is shown to every signed-in user on a flash card. A
      // name is something a user chooses, through updateUsername — until they
      // do, they are the id-derived stand-in from displayName().
      const [created] = await context.db
        .insert(users)
        .values({
          googleId: profile.googleId,
          email: profile.email,
          username: null,
          role: "USER",
        })
        .returning();

      if (!created) throw new Error("Failed to create user");
      return { token: signToken(created), user: created };
    },
  },
};
