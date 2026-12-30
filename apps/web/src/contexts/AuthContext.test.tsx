import { useEffect } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { gql } from "@apollo/client";
import { type MockedResponse } from "@apollo/client/testing";
import { MockedProvider } from "@apollo/client/testing/react";
import { readPendingRuns, storePendingRun } from "@/lib/pending-run";
import { reloadPage } from "@/lib/reload";
import { AuthProvider, useAuth } from "./AuthContext";

vi.mock("@/lib/reload", () => ({ reloadPage: vi.fn() }));
beforeEach(() => vi.mocked(reloadPage).mockClear());

// Must match the document in AuthContext field for field, or MockedProvider
// never matches the request and the query hangs.
const GET_CURRENT_USER = gql`
  query GetCurrentUser {
    me {
      id
      username
      email
      role
      consecutiveLoginDays
    }
  }
`;

const meMock: MockedResponse = {
  request: { query: GET_CURRENT_USER },
  result: {
    data: {
      me: {
        __typename: "User",
        id: "1",
        username: "amelia",
        email: "amelia@example.com",
        role: "ADMIN",
        consecutiveLoginDays: 4,
      },
    },
  },
};

/** What every protected page does: leave when nobody is signed in. */
function Guard({ onAnonymous }: { onAnonymous: () => void }) {
  const { user, loading } = useAuth();
  useEffect(() => {
    if (!loading && !user) onAnonymous();
  }, [loading, user, onAnonymous]);
  return <span>{user?.username}</span>;
}

it("never tells a page nobody is signed in while a session is loading", async () => {
  localStorage.setItem("token", "stored");
  const onAnonymous = vi.fn();
  render(
    <MockedProvider mocks={[meMock]}>
      <AuthProvider>
        <Guard onAnonymous={onAnonymous} />
      </AuthProvider>
    </MockedProvider>,
  );
  await screen.findByText("amelia");
  expect(onAnonymous).not.toHaveBeenCalled();
});

function Probe() {
  const { user, loading, logout } = useAuth();
  return (
    <div>
      <span data-testid="loading">{String(loading)}</span>
      <span data-testid="user">{user?.username ?? "anonymous"}</span>
      <button onClick={logout}>Log out</button>
    </div>
  );
}

const renderWithAuth = (mocks: MockedResponse[] = []) =>
  render(
    <MockedProvider mocks={mocks}>
      <AuthProvider>
        <Probe />
      </AuthProvider>
    </MockedProvider>,
  );

