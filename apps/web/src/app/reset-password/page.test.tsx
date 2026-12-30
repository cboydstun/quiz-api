import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { GraphQLError } from "graphql";
import { createRecordingClient } from "@/test-utils/apollo";
import { STASH_RESET_TOKEN } from "@/lib/reset-token";
import ForgotPasswordPage from "../forgot-password/page";
import LoginPage from "../login/page";
import ResetPasswordPage from "./page";

const auth = vi.hoisted(() => ({
  user: null as { id: string; role: string } | null,
  loading: false,
  login: vi.fn(),
  logout: vi.fn(),
}));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => auth }));

const show = (
  Page: React.ComponentType,
  respond: Parameters<typeof createRecordingClient>[0],
) => {
  const recorder = createRecordingClient(respond);
  render(
    <recorder.Provider>
      <Page />
    </recorder.Provider>,
  );
  return recorder;
};
const ok = (name: string, message = "Done.") => ({
  data: {
    [name]: { __typename: "UpdatePasswordResponse", success: true, message },
  },
});
/** As the browser would, on the way in from the email. */
const arrive = (address: string) => {
  window.history.replaceState({}, "", address);
  new Function(STASH_RESET_TOKEN)();
};
const fill = async (first: string, second = first) => {
  await userEvent.type(screen.getByLabelText("New password"), first);
  await userEvent.type(screen.getByLabelText("Repeat new password"), second);
  await userEvent.click(screen.getByRole("button", { name: "Set Password" }));
};

beforeEach(() => {
  auth.user = null;
  auth.logout.mockClear();
  delete window.__resetToken;
});

describe("choosing a new password", () => {
  it("takes the token out of the address and sends it once", async () => {
    arrive("/reset-password#token=aaa.bbb.ccc");
    expect(window.location.href).not.toContain("aaa");
    const { operations } = show(ResetPasswordPage, () => ok("resetPassword"));
    await fill("a new password");
    await screen.findByText(/Password changed/);
    expect(operations.map((op) => op.variables)).toEqual([
      { token: "aaa.bbb.ccc", newPassword: "a new password" },
    ]);
    expect(auth.logout).not.toHaveBeenCalled();
  });

  it("drops this browser's own session, which no longer works", async () => {
    auth.user = { id: "u1", role: "USER" };
    arrive("/reset-password#token=t");
    show(ResetPasswordPage, () => ok("resetPassword"));
    await fill("a new password");
    await waitFor(() => expect(auth.logout).toHaveBeenCalledOnce());
  });

  it("does not send two different passwords", async () => {
    arrive("/reset-password#token=t");
    const { operations } = show(ResetPasswordPage, () => ok("resetPassword"));
    await fill("a new password", "a new passwrod");
    expect(await screen.findByText(/not the same/)).toBeVisible();
    expect(operations).toEqual([]);
  });

  it("repeats the server's reason", async () => {
    arrive("/reset-password#token=t");
    show(ResetPasswordPage, () => ({
      data: null,
      errors: [new GraphQLError("This reset link has expired")],
    }));
    await fill("a new password");
    expect(await screen.findByText(/link has expired/)).toBeVisible();
  });

  it("says what to do without a token", () => {
    arrive("/reset-password");
    show(ResetPasswordPage, () => ({ data: null }));
    expect(screen.getByText(/link in your email/)).toBeVisible();
    expect(screen.queryByLabelText("New password")).toBeNull();
  });
});

it("notices a link opened in a tab already on the page", async () => {
  arrive("/reset-password");
  const { operations } = show(ResetPasswordPage, () => ok("resetPassword"));
  act(() => {
    window.history.replaceState({}, "", "/reset-password#token=later");
    window.dispatchEvent(new Event("hashchange"));
  });
  expect(window.location.href).not.toContain("later");
  await fill("a new password");
  await screen.findByText(/Password changed/);
  expect(operations[0]!.variables.token).toBe("later");
});

describe("asking for a link", () => {
  it("shows the server's reply", async () => {
    const { operations } = show(ForgotPasswordPage, () =>
      ok("requestPasswordReset", "If that address has an account, look."),
    );
    await userEvent.type(screen.getByLabelText("Email"), "a@example.com");
    await userEvent.click(screen.getByRole("button", { name: "Send Link" }));
    expect(await screen.findByText(/If that address/)).toBeVisible();
    expect(operations[0]!.variables).toEqual({ email: "a@example.com" });
  });

  it.each([true, false])("is offered on /login only if on: %s", async (on) => {
    const { countOf } = show(LoginPage, () => ({
      data: { passwordResetAvailable: on },
    }));
    await waitFor(() => expect(countOf("PasswordResetAvailable")).toBe(1));
    await waitFor(() =>
      expect(screen.queryAllByRole("link", { name: /Forgot/ })).toHaveLength(
        on ? 1 : 0,
      ),
    );
  });
});
