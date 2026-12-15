import { formatMonthKey, getDaysInMonth } from './storage';
import { getTargetUserScope, loadDailyTargets } from './dailyTargets';
import { isLocalDesktopRuntime } from './runtimeEnv';
import {
  generateHabitReportPdfBase64,
  generateTimeDiaryMonthlyPdfBase64,
  MONTH_NAMES,
  type GeneratedPdfAttachment,
} from './pdfGenerators';

const EMAIL_CONFIG_STORAGE_KEY = 'time_email_report_config';

export interface EmailReportConfig {
  enabled: boolean;
  gmailAddress: string;
  appPassword: string;
  includeHabitPdf: boolean;
  includeDiaryPdf: boolean;
  enabledSinceMonthKey?: string;
  sentMonths: Record<string, string>; // monthKey ('YYYY-MM') -> ISO timestamp sent
  lastSentAt?: string;
  lastError?: string;
}

export const DEFAULT_EMAIL_REPORT_CONFIG: EmailReportConfig = {
  enabled: false,
  gmailAddress: '',
  appPassword: '',
  includeHabitPdf: true,
  includeDiaryPdf: true,
  sentMonths: {},
};

const inFlightMonths = new Set<string>();

export function loadEmailReportConfig(): EmailReportConfig {
  try {
    const raw = localStorage.getItem(EMAIL_CONFIG_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_EMAIL_REPORT_CONFIG, sentMonths: {} };
    const parsed = JSON.parse(raw);
    return {
      ...DEFAULT_EMAIL_REPORT_CONFIG,
      ...parsed,
      sentMonths: parsed?.sentMonths && typeof parsed.sentMonths === 'object' ? parsed.sentMonths : {},
    };
  } catch {
    return { ...DEFAULT_EMAIL_REPORT_CONFIG, sentMonths: {} };
  }
}

export function saveEmailReportConfig(config: EmailReportConfig): EmailReportConfig {
  const next: EmailReportConfig = { ...config };
  const now = new Date();
  if (next.enabled && !next.enabledSinceMonthKey) {
    next.enabledSinceMonthKey = formatMonthKey(now.getFullYear(), now.getMonth());
  }
  try {
    localStorage.setItem(EMAIL_CONFIG_STORAGE_KEY, JSON.stringify(next));
  } catch (err) {
    console.warn('[EmailReport] Failed saving config to localStorage:', err);
  }
  return next;
}

export interface PendingReportTarget {
  year: number;
  monthIndex: number;
  monthKey: string;
  reason: 'last_day' | 'catch_up';
}

/**
 * Computes which monthly reports are due to be sent right now:
 * - On the last day of the month (28/29/30/31): sends the current month.
 * - Catch-up check: if any completed month since `enabledSinceMonthKey` wasn't sent
 *   (because the app wasn't opened on its last day), includes it automatically.
 */
export function getPendingReportMonths(
  config: EmailReportConfig,
  now: Date = new Date()
): PendingReportTarget[] {
  if (!config.enabled) return [];
  if (!config.gmailAddress.trim() || !config.appPassword.trim()) return [];
  if (!config.includeHabitPdf && !config.includeDiaryPdf) return [];

  const curYear = now.getFullYear();
  const curMonth = now.getMonth();
  const curDay = now.getDate();
  const daysInCurMonth = getDaysInMonth(curYear, curMonth);
  const currentMonthKey = formatMonthKey(curYear, curMonth);
  const startMonthKey = config.enabledSinceMonthKey || currentMonthKey;

  const due: PendingReportTarget[] = [];

  // 1. Catch-up check over completed past months (bounded to last 12 months)
  for (let offset = 12; offset >= 1; offset--) {
    const d = new Date(curYear, curMonth - offset, 1);
    const y = d.getFullYear();
    const m = d.getMonth();
    const mKey = formatMonthKey(y, m);
    if (mKey >= startMonthKey && !config.sentMonths[mKey]) {
      due.push({ year: y, monthIndex: m, monthKey: mKey, reason: 'catch_up' });
    }
  }

  // 2. Last day of current month check (28, 29, 30, or 31)
  if (curDay === daysInCurMonth && currentMonthKey >= startMonthKey && !config.sentMonths[currentMonthKey]) {
    due.push({
      year: curYear,
      monthIndex: curMonth,
      monthKey: currentMonthKey,
      reason: 'last_day',
    });
  }

  return due;
}

