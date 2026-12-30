import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { GraphQLError } from "graphql";
import { createRecordingClient } from "@/test-utils/apollo";
import { routerMock } from "../../../vitest.setup";
import { leaveTo } from "@/lib/reload";
import ProfilePage from "./page";

const { logout } = vi.hoisted(() => ({ logout: vi.fn() }));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ logout }) }));
vi.mock("@/lib/reload", () => ({ leaveTo: vi.fn() }));

const profile = (
  domainAccuracy: {
    domain: string;
    answered: number;
    correct: number;
    accuracy: number;
  }[],
) => ({
  __typename: "User",
  id: "u1",
  username: "operator",
  email: "operator@example.com",
  role: "USER",
  hasPassword: true,
  score: 3720,
  questionsAnswered: 812,
  questionsCorrect: 640,
  questionsIncorrect: 172,
  skills: [],
  lifetimePoints: 3720,
  yearlyPoints: 0,
  monthlyPoints: 0,
  dailyPoints: 0,
  consecutiveLoginDays: 12,
  lastLoginDate: "2026-08-16T22:40:00.000Z",
  createdAt: "2025-02-19T21:20:00.000Z",
  updatedAt: "2026-08-16T22:40:00.000Z",
  domainAccuracy: domainAccuracy.map((d) => ({
    __typename: "DomainAccuracy",
    ...d,
  })),
});

const renderPage = (respond: Parameters<typeof createRecordingClient>[0]) => {
  const client = createRecordingClient(respond);
  render(
    <client.Provider>
      <ProfilePage />
    </client.Provider>,
  );
  return client;
};

const withProfile = (
  domainAccuracy: Parameters<typeof profile>[0] = [],
  overrides: Record<string, unknown> = {},
) =>
  renderPage(({ operationName }) => {
    if (operationName === "GetUserProfile") {
      return { data: { me: profile(domainAccuracy) } };
    }
    if (operationName === "UpdateLoginStreak") {
      return {
        data: {
          updateLoginStreak: {
            __typename: "User",
            id: "u1",
            consecutiveLoginDays: 12,
            lastLoginDate: "2026-08-16T22:40:00.000Z",
          },
        },
      };
    }
    return (overrides[operationName] as never) ?? { data: null };
  });

describe("ProfilePage — accuracy by domain", () => {
  it("renders a bar per domain with its percentage and tally", async () => {
    withProfile([
      { domain: "Regulations", answered: 40, correct: 38, accuracy: 95 },
      { domain: "Weather", answered: 20, correct: 9, accuracy: 45 },
    ]);

    expect(await screen.findByText("Regulations")).toBeInTheDocument();
    expect(screen.getByText("95%")).toBeInTheDocument();
    // The tally shares a span with the percentage, so match on the fragment.
    expect(screen.getByText(/38\/40/)).toBeInTheDocument();
    expect(screen.getByText("Weather")).toBeInTheDocument();
    expect(screen.getByText("45%")).toBeInTheDocument();
  });

  it("colours the bar by how strong the domain is", async () => {
    withProfile([
      { domain: "Regulations", answered: 40, correct: 38, accuracy: 95 },
      { domain: "Weather", answered: 20, correct: 9, accuracy: 45 },
    ]);

    expect((await screen.findByText("95%")).className).toContain("text-go");
    expect(screen.getByText("45%").className).toContain("text-abort");
  });

  it("explains an empty breakdown rather than showing nothing", async () => {
    // The state every user is in today: the bank is unclassified, so there is
    // no domain data to show and that is correct rather than broken.
    withProfile([]);

    expect(await screen.findByText(/no answers yet/i)).toBeInTheDocument();
  });
});

