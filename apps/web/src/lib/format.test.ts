import { expect, it } from "vitest";
import { formatDate } from "./format";

it("reads the ISO dates the API sends", () => {
  expect(formatDate("2024-01-15T12:00:00.000Z")).toMatch(/January 15, 2024/);
});

it.each([null, undefined, "", "not-a-date"])("prints %j as N/A", (value) => {
  expect(formatDate(value)).toBe("N/A");
});
