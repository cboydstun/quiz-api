import "server-only";
import bank from "@/content/bank.es.json";
import type { Locale } from "@/lib/i18n/locale";
import type { PublishedQuestion } from "./bank";

/** The server's `useBankText`: translates by the English wording. */
export function bankTranslator(locale: Locale): (text: string) => string {
  if (locale === "en") return (text) => text;
  const es: Record<string, string> = bank;
  return (text) => (Object.hasOwn(es, text) ? es[text]! : text);
}

/** A question as it is printed in this language. */
export function translateQuestion(
  question: PublishedQuestion,
  locale: Locale,
): PublishedQuestion {
  const tr = bankTranslator(locale);
  return {
    ...question,
    questionText: tr(question.questionText),
    answers: question.answers.map(tr),
    correctAnswer: tr(question.correctAnswer),
    explanation: question.explanation && tr(question.explanation),
  };
}
