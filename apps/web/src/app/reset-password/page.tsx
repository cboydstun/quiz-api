"use client";

import { useState, useSyncExternalStore, type FormEvent } from "react";
import Link from "next/link";
import { gql, type TypedDocumentNode } from "@apollo/client";
import { useMutation } from "@apollo/client/react";
import { Alert, Button, buttonClass, Panel, TextField } from "@/components/ds";
import { useAuth } from "@/contexts/AuthContext";
import { messageFrom } from "@/lib/errors";
import { readResetToken, subscribeResetToken } from "@/lib/reset-token";

const RESET_PASSWORD: TypedDocumentNode<
  { resetPassword: { success: boolean; message: string } | null },
  { token: string; newPassword: string }
> = gql`
  mutation ResetPassword($token: String!, $newPassword: String!) {
    resetPassword(token: $token, newPassword: $newPassword) {
      success
      message
    }
  }
`;

export default function ResetPasswordPage() {
  // null while rendering on the server, where the fragment is never seen.
  const token = useSyncExternalStore(
    subscribeResetToken,
    readResetToken,
    () => null,
  );
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [reset, { loading }] = useMutation(RESET_PASSWORD);
  const { user, logout } = useAuth();

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!token) return;
    // Read from the form, as on /login: state would wipe what was typed while
    // the page was loading.
    const form = new FormData(event.currentTarget);
    const password = String(form.get("new-password") ?? "");
    const again = String(form.get("repeat-password") ?? "");
    if (password !== again) {
      setError("The two passwords are not the same.");
      return;
    }
    setError(null);
    try {
      const result = await reset({
        variables: { token, newPassword: password },
      });
      if (!result.data?.resetPassword) throw result.error;
      // The server has just refused every older token, this browser's included.
      if (user) logout();
      setDone(true);
    } catch (err) {
      setError(messageFrom(err, "The password was not changed. Try again."));
    }
  };

  return (
    <div className="flex justify-center px-4 py-16 sm:px-8 sm:py-24">
      <div className="w-full max-w-form">
        <Panel label="Authenticate" tag="///" padding="lg">
          <h1 className="m-0 mb-6 text-xl font-medium tracking-tight text-bone-100">
            Choose a new password
          </h1>
          {error && (
            <div className="mb-5">
              <Alert tone="abort">{error}</Alert>
            </div>
          )}
          {done ? (
            <>
              <div className="mb-6">
                <Alert tone="go">
                  Password changed. Every other session is signed out.
                </Alert>
              </div>
              <Link
                href="/login"
                className={buttonClass({ variant: "signal", fullWidth: true })}
              >
                Sign In
              </Link>
            </>
          ) : token === "" ? (
            <p className="m-0 text-sm leading-normal text-mute-400">
              Open this page from the link in your email. If you have refreshed
              it, open the link again, or{" "}
              <Link
                href="/forgot-password"
                className="text-bone-100 underline underline-offset-4 hover:text-signal"
              >
                request a new one
              </Link>
              .
            </p>
          ) : (
            <form method="post" onSubmit={handleSubmit}>
              <TextField
                id="new-password"
                name="new-password"
                label="New password"
                type="password"
                autoComplete="new-password"
                minLength={8}
                required
              />
              <TextField
                id="repeat-password"
                name="repeat-password"
                label="Repeat new password"
                type="password"
                autoComplete="new-password"
                required
              />
              <Button
                type="submit"
                variant="signal"
                size="md"
                fullWidth
                disabled={loading || !token}
              >
                {loading ? "Saving" : "Set Password"}
              </Button>
            </form>
          )}
        </Panel>
      </div>
    </div>
  );
}
