import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { buttonClass, Panel, Readout } from "@/components/ds";
import { localePath, type Locale } from "@/lib/i18n/locale";
import { translateName, translator } from "@/lib/i18n/translate";
import { resolveShare } from "@/lib/server/share";
import { shareHeadline, shareStats } from "@/lib/share";

/**
 * Where a shared score lands. Everything on it comes from the URL — see
 * `lib/share.ts` for why that is safe, and what must never be added to it.
 */
const DESCRIPTION =
  "Free Part 107 practice for the FAA remote pilot certificate. Every answer explained, no account needed to start.";

/** Metadata for a shared score. Out of the index: anyone can edit the numbers. */
export async function shareMetadata(
  code: string,
  locale: Locale,
): Promise<Metadata> {
  const share = await resolveShare(code);
  if (!share) return {};

  const title = shareHeadline(share.card, locale);
  const description = translator(locale)(DESCRIPTION);
  const url = localePath(`/share/${code}`, locale);

  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: { title, description, url },
    // The root layout sets its own twitter title, which would win otherwise.
    twitter: { card: "summary_large_image", title, description },
    // Not in robots.txt: a disallow there also turns away the crawlers that
    // fetch the preview card, which is the point of the page.
    robots: { index: false, follow: true },
  };
}

export const SHARE_LABEL = {
  quiz: "Run Complete",
  exam: "Practice Exam",
  trail: "The Trail",
  record: "Operator Record",
} as const;

export async function ShareView({
  code,
  locale,
}: {
  code: string;
  locale: Locale;
}) {
  const t = translator(locale);
  const share = await resolveShare(code);
  if (!share) notFound();

  const { card, domain } = share;
  const onTrail = card.kind === "trail";
  const onExam = card.kind === "exam";
  const href = onTrail
    ? "/trail"
    : onExam
      ? "/exam"
      : domain
        ? `/quiz?domain=${encodeURIComponent(domain)}`
        : "/quiz";

  return (
    <div className="mx-auto max-w-mid px-4 py-16 sm:px-8">
      <h1 className="m-0 mb-10 text-2xl font-medium tracking-tight text-bone-100">
        {shareHeadline(card, locale)}
      </h1>
      <Panel
        label={t(SHARE_LABEL[card.kind])}
        tag="///"
        meta={
          onTrail
            ? card.date
            : domain
              ? translateName(domain, locale)
              : undefined
        }
        padding="none"
      >
        <div className="grid grid-cols-1 gap-px border-b border-line-hairline bg-line-hairline sm:grid-cols-3">
          {shareStats(card, locale).map((stat) => (
            <div key={stat.label} className="bg-ink-800">
              <Readout
                label={stat.label}
                value={stat.value}
                unit={stat.unit}
                tone={stat.tone}
              />
            </div>
          ))}
        </div>
        <div className="px-5 py-6">
          <p className="m-0 mb-5 max-w-[52ch] text-sm leading-normal text-mute-400">
            {t(
              onTrail
                ? "One trail a day, the same route for every operator. No account required."
                : "Real Part 107 questions, every answer explained. No account required.",
            )}
          </p>
          <Link
            href={localePath(href, locale)}
            className={buttonClass({ variant: "signal", size: "md" })}
          >
            {t(
              onTrail
                ? "Fly Today's Trail"
                : onExam
                  ? "Take the Exam"
                  : "Take a Run",
            )}
          </Link>
        </div>
      </Panel>
    </div>
  );
}
