import type { Role, UserRow } from "@quiz/db";
import type { GraphQLContext } from "../context";
import {
  forbidden,
  invalidToken,
  unauthenticated,
  tooManyRequests,
  MISSING_AUTH_HEADER,
} from "../errors";
import { checkRateLimit, type RateLimitRule } from "../rate-limit";
import { findUserById } from "../shared";
import type { TokenPayload } from "./jwt";

export const USER_ADMIN_ROLES: Role[] = ["ADMIN", "SUPER_ADMIN"];
export const QUESTION_EDITOR_ROLES: Role[] = ["EDITOR", "ADMIN", "SUPER_ADMIN"];

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

const accounts = new WeakMap<GraphQLContext, Promise<UserRow>>();

async function loadAccount(
  context: GraphQLContext,
  token: TokenPayload,
): Promise<UserRow> {
  const user = await findUserById(context.db, token._id);
  if (!user) throw invalidToken("User not found");

  // `iat` is in whole seconds, and so is what gets stored.
  const validFrom = user.tokensValidFrom?.getTime() ?? 0;
  if ((token.iat ?? 0) * 1000 < validFrom) {
    throw invalidToken("Invalid/Expired token");
  }
  return user;
}

/**
 * Single place a resolver turns "maybe authenticated" into "definitely
 * authenticated". Every guarded resolver starts with this; none of them read
 * `context.viewer` directly.
 *
 * Returns the account as it is now rather than what the token says about it. A
 * token lives for thirty days, so on its own it would let a demoted admin stay
 * an admin, and a deleted one keep working, for the rest of that month.
 *
 * The lookup happens once per request. The promise is what is kept, not the
 * row: `Question.correctAnswer` asks for every row of a list at the same time.
 */
export async function requireAuth(context: GraphQLContext): Promise<UserRow> {
  if (!context.viewer) {
    throw context.viewerError ?? unauthenticated(MISSING_AUTH_HEADER);
  }

  let account = accounts.get(context);
  if (!account) {
    account = loadAccount(context, context.viewer);
    accounts.set(context, account);
  }
  return account;
}

/**
 * Who the token says is calling, without looking. A revoked token still has a
 * name on it, so this may only tune what everybody can have anyway, such as
 * the order of a public draw. It must never decide access or reach a write.
 */
export function claimedUserId(context: GraphQLContext): string | null {
  const id = context.viewer?._id;
  // Anything else would fail the whole query when compared with a uuid column.
  return id && UUID.test(id) ? id : null;
}

export async function requireRole(
  context: GraphQLContext,
  allowed: Role[],
): Promise<UserRow> {
  const viewer = await requireAuth(context);
  if (!allowed.includes(viewer.role)) {
    throw forbidden(`this action requires one of: ${allowed.join(", ")}`);
  }
  return viewer;
}

/**
 * Applies a rate limit and throws if it is exceeded.
 *
 * Keyed on the viewer when there is one and the client address otherwise, so a
 * signed-in user is not throttled by whoever shares their NAT, and an
 * anonymous caller cannot escape the bucket by rotating tokens they do not
 * have.
 *
 * `by: "address"` ignores the viewer. Sign-in and registration need it: they
 * hand out accounts, so an allowance per account is one a caller can mint.
 */
export async function requireWithinRateLimit(
  context: GraphQLContext,
  scope: string,
  rule: RateLimitRule,
  { by = "viewer" }: { by?: "viewer" | "address" } = {},
): Promise<void> {
  const identifier =
    by === "viewer" && context.viewer ? context.viewer._id : context.clientId;
  const decision = await checkRateLimit(scope, identifier, rule);
  if (!decision.allowed) throw tooManyRequests(decision.retryAfter);
}

/** Self, or an admin acting on someone else. */
export async function requireSelfOrAdmin(
  context: GraphQLContext,
  targetUserId: string,
): Promise<UserRow> {
  const viewer = await requireAuth(context);
  if (viewer.id === targetUserId) return viewer;
  return requireRole(context, USER_ADMIN_ROLES);
}
