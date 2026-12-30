import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq, sql } from "drizzle-orm";
import { users } from "@quiz/db";
import { advanceStreak, currentStreak, dayStarts, timeZoneOf } from "../streak";
import { createHarness, type TestHarness } from "./harness";

const NEW_YORK = "America/New_York";
const starts = (now: string, zone: string) => {
  const { today, yesterday } = dayStarts(new Date(now), zone);
  return [today.toISOString(), yesterday.toISOString()];
};

describe("where a day begins", () => {
  it.each([
    [
      "UTC",
      "2026-03-02T00:01:00Z",
      "2026-03-02T00:00:00.000Z",
      "2026-03-01T00:00:00.000Z",
    ],
    // Nine at night in New York is already tomorrow in UTC.
    [
      NEW_YORK,
      "2026-06-02T01:00:00Z",
      "2026-06-01T04:00:00.000Z",
      "2026-05-31T04:00:00.000Z",
    ],
    // The clocks went forward at 2 am on March 8, and back on November 1.
    [
      NEW_YORK,
      "2026-03-08T16:00:00Z",
      "2026-03-08T05:00:00.000Z",
      "2026-03-07T05:00:00.000Z",
    ],
    [
      NEW_YORK,
      "2026-03-09T16:00:00Z",
      "2026-03-09T04:00:00.000Z",
      "2026-03-08T05:00:00.000Z",
    ],
    [
      NEW_YORK,
      "2026-11-02T16:00:00Z",
      "2026-11-02T05:00:00.000Z",
      "2026-11-01T04:00:00.000Z",
    ],
    [
      "Asia/Kathmandu",
      "2026-06-01T19:00:00Z",
      "2026-06-01T18:15:00.000Z",
      "2026-05-31T18:15:00.000Z",
    ],
  ])("%s at %s", (zone, now, today, yesterday) => {
    expect(starts(now, zone)).toEqual([today, yesterday]);
  });

  it("is UTC for a zone nobody has heard of", () => {
    expect(timeZoneOf("Mars/Olympus'; drop table users")).toBe("UTC");
    expect(timeZoneOf("")).toBe("UTC");
    expect(timeZoneOf(null)).toBe("UTC");
    expect(timeZoneOf(NEW_YORK)).toBe(NEW_YORK);
  });
});

describe("the streak", () => {
  let h: TestHarness;
  beforeAll(async () => {
    h = await createHarness();
  });
  afterAll(() => h.close());

  /** Visits at each time in turn, and reads the streak after the last. */
  const after = async (zone: string, ...visits: string[]) => {
    const { id } = await h.createUser();
    for (const visit of visits) {
      await h.db.execute(
        sql`update users set ${advanceStreak(zone, new Date(visit))} where id = ${id}::uuid`,
      );
      await h.db
        .update(users)
        .set({ lastLoginDate: new Date(visit) })
        .where(eq(users.id, id));
    }
    const [row] = await h.db.select().from(users).where(eq(users.id, id));
    return row!.consecutiveLoginDays;
  };

  // Monday 9 pm, Tuesday 10 am and Wednesday 9 pm in New York.
  const evenings = [
    "2026-06-02T01:00:00Z",
    "2026-06-02T14:00:00Z",
    "2026-06-04T01:00:00Z",
  ];

  it("counts the visitor's own days", async () => {
    expect(await after(NEW_YORK, ...evenings)).toBe(3);
    expect(await after("UTC", ...evenings)).toBe(1);
  });

  it("does not count a day twice, and starts again after a missed one", async () => {
    expect(
      await after("UTC", "2026-06-01T08:00:00Z", "2026-06-01T20:00:00Z"),
    ).toBe(1);
    expect(
      await after(
        "UTC",
        "2026-06-01T08:00:00Z",
        "2026-06-02T08:00:00Z",
        "2026-06-04T08:00:00Z",
      ),
    ).toBe(1);
  });

  it("does not lose a day to flying west", async () => {
    const { id } = await h.createUser();
    // One in the morning on the 2nd in Tokyo is still the 1st in Honolulu.
    await h.db
      .update(users)
      .set({
        consecutiveLoginDays: 4,
        lastLoginDate: new Date("2026-06-01T16:00:00Z"),
      })
      .where(eq(users.id, id));
    await h.db.execute(
      sql`update users set ${advanceStreak("Pacific/Honolulu", new Date("2026-06-01T20:00:00Z"))} where id = ${id}::uuid`,
    );
    const [row] = await h.db.select().from(users).where(eq(users.id, id));
    expect(row!.consecutiveLoginDays).toBe(4);
  });

  it("has ended once a whole day was missed", () => {
    const user = {
      consecutiveLoginDays: 10,
      lastLoginDate: new Date("2026-06-01T12:00:00Z"),
    };
    const on = (now: string) => currentStreak(user, "UTC", new Date(now));
    expect(on("2026-06-01T23:00:00Z")).toBe(10);
    expect(on("2026-06-02T23:00:00Z")).toBe(10);
    expect(on("2026-06-03T00:01:00Z")).toBe(0);
    expect(
      currentStreak({ consecutiveLoginDays: 3, lastLoginDate: null }, "UTC"),
    ).toBe(0);
  });

  it("is served as it stands now, in the caller's zone", async () => {
    const user = await h.createUser();
    const ago = (hours: number) => new Date(Date.now() - hours * 3_600_000);
    const read = async () =>
      (
        await h.execute<{ me: { consecutiveLoginDays: number } }>(
          "{ me { consecutiveLoginDays } }",
          { token: h.tokenFor(user), timeZone: NEW_YORK },
        )
      ).data!.me.consecutiveLoginDays;
    const last = (lastLoginDate: Date) =>
      h.db
        .update(users)
        .set({ consecutiveLoginDays: 10, lastLoginDate })
        .where(eq(users.id, user.id));
    await last(ago(1));
    expect(await read()).toBe(10);
    await last(ago(20 * 24));
    expect(await read()).toBe(0);
  });
});
