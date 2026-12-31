import "server-only";
import es from "@/content/bank.es.json";
import zh from "@/content/bank.zh.json";
import type { Locale } from "@/lib/i18n/locale";
import type { PublishedQuestion } from "./bank";

const BANKS: Record<Exclude<Locale, "en">, Record<string, string>> = { es, zh };

/** The server's `useBankText`: translates by the English wording. */
export function bankTranslator(locale: Locale): (text: string) => string {
  if (locale === "en") return (text) => text;
  const bank = BANKS[locale];
  return (text) => (Object.hasOwn(bank, text) ? bank[text]! : text);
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
