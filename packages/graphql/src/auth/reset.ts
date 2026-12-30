import jwt from "jsonwebtoken";
import type { UserRow } from "@quiz/db";

/**
 * Password reset links, with nothing stored.
 *
 * The signing key contains the account's current password hash and the moment
 * its tokens became valid. Changing the password changes the key, so a link
 * works once, and a newer reset, or linking to Google, kills every older one.
 * It is also why a reset link cannot be used as a sign-in token, nor a sign-in
 * token as a reset link: neither verifies under the other's key.
 */
const MINUTES = 30;
const ALGORITHM = "HS256" as const;
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

function keyFor(user: UserRow): string {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error("JWT_SECRET is not set");
  return [
    "password-reset",
    secret,
    user.password ?? "",
    user.tokensValidFrom?.getTime() ?? 0,
  ].join(":");
}

export function signResetToken(user: UserRow): string {
  return jwt.sign({}, keyFor(user), {
    subject: user.id,
    expiresIn: `${MINUTES}m`,
    algorithm: ALGORITHM,
  });
}

/** Whose link it claims to be. Unproven until `verifyResetToken` says so. */
export function claimedUserId(token: string): string | null {
  try {
    const claims = jwt.decode(token);
    const id = typeof claims === "object" ? claims?.sub : undefined;
    return id && UUID.test(id) ? id : null;
  } catch {
    // decode() throws on a payload that is not JSON.
    return null;
  }
}

export function verifyResetToken(token: string, user: UserRow): boolean {
  try {
    jwt.verify(token, keyFor(user), {
      algorithms: [ALGORITHM],
      subject: user.id,
    });
    return true;
  } catch {
    return false;
  }
}

/**
 * Where links point. Only from configuration, never from the request: a caller
 * chooses the Host header, and could have a real account's link sent to a site
 * of their own.
 */
function siteOrigin(): string {
  const explicit = process.env.NEXT_PUBLIC_SITE_URL;
  if (explicit) return explicit.replace(/\/$/, "");
  const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  return vercel ? `https://${vercel}` : "http://localhost:3000";
}

export function resetEmail(user: UserRow): { subject: string; text: string } {
  const subject = "Reset your Drone Pilot Quiz password";
  const ignore =
    "If you did not ask for this, ignore this email. Nothing has changed.";

  // No password to reset: the account signs in with Google.
  if (!user.password) {
    return {
      subject,
      text: `Somebody asked to reset the password for this address on Drone Pilot Quiz. This account has no password. It signs in with Google:\n\n${siteOrigin()}/login\n\n${ignore}\n`,
    };
  }

  // In the fragment, which browsers do not send: it stays out of server logs
  // and the Referer header.
  const link = `${siteOrigin()}/reset-password#token=${signResetToken(user)}`;
  return {
    subject,
    text: `To choose a new password for Drone Pilot Quiz, open this link:\n\n${link}\n\nIt works once, for ${MINUTES} minutes. Using it signs you out everywhere else.\n\n${ignore}\n`,
  };
}
