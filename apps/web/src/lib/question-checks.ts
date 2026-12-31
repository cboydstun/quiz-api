import type { Question } from "@/types";

const words = (text: string) =>
  text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
/** Short words say nothing about which answer is meant. */
const telling = (text: string) => words(text).filter((w) => w.length > 3);

/** Whether a hint states the right answer, or most of what is unique to it. */
function givesAnswer({
  questionText,
  answers,
  correctAnswer,
  hint,
}: Question): boolean {
  if (!hint || !correctAnswer.trim()) return false;
  if (
    ` ${words(hint).join(" ")} `.includes(` ${words(correctAnswer).join(" ")} `)
  )
    return true;
  const elsewhere = new Set(
    [questionText, ...answers.filter((a) => a !== correctAnswer)].flatMap(
      telling,
    ),
  );
  const own = [...new Set(telling(correctAnswer))].filter(
    (w) => !elsewhere.has(w),
  );
  const said = new Set(telling(hint));
  return (
    own.length > 1 && own.filter((w) => said.has(w)).length / own.length >= 0.6
  );
}

/** Whether the right answer can be picked by its length alone. */
function standsOut({ answers, correctAnswer }: Question): boolean {
  const longest = Math.max(
    0,
    ...answers.filter((a) => a !== correctAnswer).map((a) => a.length),
  );
  return (
    correctAnswer.length >= longest * 1.4 &&
    correctAnswer.length >= longest + 15
  );
}

/**
 * What may be worth another look. Advice about wording, not a sign that a
 * question is wrong: the bank is locked, and only its sources reopen it.
 */
export function questionNotes(question: Question): string[] {
  const notes: string[] = [];
  if (givesAnswer(question)) notes.push("Hint gives the answer");
  if (standsOut(question)) notes.push("Right answer is much the longest");
  if (!question.explanation?.trim()) notes.push("No explanation");
  if (!question.domain?.trim()) notes.push("No topic");
  return notes;
}
