import type { Metadata } from "next";
import { linkPreview } from "@/lib/i18n/metadata";
import Link from "next/link";
import { notFound } from "next/navigation";
import { buttonClass, Label, Rule, Status } from "@/components/ds";
import { Offers } from "@/components/Offers";
import { alternatesFor, localePath, type Locale } from "@/lib/i18n/locale";
import { spanishMetadata } from "@/lib/i18n/metadata";
import { translateName, translator } from "@/lib/i18n/translate";
import { publisher, serializeJsonLd } from "@/lib/json-ld";
import { listDomains, listPublishedQuestions } from "@/lib/server/bank";
import { bankTranslator } from "@/lib/server/bank-text";
import { domainSlug, siteOrigin } from "@/lib/site";

/**
 * How many questions a page holds. The rest of the topic goes on `/2`, `/3` and
 * so on: a plain limit once hid twenty questions that no page anywhere showed.
 */
const PAGE_SIZE = 100;

async function resolveDomain(slug: string): Promise<string | null> {
  const match = (domains: string[]) =>
    domains.find((domain) => domainSlug(domain) === slug) ?? null;

  // A miss becomes a 404 that is cached like any other page, so it has to come
  // from the database rather than from a list that may predate the domain.
  return (
    match(await listDomains()) ?? match(await listDomains({ fresh: true }))
  );
}

/** What the page is called in search results and in its structured data. */
function describe(domain: string, locale: Locale) {
  const name = translateName(domain, locale);
  return locale === "es"
    ? {
        title: `${name}: preguntas de práctica Part 107`,
        description: `Preguntas de práctica sobre ${name.toLowerCase()} para el examen de piloto remoto de la FAA (Part 107), en español, con la respuesta correcta y una explicación.`,
      }
    : {
        title: `${name} — Part 107 Practice Questions`,
        description: `Part 107 practice questions on ${name.toLowerCase()} for the FAA remote pilot knowledge test, each with the correct answer and an explanation.`,
      };
}

/** `/practice/regulations`, then `/practice/regulations/2`. */
const pagePath = (slug: string, page: number) =>
  `/practice/${slug}${page > 1 ? `/${page}` : ""}`;

/** Page 1 has the plain address, and only that one. Null is no page at all. */
export function pageNumber(segment: string): number | null {
  return /^([2-9]|[1-9]\d{1,2})$/.test(segment) ? Number(segment) : null;
}

export async function practiceDomainMetadata(
  slug: string,
  locale: Locale,
  page: number | null = 1,
): Promise<Metadata> {
  const domain = page && (await resolveDomain(slug));
  if (!page || !domain) return {};
  const about = describe(domain, locale);
  const suffix =
    page > 1 ? ` (${translator(locale)("Page {n}", { n: page })})` : "";
  const title = about.title + suffix;
  const description = about.description + suffix;
  const path = pagePath(slug, page);
  if (locale === "es") return spanishMetadata(path, title, description);
  return {
    title,
    description,
    alternates: alternatesFor(path, locale),
    ...linkPreview({
      title,
      description,
      url: localePath(path, locale),
      type: "article",
      locale,
    }),
  };
}

