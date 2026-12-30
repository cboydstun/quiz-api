"use client";

import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { useSearchParams } from "next/navigation";
import {
  Alert,
  Button,
  buttonClass,
  Label,
  Panel,
  QuestionCard,
  Readout,
  Spinner,
  Status,
  Modal,
} from "@/components/ds";
import Link from "next/link";
import {
  CombinedGraphQLErrors,
  gql,
  type TypedDocumentNode,
} from "@apollo/client";
import { useMutation, useQuery } from "@apollo/client/react";
import { Offers } from "@/components/Offers";
import { MissedTopics } from "@/components/MissedTopics";
import { RunReview } from "@/components/RunReview";
import { PageIntro } from "@/components/PageIntro";
import { RUN_MAX } from "@/lib/share";
import { QUIZ_INTRO } from "@/lib/quiz-intro";
import { ShareScore } from "@/components/ShareScore";
import { trackEvent } from "@/lib/analytics";
import { setRunActive } from "@/lib/active-run";
import { GRADE_ANSWERS, SAVE_RUN, type GradedEntry } from "@/lib/grading";
import { useBankText, useLocale } from "@/lib/i18n/use-locale";
import { readPendingRuns, storePendingRun } from "@/lib/pending-run";
import {
  clearQuizSession,
  readQuizSession,
  saveQuizSession,
  type QuizSession,
} from "@/lib/quiz-session";
import { useScreenTop } from "@/lib/use-screen-top";
import { isSessionRefused, readToken, userIdOf } from "@/lib/token";
import { shareDomain } from "@/lib/share";
import type { QuizQuestion, User } from "@/types";

/**
 * Still asked for, but no longer a gate: a null `me` means the visitor is
 * signed out and their run is graded rather than recorded.
 */
const GET_CURRENT_USER: TypedDocumentNode<GetCurrentUserResult> = gql`
  query GetCurrentUser {
    me {
      id
      username
      email
      role
    }
  }
`;

/**
 * The run feed. Public and randomised, so this one document serves signed-in
 * and signed-out visitors alike — and neither is sent the answer key, which
 * the old `questions` query included on every item whether it was asked for
 * or not.
 */
const GET_RUN_QUESTIONS: TypedDocumentNode<
  GetRunQuestionsResult,
  GetRunQuestionsVars
> = gql`
  query SampleQuestions($limit: Int, $domain: String) {
    sampleQuestions(limit: $limit, domain: $domain) {
      id
      prompt
      questionText
      answers
      hint
      points
      domain
    }
  }
`;

/** The same shape, drawn from what this account last got wrong. */
const GET_MISSED_QUESTIONS: TypedDocumentNode<
  { missedQuestions: QuizQuestion[] | null },
  { limit: number }
> = gql`
  query MissedQuestions($limit: Int) {
    missedQuestions(limit: $limit) {
      id
      prompt
      questionText
      answers
      hint
      points
      domain
    }
  }
`;

interface GetCurrentUserResult {
  me: User | null;
}

interface GetRunQuestionsResult {
  sampleQuestions: QuizQuestion[] | null;
}
interface GetRunQuestionsVars {
  limit: number;
  domain: string | null;
}

type Difficulty = "EASY" | "MEDIUM" | "HARD";
type QuestionCount = 10 | 20 | 50 | 100 | 200 | "infinite";

const SECONDS_PER_QUESTION: Record<Difficulty, number | null> = {
  EASY: null,
  MEDIUM: 60,
  HARD: 30,
};

/**
 * Keyed on the address: `/quiz` and `/quiz?set=missed` are one page to Next,
 * which keeps its state, so following a link from one to the other mid-run
 * would leave the answers so far against a different set of questions.
 */
export default function QuizPage() {
  return <QuizRun key={useSearchParams().toString()} />;
}

