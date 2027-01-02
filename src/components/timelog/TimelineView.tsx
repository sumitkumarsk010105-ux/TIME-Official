import { getTrustedNow } from '../../utils/trustedTime';
import { CompactSections } from '../CompactSections';
import React, { useState, useRef, useMemo, useEffect, useCallback } from 'react';
import {
  Calendar,
  Sunrise,
  Sunset,
  ChevronLeft,
  ChevronRight,
  Plus,
  Trash2,
  Clock,
  Sparkles,
} from 'lucide-react';
import type { Activity } from '../../types/timelog';
import { CATEGORIES } from '../../types';
import { getActivityDisplayTitle, minuteToTimeString, formatToDDMMYYYY, getTodayDateString } from '../../utils/timelogStorage';
import { playCompleteSound, playResetSound } from '../../utils/sound';
import { SHORTCUT_EVENTS } from '../../utils/keyboardShortcuts';

interface TimelineViewProps {
  currentDate: string; // 'YYYY-MM-DD'
  onChangeDate: (newDate: string) => void;
  activities: Activity[];
  timeFormat: '12h' | '24h';
  onChangeTimeFormat?: (format: '12h' | '24h') => void;
  onOpenCreate: (startMin: number, endMin: number) => void;
  onOpenEdit: (activity: Activity) => void;
  onUpdateActivityTimes: (id: string, startMin: number, endMin: number) => void;
  onClearDay: () => void;
}

const PIXELS_PER_MINUTE = 0.65; // Crisp 12h column scale: 1 hour = 39px, 12h height = 468px (fits on 1 screen)
const HALF_MINUTES = 720;
const HALF_HEIGHT = HALF_MINUTES * PIXELS_PER_MINUTE;
const timelinePosition = (minutes: number) => `${(minutes / HALF_MINUTES) * 100}%`;

