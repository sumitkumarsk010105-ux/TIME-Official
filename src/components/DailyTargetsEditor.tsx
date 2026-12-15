import { useEffect, useState } from 'react';
import {
  cloneEmptyTargets,
  durationPartsToMinutes,
  TARGET_CATEGORIES,
  validTargetRange,
} from '../utils/dailyTargets';
import type { DailyTargets, TargetCategory } from '../utils/dailyTargets';

const field =
  'w-full min-w-0 rounded-lg border border-[var(--border-paper)] bg-paper-card px-2.5 py-2 text-sm text-ink-primary focus:outline-none focus:ring-1 focus:ring-[var(--horo-lapis)]';
const button =
  'rounded-lg border border-[var(--border-paper)] px-3 py-2 text-xs font-semibold text-ink-primary hover:bg-paper-light disabled:opacity-50 transition-colors';
const primary =
  'rounded-lg bg-[var(--ink-primary)] px-3.5 py-2 text-xs font-semibold text-[var(--card-paper)] hover:opacity-85 disabled:opacity-50 transition-opacity';

interface CategoryDraft {
  enabled: boolean;
  minH: string;
  minM: string;
  maxH: string;
  maxM: string;
}

type DraftMap = Record<TargetCategory, CategoryDraft>;

const PLACEHOLDERS: Record<TargetCategory, { minH: string; maxH: string; maxM: string }> = {
  prod: { minH: '7', maxH: '10', maxM: '0' },
  fitness: { minH: '1', maxH: '2', maxM: '0' },
  sleep: { minH: '7', maxH: '8', maxM: '0' },
  waste: { minH: '0', maxH: '0', maxM: '30' },
};

function toDraftMap(targets: DailyTargets): DraftMap {
  const result = {} as DraftMap;
  for (const [key] of TARGET_CATEGORIES) {
    const range = targets[key];
    if (range && validTargetRange(range)) {
      result[key] = {
        enabled: true,
        minH: String(Math.floor(range.min / 60)),
        minM: String(range.min % 60),
        maxH: String(Math.floor(range.max / 60)),
        maxM: String(range.max % 60),
      };
    } else {
      result[key] = {
        enabled: false,
        minH: '',
        minM: '',
        maxH: '',
        maxM: '',
      };
    }
  }
  return result;
}

interface DurationFieldsProps {
  name: string;
  hours: string;
  minutes: string;
  hourPlaceholder: string;
  minutePlaceholder: string;
  onHoursChange: (value: string) => void;
  onMinutesChange: (value: string) => void;
}

function DurationFields({
  name,
  hours,
  minutes,
  hourPlaceholder,
  minutePlaceholder,
  onHoursChange,
  onMinutesChange,
}: DurationFieldsProps) {
  return (
    <div role="group" aria-label={name} className="grid grid-cols-2 gap-2">
      <label className="space-y-1 text-xs text-ink-secondary">
        <span>Hours</span>
        <input
          aria-label={`${name} hours`}
          className={field}
          type="text"
          inputMode="numeric"
          placeholder={hourPlaceholder}
          value={hours}
          onChange={(e) => onHoursChange(e.target.value)}
        />
      </label>
      <label className="space-y-1 text-xs text-ink-secondary">
        <span>Minutes</span>
        <input
          aria-label={`${name} minutes`}
          className={field}
          type="text"
          inputMode="numeric"
          placeholder={minutePlaceholder}
          value={minutes}
          onChange={(e) => onMinutesChange(e.target.value)}
        />
      </label>
    </div>
  );
}

interface DailyTargetsEditorProps {
  initialTargets: DailyTargets;
  onSave: (targets: DailyTargets) => void;
  onSkipOrReset?: () => void;
  resetLabel?: string;
  saveLabel?: string;
  onDraftChange?: () => void;
}

