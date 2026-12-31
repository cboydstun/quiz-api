import { beforeEach, expect, it } from "vitest";
import { chooseLocale, rememberLocale, returnPath } from "./locale";

beforeEach(() => sessionStorage.clear());

it("goes back to Spanish after pages that have no Spanish version", () => {
  for (const path of ["/es/quiz", "/login"]) rememberLocale(path);
  expect(returnPath("/quiz")).toBe("/es/quiz");
});

it("goes back to English for somebody who switched to it", () => {
  for (const path of ["/es/quiz", "/quiz", "/register"]) rememberLocale(path);
  expect(returnPath("/quiz")).toBe("/quiz");
});

it("takes the language button at its word on the sign-in page", () => {
  rememberLocale("/es/login");
  chooseLocale("en");
  rememberLocale("/login");
  expect(returnPath("/quiz")).toBe("/quiz");
});

it("is English for somebody who never left it", () => {
  rememberLocale("/login");
  expect(returnPath("/quiz")).toBe("/quiz");
});

it("keeps a Chinese reader in Chinese after a post, which has none", () => {
  for (const path of ["/zh/quiz", "/blog", "/login"]) rememberLocale(path);
  expect(returnPath("/quiz")).toBe("/zh/quiz");
});
