import { afterEach, describe, expect, it, vi } from "vitest";
import { isClassroomVisit, rememberClassroomVisit } from "./classroom";

const referrer = (value: string) =>
  vi.spyOn(document, "referrer", "get").mockReturnValue(value);

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  localStorage.clear();
});

describe("isClassroomVisit", () => {
  it.each([
    "https://classroom.google.com/c/123",
    "android-app://com.google.android.apps.classroom/",
  ])("recognises Google Classroom at %j", (value) => {
    referrer(value);
    expect(isClassroomVisit()).toBe(true);
  });

  it.each([
    "",
    "not a url",
    "https://www.google.com/",
    "https://classroom.google.com.evil.test/",
    "https://evil.test/?from=classroom.google.com",
  ])("does not match %j", (value) => {
    referrer(value);
    expect(isClassroomVisit()).toBe(false);
  });

  it("still knows after a sign-in redirect replaces the referrer", () => {
    const spy = referrer("https://classroom.google.com/");
    rememberClassroomVisit();
    spy.mockReturnValue("https://accounts.google.com/");
    expect(isClassroomVisit()).toBe(true);
  });

  it("knows in a second tab, whose referrer is this site", () => {
    const spy = referrer("https://classroom.google.com/");
    rememberClassroomVisit();
    // A tab opened with a middle click starts with an empty sessionStorage.
    sessionStorage.clear();
    spy.mockReturnValue("https://www.dronepilotquiz.com/practice");
    expect(isClassroomVisit()).toBe(true);
  });

  it("forgets after a day", () => {
    vi.useFakeTimers();
    const spy = referrer("https://classroom.google.com/");
    rememberClassroomVisit();
    spy.mockReturnValue("");
    vi.advanceTimersByTime(24 * 60 * 60 * 1000 - 1);
    expect(isClassroomVisit()).toBe(true);
    vi.advanceTimersByTime(1);
    expect(isClassroomVisit()).toBe(false);
  });

  it("records nothing for an ordinary visit", () => {
    referrer("https://www.reddit.com/");
    rememberClassroomVisit();
    expect(localStorage).toHaveLength(0);
  });

  it("does not throw when storage is blocked", () => {
    const denied = () => {
      throw new DOMException("denied", "SecurityError");
    };
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(denied);
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(denied);

    const spy = referrer("https://classroom.google.com/");
    expect(rememberClassroomVisit).not.toThrow();
    expect(isClassroomVisit()).toBe(true);
    spy.mockReturnValue("");
    expect(isClassroomVisit()).toBe(false);
  });
});
