import React, { useState, useMemo, useEffect } from 'react';
import {
  MoreVertical,
  Plus,
  Trash2,
  Copy,
  CheckCircle2,
  XCircle,
} from 'lucide-react';
import type { Habit, CellState } from '../types';
import { getEffectiveCellStatus, parseMonthKey } from '../utils/storage';
import { getTrustedNow } from '../utils/trustedTime';
import { playCompleteSound, playMissedSound, playResetSound } from '../utils/sound';
import { triggerConfetti } from '../utils/confetti';
import { useHabitDropTarget } from './HabitReorderGrid';

interface CircularRadialChartProps {
  chartIndex: number;
  totalCharts: number;
  habits: Habit[];
  logs: Record<string, Record<number, CellState>>;
  daysInMonth: number;
  monthKey: string;
  onToggleCell: (habitId: string, day: number, nextState: CellState) => void;
  onOpenDayModal: (day: number) => void;
  onAddTaskToChart: (chartIndex: number) => void;
  onDeleteHabit: (habitId: string) => void;
  onDeleteChart?: (chartIndex: number) => void;
  onCopyFromPrevMonth?: () => void;
  onCopyToOtherMonth?: (chartHabits?: Habit[]) => void;
  onDeleteAllMonthTasks?: () => void;
}

// Geometry for Open-Arc Journal
// Start at 12 o'clock (-90° = -Math.PI / 2), sweeps 280° clockwise around, leaving ~80° opening on top-left.
const START_ANGLE_DEG = -90;
const TOTAL_ARC_DEG = 280;
const START_ANGLE_RAD = (START_ANGLE_DEG * Math.PI) / 180;
const TOTAL_ARC_RAD = (TOTAL_ARC_DEG * Math.PI) / 180;

// Contiguous Concentric Ring Dimensions: uniform 27px thickness, zero gaps between rings (outer-to-inner)
const RING_CONFIG = [
  { inner: 198, outer: 225 },  // Ring 1 (Habit 1) - 27px (outermost)
  { inner: 171, outer: 198 },  // Ring 2 (Habit 2) - 27px
  { inner: 144, outer: 171 },  // Ring 3 (Habit 3) - 27px
  { inner: 117, outer: 144 },  // Ring 4 (Habit 4) - 27px
  { inner: 90, outer: 117 },   // Ring 5 (Habit 5) - 27px (innermost)
];

export const HABITS_PER_DIAL = RING_CONFIG.length;

function arcPoint(cx: number, cy: number, r: number, angleRad: number) {
  return {
    x: cx + r * Math.cos(angleRad),
    y: cy + r * Math.sin(angleRad),
  };
}

function describeWedge(
  cx: number,
  cy: number,
  rInner: number,
  rOuter: number,
  startRad: number,
  endRad: number
): string {
  const p1 = arcPoint(cx, cy, rOuter, startRad);
  const p2 = arcPoint(cx, cy, rOuter, endRad);
  const p3 = arcPoint(cx, cy, rInner, endRad);
  const p4 = arcPoint(cx, cy, rInner, startRad);

  const angleDiff = endRad - startRad;
  const largeArcFlag = Math.abs(angleDiff) > Math.PI ? 1 : 0;

  return [
    `M ${p1.x.toFixed(2)} ${p1.y.toFixed(2)}`,
    `A ${rOuter} ${rOuter} 0 ${largeArcFlag} 1 ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`,
    `L ${p3.x.toFixed(2)} ${p3.y.toFixed(2)}`,
    `A ${rInner} ${rInner} 0 ${largeArcFlag} 0 ${p4.x.toFixed(2)} ${p4.y.toFixed(2)}`,
    'Z',
  ].join(' ');
}

