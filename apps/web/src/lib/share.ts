import type { Locale } from "./i18n/locale";
import { translator } from "./i18n/translate";
import { domainSlug } from "./site";

/**
 * A result, carried entirely by its URL: `/share/quiz-8-10-hard`.
 *
 * Nothing is stored, which is what lets a signed-out run be shared at all. The
 * cost is that anyone can edit the numbers, so a link holds only bounded
 * integers and known words. It must never grow a free-text field or a
 * username: this site would then render whatever a stranger typed, on its own
 * domain and in its own preview card.
 *
 * One path segment rather than a query string, because `opengraph-image` is
 * given `params` but not `searchParams`.
 */
export type ShareCard =
  | {
      kind: "quiz";
      correct: number;
      total: number;
      difficulty: ShareDifficulty;
      /** A slug, not a name: only the server can say what domain it is. */
      domainSlug?: string;
    }
  | { kind: "exam"; correct: number; total: number }
  | {
      kind: "trail";
      date: string;
      legsReached: number;
      legs: number;
      correct: number;
      total: number;
      completed: boolean;
    }
  | { kind: "record"; points: number; answered: number; correct: number };

export type ShareDifficulty = "EASY" | "MEDIUM" | "HARD";

/**
 * What "All" asks for: the server's `MAX_RUN_SIZE`, repeated because importing
 * it would bring the whole API into the page. `share.test.ts` compares them.
 */
export const RUN_MAX = 500;

const QUIZ =
  /^quiz-(\d{1,3})-(\d{1,3})-(easy|medium|hard)(?:-([a-z0-9]+(?:-[a-z0-9]+)*))?$/;
const EXAM = /^exam-(\d{1,2})-(\d{1,2})$/;
const TRAIL =
  /^trail-(\d{4}-\d{2}-\d{2})-(\d)-(\d)-(\d{1,2})-(\d{1,2})-(arrived|down)$/;
const RECORD = /^record-(\d{1,7})-(\d{1,7})-(\d{1,7})$/;

const MAX_EXAM_ITEMS = 60;
const MAX_LEGS = 8;
const MAX_SLUG_LENGTH = 60;

export function encodeShare(card: ShareCard): string {
  switch (card.kind) {
    case "quiz": {
      const base = `quiz-${card.correct}-${card.total}-${card.difficulty.toLowerCase()}`;
      return card.domainSlug ? `${base}-${card.domainSlug}` : base;
    }
    case "exam":
      return `exam-${card.correct}-${card.total}`;
    case "trail":
      return [
        "trail",
        card.date,
        card.legsReached,
        card.legs,
        card.correct,
        card.total,
        card.completed ? "arrived" : "down",
      ].join("-");
    case "record":
      return `record-${card.points}-${card.answered}-${card.correct}`;
  }
}

/** Null for anything that is not a possible result. */
export function parseShare(value: string): ShareCard | null {
  const quiz = QUIZ.exec(value);
  if (quiz) {
    const correct = Number(quiz[1]);
    const total = Number(quiz[2]);
    const slug = quiz[4];
    if (total < 1 || total > RUN_MAX || correct > total) return null;
    if (slug && slug.length > MAX_SLUG_LENGTH) return null;
    return {
      kind: "quiz",
      correct,
      total,
      difficulty: quiz[3]!.toUpperCase() as ShareDifficulty,
      ...(slug ? { domainSlug: slug } : {}),
    };
  }

  const exam = EXAM.exec(value);
  if (exam) {
    const correct = Number(exam[1]);
    const total = Number(exam[2]);
    if (total < 1 || total > MAX_EXAM_ITEMS || correct > total) return null;
    return { kind: "exam", correct, total };
  }

  const trail = TRAIL.exec(value);
  if (trail) {
    const date = trail[1]!;
    const legsReached = Number(trail[2]);
    const legs = Number(trail[3]);
    const correct = Number(trail[4]);
    const total = Number(trail[5]);
    if (!isCalendarDate(date)) return null;
    if (legs > MAX_LEGS || legsReached < 1 || legsReached > legs) return null;
    if (correct > total) return null;
    const completed = trail[6] === "arrived";
    if (completed && legsReached !== legs) return null;
    return {
      kind: "trail",
      date,
      legsReached,
      legs,
      correct,
      total,
      completed,
    };
  }

  const record = RECORD.exec(value);
  if (record) {
    const points = Number(record[1]);
    const answered = Number(record[2]);
    const correct = Number(record[3]);
    if (answered < 1 || correct > answered) return null;
    return { kind: "record", points, answered, correct };
  }

  return null;
}

/** "2026-02-31" parses in JavaScript, as the 3rd of March. */
function isCalendarDate(value: string): boolean {
  const date = new Date(`${value}T00:00:00Z`);
  return !isNaN(date.getTime()) && date.toISOString().startsWith(value);
}

/** The slug for a run's domain filter, or nothing when it was unfiltered. */
export function shareDomain(domain: string | null): { domainSlug?: string } {
  const slug = domain ? domainSlug(domain) : "";
  return slug ? { domainSlug: slug } : {};
}

/** Grouped the same way in every language: US Spanish and Chinese do so too. */
const count = (n: number) => n.toLocaleString("en-US");

function percent(card: ShareCard): number {
  if (card.kind === "record")
    // One decimal, matching the figure on /profile.
    return Math.round((card.correct / card.answered) * 1000) / 10;
  return card.total ? Math.round((card.correct / card.total) * 100) : 0;
}

