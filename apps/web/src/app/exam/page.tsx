"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import Link from "next/link";
import { gql, type TypedDocumentNode } from "@apollo/client";
import { useLazyQuery, useMutation } from "@apollo/client/react";
import {
  Alert,
  Button,
  buttonClass,
  Label,
  Modal,
  Panel,
  QuestionCard,
  Readout,
  Spinner,
} from "@/components/ds";
import { Offers } from "@/components/Offers";
import { MissedTopics } from "@/components/MissedTopics";
import { RunReview } from "@/components/RunReview";
import { ShareScore } from "@/components/ShareScore";
import { useAuth } from "@/contexts/AuthContext";
import { trackEvent } from "@/lib/analytics";
import {
  answersToGrade,
  clearExam,
  EXAM_MIX,
  examAnswers,
  examSnapshot,
  formatClock,
  parseExam,
  saveExam,
  scoreByArea,
  secondsLeft,
  subscribeExam,
  tokenUserId,
  type ExamQuestion,
  type ExamSession,
} from "@/lib/exam-session";
import { GRADE_ANSWERS, SAVE_RUN } from "@/lib/grading";
import { useBankText, useLocale } from "@/lib/i18n/use-locale";
import { storePendingRun } from "@/lib/pending-run";
import { useHydrated } from "@/lib/use-hydrated";
import { useScreenTop } from "@/lib/use-screen-top";

const PRACTICE_EXAM: TypedDocumentNode<{
  practiceExam: {
    minutes: number;
    passPercent: number;
    standIns: number;
    questions: ExamQuestion[];
  } | null;
}> = gql`
  query PracticeExam {
    practiceExam {
      minutes
      passPercent
      standIns
      questions {
        id
        questionText
        answers
        points
        area
        domain
      }
    }
  }
`;

const AREA_ORDER = EXAM_MIX.map((row) => row.area);
const LAST_MINUTES = 10 * 60;
/** Not `disabled`, which would drop keyboard focus on reaching either end. */
const END_OF_LIST = "aria-disabled:cursor-not-allowed aria-disabled:opacity-40";

type GradedExam = ExamSession & Required<Pick<ExamSession, "result">>;

export default function ExamPage() {
  const stored = useSyncExternalStore(subscribeExam, examSnapshot, () => null);
  const exam = useMemo(() => parseExam(stored), [stored]);
  const { user } = useAuth();

  // Left in this tab by somebody else.
  const foreign = Boolean(user && exam?.userId && exam.userId !== user.id);
  useEffect(() => {
    if (foreign) clearExam();
  }, [foreign]);

  // The stored exam cannot be read while the page hydrates.
  const hydrated = useHydrated();
  useScreenTop(
    !hydrated ? undefined : exam?.result ? "results" : exam ? null : "briefing",
  );

  if (!exam || foreign) return <Briefing />;
  if (exam.result) return <Results exam={exam as GradedExam} />;
  return <Sitting exam={exam} />;
}