describe("ProfilePage — mistakes", () => {
  it("links to a run of what was last answered wrong", async () => {
    withProfile([], { MissedCount: { data: { missedCount: 3 } } });
    expect(
      await screen.findByRole("link", { name: "Review 3 Mistakes" }),
    ).toHaveAttribute("href", "/quiz?set=missed");
  });

  it.each([
    ["there are none", { data: { missedCount: 0 } }],
    ["the count fails", { data: null, errors: [new GraphQLError("no")] }],
  ])("shows no link when %s, and keeps the record", async (_when, reply) => {
    withProfile([], { MissedCount: reply });
    await screen.findByText("Accuracy by Domain");
    expect(screen.queryByRole("link", { name: /Mistake/ })).toBeNull();
    expect(routerMock.push).not.toHaveBeenCalled();
  });
});

describe("ProfilePage — questions seen", () => {
  const coverage = (seenCount: number, questionCount: number) => ({
    GetBankCoverage: { data: { seenCount, questionCount } },
  });

  it("says how many are left, and offers a run that starts with them", async () => {
    withProfile([], coverage(196, 353));
    expect(await screen.findByText("196 of 353")).toBeVisible();
    expect(
      screen.getByText(/There are 157 you have not answered/),
    ).toBeVisible();
    expect(screen.getByRole("link", { name: "Start a Run" })).toHaveAttribute(
      "href",
      "/quiz",
    );
  });

  it("knows when there are none left", async () => {
    withProfile([], coverage(353, 353));
    expect(
      await screen.findByText(/You have answered every question/),
    ).toBeVisible();
  });

  it("stays out of the way when it cannot be read", async () => {
    withProfile([], {
      GetBankCoverage: { data: null, errors: [new GraphQLError("no")] },
    });
    await screen.findByText("Accuracy by Domain");
    expect(screen.queryByText("Question Bank Covered")).toBeNull();
  });
});

describe("ProfilePage — access", () => {
  /**
   * The page used to render the backend's "Authorization header must be
   * provided" verbatim to anonymous visitors. That message contains neither
   * "unauthorized" nor "unauthenticated", so the Apollo error link ignores it
   * and nothing moved the visitor along — the page just sat there quoting the
   * wire protocol at them.
   */
  it("sends a signed-out visitor to /login instead of showing the wire error", async () => {
    renderPage(({ operationName }) => {
      if (operationName === "GetUserProfile") {
        return {
          data: null,
          errors: [new GraphQLError("Authorization header must be provided")],
        };
      }
      return { data: null };
    });

    await waitFor(() => expect(routerMock.push).toHaveBeenCalledWith("/login"));
    expect(
      screen.queryByText(/authorization header must be provided/i),
    ).not.toBeInTheDocument();
  });

  /**
   * errorPolicy is "all": `data` and `error` arrive together. domainAccuracy
   * runs its own requireSelfOrAdmin, so it can fail while `me` is perfectly
   * fine — that must not blank the whole record.
   */
  it("still renders the record when only a sub-field failed", async () => {
    renderPage(({ operationName }) => {
      if (operationName === "GetUserProfile") {
        return {
          data: { me: { ...profile([]), domainAccuracy: null } },
          errors: [new GraphQLError("Forbidden: not your record")],
        };
      }
      return { data: null };
    });

    expect(await screen.findByText("operator")).toBeInTheDocument();
    expect(screen.getByText("Not your record")).toBeInTheDocument();
    expect(routerMock.push).not.toHaveBeenCalled();
  });
});

describe("ProfilePage — sharing", () => {
  it("shares the lifetime record without the username", async () => {
    withProfile([]);

    const post = await screen.findByRole("link", { name: "Post to X" });
    const params = new URL(post.getAttribute("href")!).searchParams;
    expect(params.get("url")).toMatch(/\/share\/record-3720-812-640$/);
    expect(post.getAttribute("href")).not.toContain("operator");
  });

  it("offers nothing to share before a question is answered", async () => {
    renderPage(({ operationName }) =>
      operationName === "GetUserProfile"
        ? {
            data: {
              me: { ...profile([]), questionsAnswered: 0, questionsCorrect: 0 },
            },
          }
        : { data: null },
    );

    await screen.findByText("operator");
    expect(
      screen.queryByRole("link", { name: "Post to X" }),
    ).not.toBeInTheDocument();
  });
});