export const TimelineView = React.memo<TimelineViewProps>(({
  currentDate,
  onChangeDate,
  activities,
  timeFormat,
  onChangeTimeFormat,
  onOpenCreate,
  onOpenEdit,
  onUpdateActivityTimes,
  onClearDay,
}) => {
  const amContainerRef = useRef<HTMLDivElement>(null);
  const pmContainerRef = useRef<HTMLDivElement>(null);
  const didDragRef = useRef(false);
  const holdCreateRef = useRef<{
    timer: number | null;
    pointerId: number;
    startX: number;
    startY: number;
    halfStart: number;
  } | null>(null);
  const clearHoldCreate = useCallback(() => {
    if (holdCreateRef.current?.timer !== null && holdCreateRef.current?.timer !== undefined) {
      window.clearTimeout(holdCreateRef.current.timer);
    }
    holdCreateRef.current = null;
  }, []);
  const [period, setPeriod] = useState(() =>
    currentDate !== getTodayDateString() || getTrustedNow().getHours() < 12 ? 'AM' : 'PM'
  );
  const [dragState, setDragState] = useState<{
    type: 'create' | 'move' | 'resize-top' | 'resize-bottom';
    activityId?: string;
    halfStart: number;
    startY: number;
    initialStart: number;
    initialEnd: number;
    currentStart: number;
    currentEnd: number;
  } | null>(null);

  // Compute unlogged gaps across the 1440 minutes
  const unloggedGaps = useMemo(() => {
    const sorted = [...activities].sort((a, b) => a.startMinute - b.startMinute);
    const gaps: { start: number; end: number }[] = [];
    let currentMin = 0;

    for (const act of sorted) {
      if (act.startMinute > currentMin) {
        gaps.push({ start: currentMin, end: act.startMinute });
      }
      currentMin = Math.max(currentMin, act.endMinute);
    }

    if (currentMin < 1440) {
      gaps.push({ start: currentMin, end: 1440 });
    }

    return gaps;
  }, [activities]);

  // Snap to 15-minute increments helper
  const snapTo15 = (val: number): number => {
    return Math.max(0, Math.min(1440, Math.round(val / 15) * 15));
  };

  // Convert mouse event Y to minute within a 12h half (0..720 or 720..1440)
  const getMinuteFromY = (clientY: number, halfStart: number): number => {
    const el = halfStart === 0 ? amContainerRef.current : pmContainerRef.current;
    if (!el) return halfStart;
    const rect = el.getBoundingClientRect();
    const relativeY = clientY - rect.top;
    const snapped = snapTo15(halfStart + relativeY * HALF_MINUTES / rect.height);
    return Math.max(halfStart, Math.min(halfStart + HALF_MINUTES, snapped));
  };

  // Pointer (mouse + touch + pen) drag create on empty space
  // Mouse: instant drag. Touch: hold 260ms to start creating (quick swipe still scrolls normally!)
  const handleTimelinePointerDown = (e: React.PointerEvent, halfStart: number) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if ((e.target as HTMLElement).closest('.activity-block')) return;
    didDragRef.current = false;

    if (e.pointerType === 'touch' || e.pointerType === 'pen') {
      clearHoldCreate();
      const pointerId = e.pointerId;
      const startX = e.clientX;
      const startY = e.clientY;
      const timer = window.setTimeout(() => {
        if (!holdCreateRef.current || holdCreateRef.current.pointerId !== pointerId) return;
        holdCreateRef.current = null;
        if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
          try {
            navigator.vibrate(15);
          } catch {
            // ignore
          }
        }
        const min = getMinuteFromY(startY, halfStart);
        setDragState({
          type: 'create',
          halfStart,
          startY,
          initialStart: min,
          initialEnd: Math.min(1440, min + 30),
          currentStart: min,
          currentEnd: Math.min(1440, min + 30),
        });
      }, 260);
      holdCreateRef.current = { timer, pointerId, startX, startY, halfStart };
      return;
    }

    const min = getMinuteFromY(e.clientY, halfStart);
    setDragState({
      type: 'create',
      halfStart,
      startY: e.clientY,
      initialStart: min,
      initialEnd: Math.min(1440, min + 30),
      currentStart: min,
      currentEnd: Math.min(1440, min + 30),
    });
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    // Cancel pending touch hold if the user starts scrolling before 260ms
    const pending = holdCreateRef.current;
    if (pending && pending.pointerId === e.pointerId) {
      if (Math.hypot(e.clientX - pending.startX, e.clientY - pending.startY) >= 8) {
        clearHoldCreate();
      }
      return;
    }

    if (!dragState) return;
    if (Math.abs(e.clientY - dragState.startY) > 4) {
      didDragRef.current = true;
    }
    const currentMin = getMinuteFromY(e.clientY, dragState.halfStart);

    if (dragState.type === 'create') {
      const start = Math.min(dragState.initialStart, currentMin);
      const end = Math.max(dragState.initialStart + 15, currentMin);
      setDragState({
        ...dragState,
        currentStart: snapTo15(start),
        currentEnd: snapTo15(end),
      });
    } else if (dragState.type === 'move' && dragState.activityId) {
      const deltaMin = currentMin - getMinuteFromY(dragState.startY, dragState.halfStart);
      const duration = dragState.initialEnd - dragState.initialStart;
      let newStart = snapTo15(dragState.initialStart + deltaMin);
      let newEnd = newStart + duration;

      if (newStart < 0) {
        newStart = 0;
        newEnd = duration;
      }
      if (newEnd > 1440) {
        newEnd = 1440;
        newStart = 1440 - duration;
      }

      setDragState({
        ...dragState,
        currentStart: newStart,
        currentEnd: newEnd,
      });
    } else if (dragState.type === 'resize-top' && dragState.activityId) {
      const newStart = Math.min(dragState.initialEnd - 15, currentMin);
      setDragState({
        ...dragState,
        currentStart: snapTo15(newStart),
      });
    } else if (dragState.type === 'resize-bottom' && dragState.activityId) {
      const newEnd = Math.max(dragState.initialStart + 15, currentMin);
      setDragState({
        ...dragState,
        currentEnd: snapTo15(newEnd),
      });
    }
  };

  const handlePointerUp = useCallback(() => {
    clearHoldCreate();
    if (!dragState) return;

    if (dragState.type === 'create') {
      const start = Math.min(dragState.currentStart, dragState.currentEnd);
      const end = Math.max(dragState.currentStart, dragState.currentEnd);
      if (end - start >= 15) {
        onOpenCreate(start, end);
      }
    } else if (
      (dragState.type === 'move' ||
        dragState.type === 'resize-top' ||
        dragState.type === 'resize-bottom') &&
      dragState.activityId &&
      didDragRef.current
    ) {
      onUpdateActivityTimes(
        dragState.activityId,
        dragState.currentStart,
        dragState.currentEnd
      );
      playCompleteSound();
    }

    setDragState(null);
  }, [dragState, onOpenCreate, onUpdateActivityTimes, clearHoldCreate]);

  useEffect(() => {
    return () => clearHoldCreate();
  }, [clearHoldCreate]);

  useEffect(() => {
    if (!dragState) return;
    const handleWindowUp = () => handlePointerUp();
    const handleWindowCancel = () => {
      clearHoldCreate();
      setDragState(null);
    };
    const handleWindowBlur = () => {
      clearHoldCreate();
      setDragState(null);
    };
    // Prevent native vertical scroll while actively dragging/creating/resizing a block on mobile
    const handleTouchMove = (ev: TouchEvent) => {
      if (ev.cancelable) ev.preventDefault();
    };
    window.addEventListener('pointerup', handleWindowUp);
    window.addEventListener('pointercancel', handleWindowCancel);
    window.addEventListener('blur', handleWindowBlur);
    window.addEventListener('touchmove', handleTouchMove, { passive: false });
    return () => {
      window.removeEventListener('pointerup', handleWindowUp);
      window.removeEventListener('pointercancel', handleWindowCancel);
      window.removeEventListener('blur', handleWindowBlur);
      window.removeEventListener('touchmove', handleTouchMove);
    };
  }, [dragState, handlePointerUp, clearHoldCreate]);

  // Local-timezone-safe date shifting
  const shiftLocalDate = (deltaDays: number) => {
    const [y, m, day] = currentDate.split('-').map(Number);
    const d = new Date(y, (m || 1) - 1, (day || 1) + deltaDays);
    onChangeDate(getTodayDateString(d));
  };

  const handlePrevDay = () => shiftLocalDate(-1);
  const handleNextDay = () => shiftLocalDate(1);
  const handleToday = () => onChangeDate(getTodayDateString());

  const handleOpenSmartLogActivity = () => {
    // Smart Dynamic Slot finder:
    // 1. If currently viewing today, try current real-world time (snapped to 15m)
    // 2. If slot is occupied or viewing another day, pick the next available unlogged gap or current time's free slot
    const now = getTrustedNow();
    const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    const currentMinNow = snapTo15(now.getHours() * 60 + now.getMinutes());

    let targetStart = currentDate === todayStr ? currentMinNow : 540; // 9:00 AM fallback for past/future
    let targetEnd = Math.min(1440, targetStart + 60);

    // Check if targetStart overlaps with any existing activity
    const isOverlapping = activities.some(
      (a) => targetStart < a.endMinute && targetEnd > a.startMinute
    );

    if (isOverlapping) {
      // Find first unlogged slot of at least 15 mins at or after targetStart
      const futureGap = unloggedGaps.find(
        (g) => g.end > targetStart && g.end - Math.max(g.start, targetStart) >= 15
      );
      if (futureGap) {
        targetStart = Math.max(futureGap.start, targetStart);
        targetEnd = Math.min(futureGap.end, targetStart + 60);
      } else if (unloggedGaps.length > 0) {
        // Fallback to first available gap of the day
        const firstGap = unloggedGaps.find((g) => g.end - g.start >= 15);
        if (firstGap) {
          targetStart = firstGap.start;
          targetEnd = Math.min(firstGap.end, targetStart + 60);
        }
      }
    }

    if (period !== 'Full day') setPeriod(targetStart < 720 ? 'AM' : 'PM');
    onOpenCreate(targetStart, targetEnd);
  };

  const openSmartLogRef = useRef(handleOpenSmartLogActivity);
  openSmartLogRef.current = handleOpenSmartLogActivity;

  useEffect(() => {
    const onLogShortcut = () => openSmartLogRef.current();
    window.addEventListener(SHORTCUT_EVENTS.logActivity, onLogShortcut);
    return () => window.removeEventListener(SHORTCUT_EVENTS.logActivity, onLogShortcut);
  }, []);

  const formattedDateHeader = formatToDDMMYYYY(currentDate, true);
  const formattedDateShort = formatToDDMMYYYY(currentDate, false);

  // Keep the canvas proportional and give tiny or overlapping blocks
  // a separate readable target, including entries sharing the same minute.
  const shortActivities = activities.filter(act => {
    const [start, end] = act.focusRange ?? [act.startMinute, act.endMinute];
    return end - start < 40;
  });

  return (
    <div
      className="diary-card paper-card bg-paper-card rounded-2xl border border-[var(--border-paper)] shadow-sm flex flex-col overflow-hidden select-none"
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
    >
      {/* Top Controls Toolbar */}
      <div className="p-3 sm:p-4 xl:py-2 border-b border-[var(--border-paper)] bg-paper-inset flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        {/* Integrated Chronometer Date Selector */}
        <div className="flex items-center justify-between sm:justify-start rounded-full bg-paper-card border border-[var(--border-paper)] p-1 shadow-sm">
          <button
            type="button"
            aria-label="Previous day"
            onClick={handlePrevDay}
            className="p-1 rounded-full text-ink-muted hover:text-ink-primary hover:bg-paper-hover transition-colors"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>

          <div className="relative flex items-center gap-1.5 px-2.5 sm:px-3 py-1">
            <Calendar className="w-3.5 h-3.5 text-ink-muted flex-shrink-0" />
            <span className="font-mono font-medium text-xs sm:text-sm text-ink-primary dark:text-ink-darkprimary pointer-events-none">
              {formattedDateShort}
            </span>
            <input
              type="date"
              value={currentDate}
              onChange={(e) => e.target.value && onChangeDate(e.target.value)}
              className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
              title="Click to select date"
            />
          </div>

          <button
            type="button"
            aria-label="Next day"
            onClick={handleNextDay}
            className="p-1 rounded-full text-ink-muted hover:text-ink-primary hover:bg-paper-hover transition-colors"
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={handleToday}
            className="px-2.5 py-1 text-xs font-sans font-medium rounded-full bg-paper-inset hover:bg-paper-hover text-ink-secondary ml-1"
          >
            Today
          </button>
        </div>

        {/* Date Title & Indicators */}
        <div className="hidden md:block text-center">
          <p className="font-serif font-bold text-base sm:text-lg text-ink-primary dark:text-ink-darkprimary">
            {formattedDateHeader}
          </p>
          <p className="text-[10px] font-sans font-medium text-ink-muted tracking-wider uppercase mt-0.5">
            1440-Minute Canvas · 15-Minute Snapping
          </p>
        </div>

        {/* Action Buttons & Time Format Pill */}
        <div className="flex items-center justify-between sm:justify-end gap-2 flex-wrap">
          {onChangeTimeFormat && (
            <div className="flex items-center p-0.5 rounded-full bg-paper-inset border border-[var(--border-paper)] text-xs font-mono">
              <button
                type="button"
                onClick={() => onChangeTimeFormat('12h')}
                className={`px-2.5 py-0.5 rounded-full transition-all ${
                  timeFormat === '12h'
                    ? 'bg-paper-action text-[var(--card-paper)] font-medium shadow-xs'
                    : 'text-ink-muted hover:text-ink-primary'
                }`}
              >
                12h
              </button>
              <button
                type="button"
                onClick={() => onChangeTimeFormat('24h')}
                className={`px-2.5 py-0.5 rounded-full transition-all ${
                  timeFormat === '24h'
                    ? 'bg-paper-action text-[var(--card-paper)] font-medium shadow-xs'
                    : 'text-ink-muted hover:text-ink-primary'
                }`}
              >
                24h
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={handleOpenSmartLogActivity}
            className="flex-1 sm:flex-initial flex items-center justify-center gap-1.5 px-3.5 py-1.5 text-xs font-sans font-semibold rounded-full bg-paper-action hover:bg-paper-action-hover text-[var(--card-paper)] shadow-sm transition-all active:scale-95"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Log Activity</span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (activities.length === 0) return;
              if (confirm('Clear Day: Wipe all activities back to a clean slate?')) {
                playResetSound();
                onClearDay();
              }
            }}
            disabled={activities.length === 0}
            className="flex items-center justify-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-xl border border-[var(--border-paper)] text-ink-secondary hover:text-red-600 dark:hover:text-red-400 hover:border-red-300 dark:hover:border-red-800 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Clear Day</span>
          </button>
        </div>
      </div>

      {shortActivities.length > 0 && (
        <div aria-label="Short activities" role="group"
          className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto px-3 py-2 border-b border-[var(--border-paper)]">
          {shortActivities.map(act => {
            const cat = CATEGORIES[act.category] || CATEGORIES.prod;
            const displayTitle = getActivityDisplayTitle(act.title, cat.name);
            return (
              <button key={act.id} type="button" onClick={() => onOpenEdit(act)}
                className="flex items-center min-w-0 max-w-full gap-2 px-2.5 py-1.5 rounded-lg bg-paper-inset text-xs text-ink-primary hover:bg-paper-hover"
                title={displayTitle}>
                <span className="w-2 h-2 shrink-0 rounded-full" style={{ background: act.color }} />
                <span className="truncate">{displayTitle}</span>
                <span className="shrink-0 font-mono">{minuteToTimeString(act.startMinute, timeFormat)} – {minuteToTimeString(act.endMinute, timeFormat)}</span>
              </button>
            );
          })}
        </div>
      )}
      {/* The same two lanes support switching periods and continuous full-day viewing. */}
      <CompactSections label="Diary hours" options={['AM', 'PM', 'Full day']} value={period} onChange={setPeriod} />
      <div data-period={period} className="diary-lanes p-3 sm:p-5 xl:py-3 bg-paper-light dark:bg-paper-dark">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 lg:gap-8">
          {[
            { halfStart: 0, hourStart: 0, label: '00:00 – 12:00 · Morning (AM)', Icon: Sunrise, ink: 'var(--gold-ink)', refObj: amContainerRef },
            { halfStart: 720, hourStart: 12, label: '12:00 – 24:00 · Afternoon & Night (PM)', Icon: Sunset, ink: 'var(--category-fitness-ink)', refObj: pmContainerRef },
          ].map(({ halfStart, hourStart, label, Icon, ink, refObj }) => {
            const halfEnd = halfStart + HALF_MINUTES;
            return (
              <div
                key={`half-${halfStart}`}
                className="flex flex-col"
              >
                <div className="flex items-center gap-2 pb-2.5 mb-3 xl:pb-1.5 xl:mb-2 border-b border-[var(--border-paper)]">
                  <Icon className="w-4 h-4 shrink-0" style={{ color: ink }} aria-hidden="true" />
                  <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-ink-secondary">
                    {label}
                  </span>
                </div>

                <div className="flex">
                  {/* Hour Labels Left Column (12h slice) */}
                  <div
                    className="w-14 sm:w-16 flex-shrink-0 relative select-none pr-1.5 sm:pr-2"
                    style={{ height: `var(--diary-lane-height, ${HALF_HEIGHT}px)` }}
                  >
                    {Array.from({ length: 13 }, (_, hOffset) => {
                      const h = hourStart + hOffset;
                      const minute = h * 60;
                      return (
                        <div
                          key={`hour-${h}`}
                          className="diary-hour absolute right-1 font-mono text-[11px] font-semibold text-ink-muted tabular-nums -translate-y-1/2"
                          style={{ top: timelinePosition(minute - halfStart) }}
                        >
                          {minuteToTimeString(minute, timeFormat)}
                        </div>
                      );
                    })}
                  </div>

                  {/* Timeline Grid & Activity Blocks Area */}
                  <div
                    ref={refObj}
                    onPointerDown={(e) => handleTimelinePointerDown(e, halfStart)}
                    className={`flex-1 relative border-l border-[var(--border-paper)] cursor-crosshair ${dragState ? 'touch-none' : 'touch-pan-y'}`}
                    style={{ height: `var(--diary-lane-height, ${HALF_HEIGHT}px)` }}
                  >
                    {/* Ruled Hour Lines & 30m grid marks */}
                    {Array.from({ length: 13 }, (_, hOffset) => {
                      const h = hourStart + hOffset;
                      const minute = h * 60;
                      const minuteOffset = minute - halfStart;
                      return (
                        <React.Fragment key={`grid-${h}`}>
                          <div
                            className="absolute left-0 right-0 border-b border-[var(--border-paper)] pointer-events-none"
                            style={{ top: timelinePosition(minuteOffset) }}
                          />
                          {hOffset < 12 && (
                            <div
                              className="absolute left-0 right-0 border-b border-[var(--chart-grid)] border-dashed pointer-events-none"
                              style={{ top: timelinePosition(minuteOffset + 30) }}
                            />
                          )}
                        </React.Fragment>
                      );
                    })}

                    {/* Clickable Unlogged Gaps (clipped to this 12h half) */}
                    {unloggedGaps.map((gap, gIdx) => {
                      const segStart = Math.max(gap.start, halfStart);
                      const segEnd = Math.min(gap.end, halfEnd);
                      if (segEnd <= segStart) return null;
                      const gapHeight = (segEnd - segStart) * PIXELS_PER_MINUTE;
                      if (gapHeight < 10) return null;

                      return (
                        <div
                          key={`gap-${halfStart}-${gIdx}-${segStart}`}
                          onClick={() => {
                            if (didDragRef.current) {
                              didDragRef.current = false;
                              return;
                            }
                            onOpenCreate(segStart, segEnd);
                          }}
                          style={{
                            top: timelinePosition(segStart - halfStart),
                            height: timelinePosition(segEnd - segStart),
                          }}
                          className="diary-gap absolute left-1.5 right-1.5 rounded-lg border border-transparent hover:border-dashed hover:border-sky-500/40 hover:bg-sky-500/[0.04] transition-all flex items-center justify-center px-2.5 cursor-pointer group"
                        >
                          <div className="flex items-center gap-1.5 px-2.5 py-1 xl:py-0 rounded-full bg-paper-track border border-[var(--border-paper)] text-ink-secondary group-hover:text-sky-700 dark:group-hover:text-sky-300 group-hover:border-sky-500/40 transition-all">
                            <Plus className="w-3 h-3 flex-shrink-0" />
                            <span className="font-sans text-[11px] xl:leading-4 font-medium truncate">
                              Log ({minuteToTimeString(segStart, timeFormat)} – {minuteToTimeString(segEnd, timeFormat)})
                            </span>
                          </div>
                        </div>
                      );
                    })}

                    {/* Rendered Activity Blocks (clipped to this 12h half) */}
                    {activities.map((act) => {
                      const isDraggingThis =
                        dragState && dragState.activityId === act.id;
                      const displayStart = isDraggingThis
                        ? dragState.currentStart
                        : act.startMinute;
                      const displayEnd = isDraggingThis
                        ? dragState.currentEnd
                        : act.endMinute;

                      const exact = isDraggingThis ? undefined : act.focusRange;
                      const segStart = Math.max(exact?.[0] ?? displayStart, halfStart);
                      const segEnd = Math.min(exact?.[1] ?? displayEnd, halfEnd);
                      if (segEnd <= segStart) return null;

                      const cat = CATEGORIES[act.category] || CATEGORIES.prod;
                      const displayTitle = getActivityDisplayTitle(act.title, cat.name);
                      const categoryMark = `var(--category-${cat.id}-mark)`;

                      return (
                        <div
                          key={`${act.id}-${halfStart}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            if (didDragRef.current) {
                              didDragRef.current = false;
                              return;
                            }
                            onOpenEdit(act);
                          }}
                          style={{
                            top: timelinePosition(segStart - halfStart),
                            height: timelinePosition(segEnd - segStart),
                            borderWidth: segEnd - segStart < 10 ? 0 : undefined,
                            boxShadow: segEnd - segStart < 40 ? 'none' : undefined,
                            backgroundColor: `color-mix(in srgb, ${categoryMark} 14%, var(--card-paper))`,
                            borderColor: categoryMark,
                          }}
                          title={displayTitle}
                          data-short={segEnd - segStart < 60}
                          className={`activity-block absolute left-1.5 right-1.5 rounded-xl border-2 transition-shadow cursor-pointer shadow-sm overflow-hidden flex flex-col group ${
                            isDraggingThis
                              ? 'ring-2 ring-cyan-400 z-30 opacity-90 touch-none'
                              : 'hover:shadow-md'
                          }`}
                        >
                          {/* Top Resize Handle */}
                          <div
                            onPointerDown={(e) => {
                              e.stopPropagation();
                              didDragRef.current = false;
                              setDragState({
                                type: 'resize-top',
                                activityId: act.id,
                                halfStart,
                                startY: e.clientY,
                                initialStart: act.startMinute,
                                initialEnd: act.endMinute,
                                currentStart: act.startMinute,
                                currentEnd: act.endMinute,
                              });
                            }}
                            className={`${displayEnd - displayStart <= 25 ? 'h-1.5' : 'h-2.5 sm:h-1.5'} w-full cursor-ns-resize touch-none hover:bg-paper-track transition-colors flex-shrink-0`}
                            title="Drag to adjust start time"
                          />

                          {/* Body (Draggable to move) */}
                          <div
                            onPointerDown={(e) => {
                              e.stopPropagation();
                              didDragRef.current = false;
                              setDragState({
                                type: 'move',
                                activityId: act.id,
                                halfStart,
                                startY: e.clientY,
                                initialStart: act.startMinute,
                                initialEnd: act.endMinute,
                                currentStart: act.startMinute,
                                currentEnd: act.endMinute,
                              });
                            }}
                            className={`diary-entry flex-1 px-2.5 flex flex-row items-center justify-between gap-2 overflow-hidden cursor-move touch-none ${displayEnd - displayStart <= 25 ? 'py-0 leading-none' : 'py-0.5'}`}
                          >
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span
                                className="w-2 h-2 rounded-full flex-shrink-0"
                                style={{ backgroundColor: categoryMark }}
                              />
                              <span className={`font-serif font-bold text-ink-primary dark:text-ink-darkprimary truncate ${displayEnd - displayStart <= 25 ? 'text-[10.5px] leading-none' : 'text-xs sm:text-sm'}`}>
                                {displayTitle}
                              </span>
                              {displayEnd - displayStart > 20 && (
                                <span
                                  className="text-[10px] font-mono px-1.5 py-0.5 rounded font-bold uppercase flex-shrink-0 hidden sm:inline whitespace-nowrap"
                                  style={{
                                    color: `var(--category-${cat.id}-ink)`,
                                    backgroundColor: `color-mix(in srgb, ${categoryMark} 12%, transparent)`,
                                    border: `1px solid ${categoryMark}`,
                                  }}
                                >
                                  {cat.badge}
                                </span>
                              )}
                            </div>

                            <div className={`diary-time flex items-center gap-1.5 flex-shrink-0 font-mono text-ink-secondary whitespace-nowrap ${displayEnd - displayStart <= 25 ? 'text-[10px] leading-none' : 'text-[11px]'}`}>
                              <span>
                                {minuteToTimeString(displayStart, timeFormat)} – {minuteToTimeString(displayEnd, timeFormat)}
                              </span>
                              <span className="font-bold">
                                ({displayEnd - displayStart}m)
                              </span>
                            </div>
                          </div>

                          {/* Bottom Resize Handle */}
                          <div
                            onPointerDown={(e) => {
                              e.stopPropagation();
                              didDragRef.current = false;
                              setDragState({
                                type: 'resize-bottom',
                                activityId: act.id,
                                halfStart,
                                startY: e.clientY,
                                initialStart: act.startMinute,
                                initialEnd: act.endMinute,
                                currentStart: act.startMinute,
                                currentEnd: act.endMinute,
                              });
                            }}
                            className={`${displayEnd - displayStart <= 25 ? 'h-1.5' : 'h-2.5 sm:h-1.5'} w-full cursor-ns-resize touch-none hover:bg-paper-track transition-colors flex-shrink-0`}
                            title="Drag to adjust end time"
                          />
                        </div>
                      );
                    })}

                    {/* In-progress Drag Preview Box (clipped to this 12h half) */}
                    {dragState && dragState.type === 'create' && (() => {
                      const rawStart = Math.min(dragState.currentStart, dragState.currentEnd);
                      const rawEnd = Math.max(dragState.currentStart, dragState.currentEnd);
                      const segStart = Math.max(rawStart, halfStart);
                      const segEnd = Math.min(rawEnd, halfEnd);
                      if (segEnd <= segStart) return null;
                      return (
                        <div
                          style={{
                            top: timelinePosition(segStart - halfStart),
                            height: timelinePosition(segEnd - segStart),
                          }}
                          className="absolute left-1.5 right-1.5 rounded-xl border-2 border-cyan-500 bg-cyan-500/20 pointer-events-none z-20 flex items-center justify-center font-mono text-xs font-bold text-cyan-600 dark:text-cyan-300"
                        >
                          {minuteToTimeString(rawStart, timeFormat)} – {minuteToTimeString(rawEnd, timeFormat)}
                        </div>
                      );
                    })()}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
});

TimelineView.displayName = 'TimelineView';
