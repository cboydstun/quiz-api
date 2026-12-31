import { describe, expect, it } from "vitest";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  bankProblems,
  hashQuestion,
  namesSource,
  type BankChange,
  type BankQuestion,
} from "../../../../scripts/bank";

/**
 * The seed files are the source of truth for the question bank, and the
 * explanations in them are published verbatim on /practice — where they are
 * the only original content on the page. A malformed one is a content defect
 * that reaches search results, so it is worth catching here rather than after
 * it is live.
 */
// Resolved from the package root (vitest runs with cwd = apps/web) rather than
// from import.meta.url, which vite rewrites to an /@fs path.
const load = (name: string) =>
  JSON.parse(
    readFileSync(resolve(process.cwd(), "../../scripts", name), "utf8"),
  ) as {
    questionText: string;
    correctAnswer: string;
    answers: string[];
    hint: string;
    explanation?: string;
  }[];

const SETS = [
  ["study guide", load("seed-questions.json")],
  ["authored", load("seed-questions-authored.json")],
] as const;

describe.each(SETS)("%s seed set", (_name, questions) => {
  it("gives every question an explanation", () => {
    const missing = questions.filter((q) => !q.explanation?.trim());
    expect(missing.map((q) => q.questionText)).toEqual([]);
  });

  /**
   * The hint is offered before answering and must not give the answer away;
   * the explanation justifies it afterwards. A copy of one in the other means
   * the run has stopped teaching anything at the point it matters most — and
   * the seeder rejects it outright.
   */
  it("never reuses the hint as the explanation", () => {
    const duplicated = questions.filter(
      (q) => q.explanation?.trim() === q.hint?.trim(),
    );
    expect(duplicated.map((q) => q.questionText)).toEqual([]);
  });

  it("writes explanations long enough to explain something", () => {
    const thin = questions.filter(
      (q) => (q.explanation ?? "").split(/\s+/).length < 25,
    );
    expect(thin.map((q) => q.questionText)).toEqual([]);
  });

  it("keeps the correct answer among the options it is graded against", () => {
    const unanswerable = questions.filter(
      (q) => !q.answers.includes(q.correctAnswer),
    );
    expect(unanswerable.map((q) => q.questionText)).toEqual([]);
  });
});

describe("the bank as a whole", () => {
  const all = SETS.flatMap(([, questions]) => questions);

  it("holds no duplicate question text", () => {
    // question_text is the key corrections are matched on, and the column carries
    // no unique constraint — a duplicate would silently update the wrong row.
    const seen = new Set<string>();
    const duplicates = all.filter((q) => {
      if (seen.has(q.questionText)) return true;
      seen.add(q.questionText);
      return false;
    });
    expect(duplicates.map((q) => q.questionText)).toEqual([]);
  });
});

/**
 * The bank was checked against its sources and locked. If one of these fails,
 * do not touch the lock: put the question back, or add an entry to
 * scripts/bank-changes.json that quotes the source.
 */
describe("the lock", () => {
  const read = (name: string) =>
    readFileSync(resolve(process.cwd(), "../../scripts", name), "utf8");
  const parse = <T>(name: string) => JSON.parse(read(name)) as T;
  const bank = [
    ...parse<BankQuestion[]>("seed-questions.json"),
    ...parse<BankQuestion[]>("seed-questions-authored.json"),
  ];
  const lock = parse<Record<string, string>>("bank-lock.json");
  const changes = parse<BankChange[]>("bank-changes.json");

  it("accounts for every question", () => {
    expect(bankProblems(bank, lock, changes)).toEqual([]);
  });

  it("is the one written when the bank was reviewed", () => {
    expect(
      createHash("sha256").update(read("bank-lock.json")).digest("hex"),
    ).toBe("523c89549b34044f928a7b33b697303de69d769b4543d383d34855117b582926");
  });

  it("finds a named source for every question", () => {
    expect(
      bank.filter((q) => !namesSource(q.prompt)).map((q) => q.questionText),
    ).toEqual([]);
  });

  describe("on a small bank", () => {
    const one: BankQuestion = {
      prompt: "14 CFR 107.51",
      questionText: "How high?",
      answers: ["400 feet", "500 feet"],
      correctAnswer: "400 feet",
      points: 1,
    };
    const two = { ...one, questionText: "How fast?" };
    const locked = {
      [one.questionText]: hashQuestion(one),
      [two.questionText]: hashQuestion(two),
    };
    const evidence = {
      source: "https://www.ecfr.gov/current/title-14/section-107.51",
      quote: "cannot be higher than 400 feet above ground level",
      reason: "It said otherwise",
    };
    const edited = { ...one, questionText: "How high may it fly?", points: 2 };
    const edit: BankChange = {
      ...evidence,
      before: { questionText: one.questionText, points: 1 },
      after: { questionText: edited.questionText, points: 2 },
    };

    it("accepts an edit, an addition and a removal that quote a source", () => {
      const three = { ...one, questionText: "How far?" };
      expect(bankProblems([edited, two], locked, [edit])).toEqual([]);
      expect(
        bankProblems([one, two, three], locked, [
          { ...evidence, after: three },
        ]),
      ).toEqual([]);
      expect(
        bankProblems([one], locked, [{ ...evidence, before: two }]),
      ).toEqual([]);
    });

    it("follows a question that changed twice", () => {
      const again: BankChange = {
        ...evidence,
        before: { questionText: edited.questionText, points: 2 },
        after: { points: 3 },
      };
      const now = { ...edited, points: 3 };
      const both = [
        edit,
        { ...again, after: { questionText: edited.questionText, points: 3 } },
      ];
      expect(bankProblems([now, two], locked, both)).toEqual([]);
    });

    it.each([
      ["an edit nobody recorded", [{ ...one, points: 2 }, two], []],
      ["a missing question", [one], []],
      ["an extra question", [one, two, { ...one, questionText: "New" }], []],
      ["an entry without a quote", [edited, two], [{ ...edit, quote: " " }]],
      ["an entry without a source", [edited, two], [{ ...edit, source: "" }]],
      ["an entry for more than was changed", [one, two], [edit]],
      [
        "an edit larger than its entry",
        [{ ...edited, correctAnswer: "500 feet" }, two],
        [edit],
      ],
    ] as [string, BankQuestion[], BankChange[]][])(
      "refuses %s",
      (_name, questions, entries) => {
        expect(bankProblems(questions, locked, entries)).not.toEqual([]);
      },
    );
  });
});
