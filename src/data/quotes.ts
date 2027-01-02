export interface CuratedQuote {
  text: string;
  author: string;
  theme?: 'discipline' | 'growth' | 'health' | 'productivity';
}

const QUOTE_BAG_KEY = 'time_quote_bag_v1';

// Tiny seed pool bundled inline for instant first paint (zero blocking JSON in main chunk).
const SEED_QUOTE_TEXTS: string[] = [
  'A mindful pause can encourage lasting progress.',
  'A small victory can encourage greater clarity.',
  'A clear deadline can open the door to lasting progress.',
  'A deliberate choice can open the door to a more intentional day.',
  'A mindful pause can encourage a sense of direction.',
  'Patient effort can encourage greater clarity.',
  'A sensible priority can make room for a sense of direction.',
  'A corrected mistake can encourage a sense of direction.',
];

let quoteTexts: string[] = SEED_QUOTE_TEXTS;
let fullPoolLoaded = false;
let loadPromise: Promise<void> | null = null;

export let CURATED_QUOTES: CuratedQuote[] = SEED_QUOTE_TEXTS.map((text) => ({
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
  const len = quoteTexts.length;
  if (cachedBag && cachedBag.order.length === len) {
    return cachedBag;
  }

  if (fullPoolLoaded && typeof window !== 'undefined' && len > 0) {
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
  if (!fullPoolLoaded || typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(QUOTE_BAG_KEY, JSON.stringify(bag));
  } catch {
    // Storage quota or privacy mode; keep working in memory.
  }
}

/**
 * Lazily downloads the full 10,000-quote pool after first paint so the 601 KB JSON
 * never blocks initial app startup. Safe to call repeatedly (single-flight).
 */
export function loadFullQuotesPool(): Promise<void> {
  if (fullPoolLoaded) return Promise.resolve();
  if (loadPromise) return loadPromise;

  loadPromise = import('./time_quotes_only.json')
    .then((mod) => {
      const raw = mod.default ?? mod;
      const cleaned = Array.isArray(raw)
        ? (raw as unknown[]).filter((q): q is string => typeof q === 'string' && q.trim().length > 0)
        : [];
      if (cleaned.length > 0) {
        quoteTexts = cleaned;
        CURATED_QUOTES = cleaned.map((text) => ({ text, author: 'TIME' }));
        fullPoolLoaded = true;
        cachedBag = null;
      }
    })
    .catch(() => {
      // Stay on the inline seed pool offline until the chunk is available.
      loadPromise = null;
    });

  return loadPromise;
}

export function isFullQuotesLoaded(): boolean {
  return fullPoolLoaded;
}

export function getQuoteByIndex(index: number): CuratedQuote {
  return CURATED_QUOTES[index] ?? CURATED_QUOTES[0];
}

/**
 * Draws the next random quote index without repeating any quote until
 * all quotes in the active pool have been displayed.
 * History is persisted across reloads once the full 10,000-quote pool loads.
 */
export function getNextQuoteIndex(): number {
  const len = quoteTexts.length;
  if (len === 0) return 0;

  if (!fullPoolLoaded && typeof window !== 'undefined') {
    void loadFullQuotesPool();
  }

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