export const CircularRadialChart = React.memo<CircularRadialChartProps>(({
  chartIndex,
  totalCharts,
  habits,
  logs,
  daysInMonth,
  monthKey,
  onToggleCell,
  onOpenDayModal,
  onAddTaskToChart,
  onDeleteHabit,
  onDeleteChart,
  onCopyFromPrevMonth,
  onCopyToOtherMonth,
  onDeleteAllMonthTasks,
}) => {
  const dropTarget = useHabitDropTarget();
  const firstRingIndex = chartIndex * HABITS_PER_DIAL;
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [hoveredCell, setHoveredCell] = useState<{
    habit: Habit;
    day: number;
    status: CellState;
    isBefore: boolean;
    x: number;
    y: number;
  } | null>(null);

  // Auto-dismiss cell tooltip after 2.2s so it never gets stuck on mobile touchscreens
  useEffect(() => {
    if (!hoveredCell) return;
    const timer = window.setTimeout(() => setHoveredCell(null), 2200);
    return () => window.clearTimeout(timer);
  }, [hoveredCell]);

  // Month & Day calculations
  const { year, monthIndex } = parseMonthKey(monthKey);
  const { isCurrentMonth, currentDay, monthName } = useMemo(() => {
    const now = getTrustedNow();
    const isCurrent = now.getFullYear() === year && now.getMonth() === monthIndex;
    const day = isCurrent ? now.getDate() : -1;
    const name = new Date(year, monthIndex, 1).toLocaleDateString('en-US', { month: 'long' });
    return { isCurrentMonth: isCurrent, currentDay: day, monthName: name };
  }, [year, monthIndex]);

  const angleStep = TOTAL_ARC_RAD / daysInMonth;

  // Subtle ring-scaled oval dimensions so inner rings get smaller ovals, outer rings get slightly larger ovals,
  // and no two neighbouring ovals ever touch in any ring (equal visual gap across all 5 rings).
  const ringOvalSizes = useMemo(() => {
    const outerMidR = (RING_CONFIG[0].inner + RING_CONFIG[0].outer) / 2;
    const innerMidR = (RING_CONFIG[RING_CONFIG.length - 1].inner + RING_CONFIG[RING_CONFIG.length - 1].outer) / 2;
    const gap = 4.6; // consistent visual gap between neighbouring ovals
    return RING_CONFIG.map((ring) => {
      const midR = (ring.inner + ring.outer) / 2;
      const t = outerMidR > innerMidR ? (midR - innerMidR) / (outerMidR - innerMidR) : 0; // 0 inner -> 1 outer
      const arcSpacing = midR * angleStep;
      const ry = Number((5.2 + t * 1.5).toFixed(2)); // subtle radial thickness: 5.2px inner -> 6.7px outer
      const maxNoTouchRx = Math.max(4.5, (arcSpacing - gap) / 2);
      const targetRx = ry * (1.22 + t * 0.34); // gentle tangential elongation along the circle
      const rx = Number(Math.min(maxNoTouchRx, targetRx).toFixed(2));
      return { rx, ry };
    });
  }, [angleStep]);

  // Precompute all hit-target wedges, oval centers, tangent rotation & perimeter positions once per daysInMonth
  const { ringWedges, perimeterPositions } = useMemo(() => {
    const rw = RING_CONFIG.map((ring) =>
      Array.from({ length: daysInMonth }, (_, dayIdx) => {
        const startRad = START_ANGLE_RAD + dayIdx * angleStep;
        const endRad = startRad + angleStep;
        const midRad = (startRad + endRad) / 2;
        const midR = (ring.inner + ring.outer) / 2;
        return {
          wedgePath: describeWedge(50, 0, ring.inner, ring.outer, startRad, endRad),
          centerPoint: arcPoint(50, 0, midR, midRad),
          tangentDeg: (midRad * 180) / Math.PI + 90,
        };
      })
    );
    const pp = Array.from({ length: daysInMonth }, (_, dayIdx) => {
      const midRad = START_ANGLE_RAD + (dayIdx + 0.5) * angleStep;
      return {
        pos: arcPoint(50, 0, 250, midRad),
        deg: (midRad * 180) / Math.PI + 90,
      };
    });
    return { ringWedges: rw, perimeterPositions: pp };
  }, [daysInMonth, angleStep]);

  // Efficiency / Progress calculations
  let totalTrackableCells = 0;
  let totalCompletedCells = 0;

  habits.forEach((habit) => {
    for (let d = 1; d <= daysInMonth; d++) {
      const { status, isBeforeCreation } = getEffectiveCellStatus(
        habit,
        d,
        monthKey,
        logs[habit.id]?.[d]
      );
      if (!isBeforeCreation) {
        totalTrackableCells++;
        if (status === 'completed') totalCompletedCells++;
      }
    }
  });

  const chartPercentage =
    totalTrackableCells > 0
      ? Math.round((totalCompletedCells / totalTrackableCells) * 100)
      : 0;

  const handleCellClick = (habit: Habit, day: number) => {
    setHoveredCell(null);
    const { status, isAutoFilledMissed } = getEffectiveCellStatus(
      habit,
      day,
      monthKey,
      logs[habit.id]?.[day]
    );

    const currentRaw = logs[habit.id]?.[day];
    let nextState: CellState;

    if (status === 'completed') {
      // If currently completed, clicking marks it as missed
      nextState = 'missed';
      playMissedSound();
    } else if (status === 'missed' && currentRaw === 'missed') {
      // If user explicitly marked it as missed, next click resets it to blank
      nextState = 'blank';
      playResetSound();
    } else {
      // For any non-completed state:
      // - auto-filled missed (previous days that already passed)
      // - blank cell (today or future)
      // - pre-creation period cell
      // Clicking marks it COMPLETED!
      nextState = 'completed';
      playCompleteSound();
      triggerConfetti({
        particleCount: 22,
        spread: 50,
        origin: { y: 0.65 },
        colors: ['#0284C7', '#00CFE8', '#38BDF8'],
      });
    }

    onToggleCell(habit.id, day, nextState);
  };

  const handleTodayBadgeClick = (habit: Habit) => {
    const today = currentDay > 0 ? currentDay : 1;
    handleCellClick(habit, today);
  };

  // Center coordinate of the arc in SVG viewBox (balanced shift to give equal breathing room)
  const cx = 50;
  const cy = 0;

  return (
    <div className="paper-card relative rounded-2xl p-5 sm:p-6 xl:p-3 border border-[var(--border-paper)] shadow-luxury-card dark:shadow-luxury-dark flex flex-col justify-between overflow-visible group/card bg-paper-card dark:bg-paper-darkcard xl:h-full">
      {/* Subtle Luxury Corner Watermark */}
      <div className="absolute top-0 right-0 w-32 h-32 bg-gradient-to-bl from-sky-500/[0.03] to-transparent pointer-events-none rounded-tr-2xl overflow-hidden" />

      {/* Chart Top Header */}
      <div
        className={`flex items-center justify-between gap-2 pb-2.5 xl:pb-2 border-b border-[var(--border-paper-inner)] mb-2 xl:mb-1 relative ${
          isMenuOpen ? 'z-50' : 'z-20'
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="px-2.5 py-1 xl:px-2 xl:py-0.5 rounded-md bg-paper-inset border border-[var(--border-paper)] text-ink-secondary font-sans text-xs font-bold tracking-[0.14em] uppercase flex-shrink-0 shadow-2xs">
            DIAL {String(chartIndex + 1).padStart(2, '0')} / {String(Math.max(1, totalCharts)).padStart(2, '0')}
          </div>
          <span className="font-serif italic text-ink-secondary text-sm hidden sm:inline xl:hidden 2xl:inline font-medium">
            {monthName} {year} · Open-Arc Register
          </span>
        </div>

        {/* Action Controls & Header Menu */}
        <div className="flex items-center gap-2 xl:gap-1.5">
          <button
            onClick={() => onAddTaskToChart(chartIndex)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 xl:px-2.5 xl:py-1 rounded-lg border border-sky-600/40 text-sky-700 dark:text-sky-300 hover:bg-sky-50 dark:hover:bg-sky-950/40 font-sans text-xs font-semibold transition-all shadow-xs"
            title={habits.length < 5 ? "Add Habit Ring to this Dial" : "Add Habit to Next Dial"}
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Habit</span>
          </button>

          <div className="relative">
            <button
              onClick={() => setIsMenuOpen(!isMenuOpen)}
              className="p-1.5 rounded-lg border border-[var(--border-paper)] text-ink-secondary hover:bg-paper-hover transition-colors"
              title="Dial options"
            >
              <MoreVertical className="w-4 h-4" />
            </button>

            {isMenuOpen && (
              <div className="absolute right-0 top-full mt-1.5 w-60 rounded-xl bg-paper-card border border-[var(--border-paper)] shadow-xl py-1.5 z-50 animate-in fade-in zoom-in-95">
                {onCopyFromPrevMonth && (
                  <button
                    onClick={() => {
                      setIsMenuOpen(false);
                      onCopyFromPrevMonth();
                    }}
                    className="w-full text-left px-3.5 py-2 text-xs font-medium text-ink-secondary hover:bg-paper-hover flex items-center gap-2"
                  >
                    <Copy className="w-3.5 h-3.5 text-ink-muted" />
                    Copy from Previous Month
                  </button>
                )}
                {onCopyToOtherMonth && (
                  <button
                    onClick={() => {
                      setIsMenuOpen(false);
                      onCopyToOtherMonth(habits);
                    }}
                    className="w-full text-left px-3.5 py-2 text-xs font-medium text-ink-secondary hover:bg-paper-hover flex items-center gap-2"
                  >
                    <Copy className="w-3.5 h-3.5 text-ink-muted" />
                    Copy to Another Month...
                  </button>
                )}

                {/* Individual Habit Delete list */}
                {habits.length > 0 && (
                  <div className="border-t border-[var(--border-paper)] pt-1 my-1">
                    <div className="px-3.5 py-1 text-[10px] font-mono uppercase tracking-wider text-ink-muted">
                      Delete Habit
                    </div>
                    {habits.map((h, i) => (
                      <button
                        key={`del-opt-${h.id}`}
                        onClick={() => {
                          setIsMenuOpen(false);
                          onDeleteHabit(h.id);
                        }}
                        className="w-full text-left px-3.5 py-1.5 text-xs text-ink-secondary hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 flex items-center justify-between group/del"
                      >
                        <span className="truncate max-w-[170px]">{i + 1}. {h.name}</span>
                        <Trash2 className="w-3.5 h-3.5 text-ink-muted group-hover/del:text-red-500 flex-shrink-0" />
                      </button>
                    ))}
                  </div>
                )}

                {/* Delete / Clear Dial */}
                {onDeleteChart && (
                  <button
                    onClick={() => {
                      setIsMenuOpen(false);
                      if (confirm(`Delete Dial ${chartIndex + 1} and its habits?`)) {
                        onDeleteChart(chartIndex);
                      }
                    }}
                    className="w-full text-left px-3.5 py-2 text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 flex items-center gap-2 border-t border-[var(--border-paper)]"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    {totalCharts > 1 ? `Delete Dial ${chartIndex + 1}` : 'Delete / Clear Dial'}
                  </button>
                )}

                {/* Delete All Month Tasks */}
                {onDeleteAllMonthTasks && habits.length > 0 && (
                  <button
                    onClick={() => {
                      setIsMenuOpen(false);
                      if (confirm('Delete all habits for this month? (You can Undo)')) {
                        onDeleteAllMonthTasks();
                      }
                    }}
                    className="w-full text-left px-3.5 py-2 text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 flex items-center gap-2"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Delete All Month Habits
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Main Dial Viewport: Seamless Left Ruled Habit Lines Connected to Concentric Open-Arc */}
      <div className="dial-viewport relative w-full aspect-[4/2.95] xl:aspect-[62/53] max-w-[680px] mx-auto flex items-center justify-center p-0.5 xl:my-auto">
        <svg
          viewBox="-300 -265 620 530"
          className="w-full h-full select-none"
          role="img"
          aria-label={`Open Arc Habit Dial ${chartIndex + 1}`}
        >
          {/* Integrated Ruled Notebook Lines Extending from Arc to Left */}
          {RING_CONFIG.map((ring, idx) => {
            const habit = habits[idx];
            const lineY = cy - (ring.inner + ring.outer) / 2;
            const lineXStart = -285;
            const lineXEnd = cx; // Connects flush to 12 o'clock wedge boundary

            return (
              <g key={`habit-ext-${idx}`} className="group/line" data-habit-drop-index={firstRingIndex + idx}>
                {dropTarget && (
                  <rect
                    x={lineXStart}
                    y={cy - ring.outer}
                    width={lineXEnd - lineXStart}
                    height={ring.outer - ring.inner}
                    fill="transparent"
                  />
                )}
                {/* Baseline ruled guideline extending from dial (underneath text, after sequence coin) */}
                <line
                  x1={lineXStart + 30}
                  y1={lineY + 9}
                  x2={lineXEnd}
                  y2={lineY + 9}
                  stroke="currentColor"
                  className="text-ink-muted"
                  strokeWidth="1"
                />

                {/* Sequence Coin [1..5] */}
                <circle
                  cx={lineXStart + 14}
                  cy={lineY}
                  r="12"
                  className="fill-sky-500/10 dark:fill-sky-500/20 stroke-sky-500/60 dark:stroke-sky-400/70 cursor-pointer"
                  strokeWidth="1.2"
                  onClick={() => habit && handleTodayBadgeClick(habit)}
                />
                <text
                  x={lineXStart + 14}
                  y={lineY}
                  textAnchor="middle"
                  dominantBaseline="central"
                  className="font-mono text-[15px] font-black fill-sky-700 dark:fill-sky-300 pointer-events-none"
                >
                  {firstRingIndex + idx + 1}
                </text>

                {/* Habit Name / Add Slot */}
                {habit ? (
                  <g className="group/habit">
                    <g
                      key={habit.id}
                      data-habit-drag-id={habit.id}
                      className="cursor-grab"
                      onClick={() => handleTodayBadgeClick(habit)}
                    >
                      <title>{habit.name}</title>
                      <foreignObject
                        x={lineXStart + 36}
                        y={lineY - 13}
                        width={lineXEnd - lineXStart - 64}
                        height={26}
                      >
                        <div className="truncate font-serif text-[21px] font-bold leading-[26px] text-ink-primary hover:text-sky-700 dark:hover:text-sky-400">
                          {habit.name}
                        </div>
                      </foreignObject>
                    </g>
                    {/* Delete Habit Trash Icon */}
                    <g
                      className="cursor-pointer opacity-80 hover:opacity-100 transition-opacity"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteHabit(habit.id);
                      }}
                    >
                      <title>Delete Habit: {habit.name}</title>
                      <circle
                        cx={lineXEnd - 14}
                        cy={lineY}
                        r="11"
                        fill="transparent"
                        className="hover:fill-red-500/15"
                      />
                      <path
                        d={`M ${lineXEnd - 19.5} ${lineY - 5} h 11 M ${lineXEnd - 16.5} ${lineY - 5} v -2 h 5 v 2 M ${lineXEnd - 18} ${lineY - 5} l 0.9 9.5 h 6.2 l 0.9 -9.5`}
                        fill="none"
                        stroke="#dc2626"
                        strokeWidth="1.7"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </g>
                  </g>
                ) : (
                  <text
                    x={lineXStart + 36}
                    y={lineY}
                    dominantBaseline="central"
                    className="font-sans italic text-[19px] font-medium fill-[var(--ink-secondary)] cursor-pointer hover:fill-sky-600 transition-colors"
                    onClick={() => onAddTaskToChart(chartIndex)}
                  >
                    Habit {firstRingIndex + idx + 1}
                  </text>
                )}
              </g>
            );
          })}

          {/* Concentric Progress Tracks (Open Arc) */}
          {RING_CONFIG.map((ring, ringIdx) => {
            const habit = habits[ringIdx];

            return (
              <g
                key={`arc-ring-${ringIdx}`}
                data-habit-drop-index={firstRingIndex + ringIdx}
                data-habit-drag-id={habit?.id}
              >
                {/* Subtle concentric track band guide (no harsh cell grid lines) */}
                <path
                  d={describeWedge(cx, cy, ring.inner, ring.outer, START_ANGLE_RAD, START_ANGLE_RAD + TOTAL_ARC_RAD)}
                  fill="var(--paper-inset)"
                  fillOpacity="0.45"
                  stroke="var(--border-paper)"
                  strokeWidth="0.7"
                />

                {/* Tangential Oval Outline cells scaled per ring */}
                {Array.from({ length: daysInMonth }, (_, dayIdx) => {
                  const day = dayIdx + 1;
                  const { wedgePath, centerPoint, tangentDeg } = ringWedges[ringIdx][dayIdx];
                  const { rx, ry } = ringOvalSizes[ringIdx];

                  const { status, isBeforeCreation } = habit
                    ? getEffectiveCellStatus(habit, day, monthKey, logs[habit.id]?.[day])
                    : { status: 'blank' as CellState, isBeforeCreation: false };

                  // Pending cells use a neutral fill and a defined edge. Empty slots stay faint.
                  let ovalFillClass = habit ? 'fill-[var(--paper-track)]' : 'fill-none';
                  let ovalStrokeClass = habit ? 'stroke-[var(--ink-muted)]' : 'stroke-[var(--ruled-line)]';
                  let ovalStrokeWidth = habit ? 1.8 : 1.2;

                  if (status === 'completed') {
                    // Done = fully filled oval using existing color
                    ovalFillClass = 'fill-[var(--category-sleep-mark)]';
                    ovalStrokeClass = 'stroke-[var(--category-sleep-ink)]';
                    ovalStrokeWidth = 1;
                  } else if (status === 'missed') {
                    // Missed = fully filled oval using existing color
                    ovalFillClass = 'fill-[var(--category-waste-mark)]';
                    ovalStrokeClass = 'stroke-[var(--category-waste-ink)]';
                    ovalStrokeWidth = 1;
                  } else if (isBeforeCreation) {
                    ovalFillClass = 'fill-none';
                    ovalStrokeClass = 'stroke-[var(--ruled-line)]';
                    ovalStrokeWidth = 1.2;
                  }

                  const isTodayCol = isCurrentMonth && day === currentDay;
                  const rotateAttr = `rotate(${tangentDeg.toFixed(2)} ${centerPoint.x.toFixed(2)} ${centerPoint.y.toFixed(2)})`;

                  return (
                    <g
                      key={`oval-${ringIdx}-${day}`}
                      data-today-cell={isTodayCol || undefined}
                      className="cursor-pointer group/oval"
                      onClick={() => habit && handleCellClick(habit, day)}
                      onMouseEnter={(e) => {
                        if (!habit) return;
                        // Skip synthetic hover tooltips on touchscreens so tapping never keeps it reappearing
                        if (typeof window !== 'undefined' && window.matchMedia('(hover: none)').matches) {
                          return;
                        }
                        const rect = e.currentTarget.getBoundingClientRect();
                        setHoveredCell({
                          habit,
                          day,
                          status,
                          isBefore: isBeforeCreation,
                          x: rect.left + rect.width / 2,
                          y: rect.top,
                        });
                      }}
                      onMouseLeave={() => setHoveredCell(null)}
                    >
                      {/* Invisible full-slot wedge hit target for easy tapping/clicking */}
                      <path
                        d={wedgePath}
                        fill={isTodayCol ? 'var(--category-sleep-mark)' : 'transparent'}
                        fillOpacity={isTodayCol ? 0.16 : undefined}
                      />
                      {/* Distinguish today's column while preserving each cell's status color. */}
                      {isTodayCol && (
                        <ellipse
                          cx={centerPoint.x}
                          cy={centerPoint.y}
                          rx={rx + 2}
                          ry={ry + 2}
                          transform={rotateAttr}
                          fill="none"
                          stroke="var(--category-sleep-ink)"
                          strokeOpacity="0.9"
                          strokeWidth="2.25"
                          className="pointer-events-none"
                        />
                      )}
                      <ellipse
                        cx={centerPoint.x}
                        cy={centerPoint.y}
                        rx={isBeforeCreation ? rx * 0.72 : rx}
                        ry={isBeforeCreation ? ry * 0.72 : ry}
                        transform={rotateAttr}
                        strokeWidth={ovalStrokeWidth}
                        className={`${ovalFillClass} ${ovalStrokeClass} transition-colors duration-150 group-hover/oval:opacity-85`}
                      />
                    </g>
                  );
                })}
              </g>
            );
          })}

          {RING_CONFIG.map((ring, idx) => {
            const highlighted = dropTarget?.index === firstRingIndex + idx;
            return (
              <path
                key={`drop-ring-${idx}`}
                d={describeWedge(cx, cy, ring.inner, ring.outer, START_ANGLE_RAD, START_ANGLE_RAD + TOTAL_ARC_RAD)}
                data-habit-drop-highlight={highlighted ? firstRingIndex + idx : undefined}
                fill="var(--horo-lapis)"
                fillOpacity="0.18"
                stroke="var(--horo-lapis)"
                strokeWidth="2.5"
                opacity={highlighted ? 1 : 0}
                className="pointer-events-none transition-opacity duration-150 motion-reduce:transition-none"
                aria-hidden="true"
              />
            );
          })}

          {/* Clean open-arc start/end caps (no distracting cell grid lines) */}

          {/* Outer Perimeter Bezel Track for Day Numbers with Subtle Accent */}
          <path
            d={describeWedge(cx, cy, 236, 264, START_ANGLE_RAD, START_ANGLE_RAD + TOTAL_ARC_RAD)}
            fill="none"
            stroke="currentColor"
            className="text-[var(--border-paper-strong)]"
            strokeWidth="1.2"
          />

          {/* Precision Perimeter Day Numbers (01, 02, ... 31) Completely Outside the Arc */}
          {perimeterPositions.map(({ pos, deg }, dayIdx) => {
            const day = dayIdx + 1;
            const isToday = day === currentDay;

            return (
              <g
                key={`day-num-${day}`}
                aria-current={isToday ? 'date' : undefined}
                className="cursor-pointer group"
                onClick={() => onOpenDayModal(day)}
              >
                {/* Current Day Circular Jewel Indicator */}
                {isToday && (
                  <circle
                    cx={pos.x}
                    cy={pos.y}
                    r="16"
                    fill="var(--category-sleep-ink)"
                    stroke="var(--card-paper)"
                    strokeWidth="2"
                  />
                )}
                <text
                  x={pos.x}
                  y={pos.y}
                  textAnchor="middle"
                  dominantBaseline="central"
                  transform={`rotate(${deg}, ${pos.x}, ${pos.y})`}
                  fontSize={isToday ? '15' : '13.5'}
                  fontWeight="900"
                  className={`font-mono tabular-nums transition-all ${
                    isToday
                      ? 'fill-[var(--card-paper)]'
                      : 'fill-[var(--ink-primary)] group-hover:fill-sky-500'
                  }`}
                >
                  {String(day).padStart(2, '0')}
                </text>
              </g>
            );
          })}

          {/* Central Complication Plate: Horological Archival Readout with Subtle Luxury Glow */}
          <circle
            cx={cx}
            cy={cy}
            r="80"
            className="fill-[var(--paper-inset)] stroke-[var(--border-paper)]"
            strokeWidth="2"
          />
          <text
            x={cx}
            y={cy - 24}
            textAnchor="middle"
            className="font-sans text-[13px] uppercase font-bold tracking-[0.12em] fill-[var(--category-sleep-ink)]"
          >
            COMPLETION %
          </text>
          <text
            x={cx}
            y={cy + 8}
            textAnchor="middle"
            className="font-serif font-black text-3xl sm:text-4xl fill-[var(--ink-primary)] tabular-nums tracking-tight"
          >
            {chartPercentage}%
          </text>
          <text
            x={cx}
            y={cy + 28}
            textAnchor="middle"
            fontSize="12"
            className="font-mono fill-[var(--category-prod-ink)] font-bold uppercase"
          >
            {totalCompletedCells} / {totalTrackableCells} COMPLETED
          </text>
        </svg>

        {/* Hover Tooltip Box */}
        {hoveredCell && !dropTarget && (
          <div className="absolute top-2 left-1/2 -translate-x-1/2 pointer-events-none z-30 bg-paper-card text-ink-primary rounded-xl px-3.5 py-2 shadow-xl border border-[var(--border-paper)] max-w-[260px] text-center animate-in fade-in duration-150">
            <div className="flex items-center justify-center gap-1.5 mb-0.5">
              <span className="font-mono text-xs font-bold text-[var(--category-sleep-ink)]">
                DAY {hoveredCell.day}
              </span>
            </div>
            <p className="font-serif font-bold text-xs sm:text-sm text-ink-primary truncate max-w-[230px]">
              {hoveredCell.habit.name}
            </p>
            <div className="mt-1 flex items-center justify-center gap-1.5 text-xs font-mono">
              {hoveredCell.isBefore ? (
                <span className="text-ink-muted font-medium">– Pre-Creation Period</span>
              ) : hoveredCell.status === 'completed' ? (
                <span className="text-[var(--category-sleep-ink)] font-semibold flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[var(--category-sleep-ink)]" /> Completed
                </span>
              ) : hoveredCell.status === 'missed' ? (
                <span className="text-[var(--category-waste-ink)] font-semibold flex items-center gap-1">
                  <XCircle className="w-3.5 h-3.5 text-[var(--category-waste-ink)]" /> Missed
                </span>
              ) : (
                <span className="text-ink-muted font-medium">Blank</span>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
});

CircularRadialChart.displayName = 'CircularRadialChart';
