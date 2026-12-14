import { useEffect, useRef, useState } from 'react';
import { X, Download, Upload, ShieldCheck } from 'lucide-react';
import { DAILY_TARGETS_KEY, DEFAULT_DAILY_TARGETS, loadDailyTargets, TARGET_CATEGORIES, validTargetRange } from '../utils/dailyTargets';
import type { DailyTargets } from '../utils/dailyTargets';
import {
  exportBrowserWorkspaceBackup,
  importBrowserWorkspaceBackup,
  loadBackupStatus,
  makeManualBackup,
  restoreLocalBackup,
  saveBackupSettings,
} from '../utils/localBackups';
import type { BackupStatus } from '../utils/localBackups';
import { isLocalDesktopRuntime } from '../utils/runtimeEnv';

const field = 'w-full min-w-0 rounded-lg border border-[var(--border-paper)] bg-paper-card px-2.5 py-2 text-sm text-ink-primary';
const button = 'rounded-lg border border-[var(--border-paper)] px-3 py-2 text-xs font-semibold text-ink-primary hover:bg-paper-light disabled:opacity-50';
const primary = 'rounded-lg bg-[var(--ink-primary)] px-3 py-2 text-xs font-semibold text-[var(--card-paper)] hover:opacity-80 disabled:opacity-50';

function DurationInput({ name, value, onChange }: { name: string; value: number; onChange: (minutes: number) => void }) {
  return (
    <div role="group" aria-label={name} className="grid grid-cols-2 gap-2">
      <label className="space-y-1 text-xs text-ink-secondary">
        <span>Hours</span>
        <input aria-label={`${name} hours`} className={field} type="number" min={0} max={24} value={Math.floor(value / 60)}
          onChange={(event) => { if (event.target.validity.valid) onChange((event.target.valueAsNumber || 0) * 60 + value % 60); }} />
      </label>
      <label className="space-y-1 text-xs text-ink-secondary">
        <span>Minutes</span>
        <input aria-label={`${name} minutes`} className={field} type="number" min={0} max={59} value={value % 60}
          onChange={(event) => { if (event.target.validity.valid) onChange(Math.floor(value / 60) * 60 + (event.target.valueAsNumber || 0)); }} />
      </label>
    </div>
  );
}

