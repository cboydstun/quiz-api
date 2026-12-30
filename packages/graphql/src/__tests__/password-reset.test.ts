import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { eq } from "drizzle-orm";
import jwt from "jsonwebtoken";
import { users, type UserRow } from "@quiz/db";
import { signToken } from "../auth/jwt";
import { signResetToken } from "../auth/reset";
import { resetRateLimits } from "../rate-limit";
import { createHarness, type TestHarness } from "./harness";

const REQUEST = `mutation ($email: String!) {
  requestPasswordReset(email: $email) { success message }
}`;
const RESET = `mutation ($token: String!, $newPassword: String!) {
  resetPassword(token: $token, newPassword: $newPassword) { success message }
}`;
const LOGIN = `mutation ($email: String!, $password: String!) {
  login(email: $email, password: $password) { token }
}`;
const NEW = "a brand new password";

interface Sent {
  from: string;
  to: string[];
  subject: string;
  text: string;
}

describe("password reset", () => {
  let h: TestHarness;
  let user: UserRow;
  let sent: Sent[];
  let respond: () => Response;

  beforeAll(async () => {
    h = await createHarness();
  });
  afterAll(async () => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    await h.close();
  });

  beforeEach(async () => {
    resetRateLimits();
    vi.stubEnv("RESEND_API_KEY", "test-key");
    vi.stubEnv("EMAIL_FROM", "Drone Pilot Quiz <no-reply@example.com>");
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://quiz.example.com/");
    sent = [];
    respond = () => new Response("{}");
    vi.stubGlobal("fetch", (url: string, init: RequestInit) => {
      expect(url).toBe("https://api.resend.com/emails");
      sent.push(JSON.parse(init.body as string) as Sent);
      return Promise.resolve(respond());
    });
    user = await h.createUser();
  });

  const request = (email: string, ip?: string) =>
    h.execute<{ requestPasswordReset: { success: boolean; message: string } }>(
      REQUEST,
      { variables: { email }, ip },
    );
  const reset = (token: string, newPassword = NEW) =>
    h.execute<{ resetPassword: { success: boolean } }>(RESET, {
      variables: { token, newPassword },
    });
  const login = (password: string) =>
    h.execute<{ login: { token: string } | null }>(LOGIN, {
      variables: { email: user.email, password },
    });
  const linkedToken = () =>
    /https:\/\/quiz\.example\.com\/reset-password#token=(\S+)/.exec(
      sent[0]!.text,
    )![1]!;
  const reload = async () =>
    (await h.db.select().from(users).where(eq(users.id, user.id)))[0]!;

  it("emails a link that sets a new password", async () => {
    const res = await request(` ${user.email.toUpperCase()} `);
    expect(res.errors).toEqual([]);
    expect(sent).toHaveLength(1);
    expect(sent[0]!.to).toEqual([user.email]);

    expect((await reset(linkedToken())).data?.resetPassword.success).toBe(true);
    expect((await login("password123")).data?.login ?? null).toBeNull();
    expect((await login(NEW)).data?.login?.token).toBeTruthy();
  });

  it("works once", async () => {
    await request(user.email);
    const token = linkedToken();
    await reset(token);
    const again = await reset(token, "somebody else's choice");
    expect(again.errors[0]!.message).toMatch(/expired or was already used/);
    expect((await login(NEW)).data?.login?.token).toBeTruthy();
  });

  it("lets only one of two simultaneous uses through", async () => {
    const token = signResetToken(user);
    const both = await Promise.all([
      reset(token, "first password"),
      reset(token, "second password"),
    ]);
    expect(both.filter((r) => r.errors.length === 0)).toHaveLength(1);
  });

  it("signs out every older session", async () => {
    const old = jwt.sign(
      { _id: user.id, iat: Math.floor(Date.now() / 1000) - 60 },
      process.env.JWT_SECRET!,
    );
    const me = () =>
      h.execute<{ me: { id: string } | null }>(`{ me { id } }`, {
        token: `Bearer ${old}`,
      });
    expect((await me()).data?.me?.id).toBe(user.id);
    await reset(signResetToken(user));
    expect((await me()).errors[0]!.message).toContain("Unauthenticated");
  });

  it("refuses an expired link", async () => {
    const token = signResetToken(user);
    vi.useFakeTimers({
      now: Date.now() + 31 * 60_000,
      toFake: ["Date"],
    });
    try {
      expect((await reset(token)).errors).toHaveLength(1);
    } finally {
      vi.useRealTimers();
    }
    expect((await reload()).password).toBe(user.password);
  });

  it("refuses a link altered to name somebody else", async () => {
    const other = await h.createUser();
    const [head, , signature] = signResetToken(user).split(".");
    const claims = Buffer.from(
      JSON.stringify({ sub: other.id, exp: Date.now() }),
    ).toString("base64url");
    expect(
      (await reset([head, claims, signature].join("."))).errors,
    ).toHaveLength(1);
  });

  it.each([
    "",
    "nonsense",
    "a.b.c",
    `${Buffer.from('{"alg":"HS256","typ":"JWT"}').toString("base64url")}.bm90IGpzb24.x`,
  ])("refuses %j as a link", async (token) => {
    const res = await reset(token);
    expect(res.errors[0]!.message).toMatch(/expired or was already used/);
  });

  // They travel differently, so one must never be worth the other.
  it("keeps reset links and sign-in tokens apart", async () => {
    expect((await reset(signToken(user))).errors).toHaveLength(1);
    const res = await h.execute(`{ me { id } }`, {
      token: `Bearer ${signResetToken(user)}`,
    });
    expect(res.errors[0]!.message).toContain("Unauthenticated");
  });

  it("checks the new password before spending the link", async () => {
    const token = signResetToken(user);
    expect((await reset(token, "short")).errors[0]!.message).toMatch(
      /at least 8 characters/,
    );
    expect((await reset(token)).errors).toEqual([]);
  });

  it("answers the same whether or not there is an account", async () => {
    const known = await request(user.email);
    const unknown = await request("nobody@example.com");
    expect(unknown.data).toEqual(known.data);
    expect(sent).toHaveLength(1);
  });

  it("answers the same when the email cannot be sent", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    respond = () => new Response("no", { status: 500 });
    const failed = await request(user.email);
    respond = () => new Response("{}");
    expect(failed.data).toEqual((await request("nobody@example.com")).data);
    expect(JSON.stringify(log.mock.calls)).not.toContain(user.email);
    log.mockRestore();
  });

  it("points a Google account at Google, with no link to a new password", async () => {
    const google = await h.createUser({ password: null });
    await request(google.email);
    expect(sent[0]!.text).toContain("signs in with Google");
    expect(sent[0]!.text).not.toContain("token=");
    // Even a correctly signed one: a password would open a second way in.
    expect((await reset(signResetToken(google))).errors).toHaveLength(1);
  });

  it("limits how often one address is written to, whoever asks", async () => {
    for (let i = 0; i < 3; i += 1) await request(user.email, `10.0.0.${i}`);
    const res = await request(user.email, "10.0.0.9");
    expect(res.errors[0]!.message).toContain("Too many requests");
    expect(sent).toHaveLength(3);
  });

  it("replies before the email is sent", async () => {
    let arrived = (_: Response) => {};
    vi.stubGlobal("fetch", () => new Promise((r) => (arrived = r)));
    expect((await request(user.email)).errors).toEqual([]);
    arrived(new Response("{}"));
  });

  it("does not let a password change undo a reset", async () => {
    const token = `Bearer ${signToken(user)}`;
    const [changed] = await Promise.all([
      h.execute(
        `mutation { updatePassword(currentPassword: "password123", newPassword: "the thief's") { success } }`,
        { token },
      ),
      reset(signResetToken(user)),
    ]);
    // Whichever wrote first, the other was refused: never both.
    const works = async (p: string) =>
      Boolean((await login(p)).data?.login?.token);
    expect([await works(NEW), await works("the thief's")]).toEqual(
      changed.errors.length ? [true, false] : [false, true],
    );
  });

  it("limits how many addresses one caller can try", async () => {
    const results = [];
    for (let i = 0; i < 6; i += 1)
      results.push(await request(`n${i}@example.com`, "10.1.1.1"));
    expect(results.at(-1)!.errors[0]!.message).toContain("Too many requests");
  });

  it("is off, and says so, without the email settings", async () => {
    const available = () =>
      h.execute<{ passwordResetAvailable: boolean }>(
        `{ passwordResetAvailable }`,
      );
    expect((await available()).data?.passwordResetAvailable).toBe(true);
    vi.stubEnv("RESEND_API_KEY", "");
    expect((await available()).data?.passwordResetAvailable).toBe(false);
    expect((await request(user.email)).errors[0]!.message).toMatch(
      /not available/,
    );
    expect(sent).toHaveLength(0);
  });
});
