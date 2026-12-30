import { seededRandom } from "./trail/route";

/** Answers that refer to the ones before them only make sense at the end. */
const REFERS_BACK = /^(all|none|both|neither) of (the )?(above|these)\.?$/i;

/**
 * Puts a question's answers in a shuffled order.
 *
 * Nothing about how a question is written guarantees where the right answer
 * sits, and half the bank was authored with it first every time, so serving the
 * stored order let anyone pass by picking the top option. The stored order is
 * for editors; every path that puts a question in front of someone deals it.
 *
 * The same seed always gives the same order. A run passes something fresh, the
 * daily trail passes its date so everybody sees one trail, and a study page
 * passes nothing beyond the id so a crawler sees a stable page.
 */
export function dealAnswers(
  answers: readonly string[],
  questionId: string,
  seed = "",
): string[] {
  const dealt = answers.filter((answer) => !REFERS_BACK.test(answer.trim()));
  const last = answers.filter((answer) => REFERS_BACK.test(answer.trim()));
  const random = seededRandom(`${questionId}:${seed}`, "answers");

  for (let i = dealt.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [dealt[i], dealt[j]] = [dealt[j]!, dealt[i]!];
  }

  return [...dealt, ...last];
}
