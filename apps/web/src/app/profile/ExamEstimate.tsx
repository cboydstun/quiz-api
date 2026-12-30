"use client";

import Link from "next/link";
import { gql, type TypedDocumentNode } from "@apollo/client";
import { useQuery } from "@apollo/client/react";
import { buttonClass, Label } from "@/components/ds";
import { useLocale } from "@/lib/i18n/use-locale";

interface AreaRecord {
  area: string;
  items: number;
  answered: number;
  correct: number;
}

/** Its own query, so that failing cannot take the record down with it. */
const GET_EXAM_ESTIMATE: TypedDocumentNode<{
  examEstimate: AreaRecord[] | null;
}> = gql`
  query GetExamEstimate {
    examEstimate {
      area
      items
      answered
      correct
    }
  }
`;

const PASS = 70;

/** What is left to answer before the area says anything. */
const missing = (row: AreaRecord) => Math.max(0, row.items - row.answered);

export function ExamEstimate() {
  const { t, name, path } = useLocale();
  const { data } = useQuery(GET_EXAM_ESTIMATE);
  const areas = data?.examEstimate ?? [];
  if (areas.length === 0) return null;

  const left = areas.reduce((sum, row) => sum + missing(row), 0);
  const total = areas.reduce((sum, row) => sum + row.items, 0);
  const share = (row: AreaRecord) => row.correct / row.answered;
  // Rounded down: 69.6 is not a pass.
  const estimate =
    left > 0
      ? null
      : Math.floor(
          (100 * areas.reduce((sum, row) => sum + row.items * share(row), 0)) /
            total +
            1e-9,
        );

  return (
    <section className="mb-8 grid gap-px border border-line-hairline bg-line-hairline lg:grid-cols-[1.2fr_1fr]">
      <div className="bg-ink-800 p-8">
        <Label className="mb-6">{t("Exam Estimate")}</Label>
        {estimate === null ? (
          <p className="m-0 max-w-[46ch] text-sm leading-normal text-mute-400">
            {t(
              left === 1
                ? "One more question before there is an estimate. It needs as many in each area as the real exam asks."
                : "{n} more questions before there is an estimate. It needs as many in each area as the real exam asks.",
              { n: left },
            )}
          </p>
        ) : (
          <>
            <p className="m-0 mb-4 flex flex-wrap items-baseline gap-x-4 gap-y-1">
              <span
                className={`font-mono text-3xl ${estimate >= PASS ? "text-go" : "text-caution"}`}
              >
                {estimate}%
              </span>
              <span className="text-sm text-mute-400">
                {t("The exam takes {n}% to pass.", { n: PASS })}
              </span>
            </p>
            <p className="m-0 max-w-[52ch] text-sm leading-normal text-mute-400">
              {t(
                "From your latest answer to each question, weighted like the real exam. Answers within a day of seeing the same question are left out. Open-book runs count, and can make it read high. It is not a prediction: the FAA's questions are different.",
              )}
            </p>
          </>
        )}
        <Link
          href={path("/exam")}
          className={buttonClass({
            variant: "outline",
            size: "md",
            className: "mt-6",
          })}
        >
          {t("Full Practice Exam")}
        </Link>
      </div>
      <ul className="m-0 flex list-none flex-col justify-center gap-4 bg-ink-800 p-8">
        {areas.map((row) => (
          <li key={row.area} className="flex justify-between gap-4 text-sm">
            <span className="text-mute-400">{name(row.area)}</span>
            <span className="text-right font-mono text-3xs tracking-mono text-mute-400">
              {missing(row) > 0 ? (
                t("{n} of {total} answered", {
                  n: row.answered,
                  total: row.items,
                })
              ) : (
                <>
                  <span
                    className={
                      share(row) * 100 >= PASS ? "text-go" : "text-caution"
                    }
                  >
                    {Math.floor(share(row) * 100 + 1e-9)}%
                  </span>
                  {" \u00b7 "}
                  {t("{n} on the exam", { n: row.items })}
                </>
              )}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
