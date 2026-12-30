import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  claimPendingRuns,
  clearPendingRun,
  readPendingRuns,
  storePendingRun,
} from "./pending-run";

const answers = [{ questionId: "q1", selectedAnswer: "Fog" }];
const trail = {
  trailDate: "2026-12-30",
  legsReached: 8,
  completed: true,
  batteryLeft: 60,
  airframeLeft: 80,
  correct: 1,
  total: 1,
};

beforeEach(() => sessionStorage.clear());
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("pending runs", () => {
  it("keeps the latest quiz and the latest trail", () => {
    storePendingRun({ kind: "quiz", answers: [] });
    storePendingRun({ kind: "quiz", answers });
    storePendingRun({ kind: "trail", answers, trail });

    const runs = readPendingRuns();
    expect(runs).toMatchObject([
      { kind: "quiz", answers },
      { kind: "trail", answers, trail },
    ]);
    expect(runs[0]!.runId).not.toBe(runs[1]!.runId);
  });

  it("does not let a quiz with no answers replace one that has some", () => {
    storePendingRun({ kind: "quiz", answers });
    storePendingRun({ kind: "quiz", answers: [] });
    expect(readPendingRuns()).toMatchObject([{ answers }]);
  });

  it("clears one run by its id and leaves a newer one alone", () => {
    storePendingRun({ kind: "quiz", answers });
    const [old] = readPendingRuns();
    storePendingRun({ kind: "quiz", answers });

    clearPendingRun(old!.runId);
    const [current] = readPendingRuns();
    expect(current).toBeDefined();
    clearPendingRun(current!.runId);
    expect(readPendingRuns()).toEqual([]);
  });

  it("belongs to the first person it is offered to", () => {
    storePendingRun({ kind: "quiz", answers });
    expect(claimPendingRuns("1")).toHaveLength(1);
    expect(claimPendingRuns("1")).toHaveLength(1);
    expect(claimPendingRuns("2")).toEqual([]);
    expect(readPendingRuns()).toEqual([]);
  });

  it("forgets a run after a day", () => {
    vi.useFakeTimers();
    storePendingRun({ kind: "quiz", answers });
    vi.advanceTimersByTime(24 * 60 * 60 * 1000 - 1);
    expect(readPendingRuns()).toHaveLength(1);
    vi.advanceTimersByTime(1);
    expect(readPendingRuns()).toEqual([]);
  });

  it.each([
    "not json",
    "null",
    "{}",
    '{"runId":"1","finishedAt":9e15,"answers":[{"questionId":1}]}',
  ])("ignores a corrupt value: %s", (value) => {
    sessionStorage.setItem("pending-run:quiz", value);
    sessionStorage.setItem("pending-run:trail", value);
    expect(readPendingRuns()).toEqual([]);
  });

  it("does nothing when storage is blocked", () => {
    const denied = () => {
      throw new DOMException("denied", "SecurityError");
    };
    for (const method of ["getItem", "setItem", "removeItem"] as const) {
      vi.spyOn(Storage.prototype, method).mockImplementation(denied);
    }
    expect(() => storePendingRun({ kind: "quiz", answers })).not.toThrow();
    expect(readPendingRuns()).toEqual([]);
    expect(() => clearPendingRun("x")).not.toThrow();
  });
});
