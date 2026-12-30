/**
 * Answers are typed one to a line. They used to be separated by commas, which a
 * third of the bank has inside an answer: opening one of those to fix a typo
 * cut it into pieces.
 */
export const splitAnswers = (value: string): string[] =>
  cleanAnswers(value.split("\n"));

/** What is saved: the editor keeps blank lines while somebody is typing. */
export const cleanAnswers = (answers: string[]): string[] =>
  answers.map((answer) => answer.trim()).filter(Boolean);

export const joinAnswers = (answers: string[]): string => answers.join("\n");