function Briefing() {
  const [loadExam, { loading }] = useLazyQuery(PRACTICE_EXAM, {
    fetchPolicy: "network-only",
  });
  const [error, setError] = useState<string | null>(null);
  const { user } = useAuth();
  const { t, errorText } = useLocale();

  const start = async () => {
    setError(null);
    try {
      const result = await loadExam();
      const drawn = result.data?.practiceExam;
      if (!drawn) throw result.error;
      if (drawn.questions.length === 0) {
        setError(t("No questions are available yet. Check back shortly."));
        return;
      }
      saveExam({
        runId: crypto.randomUUID(),
        startedAt: Date.now(),
        minutes: drawn.minutes,
        passPercent: drawn.passPercent,
        standIns: drawn.standIns,
        questions: drawn.questions,
        answers: {},
        flagged: [],
        index: 0,
        userId: user?.id ?? null,
      });
      window.scrollTo(0, 0);
      trackEvent("exam_start", { signed_in: Boolean(user) });
    } catch (err) {
      console.error("Error loading the exam:", err);
      setError(errorText(err, "The exam could not be loaded. Try again."));
    }
  };

  return (
    <div className="mx-auto max-w-mid px-4 py-16 sm:px-8">
      <Label tag="///" className="mb-6">
        {t("Practice Exam")}
      </Label>
      <h1 className="m-0 mb-4 text-2xl font-medium tracking-tight text-bone-100">
        {t("Full-length Part 107 practice exam")}
      </h1>
      <p className="m-0 mb-10 max-w-[62ch] text-sm leading-normal text-mute-400">
        {t(
          "The same length, clock, pass mark and topic mix as the FAA knowledge test. No hints. Every miss is explained at the end.",
        )}
      </p>

      {error && (
        <div className="mb-6">
          <Alert tone="abort" onDismiss={() => setError(null)}>
            {error}
          </Alert>
        </div>
      )}

      <div className="mb-px grid grid-cols-1 gap-px border border-line-hairline bg-line-hairline sm:grid-cols-3">
        <div className="bg-ink-800">
          <Readout label={t("Questions")} value={60} />
        </div>
        <div className="bg-ink-800">
          <Readout label={t("Time")} value={120} unit="min" />
        </div>
        <div className="bg-ink-800">
          <Readout label={t("To Pass")} value={70} unit="%" />
        </div>
      </div>

      <Panel label={t("Topic Mix")} padding="md">
        <ul className="m-0 flex list-none flex-col gap-3 p-0">
          {EXAM_MIX.map((row) => (
            <li key={row.area} className="flex justify-between gap-4 text-sm">
              <span className="text-mute-400">{t(row.area)}</span>
              <span className="font-mono text-xs tracking-mono text-bone-100">
                {row.items}
              </span>
            </li>
          ))}
        </ul>
      </Panel>

      <ul className="my-8 flex max-w-[62ch] list-disc flex-col gap-2 pl-5 text-sm leading-normal text-mute-400">
        <li>{t("Answer in any order, and flag questions to come back to.")}</li>
        <li>{t("A question left blank counts as wrong.")}</li>
        <li>
          {t(
            "The clock does not stop. If you refresh this page, the exam is still here. If you close the tab, it is gone.",
          )}
        </li>
        <li>
          {t(
            "If you are signed in, questions you have not seen come first, so a second exam is mostly new.",
          )}
        </li>
      </ul>

      <Button variant="signal" size="lg" disabled={loading} onClick={start}>
        {t(loading ? "Loading" : "Start Exam")}
      </Button>

      <p className="mt-10 mb-0 max-w-[62ch] text-xs leading-normal text-mute-500">
        {t(
          "This is practice, not an FAA test, and the questions are not from one. The real test also has 5 unscored questions, and questions with chart images on screen. Length, time, pass mark and mix are from the FAA test provider's bulletin of September 29, 2025.",
        )}
      </p>
    </div>
  );
}

