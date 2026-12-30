import { Alert, Button, QuestionCard } from "@/components/ds";
import { useLocale, type useBankText } from "@/lib/i18n/use-locale";
import { TRAIL_RULES, type TrailState } from "../engine";
import type { TrailLeg } from "../types";

export interface QuestionProps {
  run: TrailState;
  leg: TrailLeg;
  daylight: number;
  selected: string | null;
  grading: boolean;
  showHint: boolean;
  bank: ReturnType<typeof useBankText>;
  onSelect: (answer: string) => void;
  onToggleHint: () => void;
  onCommit: () => void;
}

/** The only panel that asks anything. Instruments live in the HUD now. */
export function Question({
  run,
  leg,
  daylight,
  selected,
  grading,
  showHint,
  bank,
  onSelect,
  onToggleHint,
  onCommit,
}: QuestionProps) {
  const { t, name } = useLocale();
  const { bankText, original, toggleOriginal } = bank;
  const item = leg.questions[run.questionIndex];
  if (!item) return null;

  return (
    <QuestionCard
      label={name(leg.domain)}
      index={run.questionIndex + 1}
      total={leg.questions.length}
      points={item.points}
      timeRemaining={daylight}
      prompt={bankText(item.prompt)}
      questionText={bankText(item.questionText)}
      answers={item.answers}
      answerText={bankText}
      original={original}
      onToggleOriginal={toggleOriginal}
      selected={selected ?? undefined}
      onSelect={onSelect}
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="label-mono text-mute-500">
            {t(
              leg.hazard
                ? "Miss: −{miss}% battery, −{hazard}% airframe"
                : "Miss: −{miss}% battery",
              {
                miss: TRAIL_RULES.MISS_COST,
                hazard: TRAIL_RULES.HAZARD_DAMAGE,
              },
            )}
          </span>
          <Button
            variant="signal"
            size="sm"
            disabled={!selected || grading}
            onClick={onCommit}
          >
            {t(grading ? "Grading" : "Commit")}
          </Button>
        </div>
      }
    >
      {item.hint && (
        <div>
          <Button variant="caution" size="sm" onClick={onToggleHint}>
            {t(showHint ? "Hide Hint" : "Show Hint")}
          </Button>
          {showHint && (
            <div className="mt-4">
              <Alert tone="caution" kicker={t("HINT")}>
                <span lang={original ? "en" : undefined}>
                  {bankText(item.hint)}
                </span>
              </Alert>
            </div>
          )}
        </div>
      )}
    </QuestionCard>
  );
}
