import { sql } from "drizzle-orm";

/** The caller's own time zone, or UTC for none and for one nobody has heard of. */
export function timeZoneOf(header: string | null): string {
  if (!header) return "UTC";
  try {
    return new Intl.DateTimeFormat("en-US", {
      timeZone: header,
    }).resolvedOptions().timeZone;
  } catch {
    return "UTC";
  }
}

/** What the zone's clocks read, as if it were UTC. */
function wallClock(instant: number, timeZone: string): number {
  const part = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone,
      hourCycle: "h23",
      year: "numeric",
      month: "numeric",
      day: "numeric",
      hour: "numeric",
      minute: "numeric",
      second: "numeric",
    })
      .formatToParts(instant)
      .map(({ type, value }) => [type, Number(value)]),
  );
  return Date.UTC(
    part.year!,
    part.month! - 1,
    part.day!,
    part.hour!,
    part.minute!,
    part.second!,
  );
}

const DAY = 86_400_000;

/**
 * When today and yesterday began for somebody in this zone.
 *
 * A streak is counted in the reader's own days. In UTC the day turns at seven
 * in the evening in New York, so practising on Monday night, Tuesday morning
 * and Wednesday night came out as two days with one missed between them.
 */
export function dayStarts(now: Date, timeZone: string) {
  const midnight = Math.floor(wallClock(now.getTime(), timeZone) / DAY) * DAY;
  const at = (wall: number) => {
    // The offset belongs to the instant being looked for, which is not known
    // until the offset is. The second pass settles it when the clocks change.
    let instant = wall;
    for (let pass = 0; pass < 2; pass += 1) {
      instant = wall - (wallClock(instant, timeZone) - instant);
    }
    return new Date(instant);
  };
  return { today: at(midnight), yesterday: at(midnight - DAY) };
}

/**
 * The columns an answer or a visit moves: again today changes nothing, after
 * yesterday adds a day, after anything older starts again at one. In SQL
 * because several of these can run at once for one user. The boundaries are
 * worked out here so that Postgres never has to know the zone's name.
 */
export function advanceStreak(timeZone: string, now = new Date()) {
  const { today, yesterday } = dayStarts(now, timeZone);
  return sql`consecutive_login_days = case
            when last_login_date >= ${today.toISOString()}::timestamptz then greatest(consecutive_login_days, 1)
            when last_login_date >= ${yesterday.toISOString()}::timestamptz then consecutive_login_days + 1
            else 1
          end,
          last_login_date = now()`;
}

/** The stored number only moves on a visit, so by itself it never ends. */
export function currentStreak(
  user: { consecutiveLoginDays: number; lastLoginDate: Date | null },
  timeZone: string,
  now = new Date(),
): number {
  if (!user.lastLoginDate) return 0;
  return user.lastLoginDate >= dayStarts(now, timeZone).yesterday
    ? user.consecutiveLoginDays
    : 0;
}
