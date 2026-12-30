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
} from "@/components/ds";
import { Offers } from "@/components/Offers";
import { RunReview } from "@/components/RunReview";
import { ShareScore } from "@/components/ShareScore";
import { useAuth } from "@/contexts/AuthContext";
import { trackEvent } from "@/lib/analytics";
import { messageFrom } from "@/lib/errors";
import {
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
  type ExamQuestion,
  type ExamSession,
} from "@/lib/exam-session";
import { GRADE_ANSWERS, SAVE_RUN, type GradedEntry } from "@/lib/grading";
import { storePendingRun } from "@/lib/pending-run";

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
      }
    }
  }
`;

const AREA_ORDER = EXAM_MIX.map((row) => row.area);
const LAST_MINUTES = 10 * 60;

interface Finished {
  exam: ExamSession;
  breakdown: GradedEntry[];
  timedOut: boolean;
}

type SaveState = "saving" | "saved" | "failed" | null;

export default function ExamPage() {
  const stored = useSyncExternalStore(subscribeExam, examSnapshot, () => null);
  const exam = useMemo(() => parseExam(stored), [stored]);
  const [finished, setFinished] = useState<Finished | null>(null);

  if (finished) {
    return <Results finished={finished} onAgain={() => setFinished(null)} />;
  }
  if (exam) return <Sitting exam={exam} onFinished={setFinished} />;
  return <Briefing />;
}

function Briefing() {
  const [loadExam, { loading }] = useLazyQuery(PRACTICE_EXAM, {
    fetchPolicy: "network-only",
  });
  const [error, setError] = useState<string | null>(null);
  const { user } = useAuth();

  const start = async () => {
    setError(null);
    try {
      const result = await loadExam();
      const drawn = result.data?.practiceExam;
      if (!drawn) throw result.error;
      if (drawn.questions.length === 0) {
        setError("No questions are available yet. Check back shortly.");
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
      });
      window.scrollTo(0, 0);
      trackEvent("exam_start", { signed_in: Boolean(user) });
    } catch (err) {
      console.error("Error loading the exam:", err);
      setError(messageFrom(err, "The exam could not be loaded. Try again."));
    }
  };

  return (
    <div className="mx-auto max-w-mid px-4 py-16 sm:px-8">
      <Label tag="///" className="mb-6">
        Practice Exam
      </Label>
      <h1 className="m-0 mb-4 text-2xl font-medium tracking-tight text-bone-100">
        Full-length Part 107 practice exam
      </h1>
      <p className="m-0 mb-10 max-w-[62ch] text-sm leading-normal text-mute-400">
        The same length, clock, pass mark and topic mix as the FAA knowledge
        test. No hints. Every answer is explained at the end.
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
          <Readout label="Questions" value={60} />
        </div>
        <div className="bg-ink-800">
          <Readout label="Time" value={120} unit="min" />
        </div>
        <div className="bg-ink-800">
          <Readout label="To Pass" value={70} unit="%" />
        </div>
      </div>

      <Panel label="Topic Mix" padding="md">
        <ul className="m-0 flex list-none flex-col gap-3 p-0">
          {EXAM_MIX.map((row) => (
            <li key={row.area} className="flex justify-between gap-4 text-sm">
              <span className="text-mute-400">{row.area}</span>
              <span className="font-mono text-xs tracking-mono text-bone-100">
                {row.items}
              </span>
            </li>
          ))}
        </ul>
      </Panel>

      <ul className="my-8 flex max-w-[62ch] list-disc flex-col gap-2 pl-5 text-sm leading-normal text-mute-400">
        <li>Answer in any order, and flag questions to come back to.</li>
        <li>A question left blank counts as wrong.</li>
        <li>
          The clock does not stop. If you refresh this page, the exam is still
          here. If you close the tab, it is gone.
        </li>
      </ul>

      <Button variant="signal" size="lg" disabled={loading} onClick={start}>
        {loading ? "Loading" : "Start Exam"}
      </Button>

      <p className="mt-10 mb-0 max-w-[62ch] text-xs leading-normal text-mute-500">
        This is practice, not an FAA test, and the questions are not from one.
        The real test also has 5 unscored questions and uses charts and figures.
        Length, time, pass mark and mix are from the FAA test provider&apos;s
        bulletin of September 29, 2025.
      </p>
    </div>
  );
}

function Sitting({
  exam,
  onFinished,
}: {
  exam: ExamSession;
  onFinished: (finished: Finished) => void;
}) {
  const [now, setNow] = useState(() => Date.now());
  const [confirming, setConfirming] = useState<"submit" | "abandon" | null>(
    null,
  );
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [gradeAnswers] = useMutation(GRADE_ANSWERS);
  const { user } = useAuth();

  const { questions, answers, flagged, index } = exam;
  const question = questions[index]!;
  const left = secondsLeft(exam, now);
  const expired = left === 0;
  const unanswered = questions.filter((q) => !answers[q.id]).length;

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const submit = useCallback(
    async (timedOut: boolean) => {
      setConfirming(null);
      setError(null);
      setSubmitting(true);
      try {
        const given = examAnswers(exam);
        const result = given.length
          ? await gradeAnswers({ variables: { answers: given } })
          : { data: { gradeAnswers: [] }, error: undefined };
        const breakdown = result.data?.gradeAnswers;
        if (!breakdown) throw result.error;

        const score = breakdown.filter((entry) => entry.isCorrect).length;
        trackEvent("exam_complete", {
          signed_in: Boolean(user),
          score,
          items: exam.questions.length,
          timed_out: timedOut,
        });
        onFinished({ exam, breakdown, timedOut });
        clearExam();
        window.scrollTo(0, 0);
      } catch (err) {
        console.error("Error submitting the exam:", err);
        setError(
          messageFrom(
            err,
            "The exam could not be graded. Your answers are still here. Try again.",
          ),
        );
        setSubmitting(false);
      }
    },
    [exam, gradeAnswers, onFinished, user],
  );

  // Once. A failure leaves the exam on screen with a button to try again.
  const timeUp = useRef(false);
  useEffect(() => {
    if (!expired || timeUp.current) return;
    timeUp.current = true;
    void submit(true);
  }, [expired, submit]);

  const goTo = (next: number) => saveExam({ ...exam, index: next });
  const choose = (answer: string) => {
    if (expired || submitting) return;
    saveExam({ ...exam, answers: { ...answers, [question.id]: answer } });
  };
  const isFlagged = flagged.includes(question.id);
  const toggleFlag = () =>
    saveExam({
      ...exam,
      flagged: isFlagged
        ? flagged.filter((id) => id !== question.id)
        : [...flagged, question.id],
    });

  return (
    <div className="mx-auto max-w-wide px-4 py-10 sm:px-8">
      <h1 className="sr-only">Part 107 practice exam</h1>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <Label tag="///">
          Practice Exam · {questions.length - unanswered} of {questions.length}{" "}
          answered
        </Label>
        <span
          role="timer"
          aria-label="Time left"
          className={`font-mono text-md tracking-mono ${
            left <= LAST_MINUTES ? "text-abort" : "text-bone-100"
          }`}
        >
          {formatClock(left)}
        </span>
      </div>
      <p role="status" className="sr-only">
        {left <= LAST_MINUTES && !expired ? "Less than 10 minutes left" : ""}
      </p>

      {exam.standIns > 0 && (
        <div className="mb-6">
          <Alert tone="info">
            The bank is short of questions in one topic, so {exam.standIns} here
            come from others. The mix differs from the FAA&apos;s.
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
          label="Exam"
          index={index + 1}
          total={questions.length}
          questionText={question.questionText}
          answers={question.answers}
          selected={answers[question.id]}
          onSelect={choose}
          footer={
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Button
                variant="ghost"
                size="sm"
                disabled={index === 0}
                onClick={() => goTo(index - 1)}
              >
                Previous
              </Button>
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="caution"
                  size="sm"
                  aria-pressed={isFlagged}
                  onClick={toggleFlag}
                >
                  {isFlagged ? "Remove Flag" : "Flag"}
                </Button>
                <Button
                  variant="signal"
                  size="sm"
                  disabled={index === questions.length - 1}
                  onClick={() => goTo(index + 1)}
                >
                  Next
                </Button>
              </div>
            </div>
          }
        />

        <Panel label="Questions" padding="md">
          <div className="grid grid-cols-[repeat(auto-fill,minmax(2.5rem,1fr))] gap-1">
            {questions.map((q, i) => {
              const answered = Boolean(answers[q.id]);
              const marked = flagged.includes(q.id);
              return (
                <button
                  key={q.id}
                  type="button"
                  aria-label={`Question ${i + 1}, ${answered ? "answered" : "not answered"}${marked ? ", flagged" : ""}`}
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
              disabled={submitting}
              onClick={() =>
                expired ? void submit(true) : setConfirming("submit")
              }
            >
              {submitting ? "Grading" : "Submit Exam"}
            </Button>
            <Button
              variant="ghost"
              size="sm"
              fullWidth
              disabled={submitting}
              onClick={() => setConfirming("abandon")}
            >
              Abandon
            </Button>
          </div>
        </Panel>
      </div>

      <Modal
        open={confirming === "submit"}
        label="Confirm"
        title="Submit this exam?"
        onDismiss={() => setConfirming(null)}
        actions={
          <>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setConfirming(null)}
            >
              Keep Working
            </Button>
            <Button
              variant="signal"
              size="sm"
              onClick={() => void submit(false)}
            >
              Submit
            </Button>
          </>
        }
      >
        {unanswered === 0
          ? "Every question is answered."
          : `${unanswered} not answered. Each counts as wrong.`}
        {flagged.length > 0 && ` ${flagged.length} still flagged.`}
      </Modal>
      <Modal
        open={confirming === "abandon"}
        label="Confirm"
        title="Abandon this exam?"
        onDismiss={() => setConfirming(null)}
        actions={
          <>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setConfirming(null)}
            >
              Keep Working
            </Button>
            <Button variant="abort" size="sm" onClick={clearExam}>
              Abandon
            </Button>
          </>
        }
      >
        Your answers are thrown away and nothing is graded.
      </Modal>
    </div>
  );
}

function Results({
  finished: { exam, breakdown, timedOut },
  onAgain,
}: {
  finished: Finished;
  onAgain: () => void;
}) {
  const { user } = useAuth();
  const [saveRun] = useMutation(SAVE_RUN);
  // Whoever was signed in when it was graded.
  const [owner] = useState(() => user?.id ?? null);
  const [saveState, setSaveState] = useState<SaveState>(
    owner && breakdown.length > 0 ? "saving" : null,
  );

  const save = useCallback(async () => {
    try {
      const result = await saveRun({
        variables: {
          input: { runId: exam.runId, answers: examAnswers(exam), trail: null },
        },
      });
      if (!result.data?.saveRun) throw result.error;
      setSaveState("saved");
    } catch (err) {
      console.error("Error saving the exam:", err);
      setSaveState("failed");
    }
  }, [exam, saveRun]);

  const handled = useRef(false);
  useEffect(() => {
    if (handled.current) return;
    handled.current = true;
    if (owner) {
      if (breakdown.length > 0) void save();
    } else {
      // Held in this tab in case they sign up, as a run on /quiz is.
      storePendingRun({ kind: "quiz", answers: examAnswers(exam) });
    }
  }, [breakdown.length, exam, owner, save]);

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
        {passed ? "You passed this practice exam" : "Below the pass mark"}
      </h1>

      {timedOut && (
        <div className="mb-6">
          <Alert tone="caution" kicker="TIME">
            Time ran out, so the exam was submitted as it stood.
          </Alert>
        </div>
      )}
      {saveState === "failed" && (
        <div className="mb-6">
          <Alert tone="caution">
            <span className="flex flex-wrap items-center gap-x-4 gap-y-2">
              This exam is not on your record yet.
              <Button
                size="sm"
                onClick={() => {
                  setSaveState("saving");
                  void save();
                }}
              >
                Try Again
              </Button>
            </span>
          </Alert>
        </div>
      )}

      <Panel
        label="Exam Complete"
        tag="///"
        meta={saveState === "saved" ? "ON RECORD" : undefined}
        padding="none"
      >
        <div className="grid grid-cols-1 gap-px border-b border-line-hairline bg-line-hairline sm:grid-cols-3">
          <div className="bg-ink-800">
            <Readout label="Score" value={`${correct} / ${total}`} />
          </div>
          <div className="bg-ink-800">
            <Readout
              label="Accuracy"
              value={percent}
              unit="%"
              tone={passed ? "go" : "abort"}
            />
          </div>
          <div className="bg-ink-800">
            <Readout
              label={`Result, ${exam.passPercent}% to pass`}
              value={passed ? "Pass" : "Fail"}
              tone={passed ? "go" : "abort"}
            />
          </div>
        </div>

        <ShareScore
          className="border-b border-line-hairline"
          card={{ kind: "exam", correct, total }}
        />

        <div className="border-b border-line-hairline p-5">
          <Label className="mb-4">By Topic</Label>
          <ul className="m-0 flex list-none flex-col gap-3 p-0">
            {scoreByArea(exam.questions, correctIds, AREA_ORDER).map((row) => (
              <li key={row.area} className="flex justify-between gap-4 text-sm">
                <span className="text-mute-400">{row.area}</span>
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

        <RunReview
          questions={exam.questions}
          breakdown={breakdown}
          chosen={exam.answers}
        />

        {!user && breakdown.length > 0 && (
          <div className="border-t border-line-hairline bg-ink-700 px-5 py-6">
            <Label tag="///" className="mb-3">
              Not Recorded
            </Label>
            <p className="m-0 mb-5 max-w-[52ch] text-sm leading-normal text-mute-400">
              This exam was graded but not saved. Create an account or sign in
              from this tab to add it to your record.
            </p>
            <div className="flex flex-wrap gap-2">
              <Link
                href="/register"
                className={buttonClass({ variant: "signal", size: "md" })}
              >
                Create Free Account
              </Link>
              <Link
                href="/login"
                className={buttonClass({ variant: "outline", size: "md" })}
              >
                Sign In
              </Link>
            </div>
          </div>
        )}

        <div className="flex flex-wrap gap-2 border-t border-line-hairline px-5 py-4">
          <Button variant="outline" size="md" onClick={onAgain}>
            New Exam
          </Button>
          <Link
            href="/practice"
            className={buttonClass({ variant: "ghost", size: "md" })}
          >
            Study by Topic
          </Link>
        </div>
      </Panel>
      <Offers placement="quiz_results" passed={passed} className="mt-8" />
    </div>
  );
}