function QuizRun() {
  /**
   * ?domain=Weather sources narrows the run. This is what the profile's
   * accuracy bars and the flash-card deck link to: seeing that a domain is
   * weak is only useful if there is a way to act on it from there.
   */
  const { t, name, path, errorText } = useLocale();
  const { ready, bankText, original, toggleOriginal } = useBankText();
  const searchParams = useSearchParams();
  const domainFilter = searchParams.get("domain");
  /** ?set=missed, from the profile: only what this account last got wrong. */
  const missedOnly = searchParams.get("set") === "missed";

  const [difficulty, setDifficulty] = useState<Difficulty | null>(null);
  const [questionCount, setQuestionCount] = useState<QuestionCount>(10);
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [userAnswers, setUserAnswers] = useState<{ [key: string]: string }>({});
  const [quizSubmitted, setQuizSubmitted] = useState(false);
  const [quizScore, setQuizScore] = useState<{
    score: number;
    totalQuestions: number;
    breakdown: GradedEntry[];
    /** On their record, as opposed to graded and no more. */
    recorded: boolean;
    /** Not recorded, but kept in this tab for when somebody signs in. */
    held: boolean;
  } | null>(null);
  /** Answers the server has, from a submission whose grading then failed. */
  const [recorded, setRecorded] = useState<Record<string, string>>({});
  const [timeRemaining, setTimeRemaining] = useState<number | null>(null);
  const [showHint, setShowHint] = useState(false);
  const [showQuitConfirmation, setShowQuitConfirmation] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  /** Questions to use in place of the feed: a retry, or a run taken up again. */
  const [dealt, setDealt] = useState<Pick<
    QuizSession,
    "questions" | "retry" | "missed" | "domain"
  > | null>(null);
  /** A run this tab still has from before. */
  const [unfinished, setUnfinished] = useState<QuizSession | null>(null);

  // No redirect. The landing page offers this run without an account and now
  // it genuinely works without one: an anonymous visitor plays, is graded, and
  // is asked to sign in at the results screen — where there is finally
  // something worth signing in for. `me` failing just means "signed out".
  const { loading: userLoading, data: userData } = useQuery(GET_CURRENT_USER);
  const currentUser = userData?.me ?? null;

  const limit = questionCount === "infinite" ? RUN_MAX : questionCount;
  const sample = useQuery(GET_RUN_QUESTIONS, {
    variables: { limit, domain: domainFilter },
    skip: missedOnly,
  });
  const missed = useQuery(GET_MISSED_QUESTIONS, {
    variables: { limit },
    skip: !missedOnly || !currentUser,
  });
  const feed = missedOnly ? missed : sample;
  const waiting = userLoading || (!dealt && feed.loading) || !ready;
  const served = missedOnly
    ? missed.data?.missedQuestions
    : sample.data?.sampleQuestions;
  // Questions are on screen and not yet handed in.
  const running = difficulty !== null && !quizSubmitted;
  useScreenTop(running ? null : quizSubmitted ? "results" : "setup");
  useEffect(() => {
    setRunActive(running);
    return () => setRunActive(false);
  }, [running]);

  const [saveRun] = useMutation(SAVE_RUN);
  const [gradeAnswers] = useMutation(GRADE_ANSWERS);

  // The server already applied the limit and the random order — no slicing
  // here. Slicing a createdAt-ordered bank client-side is exactly what made
  // every run identical. `dealt` overrides the feed when the user chooses
  // to re-run only what they missed, which needs the same questions rather
  // than a fresh random draw.
  const questions = useMemo(
    () => dealt?.questions ?? served ?? [],
    [dealt, served],
  );

  const resetTimer = useCallback(() => {
    setTimeRemaining(difficulty ? SECONDS_PER_QUESTION[difficulty] : null);
  }, [difficulty]);

  // A second press, or the clock reaching zero, while the run is on its way.
  const inFlight = useRef(false);
  const [submitting, setSubmitting] = useState(false);
  /** One per run, so a run sent again after a failure is not counted twice. */
  const runId = useRef<string | null>(null);

  /** Whose run it is. Null until somebody signs in. */
  const runOwner = useRef<string | null>(null);

  // A run taken up again is what it was, not what the address asks for.
  const domain = dealt ? dealt.domain : domainFilter;
  const reviewing = dealt ? dealt.missed : missedOnly;
  const userId = currentUser?.id ?? null;
  useEffect(() => {
    if (!difficulty || quizSubmitted || waiting || questions.length === 0)
      return;
    runOwner.current ??= userId;
    // They have signed out, and the page has yet to follow. Written back, the
    // run would be offered to the next person in this tab.
    if (runOwner.current !== userId) return;
    runId.current ??= crypto.randomUUID();
    saveQuizSession({
      runId: runId.current,
      userId,
      difficulty,
      questionCount,
      questions,
      retry: dealt?.retry ?? false,
      missed: reviewing,
      domain,
      answers: userAnswers,
      recorded,
      index: currentQuestionIndex,
    });
  }, [
    difficulty,
    quizSubmitted,
    waiting,
    questions,
    userId,
    questionCount,
    dealt,
    reviewing,
    domain,
    userAnswers,
    recorded,
    currentQuestionIndex,
  ]);

  // Offered on the setup screen rather than taken up unasked: a timed run
  // would start its clock before anybody was looking. The token says whose it
  // may be before `me` has answered: until then a new run could be started over
  // the top of this one.
  useEffect(() => {
    if (!difficulty)
      setUnfinished(readQuizSession(userId ?? userIdOf(readToken())));
  }, [difficulty, userId]);

  const handleResume = () => {
    const session = unfinished;
    if (!session) return;
    runId.current = session.runId;
    runOwner.current = session.userId;
    setRecorded(session.recorded ?? {});
    setDealt(session);
    setQuestionCount(session.questionCount as QuestionCount);
    setUserAnswers(session.answers);
    setCurrentQuestionIndex(session.index);
    setTimeRemaining(SECONDS_PER_QUESTION[session.difficulty]);
    setDifficulty(session.difficulty);
  };

  const handleSubmitQuiz = useCallback(async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    setSubmitting(true);
    setTimeRemaining(null);
    setNotice(null);
    // It is on its way, so it can no longer be called off.
    setShowQuitConfirmation(false);
    const totalQuestions = questions.length;
    const answers = Object.entries(userAnswers).map(
      ([questionId, selectedAnswer]) => ({ questionId, selectedAnswer }),
    );

    let saving = false;
    try {
      // Recorded before it is graded: grading sends the right answers.
      // Their session may have run out in another tab since the page loaded.
      const signedIn = Boolean(currentUser && readToken());
      if (signedIn && answers.length > 0) {
        runId.current ??= crypto.randomUUID();
        saving = true;
        const saved = await saveRun({
          variables: { input: { runId: runId.current, answers, trail: null } },
        });
        // errorPolicy is "all", so a refusal resolves with the data null.
        if (!saved.data?.saveRun) throw saved.error;
        saving = false;
        setRecorded(userAnswers);
      }
      const graded = await gradeAnswers({ variables: { answers } });
      const breakdown = graded.data?.gradeAnswers;
      if (!breakdown) throw graded.error;
      const sentAs = runId.current ?? undefined;
      runId.current = null;
      if (sentAs) clearQuizSession(sentAs);
      // Held in this tab in case they sign up. Not a retry of theirs: its
      // answers had just been on screen, so the run it came from is the one to
      // keep. Somebody whose session ran out would have had either recorded.
      const held =
        !signedIn &&
        answers.length > 0 &&
        (!dealt?.retry ||
          (currentUser !== null &&
            !readPendingRuns().some((run) => run.kind === "quiz")));
      if (held)
        storePendingRun(
          { kind: "quiz", answers },
          currentUser?.id ?? null,
          sentAs,
        );

      const score = breakdown.filter((entry) => entry.isCorrect).length;

      setQuizSubmitted(true);
      setQuizScore({
        score,
        totalQuestions,
        breakdown,
        recorded: signedIn,
        held,
      });
      trackEvent("quiz_complete", {
        signed_in: signedIn,
        difficulty,
        items: totalQuestions,
        score,
      });
      if (!signedIn) trackEvent("quiz_signup_prompt");
    } catch (err) {
      console.error("Error submitting quiz:", err);
      // No answer from the server: it may have recorded these, and it keeps the
      // first it was sent. Anything else graded would not match the record.
      if (saving && !CombinedGraphQLErrors.is(err)) setRecorded(userAnswers);
      // They are on their way to /login, and this page goes with its answers.
      if (
        currentUser &&
        runId.current &&
        err instanceof Error &&
        isSessionRefused(err.message)
      ) {
        storePendingRun(
          { kind: "quiz", answers },
          currentUser.id,
          runId.current,
        );
        clearQuizSession(runId.current);
      }
      setNotice(
        errorText(err, "There was an error submitting your run. Try again."),
      );
    } finally {
      inFlight.current = false;
      setSubmitting(false);
    }
  }, [
    questions.length,
    userAnswers,
    saveRun,
    gradeAnswers,
    currentUser,
    difficulty,
    dealt,
    errorText,
  ]);

  // Moves to the next question (or submits) without requiring an answer.
  // Used by Skip and by the timer, which must never leave the quiz stuck.
  const advanceQuestion = useCallback(() => {
    if (questions.length === 0) return;

    if (currentQuestionIndex < questions.length - 1) {
      setCurrentQuestionIndex((prev) => prev + 1);
      setShowHint(false);
      resetTimer();
    } else {
      setTimeRemaining(null);
      handleSubmitQuiz();
    }
  }, [currentQuestionIndex, questions.length, resetTimer, handleSubmitQuiz]);

  const handleNextQuestion = useCallback(() => {
    if (questions.length === 0) return;

    const currentQuestionId = questions[currentQuestionIndex]?.id;
    if (currentQuestionId && userAnswers[currentQuestionId]) {
      setNotice(null);
      advanceQuestion();
    } else {
      setNotice(
        t("Please select an answer before moving to the next question."),
      );
    }
  }, [currentQuestionIndex, questions, userAnswers, advanceQuestion, t]);

  // One interval per question, not one per second. Keyed on the question index
  // so the countdown restarts when the question changes, and reads the latest
  // value through the functional updater instead of a `timeRemaining` dep.
  const isTimedRound =
    difficulty !== null && SECONDS_PER_QUESTION[difficulty] !== null;
  useEffect(() => {
    if (!isTimedRound || quizSubmitted || waiting) return;

    const timer = setInterval(() => {
      setTimeRemaining((prevTime) =>
        prevTime === null ? null : Math.max(0, prevTime - 1),
      );
    }, 1000);

    return () => clearInterval(timer);
  }, [isTimedRound, currentQuestionIndex, quizSubmitted, waiting]);

  // Time up: advance regardless of whether the question was answered. The ref
  // latch keeps a single zero-crossing from advancing more than once.
  const timeoutHandledRef = useRef(false);
  useEffect(() => {
    if (timeRemaining === null || timeRemaining > 0) {
      timeoutHandledRef.current = false;
      return;
    }
    if (quizSubmitted || timeoutHandledRef.current) return;
    timeoutHandledRef.current = true;
    advanceQuestion();
  }, [timeRemaining, quizSubmitted, advanceQuestion]);

  // Shown with every reason there is nothing to start: a kept run has its own
  // questions.
  const resumeOffer = unfinished && (
    <Alert tone="info" className="mb-8">
      <span className="flex flex-wrap items-center gap-x-4 gap-y-2">
        {t(
          "You have a run in progress: item {n} of {total}. Starting another replaces it.",
          { n: unfinished.index + 1, total: unfinished.questions.length },
        )}
        <Button size="sm" onClick={handleResume}>
          {t("Resume")}
        </Button>
      </span>
    </Alert>
  );

  // Choosing a run needs none of it, so the choice is not kept waiting.
  if (waiting && (missedOnly || difficulty))
    return <Spinner label={t("Loading bank")} />;

  if (missedOnly && !currentUser)
    return (
      <MissedNotice
        text={t("Sign in to review the questions you have missed.")}
      >
        <Link
          href={path("/login")}
          className={buttonClass({ variant: "signal", size: "md" })}
        >
          {t("Sign In")}
        </Link>
      </MissedNotice>
    );

  if (feed.error && !waiting && !dealt)
    return (
      <div className="mx-auto max-w-mid px-4 sm:px-8 py-16">
        {resumeOffer}
        <Alert tone="abort">
          {t("Error loading questions. Please try again later.")}
        </Alert>
      </div>
    );

  if (missedOnly && questions.length === 0)
    return (
      <MissedNotice
        text={t(
          "Nothing to review. Every question you have answered, you got right the last time.",
        )}
        above={resumeOffer}
      >
        <Link
          href={path("/quiz")}
          className={buttonClass({ variant: "signal", size: "md" })}
        >
          {t("Start a Run")}
        </Link>
      </MissedNotice>
    );

  // An empty bank used to render `null`: a blank white page with no
  // explanation, on the app's main route.
  if (questions.length === 0 && !waiting)
    return (
      <div className="mx-auto max-w-mid px-4 py-16 sm:px-8">
        {resumeOffer}
        <Alert tone="caution" kicker={t("EMPTY")}>
          {domainFilter
            ? t("No questions are classified under {domain} yet.", {
                domain: name(domainFilter),
              })
            : t("No questions are available yet. Check back shortly.")}
        </Alert>
      </div>
    );

  const handleDifficultySelection = (selectedDifficulty: Difficulty) => {
    setDifficulty(selectedDifficulty);
    setTimeRemaining(SECONDS_PER_QUESTION[selectedDifficulty]);
    trackEvent("quiz_start", {
      signed_in: Boolean(currentUser),
      difficulty: selectedDifficulty,
      items: questionCount,
    });
  };

  const handleQuestionCountSelection = (count: QuestionCount) => {
    setQuestionCount(count);
  };

  const handleAnswerSelection = (questionId: string, answer: string) => {
    // What was sent is what will be graded.
    if (submitting) return;
    if (recorded[questionId]) {
      setNotice(
        t("This answer has already been sent. Submit again to see your score."),
      );
      return;
    }
    setNotice(null);
    setUserAnswers((prev) => ({ ...prev, [questionId]: answer }));
  };

  const handleSkipQuestion = () => {
    setNotice(null);
    advanceQuestion();
  };

  const handlePreviousQuestion = () => {
    if (currentQuestionIndex > 0) {
      setNotice(null);
      setCurrentQuestionIndex((prev) => prev - 1);
      setShowHint(false);
      resetTimer();
    }
  };

  const handleQuit = () => {
    setShowQuitConfirmation(true);
  };

  /**
   * Re-runs only the items that were missed or skipped, on the same questions
   * rather than a fresh draw. Getting a wrong answer explained and then being
   * offered nothing but "New Run" is where the loop used to end.
   */
  const handleRetryMissed = () => {
    const missed = questions.filter((question) => {
      const entry = quizScore?.breakdown.find(
        (b) => b.questionId === question.id,
      );
      return !entry || !entry.isCorrect;
    });
    if (missed.length === 0) return;

    setDealt({ questions: missed, retry: true, missed: reviewing, domain });
    setCurrentQuestionIndex(0);
    setUserAnswers({});
    setRecorded({});
    setQuizSubmitted(false);
    setQuizScore(null);
    setShowHint(false);
    setNotice(null);
    resetTimer();
    trackEvent("quiz_start", {
      signed_in: Boolean(currentUser),
      difficulty,
      items: missed.length,
      retry: true,
    });
  };

  const resetQuiz = () => {
    setDifficulty(null);
    setCurrentQuestionIndex(0);
    setUserAnswers({});
    setQuizSubmitted(false);
    setQuizScore(null);
    setTimeRemaining(null);
    setShowHint(false);
    setNotice(null);
    setDealt(null);
    setRecorded({});
    runOwner.current = null;
    // Else the next run would be taken for this one, and not recorded.
    runId.current = null;
    clearQuizSession();
    // The variables have not changed, so nothing would refetch on its own and
    // "New Run" would deal the same hand again.
    feed
      .refetch()
      .catch((err) => console.error("Error loading a new run:", err));
  };

  const confirmQuit = () => {
    resetQuiz();
    setShowQuitConfirmation(false);
  };

  const LEVELS: {
    level: Difficulty;
    tone: "go" | "caution" | "abort";
    clock: string;
    detail: string;
  }[] = [
    {
      level: "EASY",
      tone: "go",
      clock: t("No clock"),
      detail: t(
        "Open book: the source passage is shown with each question. Hint available on request.",
      ),
    },
    {
      level: "MEDIUM",
      tone: "caution",
      clock: t("60s / item"),
      detail: t("Question and answers only. Hint available on request."),
    },
    {
      level: "HARD",
      tone: "abort",
      clock: t("30s / item"),
      detail: t("Question and answers only. No hint."),
    },
  ];

  const COUNTS: QuestionCount[] = [10, 20, 50, 100, 200, "infinite"];

  const renderRunConfiguration = () => (
    <div className="mx-auto max-w-mid px-4 sm:px-8 py-16">
      <PageIntro
        {...QUIZ_INTRO}
        {...(missedOnly && {
          title: "Review your mistakes",
          body: "The questions you got wrong the last time you answered them.",
        })}
      />

      {resumeOffer}

      <Panel
        label={t("Item Count")}
        meta={questionCount === "infinite" ? t("ALL") : String(questionCount)}
        padding="md"
        className="mb-px"
      >
        <div className="flex flex-wrap gap-2">
          {COUNTS.map((count) => (
            <Button
              key={String(count)}
              variant="outline"
              size="sm"
              selected={questionCount === count}
              onClick={() => handleQuestionCountSelection(count)}
            >
              {count === "infinite" ? t("All") : count}
            </Button>
          ))}
        </div>
      </Panel>

      <Panel label={t("Difficulty")} padding="none">
        <div className="grid gap-px bg-line-hairline md:grid-cols-3">
          {LEVELS.map((level) => (
            <div key={level.level} className="bg-ink-800 p-5">
              <Status tone={level.tone} filled>
                {t(level.level)}
              </Status>
              <div className="mt-4 mb-2 font-mono text-3xs uppercase tracking-label text-mute-400">
                {level.clock}
              </div>
              <p className="m-0 mb-5 text-sm leading-normal text-mute-500">
                {level.detail}
              </p>
              {/*
                The button is named for the level rather than a generic
                "Select" — three buttons all reading "Select" are ambiguous to
                a screen reader, and the test suite addresses them by name.
              */}
              <Button
                variant={level.tone}
                size="sm"
                fullWidth
                onClick={() => handleDifficultySelection(level.level)}
              >
                {t(level.level)}
              </Button>
            </div>
          ))}
        </div>
      </Panel>
    </div>
  );

  const renderRunComplete = () => {
    const score = quizScore?.score ?? 0;
    const total = quizScore?.totalQuestions ?? 0;
    const accuracy = total ? Math.round((score / total) * 100) : 0;
    // Skipped counts as missed here: an item you did not attempt is one you
    // have no evidence of knowing.
    const missedCount = questions.filter((question) => {
      const entry = quizScore?.breakdown.find(
        (b) => b.questionId === question.id,
      );
      return !entry || !entry.isCorrect;
    }).length;
    const points = questions.reduce((sum, question) => {
      const entry = quizScore?.breakdown.find(
        (b) => b.questionId === question.id,
      );
      return entry?.isCorrect ? sum + question.points : sum;
    }, 0);

    return (
      <div className="mx-auto max-w-mid px-4 sm:px-8 py-16">
        <h1 className="sr-only">{t("Run Complete")}</h1>
        <Panel
          label={t("Run Complete")}
          tag="///"
          meta={difficulty ? t(difficulty) : undefined}
          padding="none"
        >
          <div className="grid grid-cols-1 gap-px border-b border-line-hairline bg-line-hairline sm:grid-cols-3">
            <div className="bg-ink-800">
              <Readout label={t("Score")} value={`${score} / ${total}`} />
            </div>
            <div className="bg-ink-800">
              <Readout
                label={t("Accuracy")}
                value={accuracy}
                unit="%"
                tone={accuracy >= 70 ? "go" : "abort"}
              />
            </div>
            <div className="bg-ink-800">
              <Readout label={t("Points")} value={points} unit={t("pts")} />
            </div>
          </div>

          {/* Not for a retry: its answers were on this screen a minute ago, so
              the score would claim more than it shows. Reviewing mistakes is
              the same case. */}
          {difficulty && !dealt?.retry && !reviewing && (
            <ShareScore
              className="border-b border-line-hairline"
              card={{
                kind: "quiz",
                correct: score,
                total,
                difficulty,
                ...shareDomain(domain),
              }}
            />
          )}

          <MissedTopics
            questions={questions}
            breakdown={quizScore?.breakdown ?? []}
            className="border-b border-line-hairline p-5"
          />

          <RunReview
            questions={questions}
            breakdown={quizScore?.breakdown ?? []}
            chosen={userAnswers}
          />

          {/*
            The wall, placed here rather than at the door. A visitor who has
            just finished a run and been given a real score has a reason to
            keep the result; one who has seen nothing yet does not.
          */}
          {!quizScore?.recorded && (
            <div className="border-t border-line-hairline bg-ink-700 px-5 py-6">
              <Label tag="///" className="mb-3">
                {t("Not Recorded")}
              </Label>
              <p className="m-0 mb-5 max-w-[52ch] text-sm leading-normal text-mute-400">
                {t(
                  dealt?.retry && !quizScore?.held
                    ? "A retry is not saved, but the run it came from can be."
                    : "This run was graded but not saved.",
                )}{" "}
                {t(
                  "Create an account or sign in from this tab to add it to your record, track accuracy by domain, and appear in the standings.",
                )}
              </p>
              <div className="flex flex-wrap gap-2">
                <Link
                  href={path("/register")}
                  className={buttonClass({ variant: "signal", size: "md" })}
                >
                  {t("Create Free Account")}
                </Link>
                <Link
                  href={path("/login")}
                  className={buttonClass({ variant: "outline", size: "md" })}
                >
                  {t("Sign In")}
                </Link>
              </div>
            </div>
          )}

          <div className="flex flex-wrap gap-2 border-t border-line-hairline px-5 py-4">
            {missedCount > 0 && (
              <Button variant="signal" size="md" onClick={handleRetryMissed}>
                {t("Retry {n} Missed", { n: missedCount })}
              </Button>
            )}
            <Button
              variant={missedCount > 0 ? "outline" : "signal"}
              size="md"
              onClick={resetQuiz}
            >
              {t("New Run")}
            </Button>
            {quizScore?.recorded && (
              <Link
                href={path("/profile")}
                className={buttonClass({ variant: "ghost", size: "md" })}
              >
                {t("View Record")}
              </Link>
            )}
          </div>
        </Panel>
        <Offers
          placement="quiz_results"
          passed={accuracy >= 70}
          className="mt-8"
        />
      </div>
    );
  };

  const renderQuestion = () => {
    const question = questions[currentQuestionIndex];
    if (!question) return null;

    const isLast = currentQuestionIndex === questions.length - 1;
    const isAnswered = Boolean(userAnswers[question.id]);
    const tone =
      difficulty === "EASY"
        ? "go"
        : difficulty === "MEDIUM"
          ? "caution"
          : "abort";

    return (
      <div className="mx-auto max-w-mid px-4 sm:px-8 py-16">
        <h1 className="sr-only">
          {t(reviewing ? "Review your mistakes" : "Part 107 practice run")}
        </h1>
        <div className="mb-6 flex items-center justify-between gap-4">
          <Label tag="///">
            {t("{name} · {difficulty} run · {count} items", {
              name: currentUser?.username ?? t("Guest"),
              difficulty: difficulty ? t(difficulty) : "",
              count: questions.length,
            })}
            {reviewing
              ? ` · ${t("Mistakes")}`
              : domain
                ? ` · ${name(domain)}`
                : ""}
          </Label>
          {difficulty && (
            <Status tone={tone} filled>
              {t(difficulty)}
            </Status>
          )}
        </div>

        {notice && (
          <div className="mb-6">
            <Alert
              tone="caution"
              kicker={t("NOTICE")}
              onDismiss={() => setNotice(null)}
            >
              {notice}
            </Alert>
          </div>
        )}

        <QuestionCard
          label={t("Evaluation")}
          index={currentQuestionIndex + 1}
          total={questions.length}
          points={question.points}
          timeRemaining={timeRemaining}
          // Open book only: over a third of these passages state the answer.
          prompt={difficulty === "EASY" ? bankText(question.prompt) : undefined}
          questionText={bankText(question.questionText)}
          answers={question.answers}
          answerText={bankText}
          original={original}
          onToggleOriginal={toggleOriginal}
          selected={userAnswers[question.id]}
          onSelect={(answer) => handleAnswerSelection(question.id, answer)}
          onEnter={
            isAnswered && !isLast && !submitting
              ? handleNextQuestion
              : undefined
          }
          footer={
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Button
                variant="ghost"
                size="sm"
                disabled={currentQuestionIndex === 0 || submitting}
                onClick={handlePreviousQuestion}
              >
                {t("Previous")}
              </Button>
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={submitting}
                  onClick={handleQuit}
                >
                  {t("Abort")}
                </Button>
                {!isLast && (
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={submitting}
                    onClick={handleSkipQuestion}
                  >
                    {t("Skip")}
                  </Button>
                )}
                <Button
                  variant="signal"
                  size="sm"
                  disabled={!isAnswered || submitting}
                  onClick={isLast ? handleSubmitQuiz : handleNextQuestion}
                >
                  {t(isLast ? "Submit Run" : "Next")}
                </Button>
              </div>
            </div>
          }
        >
          {difficulty !== "HARD" && question.hint && (
            <div>
              <Button
                variant="caution"
                size="sm"
                onClick={() => setShowHint(!showHint)}
              >
                {t(showHint ? "Hide Hint" : "Show Hint")}
              </Button>
              {showHint && (
                <div className="mt-4">
                  <Alert tone="caution" kicker={t("HINT")}>
                    <span lang={original ? "en" : undefined}>
                      {bankText(question.hint)}
                    </span>
                  </Alert>
                </div>
              )}
            </div>
          )}
        </QuestionCard>

        <Modal
          open={showQuitConfirmation}
          label={t("Confirm")}
          title={t("Abort this run?")}
          onDismiss={() => setShowQuitConfirmation(false)}
          actions={
            <>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setShowQuitConfirmation(false)}
              >
                {t("Cancel")}
              </Button>
              <Button variant="abort" size="sm" onClick={confirmQuit}>
                {t("Abort Run")}
              </Button>
            </>
          }
        >
          {t(
            Object.keys(recorded).length > 0
              ? "The answers you have already sent may stay on your record."
              : "Progress for this run will not be recorded.",
          )}
        </Modal>
      </div>
    );
  };

  if (!difficulty || !questionCount) return renderRunConfiguration();
  if (quizSubmitted) return renderRunComplete();
  return renderQuestion();
}

function MissedNotice({
  text,
  above,
  children,
}: {
  text: string;
  above?: React.ReactNode;
  children: React.ReactNode;
}) {
  const { t } = useLocale();
  return (
    <div className="mx-auto max-w-mid px-4 py-16 sm:px-8">
      {above}
      <h1 className="m-0 mb-4 text-2xl font-medium tracking-tight text-bone-100">
        {t("Review your mistakes")}
      </h1>
      <p className="m-0 mb-8 max-w-[52ch] text-sm leading-normal text-mute-400">
        {text}
      </p>
      {children}
    </div>
  );
}
