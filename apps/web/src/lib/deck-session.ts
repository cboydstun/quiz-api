/**
 * Flash cards part way through, one deck per topic. The whole bank is hundreds
 * of cards, and a refresh or a change of language dealt it again from the
 * start. Each verdict is on the server already; this is only the place.
 * sessionStorage for the reason `pending-run.ts` gives.
 */
export interface Deck {
  domain: string;
  /** Cards still to go, the one on screen first. */
  queue: string[];
  known: string[];
  again: string[];
  seen: number;
}

interface Kept {
  userId: string;
  /** The topic last open. */
  domain: string;
  decks: Record<string, Deck>;
}

const KEY = "flash-decks";

const isIds = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((id) => typeof id === "string");

function read(): Kept | null {
  try {
    const kept = JSON.parse(
      sessionStorage.getItem(KEY) ?? "null",
    ) as Partial<Kept> | null;
    return typeof kept?.userId === "string" &&
      typeof kept.domain === "string" &&
      typeof kept.decks === "object" &&
      kept.decks !== null
      ? (kept as Kept)
      : null;
  } catch {
    return null;
  }
}

export function lastDeckDomain(userId: string): string | null {
  const kept = read();
  return kept?.userId === userId ? kept.domain : null;
}

/** The deck as it was left, less what has gone from the bank, plus what is new. */
export function readDeck(
  userId: string,
  domain: string,
  ids: readonly string[],
): Deck | null {
  const kept = read();
  const deck = kept?.userId === userId ? kept.decks[domain] : undefined;
  if (
    !deck ||
    !isIds(deck.queue) ||
    !isIds(deck.known) ||
    !isIds(deck.again) ||
    typeof deck.seen !== "number"
  )
    return null;
  const current = new Set(ids);
  const dealt = new Set([...deck.queue, ...deck.known]);
  const still = (list: string[]) => list.filter((id) => current.has(id));
  const queue = [...still(deck.queue), ...ids.filter((id) => !dealt.has(id))];
  return queue.length === 0
    ? null
    : {
        domain,
        queue,
        known: still(deck.known),
        again: still(deck.again),
        seen: deck.seen,
      };
}

export function saveDeck(userId: string, deck: Deck): void {
  const kept = read();
  const decks = kept?.userId === userId ? { ...kept.decks } : {};
  // One not begun, or cleared, is dealt afresh next time.
  if (deck.seen > 0 && deck.queue.length > 0) decks[deck.domain] = deck;
  else delete decks[deck.domain];
  try {
    sessionStorage.setItem(
      KEY,
      JSON.stringify({ userId, domain: deck.domain, decks }),
    );
  } catch {
    // Storage is blocked or full: the deck lasts until a refresh.
  }
}

export function clearDecks(): void {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    // Nothing was stored.
  }
}
