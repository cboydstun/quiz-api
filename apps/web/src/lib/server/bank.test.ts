import { beforeEach, describe, expect, it, vi } from "vitest";

const getDb = vi.fn();
vi.mock("@quiz/db", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@quiz/db")>()),
  getDb: () => getDb(),
}));

import {
  countByDomain,
  countQuestions,
  listDomains,
  listPublishedQuestions,
} from "./bank";
import { ReadUnavailableError } from "./cache";
import { countUsers } from "./users";

/**
 * The page tests mock this module, so only these prove that a database failure
 * leaves it as a rejection. Resolving to an empty result instead is what
 * turned real practice pages into 404s.
 */
describe("server-side reads with the database down", () => {
  beforeEach(() => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    getDb.mockImplementation(() => {
      throw new Error("connection refused");
    });
  });

  it.each([
    ["listDomains", () => listDomains()],
    ["listPublishedQuestions", () => listPublishedQuestions("Regulations")],
    ["countByDomain", () => countByDomain()],
    ["countQuestions", () => countQuestions()],
    ["countUsers", () => countUsers()],
  ])("%s rejects instead of returning nothing", async (_name, read) => {
    await expect(read()).rejects.toBeInstanceOf(ReadUnavailableError);
  });
});
