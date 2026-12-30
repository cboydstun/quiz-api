import "server-only";
import { parseShare, type ShareCard } from "@/lib/share";
import { domainSlug } from "@/lib/site";
import { listDomains } from "./bank";
import { orNull } from "./cache";

export interface ResolvedShare {
  card: ShareCard;
  /** Null when unfiltered, unknown, or not readable just now. */
  domain: string | null;
}

/**
 * Turns the URL segment into something safe to render. The domain is looked up
 * in the bank and its stored name returned, so the slug a visitor typed is
 * never itself put on the page.
 */
export async function resolveShare(
  value: string,
): Promise<ResolvedShare | null> {
  const card = parseShare(value);
  if (!card) return null;
  if (card.kind !== "quiz" || !card.domainSlug) return { card, domain: null };

  const domains = await orNull(listDomains());
  const domain =
    domains?.find((name) => domainSlug(name) === card.domainSlug) ?? null;
  return { card, domain };
}
