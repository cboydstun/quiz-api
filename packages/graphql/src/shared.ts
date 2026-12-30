import { eq, or, sql } from "drizzle-orm";
import { users, type Database, type UserRow } from "@quiz/db";
import { badInput } from "./errors";

/**
 * What a user is called before they have chosen anything. Derived from the id,
 * which is a random v4 uuid: it encodes nothing, it is already public wherever
 * the name is, and it does not move when the user's rank or the board's period
 * changes. Four hex characters can collide, which costs two unnamed users a
 * shared appearance and nothing else.
 */
export function standInName(id: string): string {
  return `Operator ${id.slice(0, 4).toUpperCase()}`;
}

/**
 * The column is nullable; the API field is not.
 *
 * Deliberately not the email's local part. `username` is published to people
 * other than its owner — the leaderboard is public, and `Question.createdBy`
 * shows an editor's name to every signed-in user — so falling back to the
 * address would hand out an address.
 */
export function displayName(user: UserRow): string {
  return user.username ?? standInName(user.id);
}

/**
 * What other people see. Until `usableUsername` refused it, some chose their
 * email address, and the standings are public.
 */
export function publicName(user: {
  id: string;
  username: string | null;
}): string {
  return user.username && !user.username.includes("@")
    ? user.username
    : standInName(user.id);
}

const MIN_USERNAME_LENGTH = 3;
const MAX_USERNAME_LENGTH = 30;

/** The name as it will be stored, or a refusal that says why. */
export function usableUsername(input: string): string {
  const username = input.trim();
  if (username.length < MIN_USERNAME_LENGTH) {
    throw badInput(
      `Username must be at least ${MIN_USERNAME_LENGTH} characters long`,
    );
  }
  if (username.length > MAX_USERNAME_LENGTH) {
    throw badInput(
      `Username must be at most ${MAX_USERNAME_LENGTH} characters long`,
    );
  }
  if (username.includes("@")) {
    throw badInput(
      "Username cannot contain @. It is shown to everyone in the standings",
    );
  }
  // Control and invisible characters: two names could look the same.
  if (/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u.test(username)) {
    throw badInput("Username contains a character that cannot be used");
  }
  return username;
}

/** Whoever has this name already, however they wrote it. */
export const sameUsername = (username: string) =>
  sql`lower(${users.username}) = lower(${username})`;

export function toIso(value: Date | null): string | null {
  return value ? value.toISOString() : null;
}

export async function findUserByEmailOrUsername(
  db: Database,
  email: string,
  username: string,
) {
  const [existing] = await db
    .select()
    .from(users)
    .where(or(eq(users.email, email), eq(users.username, username)))
    .limit(1);

  return existing ?? null;
}

export async function findUserById(db: Database, id: string) {
  const [user] = await db.select().from(users).where(eq(users.id, id)).limit(1);
  return user ?? null;
}

/**
 * Postgres unique_violation. neon-http has no transactions, so a check before a
 * write can pass twice and the loser meets the constraint instead. Unrecognised,
 * it would reach the caller as "Unexpected error." Drizzle wraps what the driver
 * threw, so the code is on the cause.
 */
export function isUniqueViolation(error: unknown): boolean {
  const { code, cause } = (error ?? {}) as { code?: unknown; cause?: unknown };
  return code === "23505" || (cause != null && isUniqueViolation(cause));
}