export function DailyTargetsEditor({
  initialTargets,
  onSave,
  onSkipOrReset,
  resetLabel = 'Clear All',
  saveLabel = 'Save Targets',
  onDraftChange,
}: DailyTargetsEditorProps) {
  const [drafts, setDrafts] = useState<DraftMap>(() => toDraftMap(initialTargets));
  const [error, setError] = useState('');

  useEffect(() => {
    setDrafts(toDraftMap(initialTargets));
    setError('');
  }, [initialTargets]);

  const updateDraft = (key: TargetCategory, patch: Partial<CategoryDraft>) => {
    setError('');
    onDraftChange?.();
    setDrafts((prev) => ({
      ...prev,
      [key]: { ...prev[key], ...patch },
    }));
  };

  const handleSave = () => {
    setError('');
    const next = cloneEmptyTargets();

    for (const [key, label] of TARGET_CATEGORIES) {
      const d = drafts[key];
      if (!d.enabled) {
        next[key] = null;
        continue;
      }

      if (key === 'waste') {
        if (d.maxH.trim() === '' && d.maxM.trim() === '') {
          setError(`Enter a limit for ${label}, or leave it skipped.`);
          return;
        }
        const parsedMax = durationPartsToMinutes(d.maxH.trim() === '' ? '0' : d.maxH, d.maxM.trim() === '' ? '0' : d.maxM);
        if (!parsedMax.valid) {
          setError(`${label}: ${parsedMax.error}`);
          return;
        }
        next[key] = { min: 0, max: parsedMax.minutes };
        continue;
      }

      const hasMin = d.minH.trim() !== '' || d.minM.trim() !== '';
      const hasMax = d.maxH.trim() !== '' || d.maxM.trim() !== '';
      if (!hasMin || !hasMax) {
        setError(`Enter both minimum and maximum duration for ${label}, or skip this category.`);
        return;
      }

      const parsedMin = durationPartsToMinutes(d.minH.trim() === '' ? '0' : d.minH, d.minM.trim() === '' ? '0' : d.minM);
      if (!parsedMin.valid) {
        setError(`${label} minimum: ${parsedMin.error}`);
        return;
      }

      const parsedMax = durationPartsToMinutes(d.maxH.trim() === '' ? '0' : d.maxH, d.maxM.trim() === '' ? '0' : d.maxM);
      if (!parsedMax.valid) {
        setError(`${label} maximum: ${parsedMax.error}`);
        return;
      }

      if (parsedMin.minutes > parsedMax.minutes) {
        setError(`${label}: Minimum duration cannot exceed maximum duration.`);
        return;
      }

      next[key] = { min: parsedMin.minutes, max: parsedMax.minutes };
    }

    onSave(next);
  };

  const handleClearOrSkip = () => {
    setError('');
    if (onSkipOrReset) {
      onSkipOrReset();
    } else {
      const cleared = cloneEmptyTargets();
      setDrafts(toDraftMap(cleared));
      onSave(cleared);
    }
  };

  return (
    <div className="space-y-4">
      {TARGET_CATEGORIES.map(([key, label]) => {
        const draft = drafts[key];
        const ph = PLACEHOLDERS[key];
        return (
          <fieldset
            key={key}
            className="space-y-2.5 rounded-xl border border-[var(--border-paper)] bg-paper-light/40 p-3.5"
          >
            <div className="flex items-center justify-between gap-2">
              <legend className="text-sm font-semibold text-ink-primary">{label}</legend>
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-ink-secondary select-none">
                <input
                  type="checkbox"
                  aria-label={`Configure ${label}`}
                  checked={draft.enabled}
                  onChange={(e) => updateDraft(key, { enabled: e.target.checked })}
                  className="h-3.5 w-3.5 rounded accent-[var(--horo-lapis)]"
                />
                <span>{draft.enabled ? 'Configured' : 'Skipped'}</span>
              </label>
            </div>

            {draft.enabled ? (
              <div className={key === 'waste' ? 'max-w-52' : 'grid grid-cols-1 sm:grid-cols-2 gap-4'}>
                {key !== 'waste' && (
                  <div>
                    <p className="mb-1 text-xs font-medium text-ink-secondary">Minimum</p>
                    <DurationFields
                      name={`${label} minimum`}
                      hours={draft.minH}
                      minutes={draft.minM}
                      hourPlaceholder={ph.minH}
                      minutePlaceholder="0"
                      onHoursChange={(v) => updateDraft(key, { minH: v })}
                      onMinutesChange={(v) => updateDraft(key, { minM: v })}
                    />
                  </div>
                )}
                <div>
                  <p className="mb-1 text-xs font-medium text-ink-secondary">
                    {key === 'waste' ? 'Limit' : 'Maximum'}
                  </p>
                  <DurationFields
                    name={`${label} maximum`}
                    hours={draft.maxH}
                    minutes={draft.maxM}
                    hourPlaceholder={ph.maxH}
                    minutePlaceholder={ph.maxM}
                    onHoursChange={(v) => updateDraft(key, { maxH: v })}
                    onMinutesChange={(v) => updateDraft(key, { maxM: v })}
                  />
                </div>
              </div>
            ) : (
              <p className="text-xs text-ink-muted">
                Unconfigured — dashboard and PDFs will show recorded duration without target judgments.
              </p>
            )}
          </fieldset>
        );
      })}

      {error && (
        <p role="alert" className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs font-medium text-rose-700 dark:text-rose-300">
          {error}
        </p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <button className={button} type="button" onClick={handleClearOrSkip}>
          {resetLabel}
        </button>
        <button className={primary} type="button" onClick={handleSave}>
          {saveLabel}
        </button>
      </div>
    </div>
  );
}