describe("ProfilePage — behaviour", () => {
  it("records the login streak exactly once", async () => {
    // The ref latch exists because the effect used to re-fire on every render,
    // advancing the streak repeatedly in a single visit.
    const { countOf } = withProfile([]);

    await screen.findByText("operator");
    await waitFor(() => expect(countOf("UpdateLoginStreak")).toBe(1));

    // Give any stray re-render-triggered effect a chance to fire.
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(countOf("UpdateLoginStreak")).toBe(1);
  });

  it("refuses a mismatched password without calling the mutation", async () => {
    const user = userEvent.setup();
    const { countOf } = withProfile([]);

    await screen.findByText("operator");
    await user.type(screen.getByLabelText("Current Password"), "old-secret");
    await user.type(screen.getByLabelText("New Password"), "new-secret-1");
    await user.type(
      screen.getByLabelText("Confirm New Password"),
      "new-secret-2",
    );
    await user.click(screen.getByRole("button", { name: /update password/i }));

    expect(
      await screen.findByText(/new passwords do not match/i),
    ).toBeInTheDocument();
    expect(countOf("UpdatePassword")).toBe(0);
  });

  it("sends the password change once both fields agree", async () => {
    localStorage.setItem("token", "old-session");
    const user = userEvent.setup();
    const client = renderPage(({ operationName }) => {
      if (operationName === "GetUserProfile")
        return { data: { me: profile([]) } };
      if (operationName === "UpdateLoginStreak")
        return { data: { updateLoginStreak: null } };
      if (operationName === "UpdatePassword")
        return {
          data: {
            updatePassword: {
              __typename: "UpdatePasswordResponse",
              success: true,
              message: "Password updated",
              token: "new-session",
            },
          },
        };
      return { data: null };
    });

    await screen.findByText("operator");
    await user.type(screen.getByLabelText("Current Password"), "old-secret");
    await user.type(screen.getByLabelText("New Password"), "new-secret-1");
    await user.type(
      screen.getByLabelText("Confirm New Password"),
      "new-secret-1",
    );
    await user.click(screen.getByRole("button", { name: /update password/i }));

    expect(
      await screen.findByText(/Every other device is signed out/),
    ).toBeInTheDocument();
    // The old token no longer works, so without this the next request would
    // sign them out.
    expect(localStorage.getItem("token")).toBe("new-session");
    expect(client.countOf("UpdatePassword")).toBe(1);
  });
});

it("shows when the account was made and last used", async () => {
  withProfile();
  expect(await screen.findByText(/February 19, 2025/)).toBeInTheDocument();
  expect(screen.getByText(/August 16, 2026/)).toBeInTheDocument();
});

it("does not report a refused change as a success", async () => {
  renderPage(({ operationName }) =>
    operationName === "UpdateUsername"
      ? { data: null, errors: [new GraphQLError("Username is already taken")] }
      : { data: { me: profile([]) } },
  );
  await userEvent.type(await screen.findByLabelText("New Username"), "chief");
  await userEvent.click(
    screen.getByRole("button", { name: "Update Username" }),
  );
  const text = await screen.findByText("Username is already taken");
  expect(text.closest("[role=alert]")).toHaveTextContent("FAULT");
});

it("offers another try when the record cannot be loaded", async () => {
  localStorage.setItem("token", "jwt-123");
  let fails = true;
  renderPage(() =>
    fails ? new Error("offline") : { data: { me: profile([]) } },
  );
  const retry = await screen.findByRole("button", { name: "Try Again" });
  expect(routerMock.push).not.toHaveBeenCalled();
  fails = false;
  await userEvent.click(retry);
  expect(await screen.findByText("Operator Record")).toBeInTheDocument();
});