export async function sendMonthlyEmailReport(params: {
  config: EmailReportConfig;
  year: number;
  monthIndex: number;
  username: string;
  isTest?: boolean;
}): Promise<{ attachmentCount: number; filenames: string[] }> {
  const { config, year, monthIndex, username, isTest = false } = params;

  if (!config.includeHabitPdf && !config.includeDiaryPdf) {
    throw new Error('Select at least one PDF report attachment (Habit Tracker or 24h Time Diary).');
  }

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    throw new Error('You are offline. Local PDF Export works offline, but sending emails requires an internet connection.');
  }

  const attachments: GeneratedPdfAttachment[] = [];

  if (config.includeHabitPdf) {
    const habitPdf = await generateHabitReportPdfBase64({ year, monthIndex, username });
    attachments.push(habitPdf);
  }

  if (config.includeDiaryPdf) {
    let activeTargets = loadDailyTargets();
    try {
      const rawUser = localStorage.getItem('radial_auth_user');
      const savedUser = rawUser ? JSON.parse(rawUser) : null;
      activeTargets = loadDailyTargets(getTargetUserScope(savedUser, isLocalDesktopRuntime()));
    } catch {
      // ignore
    }
    const diaryPdf = await generateTimeDiaryMonthlyPdfBase64({
      year,
      monthIndex,
      userName: username,
      targets: activeTargets,
    });
    attachments.push(diaryPdf);
  }

  const monthKey = formatMonthKey(year, monthIndex);
  const monthLabel = `${MONTH_NAMES[monthIndex]} ${year}`;

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 30000);

  let response: Response;
  try {
    response = await fetch('/api/reports/send-email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        gmailAddress: config.gmailAddress.trim(),
        appPassword: config.appPassword,
        monthLabel,
        monthKey,
        username,
        isTest,
        attachments,
      }),
    });
  } catch (err: any) {
    if (err?.name === 'AbortError') {
      throw new Error('Request timed out after 30s. Check your internet connection or Gmail SMTP access.');
    }
    throw err;
  } finally {
    clearTimeout(timeoutId);
  }

  const data = await response.json().catch(() => ({}));
  if (!response.ok || !data?.success) {
    throw new Error(data?.error || `Server responded with status ${response.status}`);
  }

  return {
    attachmentCount: attachments.length,
    filenames: attachments.map((a) => a.filename),
  };
}

/**
 * Runs scheduled & catch-up email report delivery with duplicate prevention.
 */
export async function runScheduledEmailChecks(
  username: string
): Promise<{ sentKeys: string[]; error?: string }> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return { sentKeys: [] };
  }
  const config = loadEmailReportConfig();
  const targets = getPendingReportMonths(config);
  if (targets.length === 0) return { sentKeys: [] };

  const sentKeys: string[] = [];
  let lastError: string | undefined;

  for (const target of targets) {
    if (inFlightMonths.has(target.monthKey)) continue;
    inFlightMonths.add(target.monthKey);

    try {
      await sendMonthlyEmailReport({
        config,
        year: target.year,
        monthIndex: target.monthIndex,
        username,
        isTest: false,
      });

      const latest = loadEmailReportConfig();
      const nowIso = new Date().toISOString();
      saveEmailReportConfig({
        ...latest,
        sentMonths: {
          ...latest.sentMonths,
          [target.monthKey]: nowIso,
        },
        lastSentAt: nowIso,
        lastError: undefined,
      });
      sentKeys.push(target.monthKey);
    } catch (err: any) {
      lastError = err?.message || 'Scheduled email delivery failed';
      const latest = loadEmailReportConfig();
      saveEmailReportConfig({
        ...latest,
        lastError,
      });
    } finally {
      inFlightMonths.delete(target.monthKey);
    }
  }

  return { sentKeys, error: lastError };
}
