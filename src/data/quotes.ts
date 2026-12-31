import rawQuotes from './time_quotes_only.json';

export interface CuratedQuote {
  text: string;
  author: string;
  theme?: 'discipline' | 'growth' | 'health' | 'productivity';
}

const QUOTE_BAG_KEY = 'time_quote_bag_v1';

const QUOTE_TEXTS: string[] = Array.isArray(rawQuotes)
  ? (rawQuotes as string[]).filter((q): q is string => typeof q === 'string' && q.trim().length > 0)
  : [];

export const CURATED_QUOTES: CuratedQuote[] = QUOTE_TEXTS.map((text) => ({
  text,
  author: 'TIME',
}));

interface QuoteBagState {
  order: number[];
  cursor: number;
  last?: number;
}

let cachedBag: QuoteBagState | null = null;

function createShuffledOrder(length: number, avoidFirst?: number): number[] {
  const order = Array.from({ length }, (_, i) => i);
  for (let i = length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = order[i];
    order[i] = order[j];
    order[j] = tmp;
  }
  if (length > 1 && avoidFirst !== undefined && order[0] === avoidFirst) {
    const swapIdx = 1 + Math.floor(Math.random() * (length - 1));
    const tmp = order[0];
    order[0] = order[swapIdx];
    order[swapIdx] = tmp;
  }
  return order;
}

function loadBag(): QuoteBagState {
  if (cachedBag && cachedBag.order.length === QUOTE_TEXTS.length) {
    return cachedBag;
  }

  const len = QUOTE_TEXTS.length;
  if (typeof window !== 'undefined' && len > 0) {
    try {
      const raw = window.localStorage.getItem(QUOTE_BAG_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<QuoteBagState>;
        if (
          Array.isArray(parsed.order) &&
          parsed.order.length === len &&
          typeof parsed.cursor === 'number' &&
          parsed.cursor >= 0 &&
          parsed.cursor <= len
        ) {
          cachedBag = {
            order: parsed.order,
            cursor: parsed.cursor,
            last: typeof parsed.last === 'number' ? parsed.last : undefined,
          };
          return cachedBag;
        }
      }
    } catch {
      // Ignore corrupt storage and start a fresh cycle.
    }
  }

  cachedBag = {
    order: createShuffledOrder(len),
    cursor: 0,
  };
  return cachedBag;
}

function saveBag(bag: QuoteBagState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(QUOTE_BAG_KEY, JSON.stringify(bag));
  } catch {
    // Storage quota or privacy mode; keep working in memory.
  }
}

/**
 * Draws the next random quote index without repeating any quote until
 * all quotes in the 10,000-quote pool have been displayed.
 * History is persisted across reloads and sessions in localStorage.
 */
export function getNextQuoteIndex(): number {
  const len = QUOTE_TEXTS.length;
  if (len === 0) return 0;

  const bag = loadBag();
  if (bag.cursor >= len) {
    bag.order = createShuffledOrder(len, bag.last);
    bag.cursor = 0;
  }

  const nextIdx = bag.order[bag.cursor++];
  bag.last = nextIdx;
  cachedBag = bag;
  saveBag(bag);
  return nextIdx;
}

export function getDailyQuoteIndex(): number {
  return getNextQuoteIndex();
}

export function resetQuoteBagCacheForTests(): void {
  cachedBag = null;
}
