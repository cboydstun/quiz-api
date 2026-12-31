"use client";

import Link from "next/link";
import { useSyncExternalStore, type ReactNode } from "react";
import { buttonClass, Label } from "@/components/ds";
import { LOCALES, localeOf, localePath } from "@/lib/i18n/locale";
import { translator, type Message } from "@/lib/i18n/translate";

const never = () => () => {};

/**
 * The page for an address that does not exist, or one that broke.
 *
 * The language comes from the browser rather than from `useLocale`: one 404 is
 * rendered at build time and served for every bad address, so the server does
 * not know which language was asked for.
 */
export function DeadEnd({
  kicker,
  title,
  body,
  children,
}: {
  kicker: Message;
  title: Message;
  body: Message;
  /** An action to offer before the ways out. */
  children?: ReactNode;
}) {
  const locale = useSyncExternalStore(
    never,
    () => localeOf(window.location.pathname),
    () => "en" as const,
  );
  const t = translator(locale);

  return (
    <div
      lang={LOCALES[locale].lang}
      className="mx-auto max-w-mid px-4 py-16 sm:px-8"
    >
      <Label tag="///" className="mb-6">
        {t(kicker)}
      </Label>
      <h1 className="m-0 mb-4 text-2xl font-medium tracking-tight text-bone-100">
        {t(title)}
      </h1>
      <p className="m-0 mb-8 max-w-[62ch] text-sm leading-normal text-mute-400">
        {t(body)}
      </p>
      <div className="flex flex-wrap gap-2">
        {children}
        <Link
          href={localePath("/quiz", locale)}
          className={buttonClass({ variant: "outline", size: "md" })}
        >
          {t("Take a Run")}
        </Link>
        <Link
          href={localePath("/", locale)}
          className={buttonClass({ variant: "ghost", size: "md" })}
        >
          {t("Overview")}
        </Link>
      </div>
    </div>
  );
}
