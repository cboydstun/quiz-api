"use client";

import Link from "next/link";
import { Label } from "@/components/ds";
import type { GradedEntry } from "@/lib/grading";
import { useLocale } from "@/lib/i18n/use-locale";
import { domainSlug } from "@/lib/site";

const SHOWN = 3;

/**
 * Where to go after a run: the topics most often missed or left blank, each
 * with its study page and its cards. An exam's own five areas are too broad for
 * that, "Operations" being seven topics.
 */
export function MissedTopics({
  questions,
  breakdown,
  className,
}: {
  questions: readonly { id: string; domain?: string | null }[];
  breakdown: readonly GradedEntry[];
  className?: string;
}) {
  const { t, name, path } = useLocale();
  const right = new Set(
    breakdown.filter((e) => e.isCorrect).map((e) => e.questionId),
  );
  const missed = new Map<string, number>();
  for (const { id, domain } of questions)
    if (domain && !right.has(id))
      missed.set(domain, (missed.get(domain) ?? 0) + 1);
  if (missed.size === 0) return null;

  const topics = [...missed].sort((a, b) => b[1] - a[1]).slice(0, SHOWN);
  return (
    <div className={className}>
      <Label className="mb-4">{t("Study Next")}</Label>
      <ul className="m-0 flex list-none flex-col gap-4 p-0">
        {topics.map(([domain, count]) => (
          <li
            key={domain}
            className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 text-sm"
          >
            <span className="text-bone-100">
              {name(domain)}{" "}
              <span className="font-mono text-xs tracking-mono text-mute-400">
                {t("{n} missed", { n: count })}
              </span>
            </span>
            <span className="flex gap-4 text-mute-400">
              {(
                [
                  [`/practice/${domainSlug(domain)}`, "Questions"],
                  [
                    `/flash-cards?domain=${encodeURIComponent(domain)}`,
                    "Flash Cards",
                  ],
                ] as const
              ).map(([href, label]) => (
                <Link
                  key={href}
                  href={path(href)}
                  aria-label={`${t(label)}: ${name(domain)}`}
                  className="underline underline-offset-4 transition-fast hover:text-signal"
                >
                  {t(label)}
                </Link>
              ))}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
