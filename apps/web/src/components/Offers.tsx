"use client";

import { useSyncExternalStore } from "react";
import { buttonClass, Panel } from "@/components/ds";
import { trackEvent } from "@/lib/analytics";
import { isClassroomVisit } from "@/lib/classroom";
import { offersFor, type OfferPlacement } from "@/lib/offers";

// The answer does not change while the page is open.
const never = () => () => {};

export interface OffersProps {
  placement: OfferPlacement;
  /** For the result screens: which offer follows depends on how it went. */
  passed?: boolean;
  /** Shown to a Classroom visit in place of the offers. Default: nothing. */
  hiddenNote?: string;
  className?: string;
}

/** Affiliate offers with their disclosure. Renders nothing if none are live. */
export function Offers({
  placement,
  passed,
  hiddenNote,
  className,
}: OffersProps) {
  // Unknown on the server, where nothing renders: pages are cached for every
  // visitor, and a Classroom one must not see offers before hydration.
  const classroom = useSyncExternalStore<boolean | null>(
    never,
    isClassroomVisit,
    () => null,
  );
  const offers = offersFor(placement, { passed });

  if (classroom === null || offers.length === 0) return null;
  if (classroom) {
    return hiddenNote ? (
      <p className="m-0 text-sm text-mute-500">{hiddenNote}</p>
    ) : null;
  }

  const amazon = offers.some((offer) => offer.merchant === "Amazon");

  return (
    <Panel
      label="Affiliate links"
      tag="///"
      padding="none"
      className={className}
    >
      <p className="m-0 border-b border-line-hairline px-5 py-3 text-sm text-mute-400">
        We may earn a commission if you buy.
        {amazon && " As an Amazon Associate I earn from qualifying purchases."}
      </p>
      <ul className="m-0 flex list-none flex-col gap-px bg-line-hairline p-0">
        {offers.map((offer) => (
          <li
            key={offer.id}
            className="flex flex-col gap-4 bg-ink-800 p-5 sm:flex-row sm:items-center sm:justify-between"
          >
            <div>
              <div className="mb-2 label-mono text-mute-500">
                {offer.category}
              </div>
              <div className="text-md font-medium text-bone-100">
                {offer.title}
              </div>
              <p className="m-0 mt-1 max-w-[52ch] text-sm leading-normal text-mute-400">
                {offer.blurb}
              </p>
            </div>
            {/* No `noreferrer`: programs may check which site sent the click. */}
            <a
              href={offer.url ?? undefined}
              target="_blank"
              rel="sponsored noopener"
              className={buttonClass({ variant: "outline", size: "sm" })}
              onClick={() =>
                trackEvent("affiliate_click", {
                  offer: offer.id,
                  category: offer.category,
                  placement,
                })
              }
            >
              View at {offer.merchant}
            </a>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