function Sitting({ exam }: { exam: ExamSession }) {
  const [now, setNow] = useState(() => Date.now());
  const [confirming, setConfirming] = useState<"submit" | "abandon" | null>(
    null,
  );
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [gradeAnswers] = useMutation(GRADE_ANSWERS);
  const { user, loading: userLoading } = useAuth();
  const { t, errorText } = useLocale();
  const { ready, bankText, original, toggleOriginal } = useBankText();

  const { questions, answers, flagged, index } = exam;
  const question = questions[index]!;
  const left = secondsLeft(exam, now);
  const expired = left === 0;
  const unanswered = questions.filter((q) => !answers[q.id]).length;

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  // The clock can run out while a submission is already on its way.
  const inFlight = useRef(false);
  const submit = useCallback(
    async (timedOut: boolean) => {
      if (inFlight.current) return;
      inFlight.current = true;
      setConfirming(null);
      setError(null);
      setSubmitting(true);
      try {
        const reply = await gradeAnswers({
          variables: { answers: answersToGrade(exam) },
        });
        const breakdown = reply.data?.gradeAnswers;
        if (!breakdown) throw reply.error;

        // Signed out in the meantime, which threw the exam away. Putting it
        // back would show it to whoever comes next.
        if (parseExam(examSnapshot())?.runId !== exam.runId) return;

        trackEvent("exam_complete", {
          signed_in: Boolean(user),
          score: breakdown.filter((entry) => entry.isCorrect).length,
          items: exam.questions.length,
          timed_out: timedOut,
        });
        saveExam({
          ...exam,
          userId: exam.userId ?? user?.id ?? null,
          result: { breakdown, timedOut, recorded: null },
        });
        window.scrollTo(0, 0);
      } catch (err) {
        console.error("Error submitting the exam:", err);
        setError(
          errorText(
            err,
            "The exam could not be graded. Your answers are still here. Try again.",
          ),
        );
        setSubmitting(false);
      } finally {
        inFlight.current = false;
      }
    },
    [exam, gradeAnswers, errorText, user],
  );

  // Once. A failure leaves the exam on screen with a button to try again. Not
  // before it is known who is signed in, or it would be held as nobody's.
  const timeUp = useRef(false);
  useEffect(() => {
    if (!expired || userLoading || timeUp.current) return;
    timeUp.current = true;
    void submit(true);
  }, [expired, submit, userLoading]);

  const last = questions.length - 1;
  const goTo = (next: number) => {
    if (submitting || next < 0 || next > last) return;
    saveExam({ ...exam, index: next });
  };
  const choose = (answer: string) => {
    if (expired || submitting) return;
    saveExam({ ...exam, answers: { ...answers, [question.id]: answer } });
  };
  const isFlagged = flagged.includes(question.id);
  const toggleFlag = () => {
    if (submitting) return;
    saveExam({
      ...exam,
      flagged: isFlagged
        ? flagged.filter((id) => id !== question.id)
        : [...flagged, question.id],
    });
  };

  if (!ready) return <Spinner label={t("Loading bank")} />;

  return (
    <div className="mx-auto max-w-wide px-4 py-10 sm:px-8">
      <h1 className="sr-only">{t("Full-length Part 107 practice exam")}</h1>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <Label tag="///">
          {t("Practice Exam · {done} of {total} answered", {
            done: questions.length - unanswered,
            total: questions.length,
          })}
        </Label>
        <span
          role="timer"
          aria-label={t("Time left")}
          className={`font-mono text-md tracking-mono ${
            left <= LAST_MINUTES ? "text-abort" : "text-bone-100"
          }`}
        >
          {formatClock(left)}
        </span>
      </div>
      <p role="status" className="sr-only">
        {left <= LAST_MINUTES && !expired ? t("Less than 10 minutes left") : ""}
      </p>

      {exam.standIns > 0 && (
        <div className="mb-6">
          <Alert tone="info">
            {t(
              "The bank is short of questions in one topic, so {n} here come from others. The mix differs from the FAA's.",
              { n: exam.standIns },
            )}
          </Alert>
        </div>
      )}
      {error && (
        <div className="mb-6">
          <Alert tone="abort">{error}</Alert>
        </div>
      )}

      <div className="grid items-start gap-6 lg:grid-cols-[1fr_280px]">
        <QuestionCard
          label={t("Exam")}
          index={index + 1}
          total={questions.length}
          questionText={bankText(question.questionText)}
          answers={question.answers}
          answerText={bankText}
          original={original}
          onToggleOriginal={toggleOriginal}
          selected={answers[question.id]}
          onSelect={choose}
          onEnter={index < last ? () => goTo(index + 1) : undefined}
          footer={
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Button
                variant="ghost"
                size="sm"
                aria-disabled={index === 0}
                className={END_OF_LIST}
                onClick={() => goTo(index - 1)}
              >
                {t("Previous")}
              </Button>
              <div className="flex flex-wrap gap-2">
                <Button variant="caution" size="sm" onClick={toggleFlag}>
                  {t(isFlagged ? "Remove Flag" : "Flag")}
                </Button>
                <Button
                  variant="signal"
                  size="sm"
                  aria-disabled={index === last}
                  className={END_OF_LIST}
                  onClick={() => goTo(index + 1)}
                >
                  {t("Next")}
                </Button>
              </div>
            </div>
          }
        />

        <Panel label={t("Questions")} padding="md">
          <div className="grid grid-cols-[repeat(auto-fill,minmax(2.5rem,1fr))] gap-1">
            {questions.map((q, i) => {
              const answered = Boolean(answers[q.id]);
              const marked = flagged.includes(q.id);
              return (
                <button
                  key={q.id}
                  type="button"
                  aria-label={t(
                    answered
                      ? marked
                        ? "Question {n}, answered, flagged"
                        : "Question {n}, answered"
                      : marked
                        ? "Question {n}, not answered, flagged"
                        : "Question {n}, not answered",
                    { n: i + 1 },
                  )}
                  aria-current={i === index ? "step" : undefined}
                  onClick={() => goTo(i)}
                  className={`relative h-10 border font-mono text-2xs transition-fast focus-signal ${
                    i === index ? "border-signal" : "border-line-hairline"
                  } ${
                    answered
                      ? "bg-ink-600 text-bone-100"
                      : "bg-ink-900 text-mute-500"
                  }`}
                >
                  {i + 1}
                  {marked && (
                    <span
                      aria-hidden="true"
                      className="absolute top-0 right-0 h-2 w-2 bg-caution"
                    />
                  )}
                </button>
              );
            })}
          </div>
          <div className="mt-5 flex flex-col gap-2">
            <Button
              variant="signal"
              size="md"
              fullWidth
              disabled={submitting || userLoading}
              onClick={() =>
                expired ? void submit(true) : setConfirming("submit")
              }
            >
              {t(submitting ? "Grading" : "Submit Exam")}
            </Button>
            <Button
              variant="ghost"
              size="sm"
              fullWidth
              disabled={submitting}
              onClick={() => setConfirming("abandon")}
            >
              {t("Abandon")}
            </Button>
          </div>
        </Panel>
      </div>

      <Modal
        open={confirming === "submit"}
        label={t("Confirm")}
        title={t("Submit this exam?")}
        onDismiss={() => setConfirming(null)}
        actions={
          <>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setConfirming(null)}
            >
              {t("Keep Working")}
            </Button>
            <Button
              variant="signal"
              size="sm"
              onClick={() => void submit(false)}
            >
              {t("Submit")}
            </Button>
          </>
        }
      >
        {unanswered === 0
          ? t("Every question is answered.")
          : t("{n} not answered. Each counts as wrong.", { n: unanswered })}
        {flagged.length > 0 &&
          ` ${t("{n} still flagged.", { n: flagged.length })}`}
      </Modal>
      <Modal
        open={confirming === "abandon"}
        label={t("Confirm")}
        title={t("Abandon this exam?")}
        onDismiss={() => setConfirming(null)}
        actions={
          <>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setConfirming(null)}
            >
              {t("Keep Working")}
            </Button>
            <Button variant="abort" size="sm" onClick={clearExam}>
              {t("Abandon")}
            </Button>
          </>
        }
      >
        {t("Your answers are thrown away and nothing is graded.")}
      </Modal>
    </div>
  );
}

