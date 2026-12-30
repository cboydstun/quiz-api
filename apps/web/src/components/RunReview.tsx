"use client";

import { Status } from "@/components/ds";
import type { GradedEntry } from "@/lib/grading";
import { useBankText, useLocale } from "@/lib/i18n/use-locale";

/**
 * What the answer was, what was chosen instead, and why. A list of
 * Correct/Missed is a scoreboard; this is the part of a run that teaches.
 */
export function RunReview({
  questions,
  breakdown,
  chosen,
}: {
  questions: readonly { id: string; questionText: string }[];
  breakdown: readonly GradedEntry[];
  /** Question id to the answer picked. */
  chosen: Readonly<Record<string, string>>;
}) {
  const { t } = useLocale();
  const { bankText } = useBankText();
  const graded = new Map(breakdown.map((entry) => [entry.questionId, entry]));

  return (
    <div className="flex flex-col gap-2 p-5">
      {questions.map((question, i) => {
        const entry = graded.get(question.id);
        const pick = chosen[question.id];
        const answered = entry !== undefined && Boolean(pick);
        const ok = entry?.isCorrect ?? false;
        return (
          <div
            key={question.id}
            className={`border border-line-hairline border-l-2 bg-ink-700 px-4 py-3 ${
              !answered
                ? "border-l-line-strong"
                : ok
                  ? "border-l-go"
                  : "border-l-abort"
            }`}
          >
            <div className="flex items-center gap-x-4 gap-y-2 max-sm:flex-wrap">
              <span className="font-mono text-3xs tracking-mono text-mute-500">
                {String(i + 1).padStart(2, "0")}
              </span>
              <span className="flex-1 text-sm text-mute-400 max-sm:basis-[75%]">
                {bankText(question.questionText)}
              </span>
              <Status tone={!answered ? "neutral" : ok ? "go" : "abort"}>
                {t(!answered ? "Skipped" : ok ? "Correct" : "Missed")}
              </Status>
            </div>

            {/* Only where there is something to learn: a correct answer needs
                no correction, and repeating it is noise. */}
            {entry && !ok && (
              <div className="mt-3 flex flex-col gap-1 border-t border-line-hairline pt-3 sm:pl-9">
                {pick && (
                  <div className="text-sm text-mute-500">
                    <span className="label-mono text-abort">{t("Chose")}</span>{" "}
                    {bankText(pick)}
                  </div>
                )}
                <div className="text-sm text-bone-100">
                  <span className="label-mono text-go">{t("Answer")}</span>{" "}
                  {bankText(entry.correctAnswer)}
                </div>
                {entry.explanation && (
                  <p className="m-0 mt-1 max-w-[68ch] text-sm leading-normal text-mute-400">
                    {bankText(entry.explanation)}
                  </p>
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
