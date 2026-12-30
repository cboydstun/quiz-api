import Link from "next/link";
import { Label, Rule } from "@/components/ds";
import { localePath, type Locale } from "@/lib/i18n/locale";
import { translateName, translator } from "@/lib/i18n/translate";
import { countByDomain, listDomains } from "@/lib/server/bank";
import { orNull } from "@/lib/server/cache";
import { domainSlug } from "@/lib/site";

export async function PracticeIndexView({ locale }: { locale: Locale }) {
  const t = translator(locale);
  // One GROUP BY rather than a count query per domain.
  // The counts are only labels, so the index stands without them.
  const [domains, counts] = await Promise.all([
    listDomains(),
    orNull(countByDomain()),
  ]);

  return (
    <div className="mx-auto max-w-wide px-4 py-16 sm:px-8">
      <Label tag="///" className="mb-6">
        {t("Practice Questions")}
      </Label>
      <h1 className="m-0 mb-4 text-2xl font-medium tracking-tight text-bone-100">
        {t("Part 107 practice questions by knowledge area")}
      </h1>
      <p className="m-0 mb-10 max-w-[68ch] text-sm leading-normal text-mute-400">
        {t(
          "The FAA remote pilot knowledge test draws from twelve subject areas. Each page below lists real practice questions from that area with the correct answer and an explanation, and links into a timed run on the same material.",
        )}
      </p>

      {domains.length === 0 ? (
        <p className="m-0 text-sm text-mute-500">
          {t("No questions have been classified yet.")}
        </p>
      ) : (
        <>
          <Rule label={t("Knowledge Areas")} className="mb-8" />
          <div className="grid gap-px border border-line-hairline bg-line-hairline sm:grid-cols-2 lg:grid-cols-3">
            {domains.map((domain, i) => (
              <Link
                key={domain}
                href={localePath(`/practice/${domainSlug(domain)}`, locale)}
                className="group bg-ink-800 p-6 transition-fast hover:bg-ink-700 focus-signal"
              >
                <span className="font-mono text-3xs tracking-mono text-signal">
                  {String(i + 1).padStart(2, "0")}
                </span>
                <h2 className="m-0 mt-3 mb-2 text-md font-medium tracking-tight text-bone-100">
                  {translateName(domain, locale)}
                </h2>
                {counts && (
                  <p className="m-0 text-sm text-mute-500">
                    {t(
                      counts[domain] === 1 ? "{n} question" : "{n} questions",
                      {
                        n: counts[domain] ?? 0,
                      },
                    )}
                  </p>
                )}
              </Link>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
