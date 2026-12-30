"use client";

import { useEffect } from "react";
import { DeadEnd } from "@/components/DeadEnd";
import { Button } from "@/components/ds";
import { translator } from "@/lib/i18n/translate";
import { localeOf } from "@/lib/i18n/locale";

/** Only ever shown in a browser, so the address can be read while rendering. */
export default function ErrorPage({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  useEffect(() => {
    console.error("Error rendering the page:", error);
  }, [error]);
  const t = translator(
    typeof window === "undefined" ? "en" : localeOf(window.location.pathname),
  );

  return (
    <DeadEnd
      kicker="FAULT"
      title="This page could not be shown"
      body="Something failed on our side. Anything already saved to your record is safe."
    >
      <Button variant="signal" size="md" onClick={retry}>
        {t("Try Again")}
      </Button>
    </DeadEnd>
  );
}
