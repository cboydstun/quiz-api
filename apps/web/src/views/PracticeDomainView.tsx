import type { Metadata } from "next";
import { linkPreview, pageTitle } from "@/lib/i18n/metadata";
import Link from "next/link";
import { notFound } from "next/navigation";
import { buttonClass, Label, Rule, Status } from "@/components/ds";
import { Offers } from "@/components/Offers";
import { alternatesFor, localePath, type Locale } from "@/lib/i18n/locale";
import { translatedMetadata } from "@/lib/i18n/metadata";
import { translateName, translator } from "@/lib/i18n/translate";
import { quizJsonLd, serializeJsonLd } from "@/lib/json-ld";
import { inLocale } from "@/lib/blog";
import { listDomains, listPublishedQuestions } from "@/lib/server/bank";
import { listPostsAbout } from "@/lib/server/blog";
import { orNull } from "@/lib/server/cache";
import { translateQuestion } from "@/lib/server/bank-text";
import {
  domainSlug,
  practicePages,
  practicePath,
  QUESTIONS_PER_PAGE,
} from "@/lib/site";

/**
 * How many questions a page holds. The rest of the topic goes on `/2`, `/3` and
 * so on: a plain limit once hid twenty questions that no page anywhere showed.
 */

async function resolveDomain(slug: string): Promise<string | null> {
  const match = (domains: string[]) =>
    domains.find((domain) => domainSlug(domain) === slug) ?? null;

  // A miss becomes a 404 that is cached like any other page, so it has to come
  // from the database rather than from a list that may predate the domain.
  return (
    match(await listDomains()) ?? match(await listDomains({ fresh: true }))
  );
}

const titleCase = (text: string) =>
  text.replace(
    /(^|[ -])(?!and )([a-z])/g,
    (_, gap: string, letter: string) => gap + letter.toUpperCase(),
  );

/** What the page is called in search results and in its structured data. */
function describe(domain: string, locale: Locale) {
  const name = translateName(domain, locale);
  return {
    es: {
      title: `${name}: preguntas Part 107`,
      description: `Preguntas de práctica sobre ${name.toLowerCase()} para el examen de piloto remoto de la FAA (Part 107), en español, con la respuesta correcta y una explicación.`,
    },
    zh: {
      title: `${name}：Part 107 练习题及答案`,
      description: `“${name}”主题的 Part 107 中文练习题，用于准备 FAA 遥控飞行员知识考试，每题都有正确答案和解析。`,
    },
    en: {
      title: `${titleCase(name)}: Part 107 Questions and Answers`,
      description: `Part 107 practice questions on ${name.toLowerCase()} for the FAA remote pilot knowledge test, each with the correct answer and an explanation.`,
    },
  }[locale];
}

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
  if (!page || !domain) {
    return { title: translator(locale)("Page Not Found") };
  }
  const about = describe(domain, locale);
  const suffix =
    page > 1 ? ` (${translator(locale)("Page {n}", { n: page })})` : "";
  const title = about.title + suffix;
  const description = about.description + suffix;
  const path = practicePath(slug, page);
  if (locale !== "en")
    return translatedMetadata(locale, path, title, description);
  return {
    title: pageTitle(title),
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
  const all = await listPublishedQuestions(domain);
  const pages = practicePages(all.length);
  if (page > pages) notFound();
  const first = (page - 1) * QUESTIONS_PER_PAGE;
  const questions = all
    .slice(first, first + QUESTIONS_PER_PAGE)
    .map((question) => translateQuestion(question, locale));
  // Only a way further, so the page stands without them.
  const posts = ((await orNull(listPostsAbout(slug))) ?? []).flatMap((post) => {
    const text = inLocale(post, locale);
    return text ? [{ slug: post.slug, title: text.title }] : [];
  });
  const runHref = localePath(
    `/quiz?domain=${encodeURIComponent(domain)}`,
    locale,
  );
  const cardsHref = localePath(
    `/flash-cards?domain=${encodeURIComponent(domain)}`,
    locale,
  );

  const jsonLd = quizJsonLd({
    name: describe(domain, locale).title,
    about: `FAA Part 107 ${name}`,
    path: localePath(practicePath(slug, page), locale),
    locale,
    questions,
  });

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
          href={localePath("/practice-test", locale)}
          className={buttonClass({ variant: "outline", size: "md" })}
        >
          {t("Full test with answers")}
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
                  href={localePath(practicePath(slug, n), locale)}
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
                "Reading the answers is the easy half. A run mixes the questions up and holds you to a clock, which is the part the real test measures.",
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
            <Link
              href={localePath("/exam", locale)}
              className={buttonClass({
                variant: "outline",
                size: "lg",
                className: "ml-2 max-md:mt-2 max-md:ml-0",
              })}
            >
              {t("Full Practice Exam")}
            </Link>
          </div>

          {posts.length > 0 && (
            <section className="mt-12">
              <Rule label={t("Read about it")} className="mb-6" />
              <ul className="m-0 flex list-none flex-col gap-3 p-0">
                {posts.map((post) => (
                  <li key={post.slug}>
                    <Link
                      href={localePath(`/blog/${post.slug}`, locale)}
                      className="text-sm text-bone-100 underline underline-offset-4 transition-fast hover:text-signal"
                    >
                      {post.title}
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <Offers placement="practice" className="mt-8" />
        </>
      )}
    </div>
  );
}
