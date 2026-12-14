import React, { useState, useRef, useMemo, useEffect, useCallback } from 'react';
import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  Plus,
  Trash2,
  Clock,
  Sparkles,
} from 'lucide-react';
import type { Activity } from '../../types/timelog';
import { CATEGORIES } from '../../types';
import { minuteToTimeString, formatToDDMMYYYY, getTodayDateString } from '../../utils/timelogStorage';
import { playCompleteSound, playResetSound } from '../../utils/sound';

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
const HALF_HEIGHT = HALF_MINUTES * PIXELS_PER_MINUTE; // 468px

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
    const snapped = snapTo15(halfStart + relativeY / PIXELS_PER_MINUTE);
    return Math.max(halfStart, Math.min(halfStart + HALF_MINUTES, snapped));
  };

  // Mouse drag create on empty space
  const handleTimelineMouseDown = (e: React.MouseEvent, halfStart: number) => {
    if ((e.target as HTMLElement).closest('.activity-block')) return;
    didDragRef.current = false;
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

  const handleMouseMove = (e: React.MouseEvent) => {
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

  const handleMouseUp = useCallback(() => {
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
      dragState.activityId
    ) {
      onUpdateActivityTimes(
        dragState.activityId,
        dragState.currentStart,
        dragState.currentEnd
      );
      playCompleteSound();
    }

    setDragState(null);
  }, [dragState, onOpenCreate, onUpdateActivityTimes]);

  useEffect(() => {
    if (!dragState) return;
    const handleWindowUp = () => handleMouseUp();
    const handleWindowBlur = () => setDragState(null);
    window.addEventListener('mouseup', handleWindowUp);
    window.addEventListener('blur', handleWindowBlur);
    return () => {
      window.removeEventListener('mouseup', handleWindowUp);
      window.removeEventListener('blur', handleWindowBlur);
    };
  }, [dragState, handleMouseUp]);

  // Local-timezone-safe date shifting
  const shiftLocalDate = (deltaDays: number) => {
    const [y, m, day] = currentDate.split('-').map(Number);
    const d = new Date(y, (m || 1) - 1, (day || 1) + deltaDays);
    onChangeDate(getTodayDateString(d));
  };

  const handlePrevDay = () => shiftLocalDate(-1);
  const handleNextDay = () => shiftLocalDate(1);
  const handleToday = () => onChangeDate(getTodayDateString());

  const formattedDateHeader = formatToDDMMYYYY(currentDate, true);
  const formattedDateShort = formatToDDMMYYYY(currentDate, false);

  return (
    <div
      className="paper-card bg-paper-card dark:bg-[#121316] rounded-2xl border border-zinc-200 dark:border-zinc-800 shadow-sm flex flex-col overflow-hidden select-none"
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
    >
      {/* Top Controls Toolbar */}
      <div className="p-3 sm:p-4 border-b border-stone-200 dark:border-zinc-800/80 bg-stone-50/70 dark:bg-[#14161A] flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        {/* Integrated Chronometer Date Selector */}
        <div className="flex items-center justify-between sm:justify-start rounded-full bg-white dark:bg-zinc-800/80 border border-stone-300 dark:border-zinc-700 p-1 shadow-sm">
          <button
            type="button"
            onClick={handlePrevDay}
            className="p-1 rounded-full text-stone-500 hover:text-stone-900 dark:hover:text-stone-100 hover:bg-stone-100 dark:hover:bg-zinc-700 transition-colors"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>

          <div className="relative flex items-center gap-1.5 px-2.5 sm:px-3 py-1">
            <Calendar className="w-3.5 h-3.5 text-stone-500 flex-shrink-0" />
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
            onClick={handleNextDay}
            className="p-1 rounded-full text-stone-500 hover:text-stone-900 dark:hover:text-stone-100 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors"
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={handleToday}
            className="px-2.5 py-1 text-xs font-sans font-medium rounded-full bg-stone-100 dark:bg-zinc-700 hover:bg-stone-200 dark:hover:bg-zinc-600 text-stone-700 dark:text-stone-300 ml-1"
          >
            Today
          </button>
        </div>

        {/* Date Title & Indicators */}
        <div className="hidden md:block text-center">
          <p className="font-serif font-bold text-base sm:text-lg text-ink-primary dark:text-ink-darkprimary">
            {formattedDateHeader}
          </p>
          <p className="text-[10px] font-sans font-medium text-stone-400 tracking-wider uppercase mt-0.5">
            1440-Minute Canvas · 15-Minute Snapping
          </p>
        </div>

        {/* Action Buttons & Time Format Pill */}
        <div className="flex items-center justify-between sm:justify-end gap-2 flex-wrap">
          {onChangeTimeFormat && (
            <div className="flex items-center p-0.5 rounded-full bg-stone-100 dark:bg-zinc-800 border border-stone-200 dark:border-zinc-700 text-xs font-mono">
              <button
                type="button"
                onClick={() => onChangeTimeFormat('12h')}
                className={`px-2.5 py-0.5 rounded-full transition-all ${
                  timeFormat === '12h'
                    ? 'bg-stone-900 text-white dark:bg-white dark:text-zinc-950 font-medium shadow-xs'
                    : 'text-stone-500 hover:text-stone-900 dark:hover:text-stone-100'
                }`}
              >
                12h
              </button>
              <button
                type="button"
                onClick={() => onChangeTimeFormat('24h')}
                className={`px-2.5 py-0.5 rounded-full transition-all ${
                  timeFormat === '24h'
                    ? 'bg-stone-900 text-white dark:bg-white dark:text-zinc-950 font-medium shadow-xs'
                    : 'text-stone-500 hover:text-stone-900 dark:hover:text-stone-100'
                }`}
              >
                24h
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => {
              // Smart Dynamic Slot finder:
              // 1. If currently viewing today, try current real-world time (snapped to 15m)
              // 2. If slot is occupied or viewing another day, pick the next available unlogged gap or current time's free slot
              const now = new Date();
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

              onOpenCreate(targetStart, targetEnd);
            }}
            className="flex-1 sm:flex-initial flex items-center justify-center gap-1.5 px-3.5 py-1.5 text-xs font-sans font-semibold rounded-full bg-stone-900 hover:bg-stone-800 text-stone-50 dark:bg-stone-100 dark:hover:bg-white dark:text-stone-900 shadow-sm transition-all active:scale-95"
          >
            <Plus className="w-3.5 h-3.5 text-sky-500 dark:text-sky-400" />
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
            className="flex items-center justify-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-xl border border-zinc-300 dark:border-zinc-600 text-zinc-700 dark:text-zinc-200 hover:text-red-600 dark:hover:text-red-400 hover:border-red-300 dark:hover:border-red-800 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Clear Day</span>
          </button>
        </div>
      </div>

      {/* 24-Hour Split Two-Column Canvas: 00:00–12:00 (Left) & 12:00–24:00 (Right) */}
      <div className="p-3 sm:p-5 bg-paper-light dark:bg-paper-dark">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 lg:gap-8">
          {[
            { halfStart: 0, hourStart: 0, label: '00:00 – 12:00 · Morning (AM)', dotClass: 'bg-emerald-400', refObj: amContainerRef },
            { halfStart: 720, hourStart: 12, label: '12:00 – 24:00 · Afternoon & Night (PM)', dotClass: 'bg-indigo-400', refObj: pmContainerRef },
          ].map(({ halfStart, hourStart, label, dotClass, refObj }) => {
            const halfEnd = halfStart + HALF_MINUTES;
            return (
              <div
                key={`half-${halfStart}`}
                className="flex flex-col"
              >
                <div className="flex items-center gap-2 pb-2.5 mb-3 border-b border-stone-200/80 dark:border-zinc-800/80">
                  <span className={`w-2 h-2 rounded-full ${dotClass}`} />
                  <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-stone-600 dark:text-zinc-300">
                    {label}
                  </span>
                </div>

                <div className="flex">
                  {/* Hour Labels Left Column (12h slice) */}
                  <div
                    className="w-14 sm:w-16 flex-shrink-0 relative select-none pr-1.5 sm:pr-2"
                    style={{ height: `${HALF_HEIGHT}px` }}
                  >
                    {Array.from({ length: 13 }, (_, hOffset) => {
                      const h = hourStart + hOffset;
                      const minute = h * 60;
                      return (
                        <div
                          key={`hour-${h}`}
                          className="absolute right-1 font-mono text-[11px] font-semibold text-stone-500 dark:text-stone-400 tabular-nums -translate-y-1/2"
                          style={{ top: `${(minute - halfStart) * PIXELS_PER_MINUTE}px` }}
                        >
                          {minuteToTimeString(minute, timeFormat)}
                        </div>
                      );
                    })}
                  </div>

                  {/* Timeline Grid & Activity Blocks Area */}
                  <div
                    ref={refObj}
                    onMouseDown={(e) => handleTimelineMouseDown(e, halfStart)}
                    className="flex-1 relative border-l border-zinc-300 dark:border-stone-800/80 cursor-crosshair"
                    style={{ height: `${HALF_HEIGHT}px` }}
                  >
                    {/* Ruled Hour Lines & 30m grid marks */}
                    {Array.from({ length: 13 }, (_, hOffset) => {
                      const h = hourStart + hOffset;
                      const minute = h * 60;
                      const topPos = (minute - halfStart) * PIXELS_PER_MINUTE;
                      return (
                        <React.Fragment key={`grid-${h}`}>
                          <div
                            className="absolute left-0 right-0 border-b border-zinc-300/70 dark:border-stone-800/60 pointer-events-none"
                            style={{ top: `${topPos}px` }}
                          />
                          {hOffset < 12 && (
                            <div
                              className="absolute left-0 right-0 border-b border-zinc-200/50 dark:border-stone-800/30 border-dashed pointer-events-none"
                              style={{ top: `${topPos + 30 * PIXELS_PER_MINUTE}px` }}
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
                            top: `${(segStart - halfStart) * PIXELS_PER_MINUTE}px`,
                            height: `${gapHeight}px`,
                          }}
                          className="absolute left-1.5 right-1.5 rounded-lg border border-transparent hover:border-dashed hover:border-sky-500/40 hover:bg-sky-500/[0.04] transition-all flex items-center justify-center px-2.5 cursor-pointer group"
                        >
                          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-stone-200/70 dark:bg-zinc-900/75 border border-stone-300/80 dark:border-zinc-700/80 text-stone-700 dark:text-stone-200 group-hover:text-sky-700 dark:group-hover:text-sky-300 group-hover:border-sky-500/40 transition-all">
                            <Plus className="w-3 h-3 flex-shrink-0" />
                            <span className="font-sans text-[11px] font-medium truncate">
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

                      const segStart = Math.max(displayStart, halfStart);
                      const segEnd = Math.min(displayEnd, halfEnd);
                      if (segEnd <= segStart) return null;

                      const topPx = (segStart - halfStart) * PIXELS_PER_MINUTE;
                      const heightPx = Math.max(
                        24,
                        (segEnd - segStart) * PIXELS_PER_MINUTE
                      );

                      const cat = CATEGORIES[act.category] || CATEGORIES.prod;

                      return (
                        <div
                          key={`${act.id}-${halfStart}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            onOpenEdit(act);
                          }}
                          style={{
                            top: `${topPx}px`,
                            height: `${heightPx}px`,
                            backgroundColor: `${cat.color}22`,
                            borderColor: cat.color,
                          }}
                          className={`activity-block absolute left-1.5 right-1.5 rounded-xl border-2 transition-shadow cursor-pointer shadow-sm overflow-hidden flex flex-col group ${
                            isDraggingThis
                              ? 'ring-2 ring-cyan-400 z-30 opacity-90'
                              : 'hover:shadow-md'
                          }`}
                        >
                          {/* Top Resize Handle */}
                          <div
                            onMouseDown={(e) => {
                              e.stopPropagation();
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
                            className={`${displayEnd - displayStart <= 25 ? 'h-0.5' : 'h-1.5'} w-full cursor-ns-resize hover:bg-black/20 dark:hover:bg-white/20 transition-colors flex-shrink-0`}
                            title="Drag to adjust start time"
                          />

                          {/* Body (Draggable to move) */}
                          <div
                            onMouseDown={(e) => {
                              e.stopPropagation();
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
                            className={`flex-1 px-2.5 flex flex-row items-center justify-between gap-2 overflow-hidden cursor-move ${displayEnd - displayStart <= 25 ? 'py-0 leading-none' : 'py-0.5'}`}
                          >
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span
                                className="w-2 h-2 rounded-full flex-shrink-0"
                                style={{ backgroundColor: cat.color }}
                              />
                              <span className={`font-serif font-bold text-ink-primary dark:text-ink-darkprimary truncate ${displayEnd - displayStart <= 25 ? 'text-[10.5px] leading-none' : 'text-xs sm:text-sm'}`}>
                                {act.title}
                              </span>
                              {displayEnd - displayStart > 20 && (
                                <span
                                  className="text-[10px] font-mono px-1.5 py-0.5 rounded font-bold uppercase flex-shrink-0 hidden sm:inline whitespace-nowrap"
                                  style={{
                                    color: cat.color,
                                    backgroundColor: `${cat.color}20`,
                                    border: `1px solid ${cat.color}50`,
                                  }}
                                >
                                  {cat.badge}
                                </span>
                              )}
                            </div>

                            <div className={`flex items-center gap-1.5 flex-shrink-0 font-mono text-zinc-700 dark:text-zinc-200 whitespace-nowrap ${displayEnd - displayStart <= 25 ? 'text-[10px] leading-none' : 'text-[11px]'}`}>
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
                            onMouseDown={(e) => {
                              e.stopPropagation();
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
                            className={`${displayEnd - displayStart <= 25 ? 'h-0.5' : 'h-1.5'} w-full cursor-ns-resize hover:bg-black/20 dark:hover:bg-white/20 transition-colors flex-shrink-0`}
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
                            top: `${(segStart - halfStart) * PIXELS_PER_MINUTE}px`,
                            height: `${(segEnd - segStart) * PIXELS_PER_MINUTE}px`,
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
