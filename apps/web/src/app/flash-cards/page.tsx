"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { gql, type TypedDocumentNode } from "@apollo/client";
import { useMutation, useQuery } from "@apollo/client/react";
import { AccountUnavailable } from "@/components/AccountUnavailable";
import { useAuth } from "@/contexts/AuthContext";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  lastDeckDomain,
  readDeck,
  saveDeck,
  type Deck,
} from "@/lib/deck-session";
import { FLASH_CARDS_INTRO } from "@/lib/quiz-intro";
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

/** The whole deck at once, so that a verdict is never followed by a wait. */
const GET_FLASH_CARDS: TypedDocumentNode<
  { flashCards: FlashCard[] | null },
  { domain: string | null }
> = gql`
  query GetFlashCards($domain: String) {
    flashCards(domain: $domain) {
      id
      questionText
      answers
      correctAnswer
      explanation
      domain
    }
  }
`;

const GET_QUESTION_DOMAINS: TypedDocumentNode<GetQuestionDomainsResult> = gql`
  query GetQuestionDomains {
    questionDomains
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
  questionText: string;
  answers: string[];
  correctAnswer: string | null;
  explanation: string | null;
  domain: string | null;
}

interface GetQuestionDomainsResult {
  questionDomains: string[] | null;
}

const ALL = "All";
const NOTHING: string[] = [];
/** Whose deck it is when nobody is signed in. No account id looks like this. */
const NOBODY = "signed-out";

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
  const [isFlipped, setIsFlipped] = useState(false);

  const { user, loading: authLoading, error: authError, retry } = useAuth();
  const { t, name, path, errorText } = useLocale();
  const { ready, bankText, original, toggleOriginal } = useBankText();

  // Undefined until it is known, so that nobody is dealt another's deck.
  const owner = user?.id ?? (authLoading || authError ? undefined : NOBODY);
  const lastDomain = useMemo(
    () => (owner ? lastDeckDomain(owner) : null),
    [owner],
  );
  // ?domain=Regulations is how the practice pages link to one topic's deck.
  const linked = useSearchParams().get("domain");
  const { data: domainsData } = useQuery(GET_QUESTION_DOMAINS);
  const asked = picked ?? linked ?? lastDomain ?? ALL;
  // An old link may name a topic since renamed. That deck would be empty, and
  // the menu, with no such entry, would claim to be on "All" already.
  const topics = domainsData?.questionDomains;
  const domain = topics && !topics.includes(asked) ? ALL : asked;
  // The deck of the topic just left stays in state until the new one is dealt.
  const deck = dealt?.domain === domain ? dealt : null;
  const queue = deck?.queue ?? NOTHING;
  const known = deck?.known ?? NOTHING;
  const again = deck?.again ?? NOTHING;
  const seen = deck?.seen ?? 0;

  const {
    loading: cardsLoading,
    error: cardsError,
    data: cardsData,
    refetch,
  } = useQuery(GET_FLASH_CARDS, {
    variables: { domain: domain === ALL ? null : domain },
    // The topic to open on is not known before the owner is.
    skip: !owner,
  });
  const [recordReview] = useMutation(RECORD_REVIEW);
  const signedIn = !!user;

  const cards = useMemo(
    () => new Map(cardsData?.flashCards?.map((card) => [card.id, card])),
    [cardsData],
  );
  const questionIds = useMemo(() => [...cards.keys()], [cards]);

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
    if (!owner || !cardsData?.flashCards) return;
    setDeck(
      readDeck(owner, domain, questionIds) ?? {
        domain,
        queue: shuffle(questionIds),
        known: [],
        again: [],
        seen: 0,
      },
    );
    setIsFlipped(false);
  }, [owner, domain, cardsData, questionIds]);

  useEffect(() => {
    if (owner && deck) saveDeck(owner, deck);
  }, [owner, deck]);

  // A verdict is given at the foot of a card, which on a phone may leave the
  // top of the next one above the screen.
  const cardTop = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (seen > 0) cardTop.current?.scrollIntoView?.({ block: "nearest" });
  }, [seen]);

  const currentId = queue[0];
  const card = currentId ? cards.get(currentId) : undefined;

  const advance = useCallback(
    (verdict: "known" | "again") => {
      // Nothing to judge until the card is on screen.
      if (!currentId || !card) return;
      setIsFlipped(false);

      // Fire and forget: a review that fails to record should not stall the
      // deck, and there is nothing useful to tell the user about it.
      if (signedIn)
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
    [currentId, card, signedIn, recordReview],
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

  if (!user && authError) return <AccountUnavailable onRetry={retry} />;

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
            {t(FLASH_CARDS_INTRO.kicker)}
          </Label>
          <h1 className="m-0 text-2xl font-medium tracking-tight text-bone-100">
            {t(FLASH_CARDS_INTRO.title)}
          </h1>
          <p className="m-0 mt-3 max-w-[52ch] text-sm leading-normal text-mute-400">
            {t(FLASH_CARDS_INTRO.body)}
          </p>
        </div>
        {domains.length > 0 && (
          <Select
            bare
            label={t("Topic")}
            className="w-full sm:w-[280px]"
            value={domain}
            onChange={(e) => {
              setPicked(e.target.value);
              // Or the topic linked to would come back with a refresh.
              if (linked)
                window.history.replaceState(null, "", window.location.pathname);
            }}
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

      {cardsError ? (
        <Alert tone="abort">
          <span className="flex flex-wrap items-center gap-x-4 gap-y-2">
            {errorText(
              cardsError,
              "The deck could not be loaded. Try again shortly.",
            )}
            <Button size="sm" onClick={() => void refetch()}>
              {t("Try Again")}
            </Button>
          </span>
        </Alert>
      ) : !owner || cardsLoading || !ready ? (
        <Spinner within="panel" label={t("Loading deck")} />
      ) : total === 0 ? (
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
                  signedIn
                    ? "{seen} reviews, {again} cards needed another pass. Recorded in your accuracy by topic."
                    : "{seen} reviews, {again} cards needed another pass.",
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
      ) : !card ? (
        <Spinner within="panel" label={t("Loading deck")} />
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
                  {t(original ? "Show Translation" : "Show in English")}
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

      {!signedIn && owner && (
        <p className="m-0 mt-6 text-sm leading-normal text-mute-400">
          {t("These reviews are not saved.")}{" "}
          <Link href={path("/register")} className="text-signal underline">
            {t("Create Account")}
          </Link>{" "}
          {t("to build your accuracy by topic.")}
        </p>
      )}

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
