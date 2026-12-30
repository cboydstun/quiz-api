"use client";

import { Alert, Button } from "@/components/ds";
import { useLocale } from "@/lib/i18n/use-locale";

/**
 * For a page that needs an account when asking who is signed in failed. They
 * may well be: sending them to sign in again over a dropped connection loses
 * their place and explains nothing.
 */
export function AccountUnavailable({ onRetry }: { onRetry: () => void }) {
  const { t } = useLocale();
  return (
    <div className="mx-auto max-w-mid px-4 py-16 sm:px-8">
      <Alert tone="abort">
        <span className="flex flex-wrap items-center gap-x-4 gap-y-2">
          {t("Your account could not be loaded. You are still signed in.")}
          <Button size="sm" onClick={onRetry}>
            {t("Try Again")}
          </Button>
        </span>
      </Alert>
    </div>
  );
}