export async function PracticeDomainView({
  slug,
  locale,
  page = 1,
}: {
  slug: string;
  locale: Locale;
  page?: number | null;
}) {
  const domain = page && (await resolveDomain(slug));
  if (!page || !domain) notFound();

  const t = translator(locale);
  const name = translateName(domain, locale);
  const tr = bankTranslator(locale);
  const all = await listPublishedQuestions(domain);
  const pages = Math.max(1, Math.ceil(all.length / PAGE_SIZE));
  if (page > pages) notFound();
  const first = (page - 1) * PAGE_SIZE;
  const questions = all.slice(first, first + PAGE_SIZE).map((question) => ({
    ...question,
    questionText: tr(question.questionText),
    answers: question.answers.map(tr),
    correctAnswer: tr(question.correctAnswer),
    explanation: question.explanation && tr(question.explanation),
  }));
  const runHref = localePath(
    `/quiz?domain=${encodeURIComponent(domain)}`,
    locale,
  );
  const cardsHref = localePath(
    `/flash-cards?domain=${encodeURIComponent(domain)}`,
    locale,
  );

  /**
   * Structured data, which tells a crawler what the page is. It earns no special
   * result in Google: that takes `eduQuestionType: "Flashcard"`, and Google
   * rules out pages of multiple-choice questions, so do not relabel these.
   */
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Quiz",
    name: describe(domain, locale).title,
    inLanguage: locale,
    educationalLevel: "Professional certification",
    about: {
      "@type": "Thing",
      name: `FAA Part 107 ${name}`,
    },
    publisher: publisher(),
    url: `${siteOrigin()}${localePath(pagePath(slug, page), locale)}`,
    hasPart: questions.map((question) => ({
      "@type": "Question",
      eduQuestionType: "Multiple choice",
      name: question.questionText,
      acceptedAnswer: {
        "@type": "Answer",
        text: question.correctAnswer,
        ...(question.explanation
          ? { comment: { "@type": "Comment", text: question.explanation } }
          : {}),
      },
      suggestedAnswer: question.answers
        .filter((answer) => answer !== question.correctAnswer)
        .map((answer) => ({ "@type": "Answer", text: answer })),
    })),
  };

  return (
    <div className="mx-auto max-w-mid px-4 py-16 sm:px-8">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }}
      />

      <Label tag="///" className="mb-6">
        {t("Practice · {domain}", { domain: name })}
      </Label>
      <h1 className="m-0 mb-4 text-2xl font-medium tracking-tight text-bone-100">
        {t("{domain} — Part 107 practice questions", { domain: name })}
      </h1>
      <p className="m-0 mb-8 max-w-[68ch] text-sm leading-normal text-mute-400">
        {t(
          "{n} practice questions on {domain} for the FAA remote pilot knowledge test, each with the correct answer and why it is correct.",
          { n: all.length, domain: name.toLowerCase() },
        )}
      </p>

      <div className="mb-12 flex flex-wrap gap-2">
        <Link
          href={runHref}
          className={buttonClass({
            variant: "signal",
            size: "md",
            className: "text-center max-md:whitespace-normal",
          })}
        >
          {t("Take a timed run on {domain}", { domain: name })}
        </Link>
        <Link
          href={cardsHref}
          className={buttonClass({ variant: "outline", size: "md" })}
        >
          {t("Flash Cards")}
        </Link>
        <Link
          href={localePath("/practice", locale)}
          className={buttonClass({ variant: "outline", size: "md" })}
        >
          {t("All knowledge areas")}
        </Link>
      </div>

      {questions.length === 0 ? (
        <p className="m-0 text-sm text-mute-500">
          {t("No questions have been published for this area yet.")}
        </p>
      ) : (
        <>
          <Rule label={t("Questions")} className="mb-8" />
          <ol className="m-0 flex list-none flex-col gap-px bg-line-hairline p-0">
            {questions.map((question, i) => (
              <li key={question.id} className="bg-ink-800 p-5 sm:p-6">
                <div className="mb-4 flex gap-4">
                  <span className="font-mono text-3xs tracking-mono text-signal">
                    {String(first + i + 1).padStart(2, "0")}
                  </span>
                  <h2 className="m-0 text-md leading-normal font-medium text-bone-100">
                    {question.questionText}
                  </h2>
                </div>

                <ul className="m-0 mb-4 flex list-none flex-col gap-2 p-0 sm:pl-9">
                  {question.answers.map((answer) => {
                    const correct = answer === question.correctAnswer;
                    return (
                      <li
                        key={answer}
                        className={`flex items-start gap-3 border-l-2 py-1.5 pl-3 text-sm ${
                          correct
                            ? "border-l-go text-bone-100"
                            : "border-l-line-hairline text-mute-500"
                        }`}
                      >
                        <span className="grow">{answer}</span>
                        {correct && <Status tone="go">{t("Correct")}</Status>}
                      </li>
                    );
                  })}
                </ul>

                {question.explanation && (
                  <div className="border-t border-line-hairline pt-4 sm:pl-9">
                    <Label className="mb-2">{t("Why")}</Label>
                    <p className="m-0 max-w-[68ch] text-sm leading-normal text-mute-400">
                      {question.explanation}
                    </p>
                  </div>
                )}
              </li>
            ))}
          </ol>

          {pages > 1 && (
            <nav
              aria-label={t("Pages")}
              className="mt-8 flex flex-wrap items-center gap-2"
            >
              {Array.from({ length: pages }, (_, i) => i + 1).map((n) => (
                <Link
                  key={n}
                  href={localePath(pagePath(slug, n), locale)}
                  aria-current={n === page ? "page" : undefined}
                  className={buttonClass({ size: "sm", selected: n === page })}
                >
                  {t("Page {n}", { n })}
                </Link>
              ))}
            </nav>
          )}

          <div className="mt-12 border border-line-hairline bg-ink-800 p-6 sm:p-8">
            <h2 className="m-0 mb-3 text-xl font-medium tracking-tight text-bone-100">
              {t("Ready to be timed on it?")}
            </h2>
            <p className="m-0 mb-5 max-w-[56ch] text-sm leading-normal text-mute-400">
              {t(
                "Reading the answers is the easy half. A run draws questions at random and holds you to a clock, which is the part the real test measures.",
              )}
            </p>
            <Link
              href={runHref}
              className={buttonClass({
                variant: "signal",
                size: "lg",
                className: "text-center max-md:whitespace-normal",
              })}
            >
              {t("Start a run on {domain}", { domain: name })}
            </Link>
          </div>

          <Offers placement="practice" className="mt-8" />
        </>
      )}
    </div>
  );
}
