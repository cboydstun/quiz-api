import { CombinedGraphQLErrors } from "@apollo/client";
import { expect, it } from "vitest";
import { messageFrom } from "./errors";

const server = (message: string) =>
  new CombinedGraphQLErrors({ data: null, errors: [{ message }] });

it("passes on what the server wrote for the reader", () => {
  expect(messageFrom(server("Username is taken."), "Failed.")).toBe(
    "Username is taken.",
  );
});

it("keeps the wording meant for the client off the screen", () => {
  for (const message of [
    "Unauthenticated: Invalid credentials",
    "Authorization header must be provided",
  ])
    expect(messageFrom(server(message), "Check your password.")).toBe(
      "Check your password.",
    );
  expect(
    messageFrom(server("Forbidden: cannot delete a SUPER_ADMIN"), "Failed."),
  ).toBe("Cannot delete a SUPER_ADMIN");
});

it("never shows a dropped connection or a masked crash as it came", () => {
  for (const error of [
    new TypeError("Failed to fetch"),
    server("Unexpected error."),
    undefined,
  ])
    expect(messageFrom(error, "Standings could not be loaded.")).toBe(
      "Standings could not be loaded.",
    );
});
