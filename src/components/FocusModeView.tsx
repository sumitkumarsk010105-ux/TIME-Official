import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Play,
  Pause,
  RotateCcw,
  CheckCircle2,
  Circle,
  Plus,
  Trash2,
  ArrowRight,
  Timer,
  Clock3,
  Calculator,
  CalendarDays,
  Check,
  Flag,
  ListChecks,
} from 'lucide-react';
import { ActivityCategoryIcon } from './ActivityCategoryIcon';
import { CATEGORIES, type CategoryId } from '../types';
import type { Activity } from '../types/timelog';
import type { DailyTargets } from '../utils/dailyTargets';
import {
  type ActiveFocusSession,
  type DailyPlanTask,
  type FocusDiaryLogEntry,
  type FocusModeType,
  type GoalItem,
  type GoalUnit,
  type TaskPriority,
  buildDiaryEntriesFromFocusSession,
  computeDaysRemaining,
  computeElapsedFocusMs,
  computeTargetDateFromDuration,
  createFocusSessionId,
  getNormalizedFocusSegments,
  loadActiveFocusSession,
  saveActiveFocusSession,
  shiftDateString,
} from '../utils/dailyPlanStorage';
import { formatToDDMMYYYY, getTodayDateString, loadDayActivities } from '../utils/timelogStorage';
import { computeNonOverlappingCategoryMinutes } from '../utils/analyticsMath';
import { getTrustedDateParts, getTrustedNowIso, getTrustedNowMs, getTrustedTimeSource } from '../utils/trustedTime';
import {
  type MonotonicFocusAnchor,
  clearLiveAnchor,
  closeOpenSegmentMonotonically,
  computeClosedSegmentsMs,
  createMonotonicAnchor,
  formatFocusClockMs,
  getLiveAnchor,
  getMonoNowMs,
  getSessionKey,
  getWallNowMs,
  msUntilNextDisplayTick,
  sampleMonotonicElapsedMs,
  setLiveAnchor,
} from '../utils/focusClock';
import { playCompleteSound } from '../utils/sound';
import { useBackLayer } from '../utils/backNavigation';
import { SHORTCUT_EVENTS, consumePendingTodoFocus } from '../utils/keyboardShortcuts';

interface FocusModeViewProps {
  dailyPlans: Record<string, DailyPlanTask[]>;
  onUpdateDailyPlans: (next: Record<string, DailyPlanTask[]>) => void;
  goals: GoalItem[];
  onUpdateGoals: (next: GoalItem[]) => void;
  dailyTargets: DailyTargets;
  timeFormat: '12h' | '24h';
  onLogFocusSession: (
    entries: FocusDiaryLogEntry[]
  ) =>
    | { saved: boolean; message: string; addedMins: number; totalMins?: number }
    | Promise<{ saved: boolean; message: string; addedMins: number; totalMins?: number }>;
  syncRevision?: number;
  mobilePanel?: 'Focus' | 'Planner';
  onChangeMobilePanel?: (panel: 'Focus' | 'Planner') => void;
}

const COMPLETED_CHIME_IDS_KEY = 'focus_completed_chime_ids_v1';
const CREDITED_SESSION_IDS_KEY = 'focus_credited_session_ids_v1';

