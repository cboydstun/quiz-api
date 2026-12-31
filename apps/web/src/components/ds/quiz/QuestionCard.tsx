"use client";

import {
  useEffect,
  useId,
  useRef,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { useLocale } from "@/lib/i18n/use-locale";
import { Button } from "../core/Button";
import { Panel } from "../core/Panel";
import { AnswerOption } from "../forms/AnswerOption";
import { cn } from "../cn";

const KEYS = ["A", "B", "C", "D", "E", "F"];

export interface QuestionCardProps {
  label?: string;
  /** One-based position in the run. */
  index?: number;
  total?: number;
  points?: number;
  /** Seconds left. Turns abort-red at 10 and below. */
  timeRemaining?: number | null;
  /** Optional setup text above the question itself. */
  prompt?: ReactNode;
  questionText: ReactNode;
  answers?: string[];
  /** How an answer reads on screen, where that is not its value. */
  answerText?: (answer: string) => string;
  /** On a translated page: whether the original wording is showing instead. */
  original?: boolean | null;
  onToggleOriginal?: () => void;
  selected?: string;
  onSelect?: (answer: string) => void;
  /** What Enter does. Leave out where that would send something for good. */
  onEnter?: () => void;
  footer?: ReactNode;
  children?: ReactNode;
}

export function QuestionCard({
  label = "Evaluation",
  index = 1,
  total = 10,
  points,
  timeRemaining,
  prompt,
  questionText,
  answers = [],
  answerText = (answer) => answer,
  original = null,
  onToggleOriginal,
  selected,
  onSelect,
  onEnter,
  footer,
  children,
}: QuestionCardProps) {
  const { t } = useLocale();
  // The original wording is English inside a page marked as another language.
  const lang = original ? "en" : undefined;
  const pct = Math.round((index / total) * 100);
  const headingId = useId();
  const top = useRef<HTMLDivElement>(null);
  // Each question replaces the last under a button that then goes away or is
  // disabled, which drops the keyboard's place and tells a screen reader
  // nothing. On a phone the new question may also be above the screen.
  useEffect(() => {
    // Unless a dialog has the keyboard: the clock can run out under one.
    if (document.activeElement?.closest('[role="dialog"]')) return;
    top.current?.focus();
  }, [index]);

  // On the card and not on the window: a bare letter must do nothing while the
  // keyboard is anywhere else. A held key counts once, or one long press of
  // Enter would run through several questions.
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.altKey || e.ctrlKey || e.metaKey || e.repeat) return;
    if (e.key === "Enter") {
      // A button answers to Enter itself.
      if (!onEnter || (e.target as HTMLElement).closest("button, a")) return;
      e.preventDefault();
      onEnter();
      return;
    }
    if (e.key.length !== 1) return;
    const letter = KEYS.indexOf(e.key.toUpperCase());
    const answer = answers[letter >= 0 ? letter : Number(e.key) - 1];
    if (e.key === " " || answer === undefined) return;
    e.preventDefault();
    // Moves there too, so a screen reader says which one was chosen.
    e.currentTarget
      .querySelectorAll<HTMLInputElement>('input[type="radio"]')
      [answers.indexOf(answer)]?.focus();
    onSelect?.(answer);
  };

  return (
    <div
      onKeyDown={onKeyDown}
      // So that a click on a blank part of the card keeps the keys working.
      tabIndex={-1}
      className="outline-hidden"
    >
      <Panel
        label={label}
        tag={String(index).padStart(2, "0")}
        meta={
          <span className="whitespace-nowrap">
            {index} / {total}
          </span>
        }
        padding="none"
      >
        <div className="h-0.5 bg-ink-950">
          <div
            className="h-0.5 bg-signal transition-[width] duration-[var(--duration-base)] ease-default"
            style={{ width: `${pct}%` }}
          />
        </div>
        <div className="p-5 sm:p-8">
          <div className="mb-4 flex items-center justify-between label-mono sm:mb-6 text-mute-500">
            <span>
              {points !== undefined ? t("{n} pts", { n: points }) : ""}
            </span>
            {timeRemaining !== undefined && timeRemaining !== null && (
              <span
                className={cn(
                  timeRemaining <= 10 ? "text-abort" : "text-mute-400",
                )}
              >
                T&minus;{String(timeRemaining).padStart(2, "0")}s
              </span>
            )}
          </div>
          <div
            ref={top}
            tabIndex={-1}
            role="group"
            aria-labelledby={headingId}
            className="scroll-mt-24 outline-hidden"
          >
            {/* A prompt ends in its source, on its own line: a web address wider
            than a phone. */}
            {prompt && (
              <p
                lang={lang}
                className="m-0 mb-4 max-w-[70ch] text-sm leading-normal wrap-anywhere whitespace-pre-line text-mute-500"
              >
                {prompt}
              </p>
            )}
            <p
              id={headingId}
              lang={lang}
              className="m-0 mb-6 max-w-[44ch] text-xl sm:mb-8 sm:text-2xl font-medium leading-snug tracking-tight text-bone-100"
            >
              {questionText}
            </p>
          </div>
          <div
            lang={lang}
            role="radiogroup"
            aria-labelledby={headingId}
            className="mb-6 flex flex-col gap-2"
          >
            {answers.map((a, i) => (
              <AnswerOption
                key={a}
                index={KEYS[i]}
                name="answer"
                value={a}
                checked={selected === a}
                onChange={() => onSelect?.(a)}
              >
                {answerText(a)}
              </AnswerOption>
            ))}
          </div>
          {/* Only where there is likely to be a keyboard. */}
          <p className="m-0 mb-6 hidden font-mono text-2xs tracking-mono text-mute-500 pointer-fine:block">
            {t(
              onEnter
                ? "Keys: a letter to choose, Enter for the next question"
                : "Keys: a letter to choose",
            )}
          </p>
          {original !== null && (
            <div className="mb-6">
              <Button variant="ghost" size="sm" onClick={onToggleOriginal}>
                {t(original ? "Show Translation" : "Show in English")}
              </Button>
            </div>
          )}
          {children}
        </div>
        {footer && (
          <div className="border-t border-line-hairline px-5 py-4 sm:px-8">
            {footer}
          </div>
        )}
      </Panel>
    </div>
  );
}
