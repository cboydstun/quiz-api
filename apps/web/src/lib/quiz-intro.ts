import type { Message } from "./i18n/translate";

/**
 * The top of /quiz, for the page and for the moment before it can read its own
 * address. In a module of its own because the layouts are server components,
 * which get no values out of a client one.
 */
export const QUIZ_INTRO = {
  kicker: "Run Configuration",
  title: "Part 107 practice test",
  body: "Questions drawn from the full bank, graded at the end, with every answer explained. No account needed. If you are signed in, the ones you have not answered come first.",
} as const satisfies Record<string, Message>;

/** The same for /flash-cards. */
export const FLASH_CARDS_INTRO = {
  kicker: "Recall Drill",
  title: "Part 107 flash cards",
  body: "Answer in your head, turn the card over, then say whether you knew it. The ones you missed come back.",
} as const satisfies Record<string, Message>;
