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
import { users } from "@quiz/db";
import { resetRateLimits } from "../rate-limit";

// Stub the Google client so the OAuth code exchange is exercised without a
// network call. The mock must be declared before the modules under test load.
const getToken = vi.fn();
const verifyIdToken = vi.fn();
const generateAuthUrl = vi.fn(
  () => "https://accounts.google.com/o/oauth2/v2/auth?x=1",
);

vi.mock("google-auth-library", () => ({
  OAuth2Client: class {
    getToken = getToken;
    verifyIdToken = verifyIdToken;
    generateAuthUrl = generateAuthUrl;
  },
}));

const { createHarness } = await import("./harness");
type Harness = Awaited<ReturnType<typeof createHarness>>;

function googleReturns(profile: {
  sub: string;
  email: string;
  name?: string;
  email_verified?: boolean;
}) {
  getToken.mockResolvedValue({ tokens: { id_token: "fake-id-token" } });
  verifyIdToken.mockResolvedValue({
    getPayload: () => ({ email_verified: true, ...profile }),
  });
}

const AUTHENTICATE = /* GraphQL */ `
  mutation AuthenticateWithGoogle($code: String!) {
    authenticateWithGoogle(code: $code) {
      token
      user {
        id
        username
        email
        role
      }
    }
  }
`;

