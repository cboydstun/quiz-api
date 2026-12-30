import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { questions } from "@quiz/db";
import { dealAnswers } from "../answer-order";
import { createHarness, type TestHarness } from "./harness";

const ANSWERS = ["right", "wrong 1", "wrong 2", "wrong 3"];

/** How often the right answer lands in each of the four places. */
function placesOf(orders: string[][]): number[] {
  const places = [0, 0, 0, 0];
  for (const order of orders) places[order.indexOf("right")]! += 1;
  return places;
}

describe("dealAnswers", () => {
  it("spreads the right answer over every place", () => {
    const orders = Array.from({ length: 2000 }, () =>
      dealAnswers(ANSWERS, randomUUID()),
    );
    for (const count of placesOf(orders)) {
      expect(count).toBeGreaterThan(400);
      expect(count).toBeLessThan(600);
    }
  });

  it("keeps every answer, once", () => {
    expect(dealAnswers(ANSWERS, "a").sort()).toEqual([...ANSWERS].sort());
  });

  it("gives one order per question and seed, and another for another seed", () => {
    expect(dealAnswers(ANSWERS, "a", "x")).toEqual(
      dealAnswers(ANSWERS, "a", "x"),
    );
    const seeds = Array.from({ length: 20 }, (_, i) =>
      dealAnswers(ANSWERS, "a", String(i)).join(),
    );
    expect(new Set(seeds).size).toBeGreaterThan(5);
  });

  it("leaves an answer that refers to the others at the end", () => {
    for (let i = 0; i < 50; i += 1) {
      const order = dealAnswers(["a", "All of the above", "b"], String(i));
      expect(order[2]).toBe("All of the above");
    }
  });

  it("does not touch the list it was given", () => {
    const given = [...ANSWERS];
    dealAnswers(given, "a");
    expect(given).toEqual(ANSWERS);
  });
});

/**
 * Half the bank is stored with the right answer first. These are the queries
 * that put a question in front of a visitor.
 */
describe("the order answers are served in", () => {
  let h: TestHarness;

  beforeAll(async () => {
    h = await createHarness();
    const editor = await h.createUser({ role: "EDITOR" });
    await h.db.insert(questions).values(
      ["Regulations", "Maintenance", "Night operations"].flatMap((domain) =>
        Array.from({ length: 30 }, (_, i) => ({
          prompt: "p",
          questionText: `${domain} ${i}`,
          answers: ANSWERS,
          correctAnswer: "right",
          points: 1,
          domain,
          createdBy: editor.id,
        })),
      ),
    );
  });
  afterAll(() => h.close());

  it("does not give away the answer in a run", async () => {
    const res = await h.execute<{ sampleQuestions: { answers: string[] }[] }>(
      `{ sampleQuestions(limit: 90) { answers } }`,
    );
    const orders = res.data!.sampleQuestions.map((q) => q.answers);
    for (const count of placesOf(orders)) expect(count).toBeGreaterThan(5);
  });

  it("deals a question differently from one run to the next", async () => {
    const orderIn = async () => {
      const res = await h.execute<{
        sampleQuestions: { id: string; answers: string[] }[];
      }>(`{ sampleQuestions(limit: 90) { id answers } }`);
      return new Map(
        res.data!.sampleQuestions.map((q) => [q.id, q.answers.join()]),
      );
    };
    const [first, second] = [await orderIn(), await orderIn()];
    const moved = [...first].filter(([id, order]) => second.get(id) !== order);
    expect(moved.length).toBeGreaterThan(30);
  });

  it("does not give away the answer on the trail, and holds still all day", async () => {
    const fly = async () => {
      const res = await h.execute<{
        dailyTrail: { legs: { questions: { answers: string[] }[] }[] };
      }>(`{ dailyTrail { legs { questions { answers } } } }`);
      expect(res.errors).toEqual([]);
      return res.data!.dailyTrail.legs.flatMap((leg) =>
        leg.questions.map((q) => q.answers),
      );
    };
    const first = await fly();
    expect(first).toHaveLength(9);
    expect(first.every((order) => order[0] === "right")).toBe(false);
    expect(await fly()).toEqual(first);
  });

  it("does not give away the answer in the published set, and holds still", async () => {
    const read = async () => {
      const res = await h.execute<{
        publishedQuestions: { answers: string[] }[];
      }>(
        `{ publishedQuestions(domain: "Regulations", limit: 30) { answers } }`,
      );
      return res.data!.publishedQuestions.map((q) => q.answers);
    };
    const first = await read();
    expect(placesOf(first)[0]).toBeLessThan(20);
    expect(await read()).toEqual(first);
  });
});
