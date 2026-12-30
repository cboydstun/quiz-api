import { beforeEach, expect, it } from "vitest";
import { rememberLocale, returnPath } from "./locale";

beforeEach(() => sessionStorage.clear());

it("goes back to Spanish after pages that have no Spanish version", () => {
  for (const path of ["/es/quiz", "/login"]) rememberLocale(path);
  expect(returnPath("/quiz")).toBe("/es/quiz");
});

it("goes back to English for somebody who switched to it", () => {
  for (const path of ["/es/quiz", "/quiz", "/register"]) rememberLocale(path);
  expect(returnPath("/quiz")).toBe("/quiz");
});

it("is English for somebody who never left it", () => {
  rememberLocale("/login");
  expect(returnPath("/quiz")).toBe("/quiz");
});
