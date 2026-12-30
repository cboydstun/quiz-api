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
 * How many questions each page publishes.
 *
 * 25 hid content: Weather sources holds 43 and Airspace 27, so twenty
 * questions were in the bank, classified, and rendered on no page anywhere.
 * 100 matches MAX_PUBLISHED_SIZE in the resolver and clears the largest domain
 * with room to spare. A domain passing 100 needs real pagination — a bigger
 * number here is not the fix a second time.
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

export async function practiceDomainMetadata(
  slug: string,
  locale: Locale,
): Promise<Metadata> {
  const domain = await resolveDomain(slug);
  if (!domain) return {};
  const { title, description } = describe(domain, locale);
  const path = `/practice/${slug}`;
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
}: {
  slug: string;
  locale: Locale;
}) {
  const domain = await resolveDomain(slug);
  if (!domain) notFound();

  const t = translator(locale);
  const name = translateName(domain, locale);
  const tr = bankTranslator(locale);
  const questions = (await listPublishedQuestions(domain, PAGE_SIZE)).map(
    (question) => ({
      ...question,
      questionText: tr(question.questionText),
      answers: question.answers.map(tr),
      correctAnswer: tr(question.correctAnswer),
      explanation: question.explanation && tr(question.explanation),
    }),
  );
  const runHref = localePath(
    `/quiz?domain=${encodeURIComponent(domain)}`,
    locale,
  );

  /**
   * Structured data. A page of questions and answers is exactly what the
   * schema.org Quiz/Question types describe, and search engines render it as
   * an expandable result — which is worth more than the ranking alone.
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
    url: `${siteOrigin()}${localePath(`/practice/${slug}`, locale)}`,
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
          "{n} practice questions on {domain} from the FAA remote pilot knowledge test, each with the correct answer and why it is correct.",
          { n: questions.length, domain: name.toLowerCase() },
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
                    {String(i + 1).padStart(2, "0")}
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
