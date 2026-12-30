import { afterEach, describe, expect, it, vi } from "vitest";
import {
  clearExam,
  examSnapshot,
  formatClock,
  parseExam,
  saveExam,
  secondsLeft,
  type ExamSession,
} from "./exam-session";

const exam: ExamSession = {
  runId: "r",
  userId: null,
  startedAt: 1_000_000,
  minutes: 120,
  passPercent: 70,
  standIns: 0,
  questions: [
    { id: "a", questionText: "?", answers: ["x"], points: 1, area: "Weather" },
  ],
  answers: {},
  flagged: [],
  index: 0,
};

describe("exam session", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    clearExam();
  });

  it("comes back as it was stored", () => {
    saveExam(exam);
    expect(parseExam(examSnapshot())).toEqual(exam);
    clearExam();
    expect(examSnapshot()).toBeNull();
  });

  it.each([
    ["nonsense", "{"],
    ["null", "null"],
    ["no questions", JSON.stringify({ ...exam, questions: [] })],
    ["a place past the end", JSON.stringify({ ...exam, index: 1 })],
  ])("ignores %s", (_name, stored) => {
    expect(parseExam(stored)).toBeNull();
  });

  it("carries on without storage", () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    saveExam(exam);
    expect(parseExam(examSnapshot())).toEqual(exam);
  });

  it("counts down from the start time and stops at zero", () => {
    expect(secondsLeft(exam, exam.startedAt)).toBe(7200);
    expect(secondsLeft(exam, exam.startedAt + 1_000)).toBe(7199);
    expect(secondsLeft(exam, exam.startedAt + 9_000_000)).toBe(0);
    expect(formatClock(7145)).toBe("1:59:05");
    expect(formatClock(0)).toBe("0:00:00");
  });
});