function Results({ exam }: { exam: GradedExam }) {
  const { user, loading: userLoading } = useAuth();
  const { t, name, path } = useLocale();
  const [saveRun] = useMutation(SAVE_RUN);
  const [failed, setFailed] = useState<"error" | "account" | null>(null);
  const { breakdown, timedOut, recorded } = exam.result;
  const given = useMemo(() => examAnswers(exam), [exam]);

  const save = useCallback(async () => {
    setFailed(null);
    const record = (how: "saved" | "held") =>
      saveExam({ ...exam, result: { ...exam.result, recorded: how } });
    if (!exam.userId) {
      // Held in this tab in case they sign up, as a run on /quiz is.
      record("held");
      storePendingRun({ kind: "quiz", answers: given });
      return;
    }
    if (tokenUserId() !== exam.userId) {
      setFailed("account");
      return;
    }
    try {
      const reply = await saveRun({
        variables: {
          input: { runId: exam.runId, answers: given, trail: null },
        },
      });
      if (!reply.data?.saveRun) throw reply.error;
      if (parseExam(examSnapshot())?.runId === exam.runId) record("saved");
    } catch (err) {
      console.error("Error saving the exam:", err);
      setFailed("error");
    }
  }, [exam, given, saveRun]);

  const signedOutOwner = Boolean(exam.userId && !user && !userLoading);
  const ready =
    !recorded &&
    !userLoading &&
    given.length > 0 &&
    (exam.userId ?? null) === (user?.id ?? null);
  const handled = useRef(false);
  useEffect(() => {
    if (!ready || handled.current) return;
    handled.current = true;
    void save();
  }, [ready, save]);

  const total = exam.questions.length;
  const correctIds = new Set(
    breakdown.filter((e) => e.isCorrect).map((e) => e.questionId),
  );
  const correct = correctIds.size;
  const percent = Math.round((correct / total) * 100);
  // On the count, not the rounded figure: 41 of 60 is 68.3%, and 69.5% must
  // not read as a pass.
  const passed = correct * 100 >= exam.passPercent * total;

  return (
    <div className="mx-auto max-w-mid px-4 py-16 sm:px-8">
      <h1 className="m-0 mb-10 text-2xl font-medium tracking-tight text-bone-100">
        {t(passed ? "You passed this practice exam" : "Below the pass mark")}
      </h1>

      {timedOut && (
        <div className="mb-6">
          <Alert tone="caution" kicker={t("TIME")}>
            {t("Time ran out, so the exam was submitted as it stood.")}
          </Alert>
        </div>
      )}
      {signedOutOwner && !recorded && given.length > 0 && (
        <div className="mb-6">
          <Alert tone="caution">
            {t("This exam is not on your record yet.")}{" "}
            <Link
              href={path("/login")}
              className="underline underline-offset-4"
            >
              {t("Sign in again")}
            </Link>
            {t(", then open this page in the same tab.")}
          </Alert>
        </div>
      )}
      {failed && !signedOutOwner && (
        <div className="mb-6">
          <Alert tone="caution">
            <span className="flex flex-wrap items-center gap-x-4 gap-y-2">
              {failed === "account"
                ? t(
                    "This exam is not on your record: a different account is signed in on this browser now.",
                  )
                : t("This exam is not on your record yet.")}
              <Button size="sm" onClick={() => void save()}>
                {t("Try Again")}
              </Button>
            </span>
          </Alert>
        </div>
      )}

      <Panel
        label={t("Exam Complete")}
        tag="///"
        meta={recorded === "saved" ? t("ON RECORD") : undefined}
        padding="none"
      >
        <div className="grid grid-cols-1 gap-px border-b border-line-hairline bg-line-hairline sm:grid-cols-3">
          <div className="bg-ink-800">
            <Readout label={t("Score")} value={`${correct} / ${total}`} />
          </div>
          <div className="bg-ink-800">
            <Readout
              label={t("Accuracy")}
              value={percent}
              unit="%"
              tone={passed ? "go" : "abort"}
            />
          </div>
          <div className="bg-ink-800">
            <Readout
              label={t("Result, {n}% to pass", { n: exam.passPercent })}
              value={t(passed ? "Pass" : "Fail")}
              tone={passed ? "go" : "abort"}
            />
          </div>
        </div>

        <ShareScore
          className="border-b border-line-hairline"
          card={{ kind: "exam", correct, total }}
        />

        <div className="border-b border-line-hairline p-5">
          <Label className="mb-4">{t("By Topic")}</Label>
          <ul className="m-0 flex list-none flex-col gap-3 p-0">
            {scoreByArea(exam.questions, correctIds, AREA_ORDER).map((row) => (
              <li key={row.area} className="flex justify-between gap-4 text-sm">
                <span className="text-mute-400">{name(row.area)}</span>
                <span
                  className={`font-mono text-xs tracking-mono ${
                    row.correct * 100 >= exam.passPercent * row.total
                      ? "text-go"
                      : "text-abort"
                  }`}
                >
                  {row.correct} / {row.total}
                </span>
              </li>
            ))}
          </ul>
        </div>

        <MissedTopics
          questions={exam.questions}
          breakdown={breakdown}
          className="border-b border-line-hairline p-5"
        />

        <RunReview
          questions={exam.questions}
          breakdown={breakdown}
          chosen={exam.answers}
        />

        {!user && !exam.userId && given.length > 0 && (
          <div className="border-t border-line-hairline bg-ink-700 px-5 py-6">
            <Label tag="///" className="mb-3">
              {t("Not Recorded")}
            </Label>
            <p className="m-0 mb-5 max-w-[52ch] text-sm leading-normal text-mute-400">
              {t(
                "This exam was graded but not saved. Create an account or sign in from this tab to add it to your record.",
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
          <Button variant="outline" size="md" onClick={clearExam}>
            {t("New Exam")}
          </Button>
          <Link
            href={path("/practice")}
            className={buttonClass({ variant: "ghost", size: "md" })}
          >
            {t("Study by Topic")}
          </Link>
        </div>
      </Panel>
      <Offers placement="quiz_results" passed={passed} className="mt-8" />
    </div>
  );
}
