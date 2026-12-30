"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { gql, type TypedDocumentNode } from "@apollo/client";
import { useApolloClient, useMutation, useQuery } from "@apollo/client/react";
import { useRouter } from "next/navigation";
import { AccountUnavailable } from "@/components/AccountUnavailable";
import { useAuth } from "@/contexts/AuthContext";
import Link from "next/link";
import {
  lastDeckDomain,
  readDeck,
  saveDeck,
  type Deck,
} from "@/lib/deck-session";
import { useBankText, useLocale } from "@/lib/i18n/use-locale";
import {
  Alert,
  Button,
  buttonClass,
  FlipCard,
  Label,
  Panel,
  Readout,
  Rule,
  Select,
  Spinner,
  Status,
} from "@/components/ds";

const GET_QUESTION_IDS: TypedDocumentNode<
  GetQuestionIdsResult,
  GetQuestionIdsVars
> = gql`
  query GetQuestionIds($domain: String) {
    questions(domain: $domain) {
      id
    }
  }
`;

const GET_QUESTION_DOMAINS: TypedDocumentNode<GetQuestionDomainsResult> = gql`
  query GetQuestionDomains {
    questionDomains
  }
`;

const GET_QUESTION: TypedDocumentNode<GetQuestionResult, GetQuestionVars> = gql`
  query GetQuestion($id: ID!) {
    question(id: $id) {
      id
      prompt
      questionText
      answers
      correctAnswer
      explanation
      domain
    }
  }
`;

/**
 * Persists the verdict. Without it a whole deck worked through left no trace:
 * `known`/`again` lived in component state and a refresh erased them, so
 * nothing a user studied ever reached their domain accuracy or their streak.
 * It records but does not score — see the mutation's own comment.
 */
const RECORD_REVIEW: TypedDocumentNode<RecordReviewResult, RecordReviewVars> =
  gql`
    mutation RecordReview($questionId: ID!, $known: Boolean!) {
      recordReview(questionId: $questionId, known: $known) {
        success
      }
    }
  `;

interface RecordReviewResult {
  recordReview: { success: boolean } | null;
}
interface RecordReviewVars {
  questionId: string;
  known: boolean;
}

interface FlashCard {
  id: string;
  prompt: string;
  questionText: string;
  answers: string[];
  correctAnswer: string | null;
  explanation: string | null;
  domain: string | null;
}

interface GetQuestionIdsResult {
  questions: { id: string }[] | null;
}
interface GetQuestionIdsVars {
  domain?: string | null;
}

interface GetQuestionDomainsResult {
  questionDomains: string[] | null;
}

interface GetQuestionResult {
  question: FlashCard | null;
}
interface GetQuestionVars {
  id: string;
}

const ALL = "All";
const NOTHING: string[] = [];

/**
 * The answer face, in the bank's own English. "All of the above" is expanded
 * into the answers it stands for, because a card reading "all of the above"
 * teaches nothing on its own.
 */
function cardBack(card: FlashCard): string[] {
  if (!card.correctAnswer) return ["No answer recorded"];
  if (card.correctAnswer.toLowerCase() === "all of the above") {
    return card.answers.filter(
      (line) => line.toLowerCase() !== "all of the above",
    );
  }
  return [card.correctAnswer];
}

/**
 * Dealt in a new order every time. In stored order each visit opened on the
 * same cards, and with a bank of hundreds nobody ever reached the last ones.
 */
function shuffle(ids: readonly string[]): string[] {
  const deck = [...ids];
  for (let i = deck.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j]!, deck[i]!];
  }
  return deck;
}

