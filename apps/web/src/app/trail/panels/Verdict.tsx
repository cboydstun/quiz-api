import { Button, Panel, Status } from "@/components/ds";
import { useLocale } from "@/lib/i18n/use-locale";
import { trailText } from "@/lib/i18n/trail";
import type { DebriefEntry } from "../types";

export interface VerdictProps {
  entry: DebriefEntry;
  bankText: (text: string) => string;
  onContinue: () => void;
}

/** What the last answer was, and what it cost. The HUD shows the cost land. */
export function Verdict({ entry, bankText, onContinue }: VerdictProps) {
  const { locale, t } = useLocale();
  return (
    <Panel
      label={trailText(entry.terrain, locale)}
      tag="///"
      meta={t(entry.isCorrect ? "CLEARED" : "STRUCK")}
      padding="md"
      className={entry.isCorrect ? "signal-in" : "glitch"}
    >
      <Status tone={entry.isCorrect ? "go" : "abort"} filled>
        {t(entry.isCorrect ? "Correct" : "Missed")}
      </Status>

      {!entry.isCorrect && (
        <div className="mt-5 flex flex-col gap-1 border-t border-line-hairline pt-5">
          {entry.chosen ? (
            <div className="text-sm text-mute-500">
              <span className="label-mono text-abort">{t("Chose")}</span>{" "}
              {bankText(entry.chosen)}
            </div>
          ) : (
            <div className="text-sm text-mute-500">
              <span className="label-mono text-abort">{t("Daylight")}</span>{" "}
              {t("Out of daylight — no answer committed.")}
            </div>
          )}
          {entry.correctAnswer && (
            <div className="text-sm text-bone-100">
              <span className="label-mono text-go">{t("Answer")}</span>{" "}
              {bankText(entry.correctAnswer)}
            </div>
          )}
          {entry.explanation && (
            <p className="m-0 mt-2 max-w-[68ch] text-sm leading-normal text-mute-400">
              {bankText(entry.explanation)}
            </p>
          )}
        </div>
      )}

      <div className="mt-6">
        {/*
          Always "Continue" — what comes next is a dispatch, or the ending
          beat, never the debrief directly. Naming it for the destination
          would be wrong three times out of four.
        */}
        <Button variant="signal" size="md" onClick={onContinue} autoFocus>
          {t("Continue")}
        </Button>
      </div>
    </Panel>
  );
}
