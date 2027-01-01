/**
 * Centralized Hybrid Trusted Date & Time Service for TIME.
 *
 * Hierarchy:
 * 1. 'server'          — Verified HTTP Date header from trusted server origin (accounts for RTT/2).
 * 2. 'monotonic'       — Last verified server timestamp + monotonic elapsed time (`performance.now()`).
 *                        Immune to manual device system clock changes while the session remains alive.
 * 3. 'device-fallback' — Unverified fallback when the app/device restarts completely offline.
 *                        Automatically reconciled with server time as soon as connectivity returns.
 */

export type TrustedTimeSource = 'server' | 'monotonic' | 'device-fallback';

export interface TrustedTimeSnapshot {
  nowMs: number;
  source: TrustedTimeSource;
  verified: boolean;
  timeZone: string;
  lastSyncedAtMs: number | null;
}

export interface TrustedDateParts {
  year: number;
  monthIndex: number; // 0..11
  day: number;        // 1..31
  hour: number;       // 0..23
  minute: number;     // 0..59
  second: number;     // 0..59
  isoDate: string;    // YYYY-MM-DD in configured time zone
}

const TRUSTED_TIME_STORAGE_KEY = 'time_trusted_clock_v1';
const MIN_SYNC_INTERVAL_MS = 60 * 1000; // avoid redundant bursts
const FETCH_TIMEOUT_MS = 4500;
const SUPABASE_FALLBACK_URL = 'https://mrrxavtbtplhmpreupyz.supabase.co/rest/v1/';

let anchorServerMs: number | null = null;
let anchorMonoMs: number | null = null;
let lastSyncAttemptMs = 0;
let lastVerifiedSyncMs: number | null = null;
let activeSyncPromise: Promise<TrustedTimeSnapshot> | null = null;
let configuredTimeZone: string | null = null;

const listeners = new Set<(snap: TrustedTimeSnapshot) => void>();

function resolveTimeZone(): string {
  if (configuredTimeZone) return configuredTimeZone;
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

export function setTrustedTimeZone(tz: string | null): void {
  configuredTimeZone = tz && tz.trim() ? tz.trim() : null;
  notifyListeners();
}

export function getTrustedTimeZone(): string {
  return resolveTimeZone();
}

function loadPersistedClockHint(): { lastServerMs: number | null } {
  if (typeof window === 'undefined') return { lastServerMs: null };
  try {
    const raw = window.localStorage.getItem(TRUSTED_TIME_STORAGE_KEY);
    if (!raw) return { lastServerMs: null };
    const parsed = JSON.parse(raw) as { lastServerMs?: unknown };
    return {
      lastServerMs: typeof parsed.lastServerMs === 'number' && Number.isFinite(parsed.lastServerMs)
        ? parsed.lastServerMs
        : null,
    };
  } catch {
    return { lastServerMs: null };
  }
}

function persistClockHint(serverMs: number, tz: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      TRUSTED_TIME_STORAGE_KEY,
      JSON.stringify({ lastServerMs: serverMs, timeZone: tz })
    );
  } catch {
    // ignore storage errors
  }
}

function getMonoNow(): number {
  if (typeof performance !== 'undefined' && typeof performance.now === 'function') {
    return performance.now();
  }
  return 0;
}

export function getTrustedTimeSource(): TrustedTimeSource {
  if (anchorServerMs !== null && anchorMonoMs !== null) {
    return typeof navigator !== 'undefined' && navigator.onLine ? 'server' : 'monotonic';
  }
  return 'device-fallback';
}

export function getTrustedNowMs(): number {
  if (anchorServerMs !== null && anchorMonoMs !== null) {
    const elapsed = Math.max(0, getMonoNow() - anchorMonoMs);
    return Math.round(anchorServerMs + elapsed);
  }
  // Unverified fallback after offline restart (explicitly never claimed manipulation-proof)
  return Date.now();
}

/**
 * Returns a Date whose local fields (getFullYear, getMonth, getDate, getHours, etc.)
 * match the verified timestamp converted into the configured time zone.
 */
export function getTrustedNow(): Date {
  const parts = getTrustedDateParts();
  return new Date(parts.year, parts.monthIndex, parts.day, parts.hour, parts.minute, parts.second, 0);
}

export function getTrustedNowIso(): string {
  return new Date(getTrustedNowMs()).toISOString();
}