export default function FlashCardsPage() {
  const [picked, setPicked] = useState<string | null>(null);
  const [dealt, setDeck] = useState<Deck | null>(null);
  const [cards, setCards] = useState<Record<string, FlashCard>>({});
  const [failed, setFailed] = useState<Record<string, true>>({});
  const [isFlipped, setIsFlipped] = useState(false);

  const { user, loading: authLoading, error: authError, retry } = useAuth();
  const { t, name, path, errorText } = useLocale();
  const { ready, bankText, original, toggleOriginal } = useBankText();
  const router = useRouter();
  const client = useApolloClient();

  const userId = user?.id;
  const lastDomain = useMemo(
    () => (userId ? lastDeckDomain(userId) : null),
    [userId],
  );
  const domain = picked ?? lastDomain ?? ALL;
  // The deck of the topic just left stays in state until the new one is dealt.
  const deck = dealt?.domain === domain ? dealt : null;
  const queue = deck?.queue ?? NOTHING;
  const known = deck?.known ?? NOTHING;
  const again = deck?.again ?? NOTHING;
  const seen = deck?.seen ?? 0;

  const {
    loading: idsLoading,
    error: idsError,
    data: idsData,
  } = useQuery(GET_QUESTION_IDS, {
    variables: { domain: domain === ALL ? null : domain },
    skip: !user,
  });
  const { data: domainsData } = useQuery(GET_QUESTION_DOMAINS);
  const [recordReview] = useMutation(RECORD_REVIEW);

  useEffect(() => {
    if (!authLoading && !user && !authError) {
      router.push(path("/login"));
    }
  }, [user, authLoading, authError, router, path]);

  const questionIds = useMemo(
    () => idsData?.questions?.map((q) => q.id) ?? [],
    [idsData],
  );

  const restart = () => {
    setDeck({
      domain,
      queue: shuffle(questionIds),
      known: [],
      again: [],
      seen: 0,
    });
    setIsFlipped(false);
  };

  // Another topic, or the first load: the deck where it was left, or a new one.
  useEffect(() => {
    if (!userId || !idsData?.questions) return;
    setDeck(
      readDeck(userId, domain, questionIds) ?? {
        domain,
        queue: shuffle(questionIds),
        known: [],
        again: [],
        seen: 0,
      },
    );
    setIsFlipped(false);
  }, [userId, domain, idsData, questionIds]);

  useEffect(() => {
    if (userId && deck) saveDeck(userId, deck);
  }, [userId, deck]);

  // A verdict is given at the foot of a card, which on a phone may leave the
  // top of the next one above the screen.
  const cardTop = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (seen > 0) cardTop.current?.scrollIntoView?.({ block: "nearest" });
  }, [seen]);

  const currentId = queue[0];
  const card = currentId ? cards[currentId] : undefined;

  // One request a card, kept by id so that a requeued card is never fetched
  // again. The next one is fetched too, so that a verdict does not end in a
  // spinner.
  const asked = useRef(new Set<string>());
  const fetchCard = useCallback(
    async (id: string) => {
      if (asked.current.has(id)) return;
      asked.current.add(id);
      try {
        const { data, error } = await client.query({
          query: GET_QUESTION,
          variables: { id },
        });
        const question = data?.question;
        if (!question) throw error ?? new Error("No such question");
        setCards((prev) => ({ ...prev, [id]: question }));
      } catch (err) {
        console.error("Error fetching question:", err);
        asked.current.delete(id);
        setFailed((prev) => ({ ...prev, [id]: true }));
      }
    },
    [client],
  );
  const nextId = queue[1];
  useEffect(() => {
    if (currentId) void fetchCard(currentId);
    if (nextId) void fetchCard(nextId);
  }, [currentId, nextId, fetchCard]);

  const retryCard = (id: string) => {
    setFailed(({ [id]: _, ...rest }) => rest);
    void fetchCard(id);
  };
  /** Not a verdict: nothing was read, so nothing is recorded. */
  const skipCard = (id: string) =>
    setDeck(
      (d) => d && { ...d, queue: [...d.queue.filter((q) => q !== id), id] },
    );

  const advance = useCallback(
    (verdict: "known" | "again") => {
      // Nothing to judge until the card is on screen.
      if (!currentId || !card) return;
      setIsFlipped(false);

      // Fire and forget: a review that fails to record should not stall the
      // deck, and there is nothing useful to tell the user about it.
      recordReview({
        variables: { questionId: currentId, known: verdict === "known" },
      }).catch((err) => console.error("Error recording review:", err));

      const add = (list: string[]) =>
        list.includes(currentId) ? list : [...list, currentId];
      setDeck((d) => {
        if (!d) return d;
        const rest = d.queue.filter((id) => id !== currentId);
        return verdict === "known"
          ? { ...d, seen: d.seen + 1, queue: rest, known: add(d.known) }
          : {
              ...d,
              seen: d.seen + 1,
              queue: [...rest, currentId],
              again: add(d.again),
            };
      });
    },
    [currentId, card, recordReview],
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      // Alt and the left arrow is the browser's Back, not a verdict.
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName) ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.code === "Space") {
        // A focused button or link answers to Space itself, the card included.
        if (target?.closest("button, a")) return;
        e.preventDefault();
        setIsFlipped((f) => !f);
      } else if (e.key === "1" || e.key === "ArrowLeft") {
        e.preventDefault();
        advance("again");
      } else if (e.key === "2" || e.key === "ArrowRight") {
        e.preventDefault();
        advance("known");
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [advance]);

  if (authLoading || !ready) return <Spinner label={t("Loading deck")} />;
  if (!user) return authError ? <AccountUnavailable onRetry={retry} /> : null;

  const total = questionIds.length;
  const mastered = known.length;
  const pct = total ? Math.round((mastered / total) * 100) : 0;
  const domains = domainsData?.questionDomains ?? [];
  const domainName = domain === ALL ? t("All") : name(domain);

  return (
    <div className="mx-auto max-w-mid px-4 py-10 sm:px-8 sm:py-16">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-6">
        <div>
          <Label tag="///" className="mb-4">
            {t("Recall Drill")}
          </Label>
          <h1 className="m-0 text-2xl font-medium tracking-tight text-bone-100">
            {t("Flash Cards")}
          </h1>
        </div>
        {domains.length > 0 && (
          <Select
            bare
            label={t("Topic")}
            className="w-full sm:w-[280px]"
            value={domain}
            onChange={(e) => setPicked(e.target.value)}
          >
            <option value={ALL}>{t("All")}</option>
            {domains.map((d) => (
              <option key={d} value={d}>
                {name(d)}
              </option>
            ))}
          </Select>
        )}
      </div>

      <div className="mb-6 h-0.5 bg-ink-950">
        <div
          className="h-0.5 bg-signal transition-[width] duration-[var(--duration-base)] ease-default"
          style={{ width: `${pct}%` }}
        />
      </div>

      {idsError ? (
        <Alert tone="abort">
          {errorText(
            idsError,
            "The deck could not be loaded. Try again shortly.",
          )}
        </Alert>
      ) : !idsLoading && total === 0 ? (
        <Panel label={t("Empty Deck")} tag="///" meta={domainName} padding="lg">
          <p className="m-0 text-sm text-mute-500">
            {t("No questions in this domain yet.")}
          </p>
        </Panel>
      ) : total > 0 && mastered === total ? (
        <Panel
          label={t("Deck Cleared")}
          tag="///"
          meta={domainName}
          padding="lg"
        >
          <div className="flex flex-wrap items-center justify-between gap-8">
            <div>
              <h2 className="m-0 mb-3 text-xl font-medium tracking-tight text-bone-100">
                {t("Deck cleared: {n} of {n}", { n: total })}
              </h2>
              <p className="m-0 text-sm text-mute-500">
                {t(
                  "{seen} reviews, {again} cards needed another pass. Recorded in your accuracy by topic.",
                  { seen, again: again.length },
                )}
              </p>
            </div>
            {/*
              Somewhere to go next. Clearing a deck used to offer exactly one
              thing — the same deck again — which is the shape of a dead end.
            */}
            <div className="flex flex-wrap gap-2">
              <Status tone="go" filled>
                {t("Complete")}
              </Status>
              <Link
                href={path(
                  domain === ALL
                    ? "/quiz"
                    : `/quiz?domain=${encodeURIComponent(domain)}`,
                )}
                className={buttonClass({ variant: "signal", size: "sm" })}
              >
                {t("Test It In A Run")}
              </Link>
              <Button variant="outline" size="sm" onClick={restart}>
                {t("Run Again")}
              </Button>
            </div>
          </div>
        </Panel>
      ) : currentId && !card && failed[currentId] ? (
        <Alert tone="abort">
          <span className="flex flex-wrap items-center gap-x-4 gap-y-2">
            {t("This card could not be loaded.")}
            <Button size="sm" onClick={() => retryCard(currentId)}>
              {t("Try Again")}
            </Button>
            {queue.length > 1 && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => skipCard(currentId)}
              >
                {t("Skip")}
              </Button>
            )}
          </span>
        </Alert>
      ) : !card ? (
        <Spinner within="panel" label={t("Loading card")} />
      ) : (
        <>
          {/* Keyed, so that the next card never turns over on its way in and
              shows its answer. */}
          <div ref={cardTop} className="scroll-mt-24">
            <FlipCard
              key={`${card.id}:${seen}`}
              front={bankText(card.questionText)}
              back={cardBack(card).map((line) =>
                line === "No answer recorded" ? t(line) : bankText(line),
              )}
              note={card.explanation ? bankText(card.explanation) : undefined}
              meta={card.domain ? name(card.domain) : undefined}
              index={mastered + 1}
              total={total}
              stack={queue.length - 1}
              flipped={isFlipped}
              onFlip={() => setIsFlipped((f) => !f)}
            />
          </div>

          <div className="mt-8 flex flex-wrap items-center justify-between gap-3">
            <div className="flex gap-2">
              <Button
                variant="caution"
                size="sm"
                onClick={() => advance("again")}
              >
                {t("Again")}
              </Button>
              <Button variant="go" size="sm" onClick={() => advance("known")}>
                {t("Got It")}
              </Button>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setIsFlipped((f) => !f)}
              >
                {t(isFlipped ? "Hide Answer" : "Reveal")}
              </Button>
              {original !== null && (
                <Button variant="ghost" size="sm" onClick={toggleOriginal}>
                  {t(original ? "Show in Spanish" : "Show in English")}
                </Button>
              )}
              <Button variant="ghost" size="sm" onClick={restart}>
                {t("Restart")}
              </Button>
            </div>
          </div>
        </>
      )}

      <div className="mt-10 grid grid-cols-2 gap-px border border-line-hairline bg-line-hairline lg:grid-cols-4">
        <div className="bg-ink-800">
          <Readout
            label={t("Mastered")}
            value={mastered}
            unit={`/ ${total}`}
            tone={total > 0 && mastered === total ? "go" : "primary"}
          />
        </div>
        <div className="bg-ink-800">
          <Readout
            label={t("Requeued")}
            value={again.length}
            tone={again.length ? "caution" : "primary"}
          />
        </div>
        <div className="bg-ink-800">
          <Readout label={t("Reviewed")} value={seen} />
        </div>
        <div className="bg-ink-800">
          <Readout label={t("Progress")} value={pct} unit="%" tone="signal" />
        </div>
      </div>

      {/* A phone has none of these. */}
      <div className="max-sm:hidden">
        <Rule label={t("Keys")} className="mt-10" />
        <div className="mt-4 flex flex-wrap gap-8">
          {(
            [
              [t("Space"), t("Reveal / hide")],
              ["1 / ←", t("Again")],
              ["2 / →", t("Got It")],
            ] as const
          ).map(([key, meaning]) => (
            <div key={key} className="flex items-center gap-3">
              <span className="border border-line-strong px-[7px] py-[3px] font-mono text-3xs tracking-mono text-bone-100">
                {key}
              </span>
              <span className="label-mono text-mute-500">{meaning}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
