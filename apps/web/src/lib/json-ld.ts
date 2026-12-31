import { LOCALES, type Locale } from "@/lib/i18n/locale";
import { SITE_NAME, siteOrigin } from "./site";

/**
 * Serialises structured data for a <script> element. JSON.stringify leaves "<"
 * alone, so a question containing "</script>" would close the element early;
 * the escape is still valid JSON and parses back to the same string.
 */
export function serializeJsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}

/** Who publishes the site, for the `publisher` of any structured data. */
export function publisher() {
  return {
    "@type": "Organization",
    name: SITE_NAME,
    url: siteOrigin(),
    // Search engines ignore a relative logo URL.
    logo: `${siteOrigin()}/logo-512.png`,
  };
}

/**
 * A page of questions, which tells a crawler what it is. It earns no special
 * result in Google: that takes `eduQuestionType: "Flashcard"`, and Google rules
 * out pages of multiple-choice questions, so do not relabel these.
 */
export function quizJsonLd({
  name,
  about,
  path,
  locale,
  questions,
}: {
  name: string;
  about: string;
  /** The page's own address, language included. */
  path: string;
  locale: Locale;
  questions: {
    questionText: string;
    answers: string[];
    correctAnswer: string;
    explanation: string | null;
  }[];
}) {
  return {
    "@context": "https://schema.org",
    "@type": "Quiz",
    name,
    inLanguage: LOCALES[locale].lang,
    educationalLevel: "Professional certification",
    about: { "@type": "Thing", name: about },
    publisher: publisher(),
    url: `${siteOrigin()}${path}`,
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
}
