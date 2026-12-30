/**
 * The most questions in one run, which is what "All" asks for, so it has to
 * stay above the size of the bank. The feed, grading and saving share it: a run
 * one of them cut short would be lost at the end. The web app's `RUN_MAX` and
 * share links repeat it, and its tests check that they agree.
 */
export const MAX_RUN_SIZE = 500;