it("has no password form for an account that signs in with Google", async () => {
  renderPage(() => ({ data: { me: { ...profile([]), hasPassword: false } } }));
  expect(await screen.findByText(/You sign in with Google/)).toBeVisible();
  expect(screen.queryByLabelText("Current Password")).not.toBeInTheDocument();
});

describe("ProfilePage — deleting the account", () => {
  it("asks for the password, says why it was refused, then leaves", async () => {
    const user = userEvent.setup();
    const replies: Record<string, unknown> = {
      DeleteMyAccount: {
        data: null,
        errors: [new GraphQLError("Current password is incorrect")],
      },
    };
    const { operations } = withProfile([], replies);
    await user.click(
      await screen.findByRole("button", { name: "Delete Account" }),
    );
    const dialog = within(screen.getByRole("dialog"));
    const confirm = dialog.getByRole("button", { name: "Delete Account" });
    expect(confirm).toBeDisabled();
    await user.type(dialog.getByLabelText(/your password/i), "example");
    await user.click(confirm);
    expect(
      await dialog.findByText("Current password is incorrect"),
    ).toBeVisible();
    expect(logout).not.toHaveBeenCalled();

    replies.DeleteMyAccount = { data: { deleteMyAccount: true } };
    await user.click(confirm);
    await waitFor(() => expect(leaveTo).toHaveBeenCalledWith("/"));
    expect(logout).toHaveBeenCalledOnce();
    expect(operations.at(-1)?.variables).toEqual({ confirmation: "example" });
  });

  it("does not call it a failure when no reply came", async () => {
    const user = userEvent.setup();
    withProfile([], { DeleteMyAccount: new Error("Failed to fetch") });
    await user.click(
      await screen.findByRole("button", { name: "Delete Account" }),
    );
    const dialog = within(screen.getByRole("dialog"));
    await user.type(dialog.getByLabelText(/your password/i), "example");
    await user.click(dialog.getByRole("button", { name: "Delete Account" }));
    expect(await dialog.findByText(/may already be deleted/)).toBeVisible();
  });

  it("sends nothing when cancelled", async () => {
    const user = userEvent.setup();
    const { countOf } = withProfile();
    await user.click(
      await screen.findByRole("button", { name: "Delete Account" }),
    );
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(countOf("DeleteMyAccount")).toBe(0);
  });
});

describe("ProfilePage — exam estimate", () => {
  const areas = (...rows: [string, number, number, number][]) => ({
    GetExamEstimate: {
      data: {
        examEstimate: rows.map(([area, items, answered, correct]) => ({
          __typename: "ExamAreaRecord",
          area,
          items,
          answered,
          correct,
        })),
      },
    },
  });

  it("weights each area as the exam does, and rounds down", async () => {
    // 29 x 100% + 12 x 50% + 15 x 40% + 3 x 0% + 1 x 90% = 41.9 of 60.
    withProfile(
      [],
      areas(
        ["Regulations", 29, 100, 100],
        ["Airspace", 12, 20, 10],
        ["Weather", 3, 5, 0],
        ["Loading and performance", 1, 10, 9],
        ["Operations", 15, 20, 8],
      ),
    );
    expect(await screen.findByText("69%")).toBeVisible();
    expect(screen.getByText("The exam takes 70% to pass.")).toBeVisible();
    expect(screen.getByText("40%")).toBeVisible();
  });

  it("gives no figure until each area has enough answers", async () => {
    withProfile(
      [],
      areas(["Regulations", 29, 300, 300], ["Airspace", 12, 8, 8]),
    );
    expect(await screen.findByText(/^4 more questions/)).toBeVisible();
    expect(screen.getByText("8 of 12 answered")).toBeVisible();
    expect(screen.queryByText(/to pass/)).toBeNull();
  });

  it("is left out when it cannot be loaded", async () => {
    withProfile([], {
      GetExamEstimate: { data: null, errors: [new GraphQLError("no")] },
    });
    await screen.findByText("Accuracy by Domain");
    expect(screen.queryByText("Exam Estimate")).toBeNull();
  });
});