export function LocalDataSettingsModal({ onClose, onTargetsSaved }: { onClose: () => void; onTargetsSaved: (targets: DailyTargets) => void }) {
  const isDesktopLocal = import.meta.env.VITE_PUBLIC_WEB !== 'true' && isLocalDesktopRuntime();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [tab, setTab] = useState<'backups' | 'targets'>('backups');
  const [status, setStatus] = useState<BackupStatus | null>(null);
  const [location, setLocation] = useState('');
  const [retention, setRetention] = useState(30);
  const [selected, setSelected] = useState('');
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [isPersistedStorage, setIsPersistedStorage] = useState<boolean | null>(null);
  const [targets, setTargets] = useState(loadDailyTargets);

  useEffect(() => {
    if (tab !== 'backups') return;
    if (!isDesktopLocal) {
      navigator.storage?.persisted?.().then(setIsPersistedStorage).catch(() => {});
      return;
    }
    let cancelled = false;
    loadBackupStatus().then((next) => {
      if (cancelled) return;
      setStatus(next);
      setLocation(next.location);
      setRetention(next.retention);
    }).catch((reason: unknown) => {
      if (!cancelled) setError(reason instanceof Error ? reason.message : 'Backups are unavailable.');
    });
    return () => { cancelled = true; };
  }, [tab, isDesktopLocal]);

  async function perform(action: () => Promise<void>) {
    setBusy(true);
    setError('');
    setNotice('');
    try { await action(); }
    catch (reason) { setError(reason instanceof Error ? reason.message : 'The operation failed.'); }
    finally { setBusy(false); }
  }

  function applyTargets(next: DailyTargets) {
    setError('');
    setNotice('');
    if (!Object.values(next).every(validTargetRange)) {
      setError('Each minimum must be at or below its maximum. Durations cannot exceed 24 hours.');
      return;
    }
    try {
      localStorage.setItem(DAILY_TARGETS_KEY, JSON.stringify(next));
      setTargets(next);
      onTargetsSaved(next);
      setNotice('Daily targets saved.');
    } catch {
      setError('TIME could not save the targets.');
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[color-mix(in_srgb,var(--bg-paper)_68%,transparent)] p-3" onClick={() => !busy && onClose()}>
      <div role="dialog" aria-modal="true" aria-labelledby="local-data-settings-title"
        className="flex max-h-[92vh] w-full max-w-xl flex-col rounded-2xl border border-[var(--border-paper)] bg-paper-card text-ink-primary shadow-xl"
        onClick={(event) => event.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-[var(--border-paper)] px-5 py-4">
          <h2 id="local-data-settings-title" className="font-serif text-lg font-semibold">Data settings</h2>
          <button type="button" aria-label="Close data settings" disabled={busy} onClick={onClose} className={button}><X className="h-4 w-4" /></button>
        </div>
        <div className="space-y-4 overflow-y-auto p-5">
          <div className="grid grid-cols-2 gap-2" role="group" aria-label="Settings section">
            {([['backups', 'Backup & Restore'], ['targets', 'Daily Targets']] as const).map(([value, label]) => (
              <button key={value} type="button" disabled={busy} aria-pressed={tab === value} onClick={() => { setTab(value); setError(''); setNotice(''); setConfirm(false); }}
                className={`${button} aria-pressed:bg-paper-light aria-pressed:border-[var(--horo-lapis)]`}>{label}</button>
            ))}
          </div>
          {tab === 'backups' ? (
            isDesktopLocal ? (
              <div className="space-y-4">
                <p className="text-sm text-ink-secondary">TIME makes one encrypted backup each day it is running. Restore requires the same Windows account.</p>
                <p className="text-sm font-medium">Last successful backup: {status?.lastBackup ? new Date(status.lastBackup).toLocaleString() : 'None yet'}</p>
                <div className="space-y-3 border-y border-[var(--border-paper)] py-4">
                  <label className="block space-y-1 text-xs">Backup location<input className={field} value={location} onChange={(event) => setLocation(event.target.value)} disabled={busy || !status} /></label>
                  <label className="block max-w-48 space-y-1 text-xs">Daily backups to retain<input className={field} type="number" min={1} max={365} value={retention || ''} onChange={(event) => setRetention(event.target.valueAsNumber || 0)} disabled={busy || !status} /></label>
                  <div className="flex flex-wrap gap-2">
                    <button className={button} type="button" disabled={busy || !status} onClick={() => void perform(async () => {
                      const next = await saveBackupSettings(location, retention);
                      setStatus(next); setLocation(next.location); setSelected(''); setConfirm(false); setNotice('Backup settings saved.');
                    })}>Save Backup Settings</button>
                    <button className={primary} type="button" disabled={busy || !status} onClick={() => void perform(async () => {
                      setStatus(await makeManualBackup()); setNotice('Backup created and verified.');
                    })}>Back Up Now</button>
                  </div>
                </div>
                <label className="block space-y-1 text-xs">Backup to restore
                  <select className={field} disabled={busy || !status?.files.length} value={selected} onChange={(event) => { setSelected(event.target.value); setConfirm(false); }}>
                    <option value="">Choose a backup</option>
                    {status?.files.map((file) => <option key={file.name} value={file.name}>{new Date(file.timestamp).toLocaleString()} · {file.kind}</option>)}
                  </select>
                </label>
                {confirm ? (
                  <div className="space-y-2 rounded-lg border border-[var(--border-paper)] bg-paper-light p-3">
                    <p className="text-sm">Restore this backup and replace the current TIME records? TIME will first save a safety backup.</p>
                    <div className="flex gap-2">
                      <button className={button} type="button" disabled={busy} onClick={() => setConfirm(false)}>Cancel</button>
                      <button className={primary} type="button" disabled={busy} onClick={() => void perform(() => restoreLocalBackup(selected))}>Confirm Restore</button>
                    </div>
                  </div>
                ) : <button className={button} type="button" disabled={!selected || busy} onClick={() => setConfirm(true)}>Restore Backup</button>}
              </div>
            ) : (
              <div className="space-y-4">
                <div className="rounded-xl border border-[var(--border-paper)] bg-paper-light p-3.5 space-y-1.5">
                  <p className="text-xs font-semibold flex items-center gap-1.5 text-ink-primary">
                    <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                    Private On-Device Browser Storage
                  </p>
                  <p className="text-xs text-ink-secondary leading-relaxed">
                    Your habits, 24h diary logs, and preferences stay strictly inside this browser profile (IndexedDB + localStorage) and are never sent to any server. Clearing browser site data can remove local records—export a JSON backup regularly.
                  </p>
                  {isPersistedStorage !== null && (
                    <p className="text-[11px] font-mono text-ink-muted">
                      Persistent storage: {isPersistedStorage ? 'Granted' : 'Standard browser quota'}
                    </p>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    className={primary}
                    type="button"
                    disabled={busy}
                    onClick={() => void perform(async () => {
                      const res = await exportBrowserWorkspaceBackup();
                      setNotice(`Exported ${res.filename} (${res.keyCount} preference/record groups).`);
                    })}
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <Download className="w-3.5 h-3.5" />
                      Export Backup (.json)
                    </span>
                  </button>
                  <button
                    className={button}
                    type="button"
                    disabled={busy}
                    onClick={() => fileInputRef.current?.click()}
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <Upload className="w-3.5 h-3.5" />
                      Import / Restore Backup
                    </span>
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="application/json,.json"
                    className="hidden"
                    onChange={(event) => {
                      const file = event.target.files?.[0];
                      event.target.value = '';
                      if (!file) return;
                      void perform(async () => {
                        const text = await file.text();
                        await importBrowserWorkspaceBackup(text);
                      });
                    }}
                  />
                </div>
              </div>
            )
          ) : (
            <div className="space-y-4">
              {TARGET_CATEGORIES.map(([key, label]) => (
                <fieldset key={key} className="space-y-2 border-b border-[var(--border-paper)] pb-3">
                  <legend className="text-sm font-semibold">{label}</legend>
                  <div className={key === 'waste' ? 'max-w-48' : 'grid grid-cols-2 gap-4'}>
                    {(key === 'waste' ? ['max'] as const : ['min', 'max'] as const).map((bound) => (
                      <div key={bound}>
                        <p className="mb-1 text-xs font-medium">{bound === 'min' ? 'Minimum' : key === 'waste' ? 'Limit' : 'Maximum'}</p>
                        <DurationInput name={`${label} ${bound === 'min' ? 'minimum' : 'maximum'}`} value={targets[key][bound]} onChange={(minutes) => setTargets((current) => ({ ...current, [key]: { ...current[key], [bound]: minutes } }))} />
                      </div>
                    ))}
                  </div>
                </fieldset>
              ))}
              <div className="flex flex-wrap gap-2">
                <button className={button} type="button" onClick={() => applyTargets(DEFAULT_DAILY_TARGETS)}>Reset to Default</button>
                <button className={primary} type="button" onClick={() => applyTargets(targets)}>Save Targets</button>
              </div>
            </div>
          )}
          {busy && <p role="status" className="text-sm text-ink-secondary">Working…</p>}
          {error && <p role="alert" className="text-sm text-[var(--horo-oxblood)]">{error}</p>}
          {notice && <p role="status" className="text-sm text-ink-primary">{notice}</p>}
        </div>
      </div>
    </div>
  );
}
