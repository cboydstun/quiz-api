import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createHarness, type TestHarness } from "./harness";
import { resetRateLimits } from "../rate-limit";

const REGISTER = /* GraphQL */ `
  mutation RegisterUser($input: CreateUserInput!) {
    register(input: $input) {
      token
    }
  }
`;

const LOGIN = /* GraphQL */ `
  mutation Login($email: String!, $password: String!) {
    login(email: $email, password: $password) {
      token
    }
  }
`;

/**
 * register and login each run a bcrypt cost-10 hash and neither needs a token,
 * so an unthrottled loop is a compute bill as much as an abuse problem.
 */
describe("rate limiting", () => {
  let h: TestHarness;

  beforeAll(async () => {
    h = await createHarness();
  });
  afterAll(() => h.close());

  beforeEach(() => resetRateLimits());

  it("stops a login loop and says when to come back", async () => {
    const attempts = await Promise.all(
      Array.from({ length: 15 }, () =>
        h.execute(LOGIN, {
          variables: { email: "nobody@example.com", password: "wrong" },
        }),
      ),
    );

    const throttled = attempts.filter((res) =>
      /too many requests/i.test(res.errors[0]?.message ?? ""),
    );

    expect(throttled.length).toBeGreaterThan(0);
    expect(throttled[0]?.errors[0]?.message).toMatch(
      /try again in \d+ second/i,
    );
  });

  /**
   * The message must not trip the client's logout matcher. Throttling someone
   * and signing them out at the same time is two problems where there was one.
   */
  it("does not phrase the refusal as an auth failure", async () => {
    const attempts = await Promise.all(
      Array.from({ length: 15 }, (_, i) =>
        h.execute(REGISTER, {
          variables: {
            input: {
              username: `flood${i}`,
              email: `flood${i}@example.com`,
              password: "password123",
            },
          },
        }),
      ),
    );

    const throttled = attempts
      .map((res) => res.errors[0]?.message ?? "")
      .filter((message) => /too many requests/i.test(message));

    expect(throttled.length).toBeGreaterThan(0);
    for (const message of throttled) {
      expect(message).not.toMatch(/unauthorized|unauthenticated/i);
    }
  });

  /** register hands out a token, so a per-account allowance can be minted. */
  it("does not give a new account a fresh login allowance", async () => {
    const login = (token: string) =>
      h.execute(LOGIN, {
        token,
        ip: "203.0.113.7",
        variables: { email: "target@example.com", password: "wrong" },
      });
    const first = h.tokenFor(await h.createUser());
    const second = h.tokenFor(await h.createUser());

    for (let i = 0; i < 10; i += 1) await login(first);
    const res = await login(second);
    expect(res.errors[0]?.message).toMatch(/too many requests/i);
  });

  it("limits guesses at one account across many addresses", async () => {
    const attempts = await Promise.all(
      Array.from({ length: 40 }, (_, i) =>
        h.execute(LOGIN, {
          ip: `198.51.100.${i}`,
          variables: { email: "Target@example.com", password: "wrong" },
        }),
      ),
    );
    const throttled = attempts.filter((res) =>
      /too many requests/i.test(res.errors[0]?.message ?? ""),
    );
    expect(throttled).toHaveLength(10);
  });

  it("limits guesses at the current password", async () => {
    const token = h.tokenFor(await h.createUser());
    const attempts = await Promise.all(
      Array.from({ length: 12 }, () =>
        h.execute(
          `mutation { updatePassword(currentPassword: "wrong", newPassword: "long-enough") { success } }`,
          { token },
        ),
      ),
    );
    expect(
      attempts.filter((res) =>
        /too many requests/i.test(res.errors[0]?.message ?? ""),
      ),
    ).toHaveLength(2);
  });

  it("lets a normal number of attempts through untouched", async () => {
    const res = await h.execute(REGISTER, {
      variables: {
        input: {
          username: "normaluser",
          email: "normal@example.com",
          password: "password123",
        },
      },
    });

    expect(res.errors).toEqual([]);
  });
});