/** What the person sharing says. Prefilled, and theirs to edit. */
export function shareText(card: ShareCard, locale: Locale = "en"): string {
  const pct = percent(card);
  const score = "total" in card ? `${card.correct}/${card.total}` : "";
  switch (card.kind) {
    case "quiz":
      return {
        en: `I scored ${score} (${pct}%) on a ${card.difficulty} Part 107 practice run.`,
        es: `Saqué ${score} (${pct} %) en una práctica de la Parte 107.`,
        zh: `我在 Part 107 练习中答对了 ${score}（${pct}%）。`,
      }[locale];
    case "exam":
      return {
        en: `I scored ${score} (${pct}%) on a full-length Part 107 practice exam.`,
        es: `Saqué ${score} (${pct} %) en un examen de práctica completo de la Parte 107.`,
        zh: `我在完整的 Part 107 模拟考试中答对了 ${score}（${pct}%）。`,
      }[locale];
    case "trail":
      return card.completed
        ? {
            en: `I flew all ${card.legs} legs of the ${card.date} Part 107 trail, ${score} correct.`,
            es: `Volé los ${card.legs} tramos de la ruta de la Parte 107 del ${card.date}, con ${score} correctas.`,
            zh: `我飞完了 ${card.date} Part 107 每日航线的全部 ${card.legs} 个航段，答对 ${score}。`,
          }[locale]
        : {
            en: `I went down on leg ${card.legsReached} of ${card.legs} on the ${card.date} Part 107 trail, ${score} correct.`,
            es: `Caí en el tramo ${card.legsReached} de ${card.legs} de la ruta de la Parte 107 del ${card.date}, con ${score} correctas.`,
            zh: `我在 ${card.date} Part 107 每日航线的第 ${card.legsReached} 航段坠落（共 ${card.legs} 段），答对 ${score}。`,
          }[locale];
    case "record":
      return {
        en: `I have answered ${count(card.answered)} Part 107 practice questions at ${pct}% accuracy.`,
        es: `He respondido ${count(card.answered)} preguntas de práctica de la Parte 107 con ${pct} % de precisión.`,
        zh: `我已答过 ${count(card.answered)} 道 Part 107 练习题，正确率 ${pct}%。`,
      }[locale];
  }
}

/** What the page and the preview card say about it. */
export function shareHeadline(card: ShareCard, locale: Locale = "en"): string {
  switch (card.kind) {
    case "quiz":
      return {
        en: `${card.correct}/${card.total} on a ${card.difficulty} Part 107 run`,
        es: `${card.correct}/${card.total} en una práctica de la Parte 107`,
        zh: `Part 107 练习：答对 ${card.correct}/${card.total}`,
      }[locale];
    case "exam":
      return {
        en: `${card.correct}/${card.total} on a Part 107 practice exam`,
        es: `${card.correct}/${card.total} en un examen de práctica de la Parte 107`,
        zh: `Part 107 模拟考试：答对 ${card.correct}/${card.total}`,
      }[locale];
    case "trail":
      return card.completed
        ? {
            en: `Arrived: ${card.legs} of ${card.legs} legs on the Part 107 trail`,
            es: `Llegó: ${card.legs} de ${card.legs} tramos en la ruta de la Parte 107`,
            zh: `已抵达：飞完 Part 107 每日航线全部 ${card.legs} 个航段`,
          }[locale]
        : {
            en: `Down on leg ${card.legsReached} of ${card.legs} on the Part 107 trail`,
            es: `Cayó en el tramo ${card.legsReached} de ${card.legs} en la ruta de la Parte 107`,
            zh: `在 Part 107 每日航线第 ${card.legsReached} 航段坠落（共 ${card.legs} 段）`,
          }[locale];
    case "record":
      return {
        en: `${percent(card)}% across ${count(card.answered)} Part 107 questions`,
        es: `${percent(card)} % en ${count(card.answered)} preguntas de la Parte 107`,
        zh: `${count(card.answered)} 道 Part 107 题目，正确率 ${percent(card)}%`,
      }[locale];
  }
}

export interface ShareStat {
  label: string;
  value: string;
  unit?: string;
  tone?: "go" | "abort";
}

/** The readouts, headline figure first. */
export function shareStats(
  card: ShareCard,
  locale: Locale = "en",
): ShareStat[] {
  const t = translator(locale);
  const accuracy: ShareStat = {
    label: t("Accuracy"),
    value: String(percent(card)),
    unit: "%",
    // 70% is the pass mark on the real knowledge test.
    tone: percent(card) >= 70 ? "go" : "abort",
  };

  switch (card.kind) {
    case "quiz":
      return [
        { label: t("Score"), value: `${card.correct} / ${card.total}` },
        accuracy,
        { label: t("Difficulty"), value: t(card.difficulty) },
      ];
    case "exam": {
      // On the count: 69.5% rounds to the pass mark without reaching it.
      const passed = card.correct * 100 >= 70 * card.total;
      return [
        { label: t("Score"), value: `${card.correct} / ${card.total}` },
        { ...accuracy, tone: passed ? "go" : "abort" },
        {
          label: t("Result"),
          value: t(passed ? "Pass" : "Fail"),
          tone: passed ? "go" : "abort",
        },
      ];
    }
    case "trail":
      return [
        { label: t("Reached"), value: `${card.legsReached} / ${card.legs}` },
        {
          label: t("Outcome"),
          value: t(card.completed ? "Arrived" : "Down"),
          tone: card.completed ? "go" : "abort",
        },
        { label: t("Correct"), value: `${card.correct} / ${card.total}` },
      ];
    case "record":
      return [
        accuracy,
        { label: t("Answered"), value: count(card.answered) },
        {
          label: t("Lifetime"),
          value: count(card.points),
          unit: "pts",
        },
      ];
  }
}

export function xShareUrl(text: string, url: string): string {
  return `https://x.com/intent/post?${new URLSearchParams({ text, url })}`;
}

export function redditShareUrl(title: string, url: string): string {
  return `https://www.reddit.com/submit?${new URLSearchParams({ url, title })}`;
}
