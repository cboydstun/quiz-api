import { describe, expect, it } from "vitest";
import type { Question } from "@/types";
import { questionNotes } from "./question-checks";

const good = {
  id: "q1",
  prompt: "",
  questionText: "What is another name for Class G airspace?",
  answers: ["Restricted airspace", "Uncontrolled airspace"],
  correctAnswer: "Uncontrolled airspace",
  hint: "ATC has no authority there.",
  explanation: "ATC does not manage traffic in it.",
  points: 1,
  domain: "Airspace classification",
} as Question;
const notes = (change: Partial<Question>) =>
  questionNotes({ ...good, ...change });

describe("questionNotes", () => {
  it("has nothing to say about a sound question", () => {
    expect(notes({})).toEqual([]);
    expect(notes({ hint: undefined })).toEqual([]);
  });

  it("finds a hint that states the answer", () => {
    expect(notes({ hint: "It is also called uncontrolled airspace." })).toEqual(
      ["Hint gives the answer"],
    );
  });

  it("finds a hint that states it in other words", () => {
    expect(
      notes({
        answers: [
          "To forecast weather",
          "To confine activities and impose limitations",
        ],
        correctAnswer: "To confine activities and impose limitations",
        hint: "It is for confining activities and imposing limitations: impose, confine.",
      }),
    ).toContain("Hint gives the answer");
  });

  it("matches whole words, so a short answer is not found inside a long one", () => {
    expect(
      notes({
        answers: ["One", "Two"],
        correctAnswer: "One",
        hint: "Nobody may do this alone or with someone.",
      }),
    ).toEqual([]);
  });

  it("finds a right answer that its length gives away", () => {
    expect(
      notes({
        answers: ["Lift", "The force that holds the aircraft up in flight"],
        correctAnswer: "The force that holds the aircraft up in flight",
      }),
    ).toEqual(["Right answer is much the longest"]);
  });

  it("finds what is missing", () => {
    expect(notes({ explanation: " ", domain: null })).toEqual([
      "No explanation",
      "No topic",
    ]);
  });
});
