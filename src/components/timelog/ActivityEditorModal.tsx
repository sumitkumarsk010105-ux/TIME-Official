import { getTrustedNowIso } from '../../utils/trustedTime';
import React, { useState, useEffect } from 'react';
import { X, Sparkles, Trash2, Clock, AlertTriangle } from 'lucide-react';
import type { Activity, CustomSubject } from '../../types/timelog';
import type { CategoryId } from '../../types';
import { CATEGORIES } from '../../types';
import { classifyActivityTitle } from '../../utils/nlpClassifier';
import { getActivityDisplayTitle, minuteToTimeString } from '../../utils/timelogStorage';
import { playCompleteSound, playResetSound } from '../../utils/sound';
import { useModalKeyboard } from '../../utils/useModalKeyboard';

interface ActivityEditorModalProps {
  isOpen: boolean;
  onClose: () => void;
  activity: Activity | null;
  allDayActivities: Activity[];
  customSubjects: CustomSubject[];
  timeFormat: '12h' | '24h';
  onSave: (activity: Activity) => void;
  onDelete: (id: string) => void;
  onSplit?: (activity: Activity, splitMinute: number) => void;
  onMerge?: (actA: Activity, actB: Activity) => void;
}

export const ActivityEditorModal: React.FC<ActivityEditorModalProps> = ({
  isOpen,
  onClose,
  activity,
  allDayActivities,
  customSubjects,
  timeFormat,
  onSave,
  onDelete,
}) => {
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<CategoryId>('prod');
  const [startMinute, setStartMinute] = useState(0);
  const [endMinute, setEndMinute] = useState(60);
  const [notes, setNotes] = useState('');
  const [autoReason, setAutoReason] = useState<string>('');
  const [confidence, setConfidence] = useState<'high' | 'medium' | 'low'>('low');
  const [isManualOverride, setIsManualOverride] = useState(false);
  const [overlapAttemptError, setOverlapAttemptError] = useState(false);

  useEffect(() => {
    if (activity) {
      setTitle(activity.title);
      setCategory(activity.category);
      setStartMinute(activity.startMinute);
      setEndMinute(activity.endMinute);
      setNotes(activity.notes || '');
      setIsManualOverride(
        allDayActivities.some((a) => a.id === activity.id) ||
          Boolean(activity.title && activity.title.trim().length > 0)
      );
      setOverlapAttemptError(false);
    }
  }, [activity]);

  // Live Auto-Classification on title change as you type
  const handleTitleChange = (val: string) => {
    setTitle(val);
    if (!isManualOverride) {
      const result = classifyActivityTitle(val, customSubjects);
      setCategory(result.category);
      setAutoReason(result.reason);
      setConfidence(result.confidence);
    }
  };

  const handleManualCategorySelect = (catId: CategoryId) => {
    setCategory(catId);
    setIsManualOverride(true);
    setAutoReason('Manually overridden by you');
    setConfidence('high');
  };

  useModalKeyboard(isOpen && Boolean(activity), onClose);

  if (!isOpen || !activity) return null;

  const durationMinutes = Math.max(0, endMinute - startMinute);
  const durationHours = (durationMinutes / 60).toFixed(1);

  // Check for conflicts / overlaps with other activities on the same day
  const effectiveStart = Math.min(startMinute, endMinute - 15);
  const effectiveEnd = Math.max(startMinute + 15, endMinute);

  const overlappingActivities = allDayActivities.filter((a) => {
    if (a.id === activity.id) return false;
    return effectiveStart < a.endMinute && effectiveEnd > a.startMinute;
  });

  const hasOverlap = overlappingActivities.length > 0;

  // Find next available free slot with at least required duration
  const findNextFreeSlot = () => {
    const dur = effectiveEnd - effectiveStart;
    const sorted = [...allDayActivities]
      .filter((a) => a.id !== activity.id)
      .sort((a, b) => a.startMinute - b.startMinute);

    let candidateStart = effectiveEnd; // Start checking right after current desired start/end
    if (candidateStart + dur > 1440) candidateStart = 0;

    // Check slots from candidateStart to 1440, then 0 to candidateStart
    for (let s = candidateStart; s <= 1440 - dur; s += 15) {
      const e = s + dur;
      const overlaps = sorted.some((a) => s < a.endMinute && e > a.startMinute);
      if (!overlaps) {
        setStartMinute(s);
        setEndMinute(e);
        return;
      }
    }

    // Try from 0 upwards
    for (let s = 0; s < candidateStart; s += 15) {
      const e = s + dur;
      const overlaps = sorted.some((a) => s < a.endMinute && e > a.startMinute);
      if (!overlaps) {
        setStartMinute(s);
        setEndMinute(e);
        return;
      }
    }
  };

  const handleSaveSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    if (!category || !(category in CATEGORIES)) return;
    if (
      !Number.isFinite(startMinute) ||
      !Number.isFinite(endMinute) ||
      startMinute < 0 ||
      endMinute > 1440 ||
      endMinute <= startMinute
    ) {
      return;
    }

    if (hasOverlap) {
      setOverlapAttemptError(true);
      return;
    }

    const catDef = CATEGORIES[category] || CATEGORIES.prod;
    const updated: Activity = {
      ...activity,
      title: title.trim(),
      category,
      color: catDef.color,
      startMinute: effectiveStart,
      endMinute: effectiveEnd,
      notes: notes.trim(),
      updatedAt: getTrustedNowIso(),
    };

    playCompleteSound();
    onSave(updated);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-lg max-h-[90vh] flex flex-col bg-paper-card dark:bg-paper-darkcard rounded-2xl shadow-2xl border border-[var(--border-paper)] text-ink-primary dark:text-ink-darkprimary overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--border-paper)] bg-paper-inset">
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-xl bg-sky-500/10 text-sky-600 dark:text-sky-400 border border-sky-500/20">
              <Clock className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-serif text-lg font-bold">Edit Time Diary Block</h2>
              <p className="text-xs text-ink-secondary dark:text-ink-darksecondary font-mono">
                {minuteToTimeString(startMinute, timeFormat)} – {minuteToTimeString(endMinute, timeFormat)} ({durationMinutes} mins / {durationHours} hrs)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-ink-muted hover:text-ink-primary"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Form Body */}
        <form onSubmit={handleSaveSubmit} className="flex-1 overflow-y-auto p-6 space-y-4">
          {/* Title with live Auto-Classification feedback */}
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-ink-secondary dark:text-ink-darksecondary mb-1">
              Activity Title
            </label>
            <input
              type="text"
              autoFocus
              value={title}
              onChange={(e) => handleTitleChange(e.target.value)}
              placeholder="e.g. Deep Work on Operating Systems, Doomscrolling reels, Power nap..."
              className="w-full px-3.5 py-2 text-sm rounded-xl border border-[var(--border-paper)] bg-paper-card text-ink-primary dark:text-ink-darkprimary focus:outline-none focus:ring-2 focus:ring-cyan-500/40"
            />

            {/* Classification Explainer Pill */}
            {autoReason && (
              <div className="mt-1.5 flex items-center justify-between text-xs font-mono text-ink-muted">
                <div className="flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-sky-500 flex-shrink-0" />
                  <span>
                    Auto-decision: <strong className="text-ink-primary dark:text-ink-darkprimary">{autoReason}</strong>
                  </span>
                </div>
                {isManualOverride && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsManualOverride(false);
                      const result = classifyActivityTitle(title, customSubjects);
                      setCategory(result.category);
                      setAutoReason(result.reason);
                      setConfidence(result.confidence);
                    }}
                    className="text-xs text-sky-500 hover:underline"
                  >
                    Reset to Auto
                  </button>
                )}
              </div>
            )}
          </div>

          {/* 4 Category Selector Pills */}
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-ink-secondary dark:text-ink-darksecondary mb-1.5 flex items-center justify-between">
              <span>Category (Tap to Change / Override)</span>
              {isManualOverride && (
                <span className="text-xs text-[var(--gold-ink)] font-mono font-normal">
                  Manual choice locked
                </span>
              )}
            </label>
            <div className="grid grid-cols-2 gap-2">
              {(Object.keys(CATEGORIES) as CategoryId[]).map((catId) => {
                const cat = CATEGORIES[catId];
                const isSelected = category === catId;

                return (
                  <button
                    key={catId}
                    type="button"
                    onClick={() => handleManualCategorySelect(catId)}
                    className={`p-2.5 rounded-xl border text-left flex items-center gap-2 transition-all ${
                      isSelected
                        ? 'ring-2 ring-[var(--horo-lapis)] shadow-sm border-transparent'
                        : 'border-[var(--border-paper)] hover:border-[var(--border-paper)] bg-paper-card'
                    }`}
                    style={{
                      backgroundColor: isSelected ? `${cat.color}25` : undefined,
                    }}
                  >
                    <div
                      className="w-3 h-3 rounded-full flex-shrink-0"
                      style={{ backgroundColor: cat.color }}
                    />
                    <div className="min-w-0">
                      <p className="font-sans text-xs font-bold leading-tight truncate" style={{ color: isSelected ? `var(--category-${cat.id}-ink)` : undefined }}>
                        {cat.badge}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Time range slider / 15-min inputs */}
          <div className="space-y-2">
            <div className="grid grid-cols-2 gap-3 p-3 rounded-xl bg-paper-inset border border-[var(--border-paper)]">
              <div>
                <label className="block text-xs font-mono text-ink-muted mb-1">
                  Start Time (15m snap)
                </label>
                <select
                  value={startMinute}
                  onChange={(e) => {
                    const nextStart = parseInt(e.target.value, 10);
                    setStartMinute(nextStart);
                    setOverlapAttemptError(false);
                    if (endMinute <= nextStart) {
                      setEndMinute(Math.min(1440, nextStart + 15));
                    }
                  }}
                  className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-[var(--border-paper)] bg-paper-card font-mono"
                >
                  {Array.from({ length: 96 }, (_, i) => i * 15).map((m) => (
                    <option key={m} value={m}>
                      {minuteToTimeString(m, timeFormat)}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-mono text-ink-muted mb-1">
                  End Time (15m snap)
                </label>
                <select
                  value={endMinute}
                  onChange={(e) => setEndMinute(parseInt(e.target.value, 10))}
                  className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-[var(--border-paper)] bg-paper-card font-mono"
                >
                  {Array.from({ length: 96 }, (_, i) => (i + 1) * 15).map((m) => (
                    <option key={m} value={m} disabled={m <= startMinute}>
                      {minuteToTimeString(m, timeFormat)}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Live Overlap Warning & One-Click Fix */}
            {hasOverlap && (
              <div className={`p-3 rounded-xl border flex items-center justify-between gap-3 animate-in fade-in ${
                overlapAttemptError
                  ? 'bg-rose-500/15 border-rose-500/50'
                  : 'bg-[#D2AF26]/10 border-[#D2AF26]/30'
              }`}>
                <div className={`flex items-center gap-2 text-xs ${
                  overlapAttemptError ? 'text-rose-600 dark:text-rose-400' : 'text-[var(--gold-ink)]'
                }`}>
                  <AlertTriangle className="w-4 h-4 flex-shrink-0" />
                  <span>
                    <strong>Overlap detected!</strong> Conflicting with{' '}
                    {overlappingActivities.map((a) => `${getActivityDisplayTitle(a.title, (CATEGORIES[a.category] || CATEGORIES.prod).name)} (${minuteToTimeString(a.startMinute, timeFormat)}–${minuteToTimeString(a.endMinute, timeFormat)})`).join(', ')}.
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setOverlapAttemptError(false);
                    findNextFreeSlot();
                  }}
                  className="px-2.5 py-1 text-xs font-sans font-bold bg-[#D2AF26] hover:bg-[#D2AF26]/90 text-stone-950 rounded-lg shadow-xs transition-colors whitespace-nowrap"
                >
                  Jump to Next Free Time →
                </button>
              </div>
            )}
          </div>

          </form>

        {/* Modal Sticky Footer */}
        <div className="px-6 py-4 border-t border-[var(--border-paper)] bg-paper-inset flex items-center justify-between flex-shrink-0">
          <button
            type="button"
            onClick={() => {
              if (confirm('Delete this diary time block?')) {
                playResetSound();
                onDelete(activity.id);
                onClose();
              }
            }}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/20 rounded-xl transition-colors"
          >
            <Trash2 className="w-4 h-4" />
            <span>Delete</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-ink-muted hover:text-ink-primary"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSaveSubmit}
              className="px-5 py-2 text-xs font-bold uppercase tracking-wider bg-ink-primary hover:bg-paper-action-hover text-[var(--card-paper)] rounded-xl transition-all shadow-sm active:scale-95"
            >
              Save Diary Block
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
