import React from 'react';
import type { Habit, CellState } from '../types';
import { CATEGORIES } from '../types';
import { getEffectiveCellStatus } from '../utils/storage';

interface RadialDialSvgProps {
  chartIndex: number;
  totalCharts?: number;
  habits: Habit[];
  logs: Record<string, Record<number, CellState>>;
  daysInMonth: number;
  monthKey: string;
}

const START_ANGLE_DEG = -90;
const TOTAL_ARC_DEG = 280;
const START_ANGLE_RAD = (START_ANGLE_DEG * Math.PI) / 180;
const TOTAL_ARC_RAD = (TOTAL_ARC_DEG * Math.PI) / 180;

const RING_CONFIG = [
  { inner: 202, outer: 226 },  // Ring 1 (Habit 1) - thickness 24px (outermost)
  { inner: 174, outer: 198 },  // Ring 2 (Habit 2) - thickness 24px
  { inner: 146, outer: 170 },  // Ring 3 (Habit 3) - thickness 24px
  { inner: 118, outer: 142 },  // Ring 4 (Habit 4) - thickness 24px
  { inner: 90, outer: 114 },   // Ring 5 (Habit 5) - thickness 24px (innermost)
];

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

export const RadialDialSvg: React.FC<RadialDialSvgProps> = ({
  chartIndex,
  habits,
  logs,
  daysInMonth,
  monthKey,
}) => {
  const angleStep = TOTAL_ARC_RAD / daysInMonth;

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

  const cx = 35;
  const cy = 0;

  return (
    <div className="relative w-full max-w-[680px] aspect-[4/2.95] mx-auto flex items-center justify-center p-2 bg-paper-card rounded-2xl border border-[var(--border-paper)]">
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
          const lineXEnd = cx;

          const cat = habit ? CATEGORIES[habit.category] || CATEGORIES.prod : null;

          return (
            <g key={`habit-ext-${idx}`}>
              <line
                x1={lineXStart}
                y1={lineY + 4}
                x2={lineXEnd}
                y2={lineY + 4}
                stroke="var(--border-paper)"
                strokeWidth="1.2"
              />

              {/* Sequence Coin [1..5] */}
              <circle
                cx={lineXStart + 14}
                cy={lineY}
                r="12"
                fill="var(--paper-inset)"
                stroke="var(--border-paper-strong)"
                strokeWidth="1.2"
              />
              <text
                x={lineXStart + 14}
                y={lineY}
                textAnchor="middle"
                dominantBaseline="central"
                className="font-mono text-xs font-black fill-[var(--ink-primary)]"
              >
                {idx + 1}
              </text>

              {/* Habit Name / Add Slot */}
              {habit ? (
                <g>
                  <text
                    x={lineXStart + 36}
                    y={lineY}
                    dominantBaseline="central"
                    className="font-serif font-bold text-xs sm:text-sm fill-[var(--ink-primary)]"
                  >
                    {habit.name}
                  </text>
                </g>
              ) : (
                <text
                  x={lineXStart + 36}
                  y={lineY}
                  dominantBaseline="central"
                  className="font-sans italic text-xs font-medium fill-[var(--ink-muted)]"
                >
                  Habit Ring {idx + 1} (Unregistered)
                </text>
              )}
            </g>
          );
        })}

        {/* Concentric Progress Tracks (Open Arc) */}
        {RING_CONFIG.map((ring, ringIdx) => {
          const habit = habits[ringIdx];

          return (
            <g key={`arc-ring-${ringIdx}`}>
              <path
                d={describeWedge(cx, cy, ring.inner, ring.outer, START_ANGLE_RAD, START_ANGLE_RAD + TOTAL_ARC_RAD)}
                fill="none"
                stroke="var(--border-paper)"
                strokeWidth="1"
              />

              {Array.from({ length: daysInMonth }, (_, dayIdx) => {
                const day = dayIdx + 1;
                const startRad = START_ANGLE_RAD + dayIdx * angleStep;
                const endRad = startRad + angleStep;
                const wedgePath = describeWedge(cx, cy, ring.inner, ring.outer, startRad, endRad);

                const { status, isBeforeCreation } = habit
                  ? getEffectiveCellStatus(habit, day, monthKey, logs[habit.id]?.[day])
                  : { status: 'blank' as CellState, isBeforeCreation: false };

                let fillColor = 'var(--card-paper)';
                let strokeColor = 'var(--border-paper)';

                if (status === 'completed') {
                  fillColor = 'var(--category-sleep-mark)';
                  strokeColor = 'var(--category-sleep-ink)';
                } else if (status === 'missed') {
                  fillColor = 'var(--category-waste-mark)';
                  strokeColor = 'var(--category-waste-ink)';
                } else if (isBeforeCreation) {
                  fillColor = 'var(--paper-inset)';
                  strokeColor = 'var(--border-paper)';
                }

                return (
                  <path
                    key={`wedge-${ringIdx}-${day}`}
                    d={wedgePath}
                    fill={fillColor}
                    stroke={strokeColor}
                    strokeWidth="1"
                  />
                );
              })}
            </g>
          );
        })}

        {/* Radial Day Separator Lines across all concentric tracks */}
        {Array.from({ length: daysInMonth + 1 }, (_, idx) => {
          const rad = START_ANGLE_RAD + idx * angleStep;
          const pInner = arcPoint(cx, cy, RING_CONFIG[RING_CONFIG.length - 1].inner, rad);
          const pOuter = arcPoint(cx, cy, RING_CONFIG[0].outer, rad);

          return (
            <line
              key={`day-div-${idx}`}
              x1={pInner.x}
              y1={pInner.y}
              x2={pOuter.x}
              y2={pOuter.y}
              stroke="var(--border-paper-strong)"
              strokeWidth={idx === 0 || idx === daysInMonth ? 2 : 0.8}
            />
          );
        })}

        {/* Outer Perimeter Bezel Track for Day Numbers */}
        <path
          d={describeWedge(cx, cy, 236, 264, START_ANGLE_RAD, START_ANGLE_RAD + TOTAL_ARC_RAD)}
          fill="none"
          stroke="var(--border-paper)"
          strokeWidth="1.2"
        />

        {/* Precision Perimeter Day Numbers (01, 02, ... 31) Completely Outside the Arc */}
        {Array.from({ length: daysInMonth }, (_, dayIdx) => {
          const day = dayIdx + 1;
          const midRad = START_ANGLE_RAD + (dayIdx + 0.5) * angleStep;
          const pos = arcPoint(cx, cy, 250, midRad);
          const deg = (midRad * 180) / Math.PI + 90;

          return (
            <text
              key={`day-num-${day}`}
              x={pos.x}
              y={pos.y}
              textAnchor="middle"
              dominantBaseline="central"
              transform={`rotate(${deg}, ${pos.x}, ${pos.y})`}
              fontSize="12"
              fontWeight="900"
              className="font-mono tabular-nums fill-[var(--ink-primary)]"
            >
              {String(day).padStart(2, '0')}
            </text>
          );
        })}

        {/* Central Complication Plate */}
        <circle
          cx={cx}
          cy={cy}
          r="80"
          fill="var(--card-paper)"
          stroke="var(--border-paper-strong)"
          strokeWidth="2.5"
        />
        <text
          x={cx}
          y={cy - 24}
          textAnchor="middle"
          fontSize="10.5"
          className="font-sans uppercase font-bold tracking-[0.18em] fill-[var(--ink-primary)]"
        >
          COMPLETION %
        </text>
        <text
          x={cx}
          y={cy + 8}
          textAnchor="middle"
          className="font-serif font-black text-3xl sm:text-4xl fill-[var(--ink-primary)] tabular-nums"
        >
          {chartPercentage}%
        </text>
        <text
          x={cx}
          y={cy + 28}
          textAnchor="middle"
          fontSize="10"
          className="font-mono fill-[var(--ink-primary)] font-bold uppercase tracking-wider"
        >
          {totalCompletedCells} / {totalTrackableCells} COMPLETED
        </text>
      </svg>
    </div>
  );
};
