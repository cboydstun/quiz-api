import { afterEach, describe, expect, it, vi } from "vitest";
import { isClassroomVisit, rememberClassroomVisit } from "./classroom";

const referrer = (value: string) =>
  vi.spyOn(document, "referrer", "get").mockReturnValue(value);

afterEach(() => {
  vi.restoreAllMocks();
  sessionStorage.clear();
});

describe("isClassroomVisit", () => {
  it("recognises Google Classroom", () => {
    referrer("https://classroom.google.com/c/123");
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

  it("records nothing for an ordinary visit", () => {
    referrer("https://www.reddit.com/");
    rememberClassroomVisit();
    expect(sessionStorage).toHaveLength(0);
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
