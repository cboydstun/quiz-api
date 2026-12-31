import type { Metadata } from "next";
import Link from "next/link";
import { buttonClass, Label, Rule } from "@/components/ds";
import { PrintButton } from "@/components/PrintButton";
import { alternatesFor, localePath, type Locale } from "@/lib/i18n/locale";
import {
  linkPreview,
  pageTitle,
  translatedMetadata,
} from "@/lib/i18n/metadata";
import { translator } from "@/lib/i18n/translate";
import { quizJsonLd, serializeJsonLd } from "@/lib/json-ld";
import { practiceTest } from "@/lib/server/bank";
import { translateQuestion } from "@/lib/server/bank-text";
import { siteOrigin } from "@/lib/site";

const PATH = "/practice-test";
const LETTERS = "ABCDEFGH";

const ABOUT = {
  en: {
    title: "Part 107 Practice Test: 60 Questions and Answers",
    description:
      "A free Part 107 practice test to read or print: 60 questions in the FAA's published mix, each with its answer explained, and an answer key. No account.",
  },
  es: {
    title: "Examen de práctica Part 107: 60 preguntas y respuestas",
    description:
      "Examen de práctica Part 107 gratis en español, para leer o imprimir: 60 preguntas en la distribución de la FAA, con respuestas explicadas y clave.",
  },
  zh: {
    title: "Part 107 模拟试卷：60 道题及答案",
    description:
      "免费的 Part 107 中文模拟试卷，可在线阅读或打印：60 道题，主题比例与 FAA 公布的一致，每题附解析，末尾有答案表。无需账户。",
  },
} as const satisfies Record<Locale, { title: string; description: string }>;

export function practiceTestMetadata(locale: Locale): Metadata {
  const { title, description } = ABOUT[locale];
  if (locale !== "en")
    return translatedMetadata(locale, PATH, title, description);
  return {
    title: pageTitle(title),
    description,
    alternates: alternatesFor(PATH, locale),
    ...linkPreview({ title, description, url: PATH }),
  };
}

/**
 * A whole test as a page. /quiz and /exam show their questions only once somebody
 * presses Start, so this is the one a search engine, or a printer, can read. On
 * paper the questions come first and the key has its own sheet.
 */
export async function PracticeTestView({ locale }: { locale: Locale }) {
  const t = translator(locale);
  const path = (href: string) => localePath(href, locale);
  const questions = (await practiceTest()).map((question) =>
    translateQuestion(question, locale),
  );
  const letterOf = ({ answers, correctAnswer }: (typeof questions)[number]) =>
    LETTERS[answers.indexOf(correctAnswer)];

  return (
    <div className="mx-auto max-w-mid px-4 py-16 sm:px-8 print:max-w-none print:p-0">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: serializeJsonLd(
            quizJsonLd({
              name: ABOUT[locale].title,
              about: "FAA Part 107",
              path: path(PATH),
              locale,
              questions,
            }),
          ),
        }}
      />

      <Label tag="///" className="mb-6 print:hidden">
        {t("Practice Test")}
      </Label>
      <h1 className="m-0 mb-4 text-2xl font-medium tracking-tight text-bone-100">
        {t("Part 107 practice test: {n} questions and answers", {
          n: questions.length,
        })}
      </h1>
      <p className="m-0 mb-3 max-w-[68ch] text-sm leading-normal text-mute-400 print:hidden">
        {t(
          "{n} questions in the mix the FAA publishes for the real test. Read it here or print it: open the answer under each question, or use the key at the end. You need 70% to pass the real one. No account needed.",
          { n: questions.length },
        )}
      </p>
      <p className="m-0 mb-8 max-w-[68ch] text-sm leading-normal text-mute-500">
        {t("These are practice questions, not questions from the FAA test.")}
      </p>
      <p className="mb-8 hidden justify-between text-sm print:flex">
        <span>{t("Name and date")}: ______________________________</span>
        <span>{new URL(siteOrigin()).host + path(PATH)}</span>
      </p>

      <div className="mb-12 flex flex-wrap gap-2 print:hidden">
        <Link
          href={path("/exam")}
          className={buttonClass({ variant: "signal", size: "md" })}
        >
          {t("Take It Timed")}
        </Link>
        <PrintButton label={t("Print")} />
        <Link
          href={path("/practice")}
          className={buttonClass({ variant: "outline", size: "md" })}
        >
          {t("Questions by Topic")}
        </Link>
      </div>

      <Rule label={t("Questions")} className="mb-8 print:hidden" />
      <ol className="m-0 flex list-none flex-col gap-px bg-line-hairline p-0 print:block print:columns-2 print:gap-8 print:bg-transparent">
        {questions.map((question, i) => (
          <li
            key={question.id}
            className="break-inside-avoid bg-ink-800 p-5 sm:p-6 print:bg-transparent print:px-0 print:py-2"
          >
            <div className="mb-4 flex gap-4 print:mb-1 print:gap-2">
              <span className="font-mono text-3xs tracking-mono text-signal print:text-sm">
                {String(i + 1).padStart(2, "0")}
              </span>
              <h2 className="m-0 text-md leading-normal font-medium text-bone-100 print:text-sm">
                {question.questionText}
              </h2>
            </div>
            <ol className="m-0 flex list-none flex-col gap-2 p-0 text-sm text-mute-400 sm:pl-9 print:gap-0 print:pl-7">
              {question.answers.map((answer, n) => (
                <li key={answer} className="flex gap-3">
                  <span className="font-mono text-mute-500">{LETTERS[n]}</span>
                  <span>{answer}</span>
                </li>
              ))}
            </ol>
            <details className="mt-4 border-t border-line-hairline pt-4 sm:ml-9 print:hidden">
              <summary className="label-mono cursor-pointer text-mute-400 transition-fast hover:text-signal focus-signal">
                {t("Show Answer")}
                <span className="sr-only"> {i + 1}</span>
              </summary>
              <p className="mt-3 mb-0 text-sm text-bone-100">
                {letterOf(question)}. {question.correctAnswer}
              </p>
              {question.explanation && (
                <p className="mt-3 mb-0 max-w-[68ch] text-sm leading-normal text-mute-400">
                  {question.explanation}
                </p>
              )}
            </details>
          </li>
        ))}
      </ol>

      <section className="mt-16 print:mt-0 print:break-before-page">
        <h2 className="m-0 mb-6 text-xl font-medium tracking-tight text-bone-100">
          {t("Answer Key")}
        </h2>
        <ol className="m-0 grid list-none grid-cols-4 gap-px border border-line-hairline bg-line-hairline p-0 sm:grid-cols-6 lg:grid-cols-10">
          {questions.map((question, i) => (
            <li
              key={question.id}
              className="flex gap-3 bg-ink-800 px-3 py-2 font-mono text-sm"
            >
              <span className="w-5 text-right text-mute-500">{i + 1}</span>
              <span className="text-bone-100">{letterOf(question)}</span>
            </li>
          ))}
        </ol>
      </section>

      <div className="mt-12 flex flex-wrap gap-2 print:hidden">
        <Link
          href={path("/exam")}
          className={buttonClass({ variant: "signal", size: "lg" })}
        >
          {t("Take It Timed")}
        </Link>
        <Link href={path("/quiz")} className={buttonClass({ size: "lg" })}>
          {t("Begin Evaluation")}
        </Link>
      </div>
    </div>
  );
}