describe("Google sign-in", () => {
  let h: Harness;

  beforeAll(async () => {
    process.env.GOOGLE_CLIENT_ID = "client-id";
    process.env.GOOGLE_CLIENT_SECRET = "client-secret";
    process.env.GOOGLE_REDIRECT_URI = "http://localhost:3000/login";
    h = await createHarness();
  });
  afterAll(() => h.close());
  beforeEach(() => {
    vi.clearAllMocks();
    resetRateLimits();
  });

  it("hands out a consent URL without requiring a token", async () => {
    const res = await h.execute<{ getGoogleAuthUrl: { url: string } }>(
      "{ getGoogleAuthUrl { url } }",
    );
    expect(res.errors).toEqual([]);
    expect(res.data?.getGoogleAuthUrl.url).toContain("accounts.google.com");
  });

  it("creates a new account on first sign-in", async () => {
    googleReturns({
      sub: "google-1",
      email: "first@example.com",
      name: "First Person",
    });

    const res = await h.execute<{
      authenticateWithGoogle: {
        token: string;
        user: { email: string; role: string };
      };
    }>(AUTHENTICATE, { variables: { code: "auth-code" } });

    expect(res.errors).toEqual([]);
    expect(res.data?.authenticateWithGoogle.user.email).toBe(
      "first@example.com",
    );
    expect(res.data?.authenticateWithGoogle.user.role).toBe("USER");
  });

  /**
   * Google returns the account holder's real full name. Storing it as the
   * username publishes it — /leaderboard is public, and an editor's name is
   * shown to every signed-in user on a flash card. A name is something a user
   * chooses through updateUsername; until then they get the stand-in.
   */
  it("never stores the name Google supplies", async () => {
    googleReturns({
      sub: "google-2",
      email: "realname@example.com",
      name: "Ada Lovelace",
    });

    const res = await h.execute<{
      authenticateWithGoogle: { user: { id: string; username: string } };
    }>(AUTHENTICATE, { variables: { code: "code-a" } });

    expect(res.errors).toEqual([]);
    const user = res.data!.authenticateWithGoogle.user;
    expect(user.username).toMatch(/^Operator [0-9A-F]{4}$/);
    expect(JSON.stringify(res.data)).not.toContain("Ada");
    expect(JSON.stringify(res.data)).not.toContain("Lovelace");

    // Not merely absent from the response — absent from the row.
    const [row] = await h.db
      .select({ username: users.username })
      .from(users)
      .where(eq(users.id, user.id));
    expect(row?.username).toBeNull();
  });

  it("gives two people with the same Google display name distinct names", async () => {
    googleReturns({
      sub: "google-3",
      email: "twin-a@example.com",
      name: "Same Name",
    });
    const first = await h.execute<{
      authenticateWithGoogle: { user: { username: string } };
    }>(AUTHENTICATE, { variables: { code: "code-b" } });

    googleReturns({
      sub: "google-4",
      email: "twin-b@example.com",
      name: "Same Name",
    });
    const second = await h.execute<{
      authenticateWithGoogle: { user: { username: string } };
    }>(AUTHENTICATE, { variables: { code: "code-c" } });

    expect(second.errors).toEqual([]);
    expect(second.data?.authenticateWithGoogle.user.username).not.toBe(
      first.data?.authenticateWithGoogle.user.username,
    );
  });

  it("links Google to an existing password account with the same email", async () => {
    const existing = await h.createUser({
      email: "linkme@example.com",
      username: "linkme",
    });

    googleReturns({
      sub: "google-5",
      email: "linkme@example.com",
      name: "Link Me",
    });
    const res = await h.execute<{
      authenticateWithGoogle: { user: { id: string } };
    }>(AUTHENTICATE, { variables: { code: "code-link" } });

    // Same account, not a duplicate.
    expect(res.data?.authenticateWithGoogle.user.id).toBe(existing.id);
  });

  /**
   * Registration never proves the address is yours, so whoever set the
   * password on this account may not be the person Google just vouched for.
   */
  it("locks out whoever held the account before Google was linked", async () => {
    const squatted = await h.createUser({ email: "victim@example.com" });
    const oldToken = h.tokenFor(squatted);
    // Tokens are dated to the second; the link has to land in a later one.
    await new Promise((resolve) => setTimeout(resolve, 1_100));

    googleReturns({ sub: "google-victim", email: "victim@example.com" });
    const linked = await h.execute<{
      authenticateWithGoogle: { token: string };
    }>(AUTHENTICATE, { variables: { code: "code-victim" } });

    const withPassword = await h.execute(
      `mutation { login(email: "victim@example.com", password: "password123") { token } }`,
    );
    expect(withPassword.errors[0]?.message).toMatch(/invalid credentials/i);

    const withOldToken = await h.execute("{ me { id } }", { token: oldToken });
    expect(withOldToken.errors[0]?.message).toMatch(/unauthenticated/i);

    const owner = await h.execute<{ me: { id: string } }>("{ me { id } }", {
      token: `Bearer ${linked.data!.authenticateWithGoogle.token}`,
    });
    expect(owner.errors).toEqual([]);
    expect(owner.data?.me.id).toBe(squatted.id);
  });

  it("refuses an email that belongs to a different Google account", async () => {
    googleReturns({ sub: "google-original", email: "reused@example.com" });
    await h.execute(AUTHENTICATE, { variables: { code: "code-original" } });

    googleReturns({ sub: "google-newcomer", email: "reused@example.com" });
    const res = await h.execute(AUTHENTICATE, {
      variables: { code: "code-newcomer" },
    });

    expect(res.data?.authenticateWithGoogle ?? null).toBeNull();
    expect(res.errors[0]?.message).toMatch(/different google account/i);
  });

  it("follows the Google id, not the email, when the two disagree", async () => {
    googleReturns({ sub: "google-mover", email: "before@example.com" });
    const first = await h.execute<{
      authenticateWithGoogle: { user: { id: string } };
    }>(AUTHENTICATE, { variables: { code: "code-before" } });
    await h.createUser({ email: "after@example.com" });

    googleReturns({ sub: "google-mover", email: "after@example.com" });
    const second = await h.execute<{
      authenticateWithGoogle: { user: { id: string } };
    }>(AUTHENTICATE, { variables: { code: "code-after" } });

    expect(second.data?.authenticateWithGoogle.user.id).toBe(
      first.data?.authenticateWithGoogle.user.id,
    );
  });

  it("matches an existing account whatever the case of the email", async () => {
    const existing = await h.createUser({ email: "mixed@example.com" });
    googleReturns({ sub: "google-mixed", email: "Mixed@Example.com" });

    const res = await h.execute<{
      authenticateWithGoogle: { user: { id: string } };
    }>(AUTHENTICATE, { variables: { code: "code-mixed" } });
    expect(res.data?.authenticateWithGoogle.user.id).toBe(existing.id);
  });

  it("refuses an email Google has not verified", async () => {
    googleReturns({
      sub: "google-unverified",
      email: "unverified@example.com",
      email_verified: false,
    });
    const res = await h.execute(AUTHENTICATE, {
      variables: { code: "code-unverified" },
    });
    expect(res.errors[0]?.message).toMatch(/not verified/i);
  });

  it("surfaces a failed code exchange as an authentication error", async () => {
    getToken.mockRejectedValue(new Error("invalid_grant"));

    const res = await h.execute(AUTHENTICATE, {
      variables: { code: "stale-code" },
    });
    expect(res.errors[0]?.message).toMatch(/unauthenticated/i);
    // The client clears its token and restarts the flow rather than looping.
    expect(res.errors[0]?.message).toContain("invalid_grant");
  });
});