describe("AuthProvider", () => {
  it("reports loading until the stored token has been read", async () => {
    // The token lives in localStorage, which is only readable after mount. If
    // loading flipped to false first, protected pages would bounce to /login.
    renderWithAuth();
    await waitFor(() =>
      expect(screen.getByTestId("loading")).toHaveTextContent("false"),
    );
    expect(screen.getByTestId("user")).toHaveTextContent("anonymous");
  });

  it("loads the current user when a token is present", async () => {
    localStorage.setItem("token", "jwt-123");
    renderWithAuth([meMock]);

    await waitFor(() =>
      expect(screen.getByTestId("user")).toHaveTextContent("amelia"),
    );
  });

  it("clears the stored token and the user on logout", async () => {
    localStorage.setItem("token", "jwt-123");
    renderWithAuth([meMock]);

    await waitFor(() =>
      expect(screen.getByTestId("user")).toHaveTextContent("amelia"),
    );

    await userEvent.click(screen.getByRole("button", { name: /log out/i }));

    expect(localStorage.getItem("token")).toBeNull();
    await waitFor(() =>
      expect(screen.getByTestId("user")).toHaveTextContent("anonymous"),
    );
  });

  it("drops an unsaved run on logout, so the next person is not given it", async () => {
    localStorage.setItem("token", "jwt-123");
    storePendingRun({
      kind: "quiz",
      answers: [{ questionId: "q1", selectedAnswer: "Fog" }],
    });
    renderWithAuth([meMock]);
    await screen.findByText("amelia");
    expect(readPendingRuns()).toHaveLength(1);

    await userEvent.click(screen.getByRole("button", { name: /log out/i }));
    expect(readPendingRuns()).toEqual([]);
  });

  const tokenFor = (id: string) => `h.${btoa(JSON.stringify({ _id: id }))}.s`;
  const fromAnotherTab = (token: string | null) => {
    if (token) localStorage.setItem("token", token);
    else localStorage.removeItem("token");
    act(() => {
      window.dispatchEvent(new StorageEvent("storage", { key: "token" }));
    });
  };

  const unfinished = () =>
    storePendingRun({
      kind: "quiz",
      answers: [{ questionId: "q1", selectedAnswer: "Fog" }],
    });
  const signOutElsewhere = (userId: string) =>
    act(() => {
      window.dispatchEvent(
        new StorageEvent("storage", { key: "signed-out", newValue: userId }),
      );
    });

  it("starts over when another tab signs somebody else in", async () => {
    localStorage.setItem("token", tokenFor("1"));
    unfinished();
    renderWithAuth([meMock]);
    await screen.findByText("amelia");
    fromAnotherTab(tokenFor("2"));
    expect(reloadPage).toHaveBeenCalledOnce();
    expect(readPendingRuns()).toEqual([]);
  });

  it("starts over when they sign out in another tab", async () => {
    localStorage.setItem("token", tokenFor("1"));
    unfinished();
    renderWithAuth([meMock]);
    await screen.findByText("amelia");
    signOutElsewhere("2");
    expect(reloadPage).not.toHaveBeenCalled();
    signOutElsewhere("1");
    expect(reloadPage).toHaveBeenCalledOnce();
    expect(readPendingRuns()).toEqual([]);
  });

  it("is not signed out of a session of its own by another tab", async () => {
    sessionStorage.setItem("token", tokenFor("1"));
    renderWithAuth([meMock]);
    await screen.findByText("amelia");
    signOutElsewhere("1");
    expect(reloadPage).not.toHaveBeenCalled();
  });

  it("keeps their work when the session runs out in another tab", async () => {
    localStorage.setItem("token", tokenFor("1"));
    unfinished();
    renderWithAuth([meMock]);
    await screen.findByText("amelia");
    fromAnotherTab(null);
    await screen.findByText("anonymous");
    expect(reloadPage).not.toHaveBeenCalled();
    expect(readPendingRuns()).toHaveLength(1);

    // It is still theirs: somebody else signing in does not get it.
    fromAnotherTab(tokenFor("2"));
    expect(reloadPage).toHaveBeenCalledOnce();
    expect(readPendingRuns()).toEqual([]);
  });

  it("takes up a sign-in from another tab without a reload", async () => {
    unfinished();
    renderWithAuth([meMock]);
    fromAnotherTab(tokenFor("1"));
    await screen.findByText("amelia");
    expect(reloadPage).not.toHaveBeenCalled();
    expect(readPendingRuns()).toHaveLength(1);
  });

  it("tells other tabs about a sign-out, and leaves no trace of it", async () => {
    localStorage.setItem("token", tokenFor("1"));
    renderWithAuth([meMock]);
    await screen.findByText("amelia");
    const set = vi.spyOn(Storage.prototype, "setItem");
    await userEvent.click(screen.getByRole("button", { name: /log out/i }));
    expect(set).toHaveBeenCalledWith("signed-out", "1");
    expect(localStorage).toHaveLength(0);
    set.mockRestore();
  });

  it("carries on when it is the same person signing in again", async () => {
    localStorage.setItem("token", tokenFor("1"));
    renderWithAuth([meMock]);
    await screen.findByText("amelia");
    fromAnotherTab(`${tokenFor("1")}2`);
    expect(reloadPage).not.toHaveBeenCalled();
  });

  it("does not take a failed request for nobody being signed in", async () => {
    localStorage.setItem("token", "jwt-123");
    const Errors = () => {
      const { loading, error } = useAuth();
      return <span>{loading ? "" : String(Boolean(error))}</span>;
    };
    render(
      <MockedProvider
        mocks={[
          { request: { query: GET_CURRENT_USER }, error: new Error("offline") },
        ]}
      >
        <AuthProvider>
          <Errors />
        </AuthProvider>
      </MockedProvider>,
    );
    expect(await screen.findByText("true")).toBeInTheDocument();
    expect(localStorage.getItem("token")).toBe("jwt-123");
  });

  it("throws when used outside the provider", () => {
    const Orphan = () => {
      useAuth();
      return null;
    };
    expect(() => render(<Orphan />)).toThrow(
      /useAuth must be used within an AuthProvider/,
    );
  });
});
