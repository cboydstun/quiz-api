"use client";

import Link from "next/link";
import { gql, type TypedDocumentNode } from "@apollo/client";
import { useQuery } from "@apollo/client/react";
import { buttonClass, Label } from "@/components/ds";
import { useLocale } from "@/lib/i18n/use-locale";

/** Its own query, so that failing cannot take the record down with it. */
const GET_BANK_COVERAGE: TypedDocumentNode<{
  seenCount: number | null;
  questionCount: number | null;
}> = gql`
  query GetBankCoverage {
    seenCount
    questionCount
  }
`;

/** How much of the bank somebody has met, and that a run brings the rest. */
export function BankCoverage() {
  const { t, path } = useLocale();
  const { data } = useQuery(GET_BANK_COVERAGE);
  const seen = data?.seenCount;
  const total = data?.questionCount;
  if (!seen || !total) return null;

  const left = Math.max(0, total - seen);

  return (
    <section className="mb-8 border border-line-hairline bg-ink-800 p-8">
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-2">
        <Label>{t("Question Bank Covered")}</Label>
        <span className="font-mono text-sm tracking-mono text-bone-100">
          {t("{n} of {total}", { n: Math.min(seen, total), total })}
        </span>
      </div>
      <div className="h-0.5 bg-ink-950" aria-hidden="true">
        <div
          className="h-0.5 bg-signal"
          style={{ width: `${Math.min(100, (seen / total) * 100)}%` }}
        />
      </div>
      <div className="mt-6 flex flex-wrap items-center justify-between gap-4">
        <p className="m-0 max-w-[52ch] text-sm leading-normal text-mute-400">
          {left === 0
            ? t(
                "You have answered every question. A run now starts with those you answered longest ago.",
              )
            : t(
                left === 1
                  ? "There is one you have not answered. It comes first in your next run."
                  : "There are {n} you have not answered. They come first in your next run.",
                { n: left },
              )}
        </p>
        <Link
          href={path("/quiz")}
          className={buttonClass({ variant: "outline", size: "md" })}
        >
          {t("Start a Run")}
        </Link>
      </div>
    </section>
  );
}
