import { Button, Panel, Status } from "@/components/ds";
import { useLocale } from "@/lib/i18n/use-locale";
import { trailText } from "@/lib/i18n/trail";
import { Teletype } from "../Teletype";
import type { TrailState } from "../engine";
import type { TrailLeg } from "../types";

export interface EndingProps {
  run: TrailState;
  legs: TrailLeg[];
  trailDate: string;
  onContinue: () => void;
}

/**
 * The last beat before the numbers. This is the only place the fiction gets to
 * land the outcome, so the debrief can stay a scoreboard. An arrival is a feed
 * of a landed aircraft; a loss is the feed cutting out — ground-station
 * endings, because the operator was never on board.
 */
export function Ending({ run, legs, trailDate, onContinue }: EndingProps) {
  const { locale, t } = useLocale();
  const arrived = run.status === "ARRIVED";
  const terrain = legs[run.legIndex]?.terrain;
  const place = terrain ? trailText(terrain, locale) : t("the leg");

  const lines = arrived
    ? [
        t("All {n} legs flown. Cards are full.", { n: legs.length }),
        run.airframe === 100
          ? t("{n}% charge and the airframe intact.", { n: run.battery })
          : t("{n}% charge and {airframe}% airframe.", {
              n: run.battery,
              airframe: run.airframe,
            }),
        t("The client gets the shots."),
      ]
    : run.airframe === 0
      ? [
          t("Telemetry stopped over {place}.", { place }),
          t("The airframe did not survive the crossing."),
          t("The client is not getting the shots."),
        ]
      : [
          t("Charge ran out over {place}.", { place }),
          t("It came down where it came down."),
          t("The client is not getting the shots."),
        ];

  return (
    <Panel
      label={t(arrived ? "On The Ground" : "Signal Lost")}
      tag="///"
      meta={trailDate}
      padding="md"
      className={arrived ? undefined : "feed-cut"}
    >
      <Status tone={arrived ? "go" : "abort"} filled>
        {t(arrived ? "Arrived" : "Down")}
      </Status>
      <div className="mt-5">
        <Teletype lines={lines} />
      </div>
      <div className="mt-6 border-t border-line-hairline pt-5">
        <Button variant="signal" size="md" onClick={onContinue} autoFocus>
          {t("Debrief")}
        </Button>
      </div>
    </Panel>
  );
}