export function getTrustedDateParts(ms: number = getTrustedNowMs(), tz: string = resolveTimeZone()): TrustedDateParts {
  const instant = new Date(ms);
  try {
    const fmt = new Intl.DateTimeFormat('en-GB', {
      timeZone: tz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    });
    const map: Record<string, number> = {};
    for (const part of fmt.formatToParts(instant)) {
      if (part.type !== 'literal') {
        map[part.type] = parseInt(part.value, 10);
      }
    }
    const year = map.year || instant.getFullYear();
    const monthIndex = (map.month || instant.getMonth() + 1) - 1;
    const day = map.day || instant.getDate();
    const hourRaw = map.hour ?? instant.getHours();
    const hour = hourRaw === 24 ? 0 : hourRaw;
    const minute = map.minute ?? instant.getMinutes();
    const second = map.second ?? instant.getSeconds();
    return {
      year,
      monthIndex,
      day,
      hour,
      minute,
      second,
      isoDate: `${year}-${String(monthIndex + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
    };
  } catch {
    const year = instant.getFullYear();
    const monthIndex = instant.getMonth();
    const day = instant.getDate();
    return {
      year,
      monthIndex,
      day,
      hour: instant.getHours(),
      minute: instant.getMinutes(),
      second: instant.getSeconds(),
      isoDate: `${year}-${String(monthIndex + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
    };
  }
}

export function getTrustedTodayIso(): string {
  return getTrustedDateParts().isoDate;
}

export function getTrustedTimeSnapshot(): TrustedTimeSnapshot {
  const source = getTrustedTimeSource();
  return {
    nowMs: getTrustedNowMs(),
    source,
    verified: source !== 'device-fallback',
    timeZone: resolveTimeZone(),
    lastSyncedAtMs: lastVerifiedSyncMs ?? loadPersistedClockHint().lastServerMs,
  };
}

function notifyListeners(): void {
  const snap = getTrustedTimeSnapshot();
  listeners.forEach((fn) => {
    try {
      fn(snap);
    } catch {
      // ignore listener errors
    }
  });
}

export function subscribeTrustedTime(listener: (snap: TrustedTimeSnapshot) => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

async function fetchServerDateMs(url: string): Promise<number | null> {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timeout = controller ? setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS) : null;
  try {
    const startMono = getMonoNow();
    const res = await fetch(url, {
      method: 'HEAD',
      cache: 'no-store',
      signal: controller?.signal,
    });
    const endMono = getMonoNow();
    const dateHeader = res.headers.get('Date') || res.headers.get('date');
    if (!dateHeader) return null;
    const parsed = Date.parse(dateHeader);
    if (!Number.isFinite(parsed)) return null;
    const rtt = Math.max(0, endMono - startMono);
    return Math.round(parsed + rtt / 2);
  } catch {
    return null;
  } finally {
    if (timeout) clearTimeout(timeout);
  }
}

/**
 * Synchronizes the trusted monotonic anchor against a server Date header.
 * Single-flight deduplicated and rate-limited to avoid unnecessary network traffic.
 */
export async function syncTrustedTime(force = false): Promise<TrustedTimeSnapshot> {
  if (typeof window === 'undefined') return getTrustedTimeSnapshot();
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return getTrustedTimeSnapshot();
  }
  if (activeSyncPromise) return activeSyncPromise;

  const monoNow = getMonoNow();
  if (!force && anchorServerMs !== null && monoNow - lastSyncAttemptMs < MIN_SYNC_INTERVAL_MS) {
    return getTrustedTimeSnapshot();
  }

  lastSyncAttemptMs = monoNow;
  activeSyncPromise = (async () => {
    try {
      const origin = window.location.origin;
      const urls: string[] = [];
      if (origin && origin.startsWith('http')) {
        urls.push(`${origin}/?t=${Date.now()}`);
      }
      urls.push(SUPABASE_FALLBACK_URL);

      for (const url of urls) {
        const serverMs = await fetchServerDateMs(url);
        if (serverMs !== null) {
          anchorServerMs = serverMs;
          anchorMonoMs = getMonoNow();
          lastVerifiedSyncMs = serverMs;
          persistClockHint(serverMs, resolveTimeZone());
          notifyListeners();
          break;
        }
      }
    } finally {
      activeSyncPromise = null;
    }
    return getTrustedTimeSnapshot();
  })();

  return activeSyncPromise;
}

/**
 * Milliseconds remaining until the next local midnight in the configured time zone.
 */
export function getMsUntilTrustedMidnight(): number {
  const parts = getTrustedDateParts();
  const elapsedTodayMs = ((parts.hour * 60 + parts.minute) * 60 + parts.second) * 1000;
  return Math.max(100, 24 * 60 * 60 * 1000 - elapsedTodayMs);
}

/** Test-only helper to inject a deterministic server anchor */
export function __setTrustedAnchorForTests(serverMs: number | null, monoMs: number | null): void {
  anchorServerMs = serverMs;
  anchorMonoMs = monoMs;
}
