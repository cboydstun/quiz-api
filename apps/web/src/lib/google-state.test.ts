import { expect, it } from "vitest";
import { claimGoogleState, withGoogleState } from "./google-state";

const google = (back: string) =>
  `https://accounts.google.test/auth?redirect_uri=${encodeURIComponent(back)}`;

it("marks the trip, and accepts the mark once", () => {
  const url = new URL(withGoogleState(google(`${location.origin}/login`)));
  const search = `?code=1&state=${url.searchParams.get("state")}`;
  expect(url.host).toBe("accounts.google.test");
  expect(claimGoogleState(search)).toBe(true);
  expect(claimGoogleState(search)).toBe(false);
});

it("goes to the site Google returns to before leaving for Google", () => {
  window.history.replaceState({}, "", "/es/register");
  expect(withGoogleState(google("https://www.example.test/login"))).toBe(
    "https://www.example.test/es/register",
  );
  expect(claimGoogleState("?code=1&state=")).toBe(false);
});
