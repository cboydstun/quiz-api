"use client";

import { useState, type FormEvent } from "react";
import {
  CombinedGraphQLErrors,
  gql,
  type TypedDocumentNode,
} from "@apollo/client";
import { useMutation } from "@apollo/client/react";
import { Alert, Button, Modal, TextField } from "@/components/ds";
import { useAuth } from "@/contexts/AuthContext";
import { useLocale } from "@/lib/i18n/use-locale";
import { leaveTo } from "@/lib/reload";

const DELETE_MY_ACCOUNT: TypedDocumentNode<
  { deleteMyAccount: boolean | null },
  { confirmation: string }
> = gql`
  mutation DeleteMyAccount($confirmation: String!) {
    deleteMyAccount(confirmation: $confirmation)
  }
`;

export function DeleteAccount({ hasPassword }: { hasPassword: boolean }) {
  const { t, path, errorText } = useLocale();
  const { logout } = useAuth();
  const [remove, { loading }] = useMutation(DELETE_MY_ACCOUNT);
  const [open, setOpen] = useState(false);
  const [confirmation, setConfirmation] = useState("");
  const [refusal, setRefusal] = useState<string | null>(null);

  const close = () => {
    if (loading) return;
    setOpen(false);
    setConfirmation("");
    setRefusal(null);
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (loading) return;
    setRefusal(null);
    try {
      const result = await remove({ variables: { confirmation } });
      if (!result.data?.deleteMyAccount) throw result.error;
      logout();
      // Not the router: this page sends anybody without an account to /login.
      leaveTo(path("/"));
    } catch (err) {
      setRefusal(
        errorText(
          err,
          CombinedGraphQLErrors.is(err)
            ? "The account could not be deleted. Try again."
            : "No reply from the server. The account may already be deleted: reload the page to check.",
        ),
      );
    }
  };

  return (
    <>
      <Button variant="abort" size="sm" fullWidth onClick={() => setOpen(true)}>
        {t("Delete Account")}
      </Button>
      <Modal
        open={open}
        label={t("Confirm")}
        title={t("Delete your account?")}
        onDismiss={close}
        actions={
          <>
            <Button
              variant="ghost"
              size="sm"
              disabled={loading}
              onClick={close}
            >
              {t("Cancel")}
            </Button>
            <Button
              type="submit"
              form="delete-account"
              variant="abort"
              size="sm"
              disabled={loading || confirmation === ""}
            >
              {t("Delete Account")}
            </Button>
          </>
        }
      >
        <p className="m-0 mb-5">
          {t(
            "Your account, points, answer history and trail runs are deleted at once. This cannot be undone.",
          )}
        </p>
        <form id="delete-account" onSubmit={handleSubmit}>
          {refusal && (
            <Alert tone="abort" className="mb-4">
              {refusal}
            </Alert>
          )}
          <TextField
            id="delete-confirmation"
            label={t(
              hasPassword
                ? "Your password, to confirm"
                : "Your email address, to confirm",
            )}
            type={hasPassword ? "password" : "email"}
            autoComplete={hasPassword ? "current-password" : "off"}
            value={confirmation}
            onChange={(e) => setConfirmation(e.target.value)}
          />
        </form>
      </Modal>
    </>
  );
}
