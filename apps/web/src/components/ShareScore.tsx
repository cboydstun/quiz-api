"use client";

import { useState, useSyncExternalStore } from "react";
import { Button, buttonClass, cn, Label } from "@/components/ds";
import { useLocale } from "@/lib/i18n/use-locale";
import { trackEvent } from "@/lib/analytics";
import {
  encodeShare,
  parseShare,
  redditShareUrl,
  shareText,
  xShareUrl,
  type ShareCard,
} from "@/lib/share";

// Neither value changes while the page is open, so there is nothing to watch.
const never = () => () => {};

/** Share controls for one result: the native sheet, X, Reddit, and a copy. */
export function ShareScore({
  card,
  className,
}: {
  card: ShareCard;
  className?: string;
}) {
  const { locale, t, path } = useLocale();
  // Browser-only facts, with a server answer so hydration agrees. The origin is
  // the page's own: siteOrigin() reads variables the browser does not have.
  const origin = useSyncExternalStore(
    never,
    () => window.location.origin,
    () => "",
  );
  const canShare = useSyncExternalStore(
    never,
    () => typeof navigator.share === "function",
    () => false,
  );
  const [copied, setCopied] = useState<"yes" | "refused" | null>(null);

  const code = encodeShare(card);
  // A stored result can be malformed (localStorage, imported totals). Better no
  // control than a link that 404s for everyone it is sent to.
  if (!parseShare(code)) return null;

  const url = `${origin}${path(`/share/${code}`)}`;
  const text = shareText(card, locale);
  const track = (method: string) =>
    trackEvent("share_click", { kind: card.kind, method });

  const handleNative = async () => {
    track("native");
    try {
      await navigator.share({ text, url });
    } catch (err) {
      // Closing the sheet rejects too, and is not a failure.
      // By name: a DOMException is not an Error in every environment.
      if ((err as { name?: unknown } | null)?.name === "AbortError") return;
      console.error("Error opening the share sheet:", err);
      setCopied("refused");
    }
  };

  const handleCopy = async () => {
    track("copy");
    try {
      await navigator.clipboard.writeText(url);
      setCopied("yes");
    } catch {
      // Refused permission, or no clipboard at all outside a secure context.
      setCopied("refused");
    }
  };

  const linkClass = buttonClass({ variant: "outline", size: "sm" });

  return (
    <div className={cn("bg-ink-800 px-5 py-4", className)}>
      <Label tag="///" className="mb-3">
        {t("Share")}
      </Label>
      <div className="flex flex-wrap gap-2">
        {canShare && (
          <Button variant="signal" size="sm" onClick={handleNative}>
            {t("Share…")}
          </Button>
        )}
        <a
          href={xShareUrl(text, url)}
          target="_blank"
          rel="noopener noreferrer"
          className={linkClass}
          onClick={() => track("x")}
        >
          {t("Post to X")}
        </a>
        <a
          href={redditShareUrl(text, url)}
          target="_blank"
          rel="noopener noreferrer"
          className={linkClass}
          onClick={() => track("reddit")}
        >
          {t("Post to Reddit")}
        </a>
        <Button variant="outline" size="sm" onClick={handleCopy}>
          {t("Copy Link")}
        </Button>
      </div>
      <div role="status" className="text-sm text-mute-400">
        {copied === "yes" && <p className="m-0 mt-3">{t("Link copied")}</p>}
        {copied === "refused" && (
          <p className="m-0 mt-3">
            {t("Copy this link:")}{" "}
            <span className="break-all text-bone-100 select-all">{url}</span>
          </p>
        )}
      </div>
    </div>
  );
}
