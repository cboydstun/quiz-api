"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { gql, type TypedDocumentNode } from "@apollo/client";
import { useMutation } from "@apollo/client/react";
import { Alert, Button, Panel, TextField } from "@/components/ds";
import { useHydrated } from "@/lib/use-hydrated";
import { messageFrom } from "@/lib/errors";

const REQUEST_PASSWORD_RESET: TypedDocumentNode<
  { requestPasswordReset: { success: boolean; message: string } | null },
  { email: string }
> = gql`
  mutation RequestPasswordReset($email: String!) {
    requestPasswordReset(email: $email) {
      success
      message
    }
  }
`;

export default function ForgotPasswordPage() {
  const hydrated = useHydrated();
  const [sent, setSent] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [request, { loading }] = useMutation(REQUEST_PASSWORD_RESET);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    const email = String(new FormData(event.currentTarget).get("email") ?? "");
    try {
      const result = await request({ variables: { email } });
      const reply = result.data?.requestPasswordReset;
      if (!reply) throw result.error;
      setSent(reply.message);
    } catch (err) {
      setError(messageFrom(err, "The request failed. Try again."));
    }
  };

  return (
    <div className="flex justify-center px-4 py-16 sm:px-8 sm:py-24">
      <div className="w-full max-w-form">
        <Panel label="Authenticate" tag="///" padding="lg">
          <h1 className="m-0 mb-4 text-xl font-medium tracking-tight text-bone-100">
            Reset your password
          </h1>
          {error && (
            <div className="mb-5">
              <Alert tone="abort">{error}</Alert>
            </div>
          )}
          {sent ? (
            <Alert tone="go" kicker="CHECK YOUR EMAIL">
              {sent} The link works for 30 minutes.
            </Alert>
          ) : (
            <form method="post" onSubmit={handleSubmit}>
              <p className="m-0 mb-6 text-sm leading-normal text-mute-400">
                Enter the email address on your account to get a link that sets
                a new password.
              </p>
              <TextField
                id="email-address"
                name="email"
                label="Email"
                type="email"
                autoComplete="email"
                required
              />
              <Button
                type="submit"
                variant="signal"
                size="md"
                fullWidth
                disabled={loading || !hydrated}
              >
                {loading ? "Sending" : "Send Link"}
              </Button>
            </form>
          )}
        </Panel>
        <div className="mt-4 text-center">
          <Link
            href="/login"
            className="label-mono text-mute-500 transition-fast hover:text-signal"
          >
            Back to sign in
          </Link>
        </div>
      </div>
    </div>
  );
}
