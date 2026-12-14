import { isBackupKey, isBrowserBackup } from './backupSchema';
import type { BrowserBackup } from './backupSchema';
import { readBackupStores, replaceBackupStores } from './indexedDbStorage';
import { isLocalDesktopRuntime } from './runtimeEnv';
import { getTodayDateString } from './timelogStorage';

export interface BackupStatus {
  location: string;
  retention: number;
  lastBackup: number | null;
  files: { name: string; kind: 'daily' | 'manual' | 'safety'; timestamp: number }[];
}

const DAILY_KEY = 'time_last_automatic_backup_day';
const RESTORE_LOCK_KEY = 'time_backup_restore_in_progress';
export const RESTORE_REVISION_KEY = 'time_backup_restore_revision';
let restoring = false;
let daily: Promise<void> | undefined;

export function isBackupRestoring() {
  try { return restoring || Number(localStorage.getItem(RESTORE_LOCK_KEY)) > Date.now(); }
  catch { return restoring; }
}

export function lastRestoreTime() {
  try { return Number(localStorage.getItem(RESTORE_REVISION_KEY)) || 0; }
  catch { return 0; }
}

async function request<T>(action: string, details: object = {}): Promise<T> {
  const response = await fetch('/api/local-backups', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    cache: 'no-store', body: JSON.stringify({ action, ...details }),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || 'Local backups are unavailable.');
  return result;
}

async function capture(): Promise<BrowserBackup> {
  const stores = await readBackupStores();
  const local: Record<string, string> = {};
  for (const key of Object.keys(localStorage)) {
    if (!isBackupKey(key)) continue;
    const value = localStorage.getItem(key);
    if (value !== null) local[key] = value;
  }
  return { stores, local };
}

async function replace(data: BrowserBackup) {
  await replaceBackupStores(data.stores);
  for (const key of Object.keys(localStorage)) if (isBackupKey(key)) localStorage.removeItem(key);
  for (const [key, value] of Object.entries(data.local)) localStorage.setItem(key, value);
}

export const loadBackupStatus = () => request<BackupStatus>('status');

export async function saveBackupSettings(location: string, retention: number) {
  const status = await request<BackupStatus>('settings', { location, retention });
  localStorage.removeItem(DAILY_KEY);
  return status;
}

export async function makeManualBackup() {
  if (isBackupRestoring()) throw new Error('Wait for the restore to finish before making another backup.');
  return request<BackupStatus>('manual', { day: getTodayDateString(), browser: await capture() });
}

export function runDailyBackup(): Promise<void> {
  if (!isLocalDesktopRuntime() || isBackupRestoring()) return Promise.resolve();
  daily ??= (async () => {
    const day = getTodayDateString();
    if (localStorage.getItem(DAILY_KEY) === day) return;
    await request('daily', { day, browser: await capture() });
    localStorage.setItem(DAILY_KEY, day);
  })().finally(() => { daily = undefined; });
  return daily;
}

export async function exportBrowserWorkspaceBackup(): Promise<{ filename: string; keyCount: number }> {
  const browser = await capture();
  const payload = {
    app: 'TIME',
    version: 1,
    exportedAt: new Date().toISOString(),
    browser,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const filename = `TIME-workspace-backup-${getTodayDateString()}.json`;
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
  return { filename, keyCount: Object.keys(browser.local).length };
}

export async function importBrowserWorkspaceBackup(rawText: string): Promise<void> {
  if (isBackupRestoring()) throw new Error('A restore is already running.');
  const parsed: unknown = JSON.parse(rawText);
  const candidate =
    parsed && typeof parsed === 'object' && 'browser' in parsed
      ? (parsed as { browser: unknown }).browser
      : parsed;

  if (!isBrowserBackup(candidate)) {
    throw new Error('Invalid TIME backup file format.');
  }

  restoring = true;
  try {
    const before = await capture();
    try {
      await replace(candidate);
    } catch (err) {
      await replace(before).catch(() => {});
      throw err;
    }
    localStorage.setItem(RESTORE_REVISION_KEY, String(Date.now()));
    window.location.reload();
  } finally {
    restoring = false;
  }
}

export async function restoreLocalBackup(name: string): Promise<void> {
  if (isBackupRestoring()) throw new Error('A restore is already running.');
  restoring = true;
  try {
    localStorage.setItem(RESTORE_LOCK_KEY, String(Date.now() + 180000));
    await daily?.catch(() => {});
    const before = await capture();
    const result = await request<{ token: string; browser: BrowserBackup }>('prepare', {
      name, day: getTodayDateString(), browser: before,
    });
    if (!isBrowserBackup(result.browser)) throw new Error('The backup records failed validation.');

    try {
      await replace(result.browser);
      await request('commit', { token: result.token }).catch((error) => {
        if (!(error instanceof TypeError)) throw error;
        return request('commit', { token: result.token });
      });
    } catch (error) {
      await request('cancel', { token: result.token }).catch(() => {});
      try {
        await replace(before);
      } catch {
        throw new Error('The restore could not be completed. Recover the previous records from the safety backup before continuing.');
      }
      throw error;
    }

    localStorage.setItem(RESTORE_REVISION_KEY, String(Date.now()));
    window.location.reload();
  } finally {
    restoring = false;
    try { localStorage.removeItem(RESTORE_LOCK_KEY); } catch { /* The lock expires after three minutes. */ }
  }
}
