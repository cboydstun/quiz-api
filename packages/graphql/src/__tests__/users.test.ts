import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import jwt from "jsonwebtoken";
import { questions, userResponses, users } from "@quiz/db";
import { createHarness, type TestHarness } from "./harness";

const PROFILE = /* GraphQL */ `
  query GetUserProfile {
    me {
      id
      username
      email
      role
      score
      questionsAnswered
      questionsCorrect
      questionsIncorrect
      skills
      lifetimePoints
      yearlyPoints
      monthlyPoints
      dailyPoints
      consecutiveLoginDays
      lastLoginDate
      createdAt
      updatedAt
    }
  }
`;

describe("user queries and mutations", () => {
  let h: TestHarness;

  beforeAll(async () => {
    h = await createHarness();
  });
  afterAll(() => h.close());

  it("serves the full profile selection with ISO date strings", async () => {
    const user = await h.createUser();
    const res = await h.execute<{
      me: { skills: string[]; createdAt: string; lastLoginDate: string | null };
    }>(PROFILE, { token: h.tokenFor(user) });

    expect(res.errors).toEqual([]);
    expect(res.data?.me.skills).toEqual([]);
    // The frontend formats these with new Date(value).
    expect(new Date(res.data!.me.createdAt).toString()).not.toBe(
      "Invalid Date",
    );
    expect(res.data?.me.lastLoginDate).toBeNull();
  });

  /**
   * The column is nullable and the API field is not, so something has to fill
   * the gap. It must not be the email's local part: this field is shown to
   * people other than its owner, so that fallback would publish an address.
   */
  it("stands in for a user with no username without using their email", async () => {
    const [user] = await h.db
      .insert(users)
      .values({ email: "nameless@example.com", username: null })
      .returning();

    const res = await h.execute<{ me: { username: string } }>(
      "{ me { username } }",
      { token: h.tokenFor(user!) },
    );
    expect(res.data?.me.username).toMatch(/^Operator [0-9A-F]{4}$/);
    expect(res.data?.me.username).not.toContain("nameless");
  });

  it("lists users for an admin and refuses everyone else", async () => {
    const admin = await h.createUser({ role: "ADMIN" });
    const plain = await h.createUser({ role: "USER" });

    const allowed = await h.execute<{ users: unknown[] }>("{ users { id } }", {
      token: h.tokenFor(admin),
    });
    expect(allowed.errors).toEqual([]);
    expect((allowed.data?.users.length ?? 0) >= 2).toBe(true);

    const denied = await h.execute("{ users { id } }", {
      token: h.tokenFor(plain),
    });
    expect(denied.errors[0]?.message).toMatch(/forbidden/i);
  });

  it("changes a role but never promotes to SUPER_ADMIN", async () => {
    const admin = await h.createUser({ role: "ADMIN" });
    const target = await h.createUser({ role: "USER" });

    const promoted = await h.execute<{ changeUserRole: { role: string } }>(
      `mutation C($userId: ID!, $newRole: Role!) {
         changeUserRole(userId: $userId, newRole: $newRole) { id role }
       }`,
      {
        token: h.tokenFor(admin),
        variables: { userId: target.id, newRole: "EDITOR" },
      },
    );
    expect(promoted.data?.changeUserRole.role).toBe("EDITOR");

    const escalated = await h.execute(
      `mutation C($userId: ID!, $newRole: Role!) {
         changeUserRole(userId: $userId, newRole: $newRole) { id role }
       }`,
      {
        token: h.tokenFor(admin),
        variables: { userId: target.id, newRole: "SUPER_ADMIN" },
      },
    );
    expect(escalated.errors[0]?.message).toMatch(/SUPER_ADMIN/);
  });

  it("refuses to delete a SUPER_ADMIN", async () => {
    const admin = await h.createUser({ role: "ADMIN" });
    const superAdmin = await h.createUser({ role: "SUPER_ADMIN" });

    const res = await h.execute(
      `mutation D($userId: ID!) { deleteUser(userId: $userId) }`,
      { token: h.tokenFor(admin), variables: { userId: superAdmin.id } },
    );
    expect(res.errors[0]?.message).toMatch(/SUPER_ADMIN/);
  });

  it("deletes an ordinary user", async () => {
    const admin = await h.createUser({ role: "ADMIN" });
    const victim = await h.createUser();

    const res = await h.execute<{ deleteUser: boolean }>(
      `mutation D($userId: ID!) { deleteUser(userId: $userId) }`,
      { token: h.tokenFor(admin), variables: { userId: victim.id } },
    );

    expect(res.data?.deleteUser).toBe(true);
    const rows = await h.db.select().from(users).where(eq(users.id, victim.id));
    expect(rows).toHaveLength(0);
  });

  it("renames a user and rejects a duplicate or too-short name", async () => {
    const user = await h.createUser({ username: "original" });
    await h.createUser({ username: "occupied" });

    const ok = await h.execute<{ updateUsername: { username: string } }>(
      `mutation U($username: String!) { updateUsername(username: $username) { id username } }`,
      { token: h.tokenFor(user), variables: { username: "renamed" } },
    );
    expect(ok.data?.updateUsername.username).toBe("renamed");

    const dup = await h.execute(
      `mutation U($username: String!) { updateUsername(username: $username) { id username } }`,
      { token: h.tokenFor(user), variables: { username: "occupied" } },
    );
    expect(dup.errors[0]?.message).toMatch(/already taken/i);

    const short = await h.execute(
      `mutation U($username: String!) { updateUsername(username: $username) { id username } }`,
      { token: h.tokenFor(user), variables: { username: "ab" } },
    );
    expect(short.errors[0]?.message).toMatch(/at least 3/i);
  });

  it.each([
    ["an email address", "me@example.com", /cannot contain @/i],
    ["31 characters", "x".repeat(31), /at most 30/i],
    ["an invisible character", "chi\u200bef", /cannot be used/i],
    ["another's name in capitals", "SomeBody", /already taken/i],
  ])("does not take %s as a new name", async (_what, username, reason) => {
    await h.createUser({ username: "somebody" }).catch(() => undefined);
    const user = await h.createUser();
    const res = await h.execute(
      `mutation U($username: String!) { updateUsername(username: $username) { id } }`,
      { token: h.tokenFor(user), variables: { username } },
    );
    expect(res.errors[0]?.message).toMatch(reason);
  });

  it("lets somebody change the capitals of their own name", async () => {
    const user = await h.createUser({ username: "lowercase" });
    const res = await h.execute<{ updateUsername: { username: string } }>(
      `mutation { updateUsername(username: "LowerCase") { username } }`,
      { token: h.tokenFor(user) },
    );
    expect(res.data?.updateUsername.username).toBe("LowerCase");
  });

  it("changes a password only when the current one is right", async () => {
    const user = await h.createUser({ password: "old-password" });

    const wrong = await h.execute(
      `mutation P($c: String!, $n: String!) {
         updatePassword(currentPassword: $c, newPassword: $n) { success message }
       }`,
      {
        token: h.tokenFor(user),
        variables: { c: "not-it", n: "new-password" },
      },
    );
    expect(wrong.errors[0]?.message).toMatch(/incorrect/i);
    // Must not read as an auth failure, or the client logs the user out.
    expect(wrong.errors[0]?.message).not.toMatch(
      /unauthorized|unauthenticated/i,
    );

    const right = await h.execute<{
      updatePassword: { success: boolean; message: string };
    }>(
      `mutation P($c: String!, $n: String!) {
         updatePassword(currentPassword: $c, newPassword: $n) { success message }
       }`,
      {
        token: h.tokenFor(user),
        variables: { c: "old-password", n: "new-password" },
      },
    );
    expect(right.data?.updatePassword.success).toBe(true);

    const login = await h.execute<{ login: { token: string } }>(
      `mutation L($email: String!, $password: String!) {
         login(email: $email, password: $password) { token }
       }`,
      { variables: { email: user.email, password: "new-password" } },
    );
    expect(login.errors).toEqual([]);
  });

  it("ends every other session on a password change, but not this one", async () => {
    const user = await h.createUser({ password: "old-password" });
    // From an earlier second: `iat` cannot tell two in the same one apart.
    const earlier = Math.floor(Date.now() / 1000) - 60;
    const elsewhere = jwt.sign(
      { _id: user.id, iat: earlier },
      process.env.JWT_SECRET!,
    );
    const me = (token: string) =>
      h.execute<{ me: { hasPassword: boolean } }>("{ me { hasPassword } }", {
        token: `Bearer ${token}`,
      });
    expect((await me(elsewhere)).data?.me.hasPassword).toBe(true);

    const { data } = await h.execute<{ updatePassword: { token: string } }>(
      `mutation { updatePassword(currentPassword: "old-password", newPassword: "new-password") { token } }`,
      { token: h.tokenFor(user) },
    );
    expect((await me(elsewhere)).errors[0]?.message).toMatch(
      /unauthenticated/i,
    );
    expect((await me(data!.updatePassword.token)).errors).toEqual([]);
  });

  it("says why an account that signs in with Google has no password to change", async () => {
    const user = await h.createUser({ password: null });
    const token = h.tokenFor(user);
    const { data } = await h.execute<{ me: { hasPassword: boolean } }>(
      "{ me { hasPassword } }",
      { token },
    );
    expect(data?.me.hasPassword).toBe(false);
    const { errors } = await h.execute(
      `mutation { updatePassword(currentPassword: "x", newPassword: "new-password") { success } }`,
      { token },
    );
    expect(errors[0]?.message).toMatch(/signs in with Google/);
    expect(errors[0]?.message).not.toMatch(/unauthorized|unauthenticated/i);
  });

  it("starts a streak at 1 and does not double-count the same day", async () => {
    const user = await h.createUser();
    const mutation = `mutation S($userId: ID!) {
      updateLoginStreak(userId: $userId) { id consecutiveLoginDays lastLoginDate }
    }`;

    const first = await h.execute<{
      updateLoginStreak: {
        consecutiveLoginDays: number;
        lastLoginDate: string;
      };
    }>(mutation, { token: h.tokenFor(user), variables: { userId: user.id } });
    expect(first.data?.updateLoginStreak.consecutiveLoginDays).toBe(1);

    const second = await h.execute<{
      updateLoginStreak: { consecutiveLoginDays: number };
    }>(mutation, { token: h.tokenFor(user), variables: { userId: user.id } });
    expect(second.data?.updateLoginStreak.consecutiveLoginDays).toBe(1);
  });

  it("lets an admin update someone else's streak but not a plain user", async () => {
    const admin = await h.createUser({ role: "ADMIN" });
    const target = await h.createUser();
    const meddler = await h.createUser();
    const mutation = `mutation S($userId: ID!) {
      updateLoginStreak(userId: $userId) { id consecutiveLoginDays }
    }`;

    const byAdmin = await h.execute(mutation, {
      token: h.tokenFor(admin),
      variables: { userId: target.id },
    });
    expect(byAdmin.errors).toEqual([]);

    const byPeer = await h.execute(mutation, {
      token: h.tokenFor(meddler),
      variables: { userId: target.id },
    });
    expect(byPeer.errors[0]?.message).toMatch(/forbidden/i);
  });

  describe("deleting one's own account", () => {
    const remove = (token: string | undefined, confirmation: string) =>
      h.execute<{ deleteMyAccount: boolean }>(
        `mutation D($confirmation: String!) {
          deleteMyAccount(confirmation: $confirmation)
        }`,
        { variables: { confirmation }, token },
      );
    const exists = async (id: string) =>
      (await h.db.select().from(users).where(eq(users.id, id))).length === 1;

    it("takes the password, and the history goes with it", async () => {
      const author = await h.createUser({ role: "EDITOR" });
      const user = await h.createUser();
      const bystander = await h.createUser();
      const [question] = await h.db
        .insert(questions)
        .values({
          prompt: "p",
          questionText: "q",
          answers: ["a", "b"],
          correctAnswer: "a",
          points: 1,
          createdBy: author.id,
        })
        .returning();
      await h.db.insert(userResponses).values(
        [user, bystander].map(({ id }) => ({
          userId: id,
          questionId: question!.id,
          selectedAnswer: "a",
          isCorrect: true,
        })),
      );
      const token = h.tokenFor(user);

      const wrong = await remove(token, "not-it");
      expect(wrong.errors[0]?.message).toBe("Current password is incorrect");
      expect(await exists(user.id)).toBe(true);

      const done = await remove(token, "password123");
      expect(done.data?.deleteMyAccount).toBe(true);
      expect(await exists(user.id)).toBe(false);
      const left = await h.db.select().from(userResponses);
      expect(left.map((row) => row.userId)).toEqual([bystander.id]);

      // The token outlives the account, and has to sign its holder out.
      const after = await remove(token, "password123");
      expect(after.errors[0]?.message).toMatch(/unauthenticated/i);
    });

    it("takes the email address of a Google account", async () => {
      const user = await h.createUser({ password: null });
      const token = h.tokenFor(user);
      expect((await remove(token, "")).errors[0]?.message).toMatch(/email/);
      expect(await exists(user.id)).toBe(true);
      await remove(token, ` ${user.email.toUpperCase()} `);
      expect(await exists(user.id)).toBe(false);
    });

    it("refuses a SUPER_ADMIN, an author, and nobody at all", async () => {
      const owner = await h.createUser({ role: "SUPER_ADMIN" });
      const author = await h.createUser({ role: "EDITOR" });
      await h.db.insert(questions).values({
        prompt: "p",
        questionText: "q",
        answers: ["a", "b"],
        correctAnswer: "a",
        points: 1,
        createdBy: author.id,
      });
      for (const user of [owner, author]) {
        const res = await remove(h.tokenFor(user), "password123");
        expect(res.errors[0]?.message).toMatch(/^Forbidden/);
        expect(await exists(user.id)).toBe(true);
      }
      const nobody = await remove(undefined, "password123");
      expect(nobody.errors[0]?.message).toBe(
        "Authorization header must be provided",
      );
    });
  });
});