function readIdList(key: string): string[] {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function appendIdList(key: string, sessionKey: string, limit: number): void {
  try {
    const ids = readIdList(key);
    if (!ids.includes(sessionKey)) {
      ids.push(sessionKey);
      localStorage.setItem(key, JSON.stringify(ids.slice(-limit)));
    }
  } catch {
    // ignore storage errors
  }
}

function hasCompletedChimePlayed(sessionKey: string): boolean {
  return readIdList(COMPLETED_CHIME_IDS_KEY).includes(sessionKey);
}

function markCompletedChimePlayed(sessionKey: string): void {
  appendIdList(COMPLETED_CHIME_IDS_KEY, sessionKey, 30);
}

function hasSessionBeenCredited(sessionKey: string): boolean {
  return readIdList(CREDITED_SESSION_IDS_KEY).includes(sessionKey);
}

function markSessionCredited(sessionKey: string): void {
  appendIdList(CREDITED_SESSION_IDS_KEY, sessionKey, 50);
}

const CATEGORY_ORDER: CategoryId[] = ['prod', 'fitness', 'sleep', 'waste'];
const PRESET_STORAGE_KEY = 'focus_timer_presets_v1';

interface FocusPreset {
  value: number;
  unit: 'm' | 'h';
}

const DEFAULT_PRESETS: FocusPreset[] = [
  { value: 25, unit: 'm' },
  { value: 45, unit: 'm' },
  { value: 60, unit: 'm' },
];

function presetToMinutes(preset: FocusPreset): number {
  const raw = preset.unit === 'h' ? preset.value * 60 : preset.value;
  return Math.max(1, Math.min(480, Math.round(raw)));
}

function formatPresetDisplayValue(val: number): string {
  return Number.isInteger(val) ? String(val) : String(Number(val.toFixed(2)));
}

function loadFocusPresets(): FocusPreset[] {
  if (typeof window === 'undefined') return DEFAULT_PRESETS;
  try {
    const raw = window.localStorage.getItem(PRESET_STORAGE_KEY);
    if (!raw) return DEFAULT_PRESETS;
    const parsed = JSON.parse(raw);
    if (
      Array.isArray(parsed) &&
      parsed.length === 3 &&
      parsed.every(
        (p) =>
          p &&
          typeof p.value === 'number' &&
          Number.isFinite(p.value) &&
          p.value > 0 &&
          (p.unit === 'm' || p.unit === 'h')
      )
    ) {
      return parsed;
    }
  } catch {
    // ignore corrupt storage
  }
  return DEFAULT_PRESETS;
}

function saveFocusPresets(presets: FocusPreset[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(PRESET_STORAGE_KEY, JSON.stringify(presets));
  } catch {
    // ignore quota / privacy errors
  }
}

function formatDurationShort(mins: number): string {
  const safe = Math.max(0, Math.round(mins));
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

function formatClockTime(date: Date, timeFormat: '12h' | '24h'): string {
  const h24 = date.getHours();
  const m = String(date.getMinutes()).padStart(2, '0');
  if (timeFormat === '24h') {
    return `${String(h24).padStart(2, '0')}:${m}`;
  }
  const period = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${m} ${period}`;
}

export const FocusModeView: React.FC<FocusModeViewProps> = ({
  dailyPlans,
  onUpdateDailyPlans,
  goals,
  onUpdateGoals,
  dailyTargets,
  timeFormat,
  onLogFocusSession,
  syncRevision = 0,
  mobilePanel,
  onChangeMobilePanel,
}) => {
  const [internalFocusPanel, setInternalFocusPanel] = useState<'Focus' | 'Planner'>('Focus');
  const focusPanel = mobilePanel ?? internalFocusPanel;
  const setFocusPanel = (panel: string) => {
    const next = panel === 'Planner' ? 'Planner' : 'Focus';
    if (onChangeMobilePanel) onChangeMobilePanel(next);
    else setInternalFocusPanel(next);
  };
  const todayStr = getTodayDateString();
  const tomorrowStr = useMemo(() => shiftDateString(todayStr, 1), [todayStr]);

  // --- Card 1: Timer / Stopwatch state ---
  const [activeSession, setActiveSession] = useState<ActiveFocusSession | null>(() => loadActiveFocusSession());
  const [mode, setMode] = useState<FocusModeType>(() => activeSession?.mode || 'timer');
  const [selectedCategory, setSelectedCategory] = useState<CategoryId>(() => activeSession?.category || 'prod');
  const [label, setLabel] = useState<string>(() => activeSession?.title || '');
  const [presets, setPresets] = useState<FocusPreset[]>(() => loadFocusPresets());
  const [targetMinutes, setTargetMinutes] = useState<number>(() => activeSession?.targetMinutes || 45);
  const [customMinutesInput, setCustomMinutesInput] = useState<string>(() => String(activeSession?.targetMinutes || 45));
  const [customDurationUnit, setCustomDurationUnit] = useState<'m' | 'h'>('m');
  const [selectedPresetIdx, setSelectedPresetIdx] = useState<number | null>(() => {
    const initial = activeSession?.targetMinutes || 45;
    const idx = loadFocusPresets().findIndex((p) => presetToMinutes(p) === initial);
    return idx >= 0 ? idx : null;
  });
  const [editingPresetIdx, setEditingPresetIdx] = useState<number | null>(null);
  useBackLayer(editingPresetIdx !== null, () => setEditingPresetIdx(null));
  const [presetDraftValue, setPresetDraftValue] = useState<string>('');
  const [presetDraftUnit, setPresetDraftUnit] = useState<'m' | 'h'>('m');
  const presetPopoverRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (editingPresetIdx === null) return;
    const onPointerDown = (e: PointerEvent) => {
      if (presetPopoverRef.current && !presetPopoverRef.current.contains(e.target as Node)) {
        setEditingPresetIdx(null);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setEditingPresetIdx(null);
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('keydown', onKeyDown, true);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true);
      document.removeEventListener('keydown', onKeyDown, true);
    };
  }, [editingPresetIdx]);

  const applyCustomDuration = (rawValue: string, unit: 'm' | 'h') => {
    const parsed = parseFloat(rawValue);
    if (!Number.isFinite(parsed) || parsed <= 0) return;
    const mins = Math.max(1, Math.min(480, Math.round(unit === 'h' ? parsed * 60 : parsed)));
    setTargetMinutes(mins);
    setSelectedPresetIdx(null);
  };

  const handleToggleCustomUnit = () => {
    const nextUnit: 'm' | 'h' = customDurationUnit === 'm' ? 'h' : 'm';
    const currentParsed = parseFloat(customMinutesInput);
    const currentMins =
      Number.isFinite(currentParsed) && currentParsed > 0
        ? Math.max(1, Math.min(480, customDurationUnit === 'h' ? currentParsed * 60 : currentParsed))
        : targetMinutes;
    const converted = nextUnit === 'h' ? currentMins / 60 : Math.round(currentMins);
    setCustomDurationUnit(nextUnit);
    setCustomMinutesInput(formatPresetDisplayValue(converted));
  };

  const handleCommitPresetEdit = () => {
    if (editingPresetIdx === null) return;
    const parsed = parseFloat(presetDraftValue);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setEditingPresetIdx(null);
      return;
    }
    const maxVal = presetDraftUnit === 'h' ? 8 : 480;
    const clampedVal = Number(Math.max(presetDraftUnit === 'h' ? 0.02 : 1, Math.min(maxVal, parsed)).toFixed(2));
    const nextPreset: FocusPreset = { value: clampedVal, unit: presetDraftUnit };
    const nextMins = presetToMinutes(nextPreset);
    const nextPresets = presets.map((p, i) => (i === editingPresetIdx ? nextPreset : p));
    setPresets(nextPresets);
    saveFocusPresets(nextPresets);
    setTargetMinutes(nextMins);
    setCustomDurationUnit(nextPreset.unit);
    setCustomMinutesInput(formatPresetDisplayValue(nextPreset.value));
    setSelectedPresetIdx(editingPresetIdx);
    setEditingPresetIdx(null);
  };
  const [linkedTask, setLinkedTask] = useState<{ id: string; date: string } | null>(() =>
    activeSession?.linkedTaskId && activeSession?.linkedTaskDate
      ? { id: activeSession.linkedTaskId, date: activeSession.linkedTaskDate }
      : null
  );

  // Resolve initial monotonic anchor (reuses live in-memory baseline across React remounts;
  // falls back to persisted epoch timestamps only after a full page reload/app restart).
  const monoAnchorRef = useRef<MonotonicFocusAnchor | null>(null);
  const wasHiddenRef = useRef<boolean>(false);
  const prevProgressFractionRef = useRef<number>(0);

  const resolveOrCreateRunningAnchor = (session: ActiveFocusSession): MonotonicFocusAnchor => {
    const sessionKey = getSessionKey(session);
    const segments = getNormalizedFocusSegments(session, getTrustedNowMs());
    const lastSeg = segments[segments.length - 1];
    const openSegStart = lastSeg?.startedAt ?? session.startedAt;
    const closedActiveMs = computeClosedSegmentsMs(segments);

    const existing =
      monoAnchorRef.current?.sessionKey === sessionKey
        ? monoAnchorRef.current
        : getLiveAnchor(sessionKey);
    if (existing && existing.openSegmentStartedAt === openSegStart) {
      monoAnchorRef.current = existing;
      return existing;
    }

    const trustedNow = getTrustedNowMs();
    const initialActiveMs = computeElapsedFocusMs(session, trustedNow);
    const fresh = createMonotonicAnchor(session, closedActiveMs, initialActiveMs, openSegStart, {
      monoNow: getMonoNowMs(),
      wallNow: getWallNowMs(),
      trustedNow,
    });
    monoAnchorRef.current = fresh;
    setLiveAnchor(fresh);
    return fresh;
  };

  const sampleSessionElapsedMs = (session: ActiveFocusSession | null, wokeFromHidden = false): number => {
    if (!session) return 0;
    if (session.pausedAt !== null) {
      return computeElapsedFocusMs(session, session.pausedAt);
    }
    const anchor = resolveOrCreateRunningAnchor(session);
    const sample = {
      monoNow: getMonoNowMs(),
      wallNow: getWallNowMs(),
      trustedNow: getTrustedNowMs(),
      isVerifiedTrusted: getTrustedTimeSource() !== 'device-fallback',
      wokeFromHidden,
    };
    const { elapsedMs: nextElapsed, anchor: nextAnchor } = sampleMonotonicElapsedMs(anchor, sample);
    monoAnchorRef.current = nextAnchor;
    setLiveAnchor(nextAnchor);
    return nextElapsed;
  };

  const [elapsedMs, setElapsedMs] = useState<number>(() =>
    activeSession ? sampleSessionElapsedMs(activeSession, false) : 0
  );
  const [statusBanner, setStatusBanner] = useState<string>('');
  const completionChimeFiredForRef = useRef<string | null>(null);
  const finishingSessionRef = useRef<boolean>(false);
  const timerCardRef = useRef<HTMLElement>(null);
  const [timerCardHeight, setTimerCardHeight] = useState<number | null>(null);

  useEffect(() => {
    const el = timerCardRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const update = () => {
      const h = Math.round(el.getBoundingClientRect().height);
      if (h > 0) setTimerCardHeight((prev) => (prev === h ? prev : h));
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // --- Card 2: To-Do List | Goals state ---
  const [rightTab, setRightTab] = useState<'todo' | 'goals'>('todo');
  const [planDate, setPlanDate] = useState<string>(todayStr);
  const previousTodayRef = useRef<string>(todayStr);
  useEffect(() => {
    const previousToday = previousTodayRef.current;
    if (previousToday !== todayStr) {
      setPlanDate((current) => {
        if (current === previousToday) return todayStr;
        if (current === shiftDateString(previousToday, 1)) return shiftDateString(todayStr, 1);
        return current;
      });
      previousTodayRef.current = todayStr;
    }
  }, [todayStr]);
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskPriority, setNewTaskPriority] = useState<TaskPriority>('medium');
  const [newTaskDuration, setNewTaskDuration] = useState<string>('');
  const [newTaskDurationUnit, setNewTaskDurationUnit] = useState<'min' | 'hr'>('min');
  const desktopTodoInputRef = useRef<HTMLInputElement>(null);
  const mobileTodoInputRef = useRef<HTMLInputElement>(null);
  const finishAndLogRef = useRef<() => void>(() => {});

  // --- Long-Term Goals (Days / Months / Years OR Exact Calendar Date) ---
  const [newGoalTitle, setNewGoalTitle] = useState('');
  const [newGoalMode, setNewGoalMode] = useState<'duration' | 'date'>('duration');
  const [newGoalAmount, setNewGoalAmount] = useState<number>(30);
  const [newGoalUnit, setNewGoalUnit] = useState<GoalUnit>('days');
  const [newGoalTargetDate, setNewGoalTargetDate] = useState<string>(() => shiftDateString(todayStr, 30));

  // --- Card 3: Focus Calculator state ---
  const [calcSessions, setCalcSessions] = useState<number>(2);
  const [calcSessionMins, setCalcSessionMins] = useState<number>(45);

  const effectiveMode: FocusModeType = activeSession?.mode ?? mode;
  const effectiveTargetMinutes = activeSession ? Math.max(1, activeSession.targetMinutes) : targetMinutes;
  const targetMs = effectiveTargetMinutes * 60 * 1000;

  // Schedule display updates aligned to exact whole-second boundaries using the monotonic clock.
  // Zero server-clock dependency, zero localStorage writes per tick, zero 60 FPS loops.
  useEffect(() => {
    if (!activeSession || activeSession.pausedAt !== null) {
      if (activeSession) {
        setElapsedMs(computeElapsedFocusMs(activeSession, activeSession.pausedAt as number));
      } else {
        setElapsedMs(0);
      }
      return;
    }

    let disposed = false;
    let timeoutId: number | null = null;

    const clearScheduled = () => {
      if (timeoutId !== null) {
        window.clearTimeout(timeoutId);
        timeoutId = null;
      }
    };

    const tick = (wokeFromHidden = false) => {
      if (disposed) return;
      const measured = sampleSessionElapsedMs(activeSession, wokeFromHidden);
      setElapsedMs(measured);

      if (document.visibilityState !== 'visible') {
        clearScheduled();
        return;
      }

      const delay = msUntilNextDisplayTick(measured, targetMs, activeSession.mode);
      clearScheduled();
      if (delay !== null) {
        timeoutId = window.setTimeout(() => tick(false), delay);
      }
    };

    wasHiddenRef.current = document.visibilityState !== 'visible';
    tick(false);

    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        wasHiddenRef.current = true;
        clearScheduled();
      } else {
        const woke = wasHiddenRef.current;
        wasHiddenRef.current = false;
        tick(woke);
      }
    };

    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      disposed = true;
      clearScheduled();
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [activeSession, targetMs]);

  // Persist active focus session so closing the app or locking the phone never loses progress
  useEffect(() => {
    saveActiveFocusSession(activeSession);
  }, [activeSession]);

  const remainingMs = effectiveMode === 'timer' ? Math.max(0, targetMs - elapsedMs) : 0;
  const isRunning = Boolean(activeSession && activeSession.pausedAt === null);
  const isPaused = Boolean(activeSession && activeSession.pausedAt !== null);

  // Play completion chime exactly once per session (persisted across remount/reload) when countdown hits 00:00
  useEffect(() => {
    if (!activeSession || activeSession.mode !== 'timer' || activeSession.pausedAt !== null) return;
    const sessionKey = getSessionKey(activeSession);
    if (remainingMs === 0 && elapsedMs >= targetMs) {
      if (completionChimeFiredForRef.current !== sessionKey && !hasCompletedChimePlayed(sessionKey)) {
        completionChimeFiredForRef.current = sessionKey;
        markCompletedChimePlayed(sessionKey);
        playCompleteSound();
        setStatusBanner('Session complete! Tap "Finish & Log" to save it to your 24h Time Diary.');
      }
    }
  }, [activeSession, remainingMs, elapsedMs, targetMs]);

  // Compute progress ring geometry (no backward rewind transition on hourly stopwatch rollover)
  const radius = 98;
  const circumference = 2 * Math.PI * radius;
  const progressFraction =
    effectiveMode === 'timer'
      ? Math.min(1, targetMs > 0 ? elapsedMs / targetMs : 0)
      : Math.min(1, (elapsedMs % (60 * 60 * 1000)) / (60 * 60 * 1000));
  const ringRolledOver =
    effectiveMode === 'stopwatch' && progressFraction + 0.5 < prevProgressFractionRef.current;
  prevProgressFractionRef.current = progressFraction;
  const strokeDashoffset = circumference * (1 - progressFraction);
  const activeCatDef = CATEGORIES[selectedCategory] || CATEGORIES.prod;

  // Today's Time Diary activities (refreshes when session finishes)
  const [diaryRefreshNonce, setDiaryRefreshNonce] = useState(0);
  const todayActivities: Activity[] = useMemo(() => {
    void diaryRefreshNonce;
    void syncRevision;
    return loadDayActivities(todayStr);
  }, [todayStr, diaryRefreshNonce, syncRevision]);

  const todayBreakdown = useMemo(
    () => computeNonOverlappingCategoryMinutes(todayActivities),
    [todayActivities]
  );
  const focusedTodayByCategory = todayBreakdown.totals;
  const totalLoggedToday = todayBreakdown.totalLogged;

  // Remaining daily target for selected category (if configured in Daily Targets)
  const selectedTargetMinutes = useMemo(() => {
    const cfg = dailyTargets[selectedCategory];
    if (!cfg) return null;
    if (selectedCategory === 'waste') return null; // waste is a limit, not a focus goal
    if (cfg.min && cfg.min > 0) return cfg.min;
    if (cfg.max && cfg.max > 0) return cfg.max;
    return null;
  }, [dailyTargets, selectedCategory]);

  const remainingTargetMins =
    selectedTargetMinutes !== null
      ? Math.max(0, selectedTargetMinutes - focusedTodayByCategory[selectedCategory])
      : null;

  const currentPlanTasks = useMemo(() => dailyPlans[planDate] || [], [dailyPlans, planDate]);
  const prevDateStr = useMemo(() => shiftDateString(planDate, -1), [planDate]);
  const prevPlanTasks = useMemo(() => dailyPlans[prevDateStr] || [], [dailyPlans, prevDateStr]);
  const pendingPlanMinutes = useMemo(
    () =>
      currentPlanTasks
        .filter((t) => !t.completed)
        .reduce((acc, t) => acc + (t.estimatedMinutes || 0), 0),
    [currentPlanTasks]
  );

  // Finish-time estimator (uses trusted calendar time, decoupled from stopwatch monotonic elapsedMs)
  const calcTotalMinutes = Math.max(0, calcSessions * calcSessionMins);
  const calendarMinuteBucket = Math.floor(elapsedMs / 60000);
  const doneByDate = useMemo(() => {
    void calendarMinuteBucket;
    return new Date(getTrustedNowMs() + calcTotalMinutes * 60 * 1000);
  }, [calendarMinuteBucket, calcTotalMinutes]);

  // --- Handlers ---
  const showTempBanner = (msg: string) => {
    setStatusBanner(msg);
    window.setTimeout(() => {
      setStatusBanner((prev) => (prev === msg ? '' : prev));
    }, 4500);
  };

  const handleStartOrResume = () => {
    const trustedNow = getTrustedNowMs();
    const monoNow = getMonoNowMs();
    const wallNow = getWallNowMs();

    if (!activeSession) {
      completionChimeFiredForRef.current = null;
      finishingSessionRef.current = false;
      prevProgressFractionRef.current = 0;
      const next: ActiveFocusSession = {
        sessionId: createFocusSessionId(),
        mode,
        category: selectedCategory,
        title: label.trim(),
        targetMinutes: Math.max(1, targetMinutes),
        startedAt: trustedNow,
        pausedAt: null,
        accumulatedPausedMs: 0,
        segments: [{ startedAt: trustedNow, endedAt: null }],
        linkedTaskId: linkedTask?.id,
        linkedTaskDate: linkedTask?.date,
      };
      const anchor = createMonotonicAnchor(next, 0, 0, trustedNow, {
        monoNow,
        wallNow,
        trustedNow,
      });
      monoAnchorRef.current = anchor;
      setLiveAnchor(anchor);
      setElapsedMs(0);
      setActiveSession(next);
      setStatusBanner('');
      return;
    }

    if (activeSession.pausedAt !== null) {
      const resumeWallMs = Math.max(activeSession.pausedAt, trustedNow);
      const pauseDelta = Math.max(0, resumeWallMs - activeSession.pausedAt);
      const closedSegments = getNormalizedFocusSegments(activeSession, activeSession.pausedAt);
      const closedActiveMs = computeClosedSegmentsMs(closedSegments);
      const next: ActiveFocusSession = {
        ...activeSession,
        pausedAt: null,
        accumulatedPausedMs: activeSession.accumulatedPausedMs + pauseDelta,
        segments: [...closedSegments, { startedAt: resumeWallMs, endedAt: null }],
      };
      const anchor = createMonotonicAnchor(next, closedActiveMs, closedActiveMs, resumeWallMs, {
        monoNow,
        wallNow,
        trustedNow: resumeWallMs,
      });
      monoAnchorRef.current = anchor;
      setLiveAnchor(anchor);
      setElapsedMs(closedActiveMs);
      setActiveSession(next);
    }
  };

  const handlePause = () => {
    if (!activeSession || activeSession.pausedAt !== null) return;
    const measuredMs = sampleSessionElapsedMs(activeSession, false);
    const trustedNow = getTrustedNowMs();
    const existingSegments = getNormalizedFocusSegments(activeSession, trustedNow);
    const anchor = monoAnchorRef.current;
    const closedActiveMs = anchor?.closedActiveMs ?? computeClosedSegmentsMs(existingSegments);
    const { segments: updatedSegments, endedAt } = closeOpenSegmentMonotonically(
      existingSegments,
      closedActiveMs,
      measuredMs,
      trustedNow
    );
    clearLiveAnchor(getSessionKey(activeSession));
    monoAnchorRef.current = null;
    setElapsedMs(computeClosedSegmentsMs(updatedSegments));
    setActiveSession({
      ...activeSession,
      pausedAt: endedAt,
      segments: updatedSegments,
    });
  };

  const handleReset = () => {
    if (activeSession) clearLiveAnchor(getSessionKey(activeSession));
    monoAnchorRef.current = null;
    completionChimeFiredForRef.current = null;
    finishingSessionRef.current = false;
    prevProgressFractionRef.current = 0;
    setElapsedMs(0);
    setActiveSession(null);
    setLinkedTask(null);
    setStatusBanner('');
    saveActiveFocusSession(null);
  };

  const handleFinishAndLog = async () => {
    if (!activeSession || finishingSessionRef.current) return;
    finishingSessionRef.current = true;
    const trustedNow = getTrustedNowMs();
    const savedSession = activeSession;
    const sessionKey = getSessionKey(savedSession);

    let sessionForLogging = savedSession;
    let effectiveFinishMs = trustedNow;
    if (savedSession.pausedAt === null) {
      const measuredMs = sampleSessionElapsedMs(savedSession, false);
      const existingSegments = getNormalizedFocusSegments(savedSession, trustedNow);
      const anchor = monoAnchorRef.current;
      const closedActiveMs = anchor?.closedActiveMs ?? computeClosedSegmentsMs(existingSegments);
      const { segments: closedSegments, endedAt } = closeOpenSegmentMonotonically(
        existingSegments,
        closedActiveMs,
        measuredMs,
        trustedNow
      );
      effectiveFinishMs = endedAt;
      sessionForLogging = {
        ...savedSession,
        segments: closedSegments,
        pausedAt: endedAt,
      };
    }

    const fallbackTitle =
      savedSession.title.trim() ||
      label.trim() ||
      `${(CATEGORIES[savedSession.category] || CATEGORIES.prod).name} Session`;

    const { entries } = buildDiaryEntriesFromFocusSession(sessionForLogging, effectiveFinishMs, {
      fallbackTitle,
    });

    let res: { saved: boolean; message: string; addedMins: number; totalMins?: number };
    try {
      res = await onLogFocusSession(entries);
    } catch (err) {
      finishingSessionRef.current = false;
      const msg = err instanceof Error ? err.message : 'Could not save session. Please retry.';
      showTempBanner(msg || 'Could not save session. Please retry.');
      return;
    }

    if (!res.saved) {
      finishingSessionRef.current = false;
      showTempBanner(res.message || 'Could not save session. Please retry.');
      return;
    }

    const chimeAlreadyPlayed =
      savedSession.mode === 'timer' &&
      (completionChimeFiredForRef.current === sessionKey || hasCompletedChimePlayed(sessionKey));

    // Only clear the active session after durable persistence confirms success
    clearLiveAnchor(sessionKey);
    monoAnchorRef.current = null;
    completionChimeFiredForRef.current = null;
    prevProgressFractionRef.current = 0;
    setElapsedMs(0);
    setActiveSession(null);
    setLinkedTask(null);
    saveActiveFocusSession(null);

    // If linked to a Daily Plan task OR Goal, credit the complete active session duration exactly once
    // (including earlier day(s) saved before a partial midnight retry).
    const loggedMins = res.totalMins ?? res.addedMins;
    const tId = savedSession.linkedTaskId || linkedTask?.id;
    const tDate = savedSession.linkedTaskDate || linkedTask?.date;
    if (loggedMins > 0 && tId && !hasSessionBeenCredited(sessionKey)) {
      if (tDate === '__goal__') {
        markSessionCredited(sessionKey);
        const updatedGoals = goals.map((g) =>
          g.id === tId
            ? {
                ...g,
                loggedMinutes: (g.loggedMinutes || 0) + loggedMins,
                updatedAt: getTrustedNowIso(),
              }
            : g
        );
        onUpdateGoals(updatedGoals);
      } else if (tDate && dailyPlans[tDate]) {
        markSessionCredited(sessionKey);
        const updatedTasks = dailyPlans[tDate].map((t) =>
          t.id === tId
            ? {
                ...t,
                completed: true,
                loggedMinutes: (t.loggedMinutes || 0) + loggedMins,
                updatedAt: getTrustedNowIso(),
              }
            : t
        );
        onUpdateDailyPlans({ ...dailyPlans, [tDate]: updatedTasks });
      }
    }

    finishingSessionRef.current = false;
    showTempBanner(res.message);
    window.requestAnimationFrame(() => {
      if (!chimeAlreadyPlayed) {
        markCompletedChimePlayed(sessionKey);
        playCompleteSound();
      }
      setDiaryRefreshNonce((n) => n + 1);
    });
  };
  finishAndLogRef.current = () => {
    void handleFinishAndLog();
  };

  useEffect(() => {
    const focusVisibleTodoInput = () => {
      setRightTab('todo');
      window.requestAnimationFrame(() => {
        const desktop = desktopTodoInputRef.current;
        const mobile = mobileTodoInputRef.current;
        const target =
          desktop && desktop.offsetParent !== null
            ? desktop
            : mobile && mobile.offsetParent !== null
            ? mobile
            : desktop || mobile;
        if (target) {
          target.focus();
          target.scrollIntoView?.({ block: 'nearest' });
        }
      });
    };

    if (consumePendingTodoFocus()) {
      focusVisibleTodoInput();
    }

    const onFocusTodo = () => {
      consumePendingTodoFocus();
      focusVisibleTodoInput();
    };
    const onFinishShortcut = () => {
      finishAndLogRef.current();
    };

    window.addEventListener(SHORTCUT_EVENTS.focusTodo, onFocusTodo);
    window.addEventListener(SHORTCUT_EVENTS.finishFocus, onFinishShortcut);
    return () => {
      window.removeEventListener(SHORTCUT_EVENTS.focusTodo, onFocusTodo);
      window.removeEventListener(SHORTCUT_EVENTS.finishFocus, onFinishShortcut);
    };
  }, []);

  const handleAddPlanTask = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newTaskTitle.trim();
    if (!trimmed) return;
    const rawNum = parseFloat(newTaskDuration);
    const estMins =
      !isNaN(rawNum) && rawNum > 0
        ? Math.max(1, Math.min(720, Math.round(newTaskDurationUnit === 'hr' ? rawNum * 60 : rawNum)))
        : 0;
    const nowIso = getTrustedNowIso();
    const newTask: DailyPlanTask = {
      id: `plan-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      date: planDate,
      title: trimmed,
      category: selectedCategory,
      priority: newTaskPriority,
      estimatedMinutes: estMins,
      completed: false,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    const existing = dailyPlans[planDate] || [];
    onUpdateDailyPlans({
      ...dailyPlans,
      [planDate]: [...existing, newTask],
    });
    setNewTaskTitle('');
    setNewTaskDuration('');
  };

  const handleTogglePlanTask = (task: DailyPlanTask) => {
    const existing = dailyPlans[planDate] || [];
    const updated = existing.map((t) =>
      t.id === task.id
        ? { ...t, completed: !t.completed, updatedAt: getTrustedNowIso() }
        : t
    );
    onUpdateDailyPlans({ ...dailyPlans, [planDate]: updated });
  };

  const handleDeletePlanTask = (taskId: string) => {
    const existing = dailyPlans[planDate] || [];
    const updated = existing.filter((t) => t.id !== taskId);
    onUpdateDailyPlans({ ...dailyPlans, [planDate]: updated });
  };

  const handleCopyPreviousDay = () => {
    if (prevPlanTasks.length === 0) return;
    const existingTitles = new Set(currentPlanTasks.map((t) => t.title.trim().toLowerCase()));
    const nowIso = getTrustedNowIso();
    const copied: DailyPlanTask[] = prevPlanTasks
      .filter((t) => !existingTitles.has(t.title.trim().toLowerCase()))
      .map((t, idx) => ({
        id: `plan-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
        date: planDate,
        title: t.title,
        category: t.category,
        priority: t.priority,
        estimatedMinutes: t.estimatedMinutes || 0,
        completed: false,
        createdAt: nowIso,
        updatedAt: nowIso,
      }));
    if (copied.length === 0) {
      showTempBanner('All tasks from the previous day are already on this list.');
      return;
    }
    onUpdateDailyPlans({
      ...dailyPlans,
      [planDate]: [...currentPlanTasks, ...copied],
    });
    showTempBanner(
      `Copied ${copied.length} task${copied.length > 1 ? 's' : ''} from ${
        planDate === todayStr ? 'yesterday' : formatToDDMMYYYY(prevDateStr)
      }.`
    );
  };

  const handleMoveToTomorrow = (task: DailyPlanTask) => {
    const targetDate = shiftDateString(planDate, 1);
    const sourceList = (dailyPlans[planDate] || []).filter((t) => t.id !== task.id);
    const targetList = dailyPlans[targetDate] || [];
    const moved: DailyPlanTask = {
      ...task,
      date: targetDate,
      updatedAt: getTrustedNowIso(),
    };
    onUpdateDailyPlans({
      ...dailyPlans,
      [planDate]: sourceList,
      [targetDate]: [...targetList, moved],
    });
    showTempBanner(`Moved "${task.title}" to ${targetDate === tomorrowStr ? 'Tomorrow' : formatToDDMMYYYY(targetDate)}.`);
  };

  const handleStartFocusFromTask = (task: DailyPlanTask) => {
    if (activeSession || finishingSessionRef.current) {
      showTempBanner('Finish or reset the current session first.');
      return;
    }
    const trustedNow = getTrustedNowMs();
    const monoNow = getMonoNowMs();
    const wallNow = getWallNowMs();
    completionChimeFiredForRef.current = null;
    prevProgressFractionRef.current = 0;
    setMode('timer');
    setSelectedCategory(task.category);
    setLabel(task.title);
    const mins = Math.max(5, task.estimatedMinutes || 45);
    setTargetMinutes(mins);
    setCustomMinutesInput(String(mins));
    setLinkedTask({ id: task.id, date: task.date });
    const next: ActiveFocusSession = {
      sessionId: createFocusSessionId(),
      mode: 'timer',
      category: task.category,
      title: task.title,
      targetMinutes: mins,
      startedAt: trustedNow,
      pausedAt: null,
      accumulatedPausedMs: 0,
      segments: [{ startedAt: trustedNow, endedAt: null }],
      linkedTaskId: task.id,
      linkedTaskDate: task.date,
    };
    const anchor = createMonotonicAnchor(next, 0, 0, trustedNow, {
      monoNow,
      wallNow,
      trustedNow,
    });
    monoAnchorRef.current = anchor;
    setLiveAnchor(anchor);
    setElapsedMs(0);
    setActiveSession(next);
    setFocusPanel('Focus');
    setStatusBanner(`Focus started for "${task.title}" (${mins}m).`);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // --- Long-Term Goal Handlers (Days / Months / Years OR Exact Date) ---
  const handleAddGoal = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newGoalTitle.trim();
    if (!trimmed) return;
    const targetDate =
      newGoalMode === 'date' && newGoalTargetDate
        ? newGoalTargetDate
        : computeTargetDateFromDuration(todayStr, Math.max(1, Math.min(3650, Math.round(newGoalAmount || 1))), newGoalUnit);
    const daysSpan = Math.max(1, computeDaysRemaining(targetDate, todayStr));
    const nowIso = getTrustedNowIso();
    const nextGoal: GoalItem = {
      id: `goal-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: trimmed,
      category: selectedCategory,
      durationAmount: newGoalMode === 'date' ? daysSpan : Math.max(1, Math.min(3650, Math.round(newGoalAmount || 1))),
      durationUnit: newGoalMode === 'date' ? 'days' : newGoalUnit,
      startDate: todayStr,
      targetDate,
      progress: 0,
      completed: false,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    onUpdateGoals([nextGoal, ...goals]);
    setNewGoalTitle('');
  };

  const handleToggleGoalComplete = (goalId: string) => {
    onUpdateGoals(
      goals.map((g) =>
        g.id === goalId
          ? {
              ...g,
              completed: !g.completed,
              progress: !g.completed ? 100 : g.progress === 100 ? 0 : g.progress,
              updatedAt: getTrustedNowIso(),
            }
          : g
      )
    );
  };

  const handleGoalProgress = (goalId: string, progress: number) => {
    const clamped = Math.max(0, Math.min(100, Math.round(progress)));
    onUpdateGoals(
      goals.map((g) =>
        g.id === goalId
          ? {
              ...g,
              progress: clamped,
              completed: clamped === 100,
              updatedAt: getTrustedNowIso(),
            }
          : g
      )
    );
  };

  const handleDeleteGoal = (goalId: string) => {
    onUpdateGoals(goals.filter((g) => g.id !== goalId));
  };

  const handleStartFocusFromGoal = (goal: GoalItem) => {
    if (activeSession || finishingSessionRef.current) {
      showTempBanner('Finish or reset the current session first.');
      return;
    }
    const trustedNow = getTrustedNowMs();
    const monoNow = getMonoNowMs();
    const wallNow = getWallNowMs();
    completionChimeFiredForRef.current = null;
    prevProgressFractionRef.current = 0;
    setMode('timer');
    setSelectedCategory(goal.category);
    setLabel(goal.title);
    const mins = 45;
    setTargetMinutes(mins);
    setCustomMinutesInput(String(mins));
    setLinkedTask({ id: goal.id, date: '__goal__' });
    const next: ActiveFocusSession = {
      sessionId: createFocusSessionId(),
      mode: 'timer',
      category: goal.category,
      title: goal.title,
      targetMinutes: mins,
      startedAt: trustedNow,
      pausedAt: null,
      accumulatedPausedMs: 0,
      segments: [{ startedAt: trustedNow, endedAt: null }],
      linkedTaskId: goal.id,
      linkedTaskDate: '__goal__',
    };
    const anchor = createMonotonicAnchor(next, 0, 0, trustedNow, {
      monoNow,
      wallNow,
      trustedNow,
    });
    monoAnchorRef.current = anchor;
    setLiveAnchor(anchor);
    setElapsedMs(0);
    setActiveSession(next);
    setFocusPanel('Focus');
    setStatusBanner(`Focus started for goal "${goal.title}" (${mins}m).`);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const renderTodoSection = (inputRef?: React.RefObject<HTMLInputElement | null>) => (
    <>
      <div className="flex items-center justify-between gap-2 -mt-1 flex-wrap">
        <p className="text-xs text-ink-secondary font-sans flex items-center gap-1.5">
          <CalendarDays className="w-3.5 h-3.5 text-[var(--focus-ink)]" />
          <span>
            {formatToDDMMYYYY(planDate, true)} · {currentPlanTasks.filter((t) => t.completed).length}/{currentPlanTasks.length} done
          </span>
        </p>
        {prevPlanTasks.length > 0 && (
          <button
            type="button"
            onClick={handleCopyPreviousDay}
            className="text-[11px] font-sans font-semibold text-[var(--focus-ink)] hover:underline whitespace-nowrap"
          >
            {planDate === todayStr ? 'Copy Yesterday' : 'Copy Previous Day'} ({prevPlanTasks.length})
          </button>
        )}
      </div>

      {/* Add Daily To-Do Form */}
      <form onSubmit={handleAddPlanTask} className="focus-todo-form flex flex-col sm:flex-row gap-2">
        <input
          ref={inputRef}
          type="text"
          value={newTaskTitle}
          onChange={(e) => setNewTaskTitle(e.target.value)}
          placeholder={
            planDate === tomorrowStr
              ? 'Write tomorrow’s to-do (e.g. DSA Graphs)...'
              : 'Write a quick to-do for today...'
          }
          className="flex-1 min-w-0 px-3 py-2 text-sm font-sans rounded-xl border border-[var(--border-paper)] bg-transparent text-ink-primary focus:outline-none focus:ring-2 focus:ring-[var(--focus-edge)]"
        />
        <div className="flex items-center flex-wrap gap-2">
          <select
            value={newTaskPriority}
            onChange={(e) => setNewTaskPriority(e.target.value as TaskPriority)}
            className="px-2.5 py-2 text-xs font-sans rounded-xl border border-[var(--border-paper)] bg-paper-card text-ink-primary focus:outline-none"
            aria-label="Task priority"
          >
            <option value="high">High</option>
            <option value="medium">Normal</option>
            <option value="low">Low</option>
          </select>
          <div className="inline-flex items-center rounded-xl border border-[var(--border-paper)] overflow-hidden bg-transparent">
            <input
              type="number"
              min={1}
              max={newTaskDurationUnit === 'hr' ? 12 : 480}
              step={newTaskDurationUnit === 'hr' ? 0.5 : 5}
              value={newTaskDuration}
              onChange={(e) => setNewTaskDuration(e.target.value)}
              placeholder="Opt."
              className="w-14 px-2 py-2 text-xs font-mono text-center bg-transparent text-ink-primary focus:outline-none"
              title="Optional estimated duration"
              aria-label="Optional estimated duration"
            />
            <select
              value={newTaskDurationUnit}
              onChange={(e) => setNewTaskDurationUnit(e.target.value as 'min' | 'hr')}
              className="px-1.5 py-2 text-[11px] font-mono border-l border-[var(--border-paper)] bg-paper-card text-ink-secondary focus:outline-none"
              aria-label="Duration unit"
            >
              <option value="min">min</option>
              <option value="hr">hr</option>
            </select>
          </div>
          <button
            type="submit"
            className="px-3.5 py-2 rounded-xl focus-submit text-xs font-sans font-bold flex items-center gap-1 hover:opacity-90 active:scale-95 transition-all flex-shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Add</span>
          </button>
        </div>
      </form>

      {/* Daily To-Do List */}
      {currentPlanTasks.length === 0 ? (
        <div className="py-7 px-4 text-center rounded-xl border border-dashed border-[var(--border-paper)] text-xs text-ink-secondary font-sans">
          No to-do items for {planDate === todayStr ? 'today' : planDate === tomorrowStr ? 'tomorrow' : formatToDDMMYYYY(planDate)} yet.
        </div>
      ) : (
        <div className="focus-list space-y-2 max-h-72 overflow-y-auto pr-0.5">
          {currentPlanTasks.map((task) => {
            return (
              <div
                key={task.id}
                className={`flex items-center justify-between gap-2.5 px-3 py-2.5 xl:py-1.5 rounded-xl border transition-all ${
                  task.completed
                    ? 'border-[var(--border-paper)] opacity-60 bg-paper-inset'
                    : 'border-[var(--border-paper)] hover:border-amber-500/40'
                }`}
              >
                <button
                  type="button"
                  onClick={() => handleTogglePlanTask(task)}
                  className="flex items-center gap-2.5 min-w-0 flex-1 text-left"
                >
                  {task.completed ? (
                    <CheckCircle2 className="w-4 h-4 text-[var(--focus-action)] flex-shrink-0" />
                  ) : (
                    <Circle className="w-4 h-4 text-ink-secondary flex-shrink-0" />
                  )}
                  <div className="min-w-0 flex-1">
                    <p
                      className={`text-sm font-sans truncate ${
                        task.completed ? 'line-through text-ink-secondary' : 'font-medium text-ink-primary'
                      }`}
                    >
                      {task.title}
                    </p>
                    <div className="flex items-center gap-2 text-[11px] font-mono text-ink-secondary">
                      {task.estimatedMinutes > 0 && (
                        <span>{formatDurationShort(task.estimatedMinutes)}</span>
                      )}
                      {task.priority === 'high' && (
                        <span className="px-1.5 py-0 rounded-full text-[10px] font-semibold bg-rose-500/10 text-[var(--category-waste-ink)]">
                          HIGH
                        </span>
                      )}
                      {task.priority === 'low' && (
                        <span className="px-1.5 py-0 rounded-full text-[10px] font-semibold bg-sky-500/10 text-[var(--category-sleep-ink)]">
                          LOW
                        </span>
                      )}
                      {task.loggedMinutes ? (
                        <span className="text-[var(--focus-ink)]">
                          · Logged {formatDurationShort(task.loggedMinutes)}
                        </span>
                      ) : null}
                    </div>
                  </div>
                </button>

                <div className="flex items-center gap-1 flex-shrink-0">
                  {!task.completed && (
                    <button
                      type="button"
                      onClick={() => handleStartFocusFromTask(task)}
                      title="Start Focus for this to-do"
                      className="px-2 py-1 rounded-lg focus-choice hover:bg-[var(--focus-sky)] text-xs font-sans font-semibold flex items-center gap-1 transition-colors"
                    >
                      <Play className="w-3 h-3 fill-current" />
                      <span className="hidden sm:inline">Focus</span>
                    </button>
                  )}
                  {!task.completed && (
                    <button
                      type="button"
                      onClick={() => handleMoveToTomorrow(task)}
                      title="Move to next day"
                      className="p-1.5 rounded-lg text-ink-secondary hover:text-ink-primary hover:bg-paper-hover transition-colors"
                    >
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleDeletePlanTask(task.id)}
                    title="Delete to-do"
                    className="p-1.5 rounded-lg text-ink-secondary hover:text-rose-500 hover:bg-rose-500/10 transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </>
  );

  const renderGoalsSection = (compact = false) => (
    <>
      {/* Add Long-Term Goal Form (Days / Months / Years OR Exact Calendar Date) */}
      <form onSubmit={handleAddGoal} className="space-y-2 flex-shrink-0">
        <input
          type="text"
          value={newGoalTitle}
          onChange={(e) => setNewGoalTitle(e.target.value)}
          placeholder="Set a goal (e.g. Finish DSA Sheet, Learn React, Lose 5kg)..."
          className="w-full px-3 py-2 text-sm font-sans rounded-xl border border-[var(--border-paper)] bg-transparent text-ink-primary focus:outline-none focus:ring-2 focus:ring-[var(--focus-edge)]"
        />
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex p-0.5 rounded-lg bg-paper-track border border-[var(--border-paper)]">
            <button
              type="button"
              onClick={() => setNewGoalMode('duration')}
              className={`px-2 py-1 rounded-md text-[11px] font-sans font-semibold transition-all ${
                newGoalMode === 'duration'
                  ? 'bg-paper-card text-ink-primary shadow-sm'
                  : 'text-ink-secondary'
              }`}
            >
              In Duration
            </button>
            <button
              type="button"
              onClick={() => setNewGoalMode('date')}
              className={`px-2 py-1 rounded-md text-[11px] font-sans font-semibold transition-all ${
                newGoalMode === 'date'
                  ? 'bg-paper-card text-ink-primary shadow-sm'
                  : 'text-ink-secondary'
              }`}
            >
              Pick Date
            </button>
          </div>

          {newGoalMode === 'duration' ? (
            <>
              <input
                type="number"
                min={1}
                max={3650}
                value={newGoalAmount}
                onChange={(e) => setNewGoalAmount(Math.max(1, Number(e.target.value) || 1))}
                className={`${compact ? 'w-14' : 'w-16'} px-2 py-1.5 text-xs font-mono text-center rounded-xl border border-[var(--border-paper)] bg-transparent text-ink-primary focus:outline-none`}
              />
              <select
                value={newGoalUnit}
                onChange={(e) => setNewGoalUnit(e.target.value as GoalUnit)}
                className="px-2 py-1.5 text-xs font-sans rounded-xl border border-[var(--border-paper)] bg-paper-card text-ink-primary focus:outline-none"
              >
                <option value="days">Days</option>
                <option value="months">Months</option>
                <option value="years">Years</option>
              </select>
            </>
          ) : (
            <input
              type="date"
              value={newGoalTargetDate}
              onChange={(e) => setNewGoalTargetDate(e.target.value)}
              aria-label="Goal target date"
              className="px-2.5 py-1.5 text-xs font-mono rounded-xl border border-[var(--border-paper)] bg-transparent text-ink-primary focus:outline-none focus:ring-2 focus:ring-[var(--focus-edge)]"
            />
          )}

          <button
            type="submit"
            className="ml-auto px-3 py-1.5 rounded-xl focus-submit text-xs font-sans font-bold flex items-center gap-1 hover:opacity-90 active:scale-95 transition-all whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>Add Goal</span>
          </button>
        </div>
      </form>

      {/* Goals List with Live Countdown & Progress Slider */}
      {goals.length === 0 ? (
        <div className="py-7 px-4 text-center rounded-xl border border-dashed border-[var(--border-paper)] text-xs text-ink-secondary font-sans">
          No goals set yet. Add a target like &ldquo;Finish DSA in 30 days&rdquo; or &ldquo;Placement prep in 6 months&rdquo;.
        </div>
      ) : (
        <div className={`focus-list ${compact ? 'space-y-1.5' : 'space-y-2.5'} max-h-72 overflow-y-auto pr-0.5`}>
          {goals.map((goal) => {
            const daysLeft = computeDaysRemaining(goal.targetDate, todayStr);
            const countdownText = goal.completed
              ? 'Completed'
              : daysLeft < 0
              ? `${Math.abs(daysLeft)}d overdue`
              : daysLeft === 0
              ? 'Due today'
              : `${daysLeft}d left`;
            const countdownClass = goal.completed
              ? 'bg-[var(--focus-wash)] text-[var(--focus-ink)] border-[var(--focus-edge)]'
              : daysLeft < 0
              ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30'
              : daysLeft <= 7
              ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30'
              : 'bg-sky-500/10 text-sky-700 dark:text-sky-300 border-sky-500/25';

            if (compact) {
              return (
                <div
                  key={goal.id}
                  className={`px-2.5 py-1.5 rounded-xl border space-y-1 transition-all min-w-0 ${
                    goal.completed
                      ? 'border-[var(--border-paper)] opacity-70 bg-paper-inset'
                      : 'border-[var(--border-paper)] hover:border-amber-500/40'
                  }`}
                >
                  {/* Row 1: Checkbox, Goal Name, Remaining Badge, Focus, Delete */}
                  <div className="flex items-center justify-between gap-1.5 min-w-0">
                    <button
                      type="button"
                      onClick={() => handleToggleGoalComplete(goal.id)}
                      className="flex items-center gap-2 min-w-0 flex-1 text-left"
                    >
                      {goal.completed ? (
                        <CheckCircle2 className="w-4 h-4 text-[var(--focus-action)] flex-shrink-0" />
                      ) : (
                        <Circle className="w-4 h-4 text-ink-secondary flex-shrink-0" />
                      )}
                      <span
                        className={`text-sm font-sans leading-tight truncate ${
                          goal.completed ? 'line-through text-ink-secondary' : 'font-semibold text-ink-primary'
                        }`}
                        title={goal.title}
                      >
                        {goal.title}
                      </span>
                    </button>

                    <div className="flex items-center gap-1 flex-shrink-0">
                      <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono font-bold border whitespace-nowrap ${countdownClass}`}>
                        {countdownText}
                      </span>
                      {!goal.completed && (
                        <button
                          type="button"
                          onClick={() => handleStartFocusFromGoal(goal)}
                          title="Focus on this goal"
                          className="p-1 rounded-lg focus-choice hover:bg-[var(--focus-sky)] transition-colors"
                        >
                          <Play className="w-3 h-3 fill-current" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleDeleteGoal(goal.id)}
                        title="Delete goal"
                        className="p-1 rounded-lg text-ink-secondary hover:text-rose-500 hover:bg-rose-500/10 transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Row 2: Due date, interactive progress slider, % */}
                  <div className="flex items-center gap-2 pl-6 min-w-0">
                    <span className="text-[10px] font-mono text-ink-secondary whitespace-nowrap flex-shrink-0">
                      {formatToDDMMYYYY(goal.targetDate)}
                      {goal.loggedMinutes ? ` · ${formatDurationShort(goal.loggedMinutes)}` : ''}
                    </span>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={5}
                      value={goal.progress}
                      onChange={(e) => handleGoalProgress(goal.id, Number(e.target.value))}
                      className="flex-1 min-w-0 accent-[var(--focus-action)] h-1.5 cursor-pointer"
                      aria-label={`${goal.title} progress`}
                    />
                    <span className="font-mono text-[10px] font-bold text-ink-primary w-8 text-right flex-shrink-0">
                      {goal.progress}%
                    </span>
                  </div>
                </div>
              );
            }

            return (
              <div
                key={goal.id}
                className={`p-3 rounded-xl border space-y-2 transition-all ${
                  goal.completed
                    ? 'border-[var(--border-paper)] opacity-70 bg-paper-inset'
                    : 'border-[var(--border-paper)] hover:border-amber-500/40'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => handleToggleGoalComplete(goal.id)}
                    className="flex items-start gap-2.5 min-w-0 flex-1 text-left"
                  >
                    {goal.completed ? (
                      <CheckCircle2 className="w-4 h-4 text-[var(--focus-action)] flex-shrink-0 mt-0.5" />
                    ) : (
                      <Circle className="w-4 h-4 text-ink-secondary flex-shrink-0 mt-0.5" />
                    )}
                    <div className="min-w-0">
                      <p
                        className={`text-sm font-sans leading-snug ${
                          goal.completed ? 'line-through text-ink-secondary' : 'font-semibold text-ink-primary'
                        }`}
                      >
                        {goal.title}
                      </p>
                      <div className="flex items-center flex-wrap gap-1.5 mt-0.5 text-[11px] font-mono text-ink-secondary">
                        <span>Due {formatToDDMMYYYY(goal.targetDate)}</span>
                        {goal.loggedMinutes ? (
                          <span className="text-[var(--focus-ink)]">
                            · Logged {formatDurationShort(goal.loggedMinutes)}
                          </span>
                        ) : null}
                      </div>
                    </div>
                  </button>

                  <div className="flex items-center gap-1 flex-shrink-0">
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold border whitespace-nowrap ${countdownClass}`}>
                      {countdownText}
                    </span>
                    {!goal.completed && (
                      <button
                        type="button"
                        onClick={() => handleStartFocusFromGoal(goal)}
                        title="Focus on this goal"
                        className="p-1.5 rounded-lg focus-choice hover:bg-[var(--focus-sky)] transition-colors"
                      >
                        <Play className="w-3 h-3 fill-current" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleDeleteGoal(goal.id)}
                      title="Delete goal"
                      className="p-1.5 rounded-lg text-ink-secondary hover:text-rose-500 hover:bg-rose-500/10 transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Progress bar + slider */}
                <div className="flex items-center gap-2.5 pl-6">
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    value={goal.progress}
                    onChange={(e) => handleGoalProgress(goal.id, Number(e.target.value))}
                    className="flex-1 accent-[var(--focus-action)] h-1.5 cursor-pointer"
                    aria-label={`${goal.title} progress`}
                  />
                  <span className="font-mono text-[11px] font-bold text-ink-primary w-9 text-right">
                    {goal.progress}%
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </>
  );

  const displayMs = effectiveMode === 'timer' ? remainingMs : elapsedMs;

  return (
    <div className="focus-view space-y-5 w-full min-w-0">
      {statusBanner && (
        <div className="px-3.5 py-2 rounded-xl bg-[var(--focus-wash)] border border-[var(--focus-edge)] text-[var(--focus-ink)] text-xs font-sans font-medium flex items-center gap-2">
          <Check className="w-3.5 h-3.5 flex-shrink-0" />
          <span>{statusBanner}</span>
        </div>
      )}

      {/* Main Clean Layout: Card 1 (Timer) + Card 2 (Daily Plan) */}
      <div
        data-panel={focusPanel}
        style={timerCardHeight ? ({ '--focus-timer-h': `${timerCardHeight}px` } as React.CSSProperties) : undefined}
        className="focus-layout grid grid-cols-1 lg:grid-cols-12 gap-5 xl:gap-4 items-start"
      >
        {/* CARD 1: Circular Radial Focus Timer / Stopwatch */}
        <section ref={timerCardRef} className="lg:col-span-5 paper-card xl:p-4 xl:space-y-3 focus-timer-card rounded-2xl p-5 sm:p-6 border border-[var(--border-paper)] shadow-sm space-y-5 min-w-0">
          {/* 2 Simple Modes: Timer / Stopwatch */}
          <div className="grid grid-cols-2 p-1 rounded-xl bg-paper-inset border border-[var(--border-paper)]">
            <button
              type="button"
              disabled={Boolean(activeSession)}
              onClick={() => setMode('timer')}
              className={`flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-xs font-sans transition-all ${
                mode === 'timer'
                  ? 'focus-choice shadow-sm font-bold'
                  : 'text-ink-secondary hover:text-ink-primary'
              } disabled:opacity-60`}
            >
              <Timer className="w-3.5 h-3.5" />
              <span>Timer</span>
            </button>
            <button
              type="button"
              disabled={Boolean(activeSession)}
              onClick={() => setMode('stopwatch')}
              className={`flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-xs font-sans transition-all ${
                mode === 'stopwatch'
                  ? 'focus-choice shadow-sm font-bold'
                  : 'text-ink-secondary hover:text-ink-primary'
              } disabled:opacity-60`}
            >
              <Clock3 className="w-3.5 h-3.5" />
              <span>Stopwatch</span>
            </button>
          </div>

          {/* Circular Radial Ring */}
          <div className="flex flex-col items-center justify-center py-1">
            <div className="focus-dial relative w-56 h-56 shrink-0 rounded-full flex items-center justify-center">
              <svg className="w-full h-full -rotate-90" viewBox="0 0 220 220">
                <circle
                  cx="110"
                  cy="110"
                  r={radius}
                  fill="none"
                  stroke="var(--focus-track)"
                  strokeWidth="12"
                />
                <circle
                  cx="110"
                  cy="110"
                  r={radius}
                  fill="none"
                  stroke="var(--focus-action)"
                  strokeWidth="12"
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  strokeDashoffset={strokeDashoffset}
                  style={{ willChange: 'stroke-dashoffset' }}
                  className={isRunning && !ringRolledOver ? 'transition-[stroke-dashoffset] duration-150 ease-linear' : ''}
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-4">
                <span className="text-[11px] font-mono uppercase tracking-wider font-medium text-[var(--focus-ink)]">
                  {activeSession
                    ? isPaused
                      ? 'Paused'
                      : effectiveMode === 'timer'
                      ? 'Focusing'
                      : 'Running'
                    : activeCatDef.name}
                </span>
                <span className="font-mono tabular-nums text-4xl font-bold tracking-tight text-ink-primary mt-1">
                  {formatFocusClockMs(displayMs, effectiveMode)}
                </span>
                {activeSession && (
                  <span className="text-[11px] font-sans text-ink-secondary mt-1 truncate max-w-[150px]">
                    {activeSession.title || `${activeCatDef.name} Session`}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Timer Presets (only in Timer mode when idle; tap active preset again to edit) */}
          {mode === 'timer' && !activeSession && (
            <div className="flex items-center justify-center gap-2 flex-wrap">
              {presets.map((preset, idx) => {
                const presetMins = presetToMinutes(preset);
                const isSelected = selectedPresetIdx === idx || (selectedPresetIdx === null && targetMinutes === presetMins);
                const isEditing = editingPresetIdx === idx;
                const alignClass = idx === 0 ? 'left-0' : idx === 2 ? 'right-0' : 'left-1/2 -translate-x-1/2';

                return (
                  <div key={idx} className="relative flex-shrink-0" ref={isEditing ? presetPopoverRef : undefined}>
                    <button
                      type="button"
                      onClick={() => {
                        if (isSelected) {
                          if (isEditing) {
                            setEditingPresetIdx(null);
                          } else {
                            setPresetDraftValue(formatPresetDisplayValue(preset.value));
                            setPresetDraftUnit(preset.unit);
                            setEditingPresetIdx(idx);
                          }
                          return;
                        }
                        setSelectedPresetIdx(idx);
                        setTargetMinutes(presetMins);
                        setCustomDurationUnit(preset.unit);
                        setCustomMinutesInput(formatPresetDisplayValue(preset.value));
                        setEditingPresetIdx(null);
                      }}
                      title={isSelected ? 'Tap again to customize preset' : `Set ${formatPresetDisplayValue(preset.value)}${preset.unit}`}
                      className={`px-3 py-1 rounded-full text-xs font-mono font-semibold border transition-all whitespace-nowrap ${
                        isSelected
                          ? 'focus-choice'
                          : 'border-[var(--border-paper)] text-ink-secondary hover:text-ink-primary'
                      }`}
                    >
                      {formatPresetDisplayValue(preset.value)}{preset.unit}
                    </button>

                    {isEditing && (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          handleCommitPresetEdit();
                        }}
                        className={`absolute top-full ${alignClass} mt-1.5 z-50 flex items-center gap-1 p-1.5 rounded-xl bg-paper-card border border-[var(--border-paper)] shadow-xl whitespace-nowrap`}
                      >
                        <input
                          type="number"
                          inputMode="decimal"
                          step="any"
                          min={presetDraftUnit === 'h' ? 0.1 : 1}
                          max={presetDraftUnit === 'h' ? 8 : 480}
                          autoFocus
                          value={presetDraftValue}
                          onChange={(e) => setPresetDraftValue(e.target.value)}
                          aria-label={`Preset ${idx + 1} duration`}
                          className="w-14 px-1.5 py-1 text-xs font-mono text-center rounded-lg border border-[var(--border-paper)] bg-transparent text-ink-primary focus:outline-none focus:ring-2 focus:ring-[var(--focus-edge)]"
                        />
                        <div className="inline-flex rounded-lg border border-[var(--border-paper)] overflow-hidden">
                          <button
                            type="button"
                            onClick={() => {
                              if (presetDraftUnit === 'm') return;
                              const n = parseFloat(presetDraftValue);
                              if (Number.isFinite(n) && n > 0) {
                                setPresetDraftValue(String(Math.max(1, Math.min(480, Math.round(n * 60)))));
                              }
                              setPresetDraftUnit('m');
                            }}
                            className={`px-1.5 py-1 text-[11px] font-mono font-semibold transition-colors ${
                              presetDraftUnit === 'm' ? 'focus-choice' : 'text-ink-secondary hover:text-ink-primary'
                            }`}
                          >
                            m
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (presetDraftUnit === 'h') return;
                              const n = parseFloat(presetDraftValue);
                              if (Number.isFinite(n) && n > 0) {
                                setPresetDraftValue(formatPresetDisplayValue(Math.min(8, n / 60)));
                              }
                              setPresetDraftUnit('h');
                            }}
                            className={`px-1.5 py-1 text-[11px] font-mono font-semibold border-l border-[var(--border-paper)] transition-colors ${
                              presetDraftUnit === 'h' ? 'focus-choice' : 'text-ink-secondary hover:text-ink-primary'
                            }`}
                          >
                            h
                          </button>
                        </div>
                        <button
                          type="submit"
                          aria-label="Save preset"
                          className="p-1 rounded-lg focus-submit hover:opacity-90 active:scale-95 transition-all"
                        >
                          <Check className="w-3.5 h-3.5" />
                        </button>
                      </form>
                    )}
                  </div>
                );
              })}
              <div className="inline-flex items-center rounded-lg border border-[var(--border-paper)] overflow-hidden">
                <input
                  type="number"
                  inputMode="decimal"
                  step="any"
                  min={customDurationUnit === 'h' ? 0.1 : 1}
                  max={customDurationUnit === 'h' ? 8 : 480}
                  value={customMinutesInput}
                  onChange={(e) => {
                    const v = e.target.value;
                    setCustomMinutesInput(v);
                    applyCustomDuration(v, customDurationUnit);
                  }}
                  className="w-12 px-1.5 py-1 text-xs font-mono bg-transparent text-ink-primary text-center focus:outline-none focus:ring-2 focus:ring-[var(--focus-edge)]"
                  aria-label={customDurationUnit === 'h' ? 'Custom focus hours' : 'Custom focus minutes'}
                />
                <button
                  type="button"
                  onClick={handleToggleCustomUnit}
                  title="Switch between minutes and hours"
                  aria-label="Toggle duration unit"
                  className="px-1.5 py-1 text-xs font-mono font-semibold text-ink-secondary hover:text-ink-primary border-l border-[var(--border-paper)] bg-paper-inset transition-colors"
                >
                  {customDurationUnit}
                </button>
              </div>
            </div>
          )}

          {/* Category + Optional Custom Label */}
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-1.5">
              {CATEGORY_ORDER.map((catId) => {
                const cat = CATEGORIES[catId];
                const isSelected = selectedCategory === catId;
                return (
                  <button
                    key={catId}
                    type="button"
                    disabled={Boolean(activeSession)}
                    onClick={() => setSelectedCategory(catId)}
                    aria-pressed={isSelected}
                    className={`flex items-center gap-2 px-2.5 py-2 rounded-xl text-xs font-sans border transition-all ${
                      isSelected
                        ? 'focus-choice font-semibold'
                        : 'border-[var(--border-paper)] text-ink-secondary hover:text-ink-primary'
                    } disabled:opacity-60`}
                  >
                    <ActivityCategoryIcon category={catId} />
                    <span className="truncate">{cat.name}</span>
                  </button>
                );
              })}
            </div>

            <input
              type="text"
              value={label}
              disabled={Boolean(activeSession)}
              onChange={(e) => {
                setLabel(e.target.value);
                if (linkedTask) setLinkedTask(null);
              }}
              placeholder="Optional label (e.g. Study, Coding, DSA, Reading)"
              className="w-full px-3 py-2 text-sm font-sans rounded-xl border border-[var(--border-paper)] bg-transparent text-ink-primary focus:outline-none focus:ring-2 focus:ring-[var(--focus-edge)] disabled:opacity-70"
            />
          </div>

          {/* Primary Action Controls */}
          <div className="flex items-center gap-2">
            {!activeSession ? (
              <button
                type="button"
                onClick={handleStartOrResume}
                className="flex-1 py-2.5 px-4 rounded-xl focus-submit text-sm font-sans font-bold flex items-center justify-center gap-2 shadow-sm hover:opacity-90 active:scale-[0.98] transition-all"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>Start Focus</span>
              </button>
            ) : (
              <>
                {isRunning ? (
                  <button
                    type="button"
                    onClick={handlePause}
                    className="flex-1 py-2.5 px-3 rounded-xl border border-[var(--border-paper)] text-ink-primary text-sm font-sans font-semibold flex items-center justify-center gap-1.5 hover:bg-paper-hover transition-all"
                  >
                    <Pause className="w-4 h-4" />
                    <span>Pause</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleStartOrResume}
                    className="flex-1 py-2.5 px-3 rounded-xl focus-submit text-sm font-sans font-bold flex items-center justify-center gap-1.5 hover:opacity-90 transition-all"
                  >
                    <Play className="w-4 h-4 fill-current" />
                    <span>Resume</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleFinishAndLog}
                  className="flex-1 py-2.5 px-3 rounded-xl focus-submit text-sm font-sans font-bold flex items-center justify-center gap-1.5 shadow-sm active:scale-[0.98] transition-all"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Finish &amp; Log</span>
                </button>
                <button
                  type="button"
                  onClick={handleReset}
                  title="Discard & Reset"
                  className="p-2.5 rounded-xl border border-[var(--border-paper)] text-ink-secondary hover:text-rose-500 hover:border-rose-500/40 transition-colors"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
              </>
            )}
          </div>
        </section>

        {/* Right Column: Desktop (To-Do List | Goals, Focus Calculator hidden); Mobile (exact existing tabs + Focus Calculator) */}
        <div className="focus-secondary-panels lg:col-span-7 space-y-5 xl:space-y-3 min-w-0">
          {/* Desktop CARD 2A: Independent To-Do List Card */}
          <section className="hidden xl:flex xl:flex-col focus-panel focus-todo-card paper-card rounded-2xl p-4 space-y-3 bg-paper-card border border-[var(--border-paper)] shadow-sm min-w-0">
            <div className="flex items-center justify-between gap-2 flex-shrink-0">
              <h3 className="font-serif text-lg font-bold text-ink-primary flex items-center gap-2">
                <ListChecks className="h-4 w-4 text-[var(--focus-ink)]" aria-hidden="true" />
                <span>To-Do List</span>
              </h3>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setPlanDate(todayStr)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-sans font-semibold border transition-colors ${
                    planDate === todayStr
                      ? 'focus-choice'
                      : 'border-[var(--border-paper)] text-ink-secondary hover:text-ink-primary'
                  }`}
                >
                  Today
                </button>
                <button
                  type="button"
                  onClick={() => setPlanDate(tomorrowStr)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-sans font-semibold border transition-colors ${
                    planDate === tomorrowStr
                      ? 'focus-choice'
                      : 'border-[var(--border-paper)] text-ink-secondary hover:text-ink-primary'
                  }`}
                >
                  Tomorrow
                </button>
              </div>
            </div>
            {renderTodoSection(desktopTodoInputRef)}
          </section>

          {/* Desktop CARD 2B: Independent Goals Card */}
          <section className="hidden xl:flex xl:flex-col focus-panel focus-goals-card paper-card rounded-2xl p-4 space-y-3 bg-paper-card border border-[var(--border-paper)] shadow-sm min-w-0">
            <div className="flex items-center justify-between gap-2 flex-shrink-0">
              <h3 className="font-serif text-lg font-bold text-ink-primary flex items-center gap-2">
                <Flag className="h-4 w-4 text-[var(--focus-ink)]" aria-hidden="true" />
                <span>Goals ({goals.filter((g) => !g.completed).length})</span>
              </h3>
              <span className="text-[11px] font-mono text-ink-secondary">
                Duration or date
              </span>
            </div>
            {renderGoalsSection(true)}
          </section>

          {/* Mobile CARD 2: Daily To-Do List | Goals (exact existing tabs, unchanged) */}
          <section className="xl:hidden focus-panel paper-card rounded-2xl p-5 bg-paper-card border border-[var(--border-paper)] shadow-sm space-y-4 min-w-0">
            {/* Switcher: To-Do List vs Goals */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="inline-flex p-1 rounded-xl bg-paper-inset border border-[var(--border-paper)] self-start">
                <button
                  type="button"
                  onClick={() => setRightTab('todo')}
                  className={`flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-sans transition-all ${
                    rightTab === 'todo'
                      ? 'focus-choice shadow-sm font-bold'
                      : 'text-ink-secondary hover:text-ink-primary'
                  }`}
                >
                  <ListChecks className="h-4 w-4" aria-hidden="true" />
                  <span>To-Do List</span>
                </button>
                <button
                  type="button"
                  onClick={() => setRightTab('goals')}
                  className={`flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-sans transition-all ${
                    rightTab === 'goals'
                      ? 'focus-choice shadow-sm font-bold'
                      : 'text-ink-secondary hover:text-ink-primary'
                  }`}
                >
                  <Flag className="h-4 w-4" aria-hidden="true" />
                  <span>Goals ({goals.filter((g) => !g.completed).length})</span>
                </button>
              </div>

              {rightTab === 'todo' ? (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setPlanDate(todayStr)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-sans font-semibold border transition-colors ${
                      planDate === todayStr
                        ? 'focus-choice'
                        : 'border-[var(--border-paper)] text-ink-secondary hover:text-ink-primary'
                    }`}
                  >
                    Today
                  </button>
                  <button
                    type="button"
                    onClick={() => setPlanDate(tomorrowStr)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-sans font-semibold border transition-colors ${
                      planDate === tomorrowStr
                        ? 'focus-choice'
                        : 'border-[var(--border-paper)] text-ink-secondary hover:text-ink-primary'
                    }`}
                  >
                    Tomorrow
                  </button>
                </div>
              ) : (
                <span className="text-[11px] font-mono text-ink-secondary">
                  Duration or exact calendar date
                </span>
              )}
            </div>

            {rightTab === 'todo' ? renderTodoSection(mobileTodoInputRef) : renderGoalsSection(false)}
          </section>

          {/* CARD 3: Compact Focus Calculator (hidden on mobile & desktop per approved structure; logic preserved) */}
          <section className="hidden focus-panel paper-card rounded-2xl p-5 bg-paper-card border border-[var(--border-paper)] shadow-sm space-y-4 min-w-0">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <h3 className="font-serif text-lg font-bold text-ink-primary flex items-center gap-2">
                <Calculator className="h-7 w-7 rounded-lg bg-[var(--focus-sky)] p-1.5 text-[var(--focus-ink)]" aria-hidden="true" />
                <span>Focus Calculator</span>
              </h3>
              {pendingPlanMinutes > 0 && (
                <span className="text-[11px] font-mono text-ink-secondary">
                  Planned left: <strong className="text-ink-primary">{formatDurationShort(pendingPlanMinutes)}</strong>
                </span>
              )}
            </div>

            <div className="grid grid-cols-3 gap-1.5 sm:gap-2.5">
              <div className="focus-calculator-tile min-w-0 p-2 sm:p-3 rounded-xl border border-[var(--focus-edge)] bg-[var(--focus-sky)]">
                <p className="text-[10px] font-mono uppercase tracking-wider text-ink-secondary">
                  Focused Today
                </p>
                <p className="font-mono text-sm sm:text-lg font-bold tabular-nums text-ink-primary mt-0.5">
                  {formatDurationShort(totalLoggedToday)}
                </p>
                <p className="text-[10px] font-sans text-ink-secondary mt-0.5">
                  Prod: {formatDurationShort(focusedTodayByCategory.prod)}
                </p>
              </div>

              <div className="focus-calculator-tile min-w-0 p-2 sm:p-3 rounded-xl border border-[var(--focus-edge)] bg-[var(--focus-sky)]">
                <p className="text-[10px] font-mono uppercase tracking-wider text-ink-secondary">
                  Target Left
                </p>
                <p className="font-mono text-sm sm:text-lg font-bold tabular-nums text-ink-primary mt-0.5">
                  {remainingTargetMins !== null ? formatDurationShort(remainingTargetMins) : '—'}
                </p>
                <p className="text-[10px] font-sans text-ink-secondary mt-0.5 truncate">
                  {selectedTargetMinutes !== null
                    ? `${activeCatDef.name}`
                    : 'Set in Targets'}
                </p>
              </div>

              <div className="focus-calculator-tile min-w-0 p-2 sm:p-3 rounded-xl border border-[var(--focus-edge)] bg-[var(--focus-sky)]">
                <p className="text-[10px] font-mono uppercase tracking-wider text-ink-secondary">
                  Done By
                </p>
                <p className="font-mono text-sm sm:text-lg font-bold tabular-nums text-[var(--focus-ink)] mt-0.5">
                  {formatClockTime(doneByDate, timeFormat)}
                </p>
                <p className="text-[10px] font-mono text-ink-secondary mt-0.5">
                  +{formatDurationShort(calcTotalMinutes)}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 flex-wrap text-xs font-sans text-ink-secondary pt-1">
              <span>Estimate:</span>
              <input
                type="number"
                min={1}
                max={12}
                value={calcSessions}
                onChange={(e) => setCalcSessions(Math.max(1, Math.min(12, Number(e.target.value) || 1)))}
                className="w-12 px-2 py-1 rounded-lg border border-[var(--border-paper)] bg-transparent text-ink-primary font-mono text-center"
              />
              <span>×</span>
              <input
                type="number"
                min={5}
                max={240}
                value={calcSessionMins}
                onChange={(e) => setCalcSessionMins(Math.max(5, Math.min(240, Number(e.target.value) || 25)))}
                className="w-14 px-2 py-1 rounded-lg border border-[var(--border-paper)] bg-transparent text-ink-primary font-mono text-center"
              />
              <span>min sessions</span>
              {pendingPlanMinutes > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setCalcSessions(1);
                    setCalcSessionMins(Math.min(240, pendingPlanMinutes));
                  }}
                  className="ml-auto text-[11px] font-semibold text-[var(--focus-ink)] hover:underline"
                >
                  Use Plan ({formatDurationShort(pendingPlanMinutes)})
                </button>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
