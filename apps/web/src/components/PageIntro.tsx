"use client";

import { Label, Spinner } from "@/components/ds";
import type { Message } from "@/lib/i18n/translate";
import { useLocale } from "@/lib/i18n/use-locale";

/**
 * The top of a page that then loads its content. Pages like /quiz used to be
 * served as the word "Loading" and nothing else, which is all a crawler that
 * runs no scripts, or a visitor on a slow phone, had to go on.
 */
export function PageIntro({
  kicker,
  title,
  body,
  loading,
}: {
  kicker: Message;
  title: Message;
  body?: Message;
  /** What is being waited for. The page is then this and nothing more. */
  loading?: Message;
}) {
  const { t } = useLocale();
  const intro = (
    <>
      <Label tag="///" className="mb-6">
        {t(kicker)}
      </Label>
      <h1 className="m-0 mb-4 text-2xl font-medium tracking-tight text-bone-100">
        {t(title)}
      </h1>
      {body && (
        <p className="m-0 mb-10 max-w-[62ch] text-sm leading-normal text-mute-400">
          {t(body)}
        </p>
      )}
    </>
  );
  if (!loading) return intro;
  return (
    // As tall as the screen, so that the footer does not jump when it fills.
    <div className="mx-auto min-h-[calc(100dvh-4rem)] max-w-mid px-4 py-16 sm:px-8">
      {intro}
      <Spinner within="panel" label={t(loading)} />
    </div>
  );
}
