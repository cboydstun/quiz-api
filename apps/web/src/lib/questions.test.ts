import { expect, it } from "vitest";
import { joinAnswers, splitAnswers } from "./questions";

it("keeps the commas in an answer", () => {
  const answers = ["Yes, but only at night", "No", "Yes, in Class G, if seen"];
  expect(splitAnswers(joinAnswers(answers))).toEqual(answers);
});

it("drops blank lines and stray spaces", () => {
  expect(splitAnswers(" a \r\n\n b\n")).toEqual(["a", "b"]);
});
