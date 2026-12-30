import { gql, type TypedDocumentNode } from "@apollo/client";
import type { TrailRunRecord } from "@/app/trail/types";
import type { RunAnswer } from "./pending-run";

/** What a results screen needs to teach rather than merely score. */
export interface GradedEntry {
  questionId: string;
  isCorrect: boolean;
  correctAnswer: string;
  explanation: string | null;
}

/** Grades a whole run in one trip, needs no account, and records nothing. */
export const GRADE_ANSWERS: TypedDocumentNode<
  { gradeAnswers: GradedEntry[] | null },
  { answers: RunAnswer[] }
> = gql`
  mutation GradeAnswers($answers: [AnswerInput!]!) {
    gradeAnswers(answers: $answers) {
      questionId
      isCorrect
      correctAnswer
      explanation
    }
  }
`;

/** Records a whole run. Sending the same runId again adds nothing. */
export const SAVE_RUN: TypedDocumentNode<
  { saveRun: { saved: boolean; correct: number; points: number } | null },
  {
    input: {
      runId: string;
      answers: RunAnswer[];
      trail: TrailRunRecord | null;
    };
  }
> = gql`
  mutation SaveRun($input: SaveRunInput!) {
    saveRun(input: $input) {
      saved
      correct
      points
    }
  }
`;
