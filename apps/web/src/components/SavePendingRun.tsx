"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  CombinedGraphQLErrors,
  gql,
  type TypedDocumentNode,
} from "@apollo/client";
import { useMutation } from "@apollo/client/react";
import type { TrailRunRecord } from "@/app/trail/types";
import { Alert, Button } from "@/components/ds";
import { useAuth } from "@/contexts/AuthContext";
import { trackEvent } from "@/lib/analytics";
import {
  clearPendingRun,
  PENDING_RUN_EVENT,
  readPendingRuns,
  type RunAnswer,
} from "@/lib/pending-run";

const SAVE_RUN: TypedDocumentNode<SaveRunResult, SaveRunVars> = gql`
  mutation SaveRun($input: SaveRunInput!) {
    saveRun(input: $input) {
      saved
      correct
      points
    }
  }
`;

interface SaveRunResult {
  saveRun: { saved: boolean; correct: number; points: number } | null;
}
interface SaveRunVars {
  input: {
    runId: string;
    answers: RunAnswer[];
    trail: TrailRunRecord | null;
  };
}

interface Outcome {
  /** Whose it is. Nobody else is shown it. */
  userId: string;
  saved: number;
  correct: number;
  points: number;
  /** Failed in a way that may pass: the run is still stored. */
  failed: number;
  /** Turned down by the server, so sending it again is pointless. */
  refused: number;
}

/**
 * Saves a run finished while signed out as soon as somebody is signed in, and
 * says what happened. Mounted once in the layout, so it covers registration,
 * sign-in and Google without any of those pages knowing about it.
 */
export function SavePendingRun() {
  const { user } = useAuth();
  const userId = user?.id;
  const [saveRun] = useMutation(SAVE_RUN);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const busy = useRef(false);

  const save = useCallback(async () => {
    const runs = readPendingRuns();
    if (!userId || busy.current || runs.length === 0) return;
    busy.current = true;

    const next: Outcome = {
      userId,
      saved: 0,
      correct: 0,
      points: 0,
      failed: 0,
      refused: 0,
    };
    for (const run of runs) {
      try {
        const result = await saveRun({
          variables: {
            input: {
              runId: run.runId,
              answers: run.answers,
              trail: run.kind === "trail" ? run.trail : null,
            },
          },
        });
        const saved = result.data?.saveRun;
        // errorPolicy is "all": a failure resolves, with the reason on `error`.
        if (!saved) throw result.error;

        clearPendingRun(run.runId);
        if (saved.saved) {
          next.saved += 1;
          next.correct += saved.correct;
          next.points += saved.points;
          trackEvent("run_saved", {
            kind: run.kind,
            items: run.answers.length,
          });
        }
      } catch (err) {
        console.error("Error saving the signed-out run:", err);
        const refused =
          CombinedGraphQLErrors.is(err) &&
          err.errors.some((e) => e.extensions?.code === "BAD_USER_INPUT");
        if (refused) {
          clearPendingRun(run.runId);
          next.refused += 1;
        } else {
          next.failed += 1;
        }
      }
    }

    busy.current = false;
    setOutcome(next);
  }, [saveRun, userId]);

  useEffect(() => {
    const onStored = () => void save();
    onStored();
    // The quiz and trail pages ask for themselves who is signed in. If that
    // fails they hold a run for somebody who already is.
    window.addEventListener(PENDING_RUN_EVENT, onStored);
    return () => window.removeEventListener(PENDING_RUN_EVENT, onStored);
  }, [save]);

  if (!outcome || outcome.userId !== userId) return null;
  const { saved, correct, points, failed, refused } = outcome;
  const dismiss = () => setOutcome(null);

  if (failed > 0) {
    return (
      <Alert tone="caution" onDismiss={dismiss}>
        <span className="flex flex-wrap items-center gap-x-4 gap-y-2">
          The run you finished before signing in could not be saved yet.
          <Button size="sm" onClick={() => void save()}>
            Try Again
          </Button>
        </span>
      </Alert>
    );
  }
  if (saved > 0) {
    return (
      <Alert tone="go" kicker="RUN SAVED" onDismiss={dismiss}>
        {correct} correct, {points} {points === 1 ? "point" : "points"} added to
        your record.{" "}
        <Link
          href="/profile"
          className="whitespace-nowrap underline underline-offset-4 transition-fast hover:text-signal"
        >
          View Record
        </Link>
      </Alert>
    );
  }
  return (
    <Alert tone="info" onDismiss={dismiss}>
      {refused > 0
        ? "The run you finished before signing in could not be saved."
        : "The run you finished before signing in was not added: it, or that day's trail, is already on your record."}
    </Alert>
  );
}
