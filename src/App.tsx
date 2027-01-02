import { CompactSections } from './components/CompactSections';
import { mergePendingDiary, pendingSnapshot, readPendingDiary, trackDiarySave } from './utils/pendingDiary';
import { recordChanges, recordMonthChanges, reconcileDeletes } from './utils/workspaceDeletes';
import {
  ackPendingSync,
  createEmptyPendingSync,
  hasPendingSync,
  mergeWorkspacePayloads,
  pendingSyncKey,
  readPendingSync,
  readPendingSyncSnapshot,
  recordPendingCells,
  recordPendingDailyPlanChanges,
  recordPendingDeletesDirty,
  recordPendingDiaryChanges,
  recordPendingGoalChanges,
  recordPendingMeta,
  recordPendingMonthChanges,
} from './utils/workspaceMerge';
import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { triggerConfetti } from './utils/confetti';
import { Clock, Plus, Search, Timer, X } from 'lucide-react';
import { getNextQuoteIndex, getQuoteByIndex, loadFullQuotesPool } from './data/quotes';
import { QuoteBanner } from './components/QuoteBanner';
import { CATEGORIES } from './types';
import type {
  Habit,
  HabitLog,
  TaskDeadline,
  WeeklyTask,
  CellState,
  UserProfile,
  UndoItem,
  CategoryId,
  HabitIconMode,
} from './types';
import type { Activity, CustomSubject, TimeDiaryProfile } from './types/timelog';
import {
  getDaysInMonth,
  formatMonthKey,
  loadMonthData,
  saveMonthData,
  buildCopiedHabits,
  clearMonthMemoryCache,
} from './utils/storage';
import {
  getTodayDateString,
  getActivityDisplayTitle,
  getFallbackTimelogDates,
  loadDayActivities,
  saveDayActivities,
  saveDayActivitiesDurable,
  hydrateTimelogsFromIndexedDb,
  loadCustomSubjects,
  saveCustomSubjects,
  loadTimeDiaryProfile,
  saveTimeDiaryProfile,
  splitActivity,
  mergeActivities,
  clearDayActivityCache,
} from './utils/timelogStorage';
import { clearWorkspaceIndexedDb } from './utils/indexedDbStorage';
import {
  cellMutationKey,
  cloneHabitLog,
  createSerializedPushRunner,
  mergeMonthLogsWithPending,
  pruneAckedMutations,
  type PendingCellMutation,
} from './utils/habitSyncMerge';
import {
  clearDailyPlansStorage,
  loadAllDailyPlans,
  loadGoals,
  saveAllDailyPlans,
  saveGoals,
  type DailyPlanTask,
  type FocusDiaryLogEntry,
  type GoalItem,
} from './utils/dailyPlanStorage';
import { SvgPatterns } from './components/SvgPatterns';
import { TimeLogo } from './components/TimeLogo';
import { Header, type ActiveAppMode } from './components/Header';
import { CircularRadialChart, HABITS_PER_DIAL } from './components/CircularRadialChart';
import { HabitReorderGrid } from './components/HabitReorderGrid';
import { MonthlyAnalytics } from './components/MonthlyAnalytics';
import { TaskDeadlineSection } from './components/TaskDeadlineSection';
import { WeeklyRecurringTasks } from './components/WeeklyRecurringTasks';
import { DayDetailModal } from './components/DayDetailModal';
import type { ExportReportConfig } from './components/PdfExportModal';
import { UndoSnackbar } from './components/UndoSnackbar';
import { UpdateToast } from './components/UpdateToast';
import { AddHabitModal } from './components/AddHabitModal';
import { SecurityLockScreen } from './components/SecurityLockScreen';
import { SecuritySettingsModal, SecurityConfig } from './components/SecuritySettingsModal';
import { ShortcutHelpModal } from './components/ShortcutHelpModal';
import { apiSyncUserData, apiGetUserData } from './utils/localSync';
import {
  cloudGetCurrentUser,
  cloudGetSessionUser,
  cloudLogout,
  cloudPullWorkspace,
  cloudPushWorkspace,
  cloudSubscribeWorkspace,
  cloudSubscribeAuthChanges,
  type CloudWorkspacePayload,
} from './utils/cloudSync';
import { isCloudSyncConfigured } from './utils/supabaseClient';
import { isLocalDesktopRuntime } from './utils/runtimeEnv';
import { isBackupRestoring, lastRestoreTime, RESTORE_REVISION_KEY, runDailyBackup } from './utils/localBackups';
import {
  buildCurrentYearHeatmap,
  buildWallpaperSchedule,
  canvasToPngDataUrl,
  loadWallpaperPrefs,
  renderYearHeatmapWallpaperCanvas,
  saveWallpaperPrefs,
} from './utils/yearHeatmapWallpaper';
import {
  applyAutomaticWallpaper,
  isNativeLockScreenWallpaperSupported,
} from './utils/lockScreenWallpaperBridge';
import {
  buildCurrentDesktopSnapshot,
  buildDesktopWallpaperFingerprint,
  isWindowsElectron,
  renderDesktopHeatmapCanvas,
} from './utils/windowsDesktopWallpaper';
import {
  getMsUntilTrustedMidnight,
  getTrustedNow,
  getTrustedNowIso,
  syncTrustedTime,
  subscribeTrustedTime,
  getTrustedTimeSnapshot,
  getTrustedNowMs,
} from './utils/trustedTime';
import {
  hasOpenBackLayer,
  pushBackNavEntry,
  setBackNavigationHandler,
  setBackNavigationLocked,
} from './utils/backNavigation';
import {
  SHORTCUT_EVENTS,
  hasOpenDomDialog,
  requestTodoInputFocus,
  resolveGlobalShortcut,
  type ShortcutAction,
} from './utils/keyboardShortcuts';
import {
  DAILY_TARGETS_KEY,
  getTargetUserScope,
  hasAnyConfiguredTarget,
  hasCompletedTargetSetup,
  hasScopedTargetPrompt,
  loadDailyTargets,
  loadDailyTargetsUpdatedAt,
  loadScopedDailyTargets,
  markTargetSetupCompleted,
  saveDailyTargets,
  type DailyTargets,
} from './utils/dailyTargets';
import { LocalDataSettingsModal } from './components/LocalDataSettingsModal';
import { TargetSetupModal } from './components/TargetSetupModal';
import {
  loadEmailReportConfig,
  runScheduledEmailChecks,
  type EmailReportConfig,
} from './utils/emailReportService';

// Heavy views & modals dynamically lazy-loaded on demand
const PdfExportModal = React.lazy(() =>
  import('./components/PdfExportModal').then((m) => ({ default: m.PdfExportModal }))
);
const AuthModal = React.lazy(() =>
  import('./components/AuthModal').then((m) => ({ default: m.AuthModal }))
);
const CopyMonthDialog = React.lazy(() =>
  import('./components/CopyMonthDialog').then((m) => ({ default: m.CopyMonthDialog }))
);
const PrintableReport = React.lazy(() =>
  import('./components/PrintableReport').then((m) => ({ default: m.PrintableReport }))
);

// ChronoInk Time Diary Components (lazy loaded so Habit Tracker loads instantly, preloaded once in Chrono mode)
const loadTimelineView = () =>
  import('./components/timelog/TimelineView').then((m) => ({ default: m.TimelineView }));
const loadChronoAnalytics = () =>
  import('./components/timelog/ChronoAnalytics').then((m) => ({ default: m.ChronoAnalytics }));

const TimelineView = React.lazy(loadTimelineView);
const ChronoAnalytics = React.lazy(loadChronoAnalytics);
const FocusModeView = React.lazy(() =>
  import('./components/FocusModeView').then((m) => ({ default: m.FocusModeView }))
);
const ActivityEditorModal = React.lazy(() =>
  import('./components/timelog/ActivityEditorModal').then((m) => ({ default: m.ActivityEditorModal }))
);
const EmailReportSettingsModal = React.lazy(() =>
  import('./components/EmailReportSettingsModal').then((m) => ({ default: m.EmailReportSettingsModal }))
);

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

type FlowView = 'diary' | 'focus';

interface AppNavigation {
  appMode: ActiveAppMode;
  flowView: FlowView;
}

function historyKey(account: UserProfile) {
  const identity = account.isCloud ? 'cloud:' + account.id : 'local:' + account.username.toLowerCase();
  return 'time_deletes_v1:' + identity;
}

function diaryQueueKey(account: UserProfile) {
  return 'time_pending_diary:' + account.id + ':' + lastRestoreTime();
}

function syncQueueKey(account: UserProfile) {
  return pendingSyncKey(account.id, lastRestoreTime());
}

const APP_MODE_KEY = 'active_app_mode';

function loadAppNavigation(): AppNavigation {
  try {
    const saved = localStorage.getItem(APP_MODE_KEY);
    // Older installs saved Diary and Focus as separate top-level destinations.
    if (saved === 'focus' || saved === 'flow:focus') return { appMode: 'flow', flowView: 'focus' };
    if (saved === 'chrono' || saved === 'flow') return { appMode: 'flow', flowView: 'diary' };
    if (saved === 'analytics') return { appMode: 'analytics', flowView: 'diary' };
  } catch {
    // The app still supports navigation when storage is unavailable.
  }
  return { appMode: 'radial', flowView: 'diary' };
}

export const App: React.FC = () => {
  const [{ appMode, flowView }, setNavigation] = useState(loadAppNavigation);
  const [hasOpenedFocus, setHasOpenedFocus] = useState(flowView === 'focus');
  const navRef = useRef<AppNavigation>({ appMode, flowView });
  navRef.current = { appMode, flowView };
  const navHistoryRef = useRef<AppNavigation[]>([]);

  const applyNavigation = useCallback((next: AppNavigation) => {
    if (next.appMode === 'flow' && next.flowView === 'focus') setHasOpenedFocus(true);
    setNavigation(next);
    try {
      const saved = next.appMode === 'flow' && next.flowView === 'focus' ? 'flow:focus' : next.appMode;
      localStorage.setItem(APP_MODE_KEY, saved);
    } catch {
      // The in-memory selection still applies.
    }
  }, []);

  const navigate = (next: AppNavigation) => {
    const current = navRef.current;
    if (current.appMode !== next.appMode || current.flowView !== next.flowView) {
      navHistoryRef.current.push(current);
      if (navHistoryRef.current.length > 20) navHistoryRef.current.shift();
      pushBackNavEntry();
    }
    applyNavigation(next);
  };

  useEffect(() => {
    setBackNavigationHandler(() => {
      const prev = navHistoryRef.current.pop();
      if (!prev) return;
      applyNavigation(prev);
    });
    return () => setBackNavigationHandler(null);
  }, [applyNavigation]);

  const handleSwitchAppMode = (mode: ActiveAppMode) => {
    if (mode === appMode) return;
    handleNextQuote();
    navigate({ appMode: mode, flowView });
  };

  const handleSwitchFlowView = (view: FlowView) => {
    if (view === flowView) return;
    if (view === 'focus') setHasOpenedFocus(true);
    handleNextQuote();
    navigate({ appMode: 'flow', flowView: view });
  };

  // User session state
  const [habitPanel, setHabitPanel] = useState('Habit Tracker');
  const [mobileFocusPanel, setMobileFocusPanel] = useState<'Focus' | 'Planner'>('Focus');
  const [user, setUser] = useState<UserProfile>(() => {
    try {
      const saved = localStorage.getItem('radial_auth_user');
      if (saved) return JSON.parse(saved);
    } catch {
      // ignore
    }
    return {
      id: 'guest-user',
      username: 'Guest Traveler',
      isGuest: true,
    };
  });

  // ==========================================
  // 1. RADIAL TRACKER STATE
  // ==========================================
  const [currentYear, setCurrentYear] = useState<number>(() => getTrustedNow().getFullYear());
  const [currentMonthIndex, setCurrentMonthIndex] = useState<number>(() => getTrustedNow().getMonth());

  const monthKey = useMemo(
    () => formatMonthKey(currentYear, currentMonthIndex),
    [currentYear, currentMonthIndex]
  );
  const daysInMonth = useMemo(
    () => getDaysInMonth(currentYear, currentMonthIndex),
    [currentYear, currentMonthIndex]
  );
  const currentMonthName = MONTH_NAMES[currentMonthIndex];
  // Live Trusted Clock & Midnight Rollover State (server-anchored + monotonic offline)
  const [currentRealTime, setCurrentRealTime] = useState<Date>(() => getTrustedNow());
  const [chronoDate, setChronoDate] = useState<string>(() => getTodayDateString());
  const lastTodayIsoRef = useRef<string>(getTodayDateString());

  const isCurrentActiveMonth =
    currentRealTime.getFullYear() === currentYear && currentRealTime.getMonth() === currentMonthIndex;
  const currentDay = isCurrentActiveMonth ? currentRealTime.getDate() : -1;

  const viewedMonthRef = useRef({ year: currentYear, month: currentMonthIndex });
  viewedMonthRef.current = { year: currentYear, month: currentMonthIndex };

  // Centralized Hybrid Trusted Date Sync + Monotonic Midnight Rollover Engine
  useEffect(() => {
    let midnightTimer: ReturnType<typeof setTimeout> | null = null;
    let disposed = false;

    const reconcileToday = () => {
      if (disposed) return;
      const liveNow = getTrustedNow();
      const liveIso = getTodayDateString();
      const prevTodayIso = lastTodayIsoRef.current;

      if (liveIso !== prevTodayIso) {
        const prevDate = new Date(`${prevTodayIso}T12:00:00`);
        const prevYear = prevDate.getFullYear();
        const prevMonth = prevDate.getMonth();
        lastTodayIsoRef.current = liveIso;
        setCurrentRealTime(liveNow);

        // Preserve intentional historical date selection: only advance view if user was on previous "today"
        setChronoDate((curr) => (curr === prevTodayIso ? liveIso : curr));
        if (viewedMonthRef.current.year === prevYear && viewedMonthRef.current.month === prevMonth) {
          setCurrentYear(liveNow.getFullYear());
          setCurrentMonthIndex(liveNow.getMonth());
        }
      }
    };

    const setupMidnightAlarm = () => {
      if (disposed) return;
      if (midnightTimer) clearTimeout(midnightTimer);
      midnightTimer = setTimeout(() => {
        reconcileToday();
        setupMidnightAlarm();
      }, getMsUntilTrustedMidnight());
    };

    // Initial server sync + schedule midnight rollover
    void syncTrustedTime(false).then(() => {
      reconcileToday();
      setupMidnightAlarm();
    });
    setupMidnightAlarm();

    // Lightweight 1-minute monotonic check while visible (zero network traffic)
    const heartbeatInterval = setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      reconcileToday();
    }, 60000);

    // Periodic server re-sync every 30 minutes (minimal battery & network overhead)
    const resyncInterval = setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      void syncTrustedTime(false).then(() => {
        reconcileToday();
        setupMidnightAlarm();
      });
    }, 30 * 60 * 1000);

    const handleWakeOrOnline = () => {
      if (document.visibilityState === 'visible') {
        reconcileToday();
        void syncTrustedTime(true).then(() => {
          reconcileToday();
          setupMidnightAlarm();
        });
      }
    };

    document.addEventListener('visibilitychange', handleWakeOrOnline);
    window.addEventListener('focus', handleWakeOrOnline);
    window.addEventListener('online', handleWakeOrOnline);

    return () => {
      if (midnightTimer) clearTimeout(midnightTimer);
      clearInterval(heartbeatInterval);
      clearInterval(resyncInterval);
      disposed = true;
      document.removeEventListener('visibilitychange', handleWakeOrOnline);
      window.removeEventListener('focus', handleWakeOrOnline);
      window.removeEventListener('online', handleWakeOrOnline);
    };
  }, []);

  const [habits, setHabits] = useState<Habit[]>([]);
  const [logs, setLogs] = useState<HabitLog>({});
  const [deadlines, setDeadlines] = useState<TaskDeadline[]>([]);
  const [weeklyTasks, setWeeklyTasks] = useState<WeeklyTask[]>([]);

  // Modals & Snackbars
  const [activeDayModal, setActiveDayModal] = useState<number | null>(null);
  const [isPdfModalOpen, setIsPdfModalOpen] = useState(false);
  const [exportConfig, setExportConfig] = useState<ExportReportConfig | null>(null);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [isCopyModalOpen, setIsCopyModalOpen] = useState(false);
  const [copyTargetHabits, setCopyTargetHabits] = useState<Habit[] | null>(null);
  const [undoItem, setUndoItem] = useState<UndoItem | null>(null);

  // Add Habit Direct Modal State
  const [isAddHabitModalOpen, setIsAddHabitModalOpen] = useState(false);
  const [addHabitTargetChartIndex, setAddHabitTargetChartIndex] = useState(0);

  // Compact Habit Search Query
  const [habitSearchQuery, setHabitSearchQuery] = useState('');

  // Shared Quick Mark date across embedded desktop dial cards
  const [quickMarkDay, setQuickMarkDay] = useState<number>(() =>
    getTrustedNow().getDate()
  );
  useEffect(() => {
    const now = getTrustedNow();
    const sameMonth = now.getFullYear() === currentYear && now.getMonth() === currentMonthIndex;
    setQuickMarkDay(sameMonth ? Math.min(daysInMonth, now.getDate()) : 1);
  }, [monthKey, currentYear, currentMonthIndex, daysInMonth]);

  // Single shared 10,000-quote non-repeating shuffle pool (seed quote renders instantly; full pool loads on idle)
  const [quoteIndex, setQuoteIndex] = useState<number>(() => getNextQuoteIndex());
  const activeQuote = getQuoteByIndex(quoteIndex);
  const lastQuoteRotateRef = useRef<number>(0);
  const wasAwayRef = useRef<boolean>(false);
  useEffect(() => {
    const idle = (window as unknown as { requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number; cancelIdleCallback?: (id: number) => void });
    if (idle.requestIdleCallback) {
      const id = idle.requestIdleCallback(() => { void loadFullQuotesPool(); }, { timeout: 2000 });
      return () => idle.cancelIdleCallback?.(id);
    }
    const timer = window.setTimeout(() => { void loadFullQuotesPool(); }, 1500);
    return () => window.clearTimeout(timer);
  }, []);
  const handleNextQuote = useCallback(() => {
    lastQuoteRotateRef.current = Date.now();
    setQuoteIndex(getNextQuoteIndex());
  }, []);

  // Rotate quote when returning to the app (deduplicated focus + visibility events)
  // and on internal sub-tab changes via lightweight custom event.
  useEffect(() => {
    const onHidden = () => {
      wasAwayRef.current = true;
    };
    const onReturn = () => {
      if (!wasAwayRef.current) return;
      wasAwayRef.current = false;
      if (Date.now() - lastQuoteRotateRef.current < 250) return;
      handleNextQuote();
    };
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        onHidden();
      } else if (document.visibilityState === 'visible') {
        onReturn();
      }
    };
    const onTabRotate = () => {
      if (Date.now() - lastQuoteRotateRef.current < 150) return;
      handleNextQuote();
    };

    window.addEventListener('blur', onHidden);
    window.addEventListener('focus', onReturn);
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('time:quote-rotate', onTabRotate);
    return () => {
      window.removeEventListener('blur', onHidden);
      window.removeEventListener('focus', onReturn);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('time:quote-rotate', onTabRotate);
    };
  }, [handleNextQuote]);

  // App Security Passcode Lock
  const [securityConfig, setSecurityConfig] = useState<SecurityConfig>(() => {
    try {
      const raw = localStorage.getItem('time_app_security');
      if (raw) return JSON.parse(raw);
    } catch {}
    return { enabled: false, pin: '' };
  });

  const [isAppLocked, setIsAppLocked] = useState<boolean>(() => {
    try {
      const raw = localStorage.getItem('time_app_security');
      if (raw) {
        const parsed = JSON.parse(raw);
        return Boolean(parsed.enabled && parsed.pin);
      }
    } catch {}
    return false;
  });

  const [isSecurityModalOpen, setIsSecurityModalOpen] = useState(false);
  const [isDataSettingsOpen, setIsDataSettingsOpen] = useState(false);
  const targetScope = useMemo(
    () => getTargetUserScope(user, isLocalDesktopRuntime()),
    [user]
  );
  const [dailyTargets, setDailyTargets] = useState<DailyTargets>(() =>
    loadDailyTargets(getTargetUserScope(user, isLocalDesktopRuntime()))
  );
  const [isTargetSetupOpen, setIsTargetSetupOpen] = useState(false);

  useEffect(() => {
    setDailyTargets(loadDailyTargets(targetScope));
    if (!isAppLocked && !hasCompletedTargetSetup(targetScope)) {
      setIsTargetSetupOpen(true);
    } else {
      setIsTargetSetupOpen(false);
    }
  }, [targetScope, isAppLocked]);

  useEffect(() => {
    const refreshAfterRestore = (event: StorageEvent) => {
      if (event.key === RESTORE_REVISION_KEY) window.location.reload();
      if (event.key === DAILY_TARGETS_KEY || event.key?.startsWith(`${DAILY_TARGETS_KEY}__`)) {
        setDailyTargets(loadDailyTargets(targetScope));
      }
    };
    window.addEventListener('storage', refreshAfterRestore);

    if (!isLocalDesktopRuntime()) {
      return () => {
        window.removeEventListener('storage', refreshAfterRestore);
      };
    }

    const check = () => { void runDailyBackup().catch(() => {}); };
    const first = window.setTimeout(check, 2000);
    const interval = window.setInterval(check, 60000);
    window.addEventListener('online', check);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(interval);
      window.removeEventListener('online', check);
      window.removeEventListener('storage', refreshAfterRestore);
    };
  }, [targetScope]);
  const [emailReportConfig, setEmailReportConfig] = useState<EmailReportConfig>(() =>
    loadEmailReportConfig()
  );
  const [isEmailReportModalOpen, setIsEmailReportModalOpen] = useState(false);
  const [isShortcutHelpOpen, setIsShortcutHelpOpen] = useState(false);
  const [swRegistration, setSwRegistration] = useState<ServiceWorkerRegistration | null>(null);
  const [isUpdateAvailable, setIsUpdateAvailable] = useState(false);

  // Listen for Service Worker updates
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    let cancelled = false;
    let attachedReg: ServiceWorkerRegistration | null = null;
    const onUpdateFound = () => {
      const newWorker = attachedReg?.installing;
      if (!newWorker) return;
      newWorker.addEventListener('statechange', () => {
        if (!cancelled && newWorker.state === 'installed' && navigator.serviceWorker.controller) {
          setIsUpdateAvailable(true);
        }
      });
    };

    navigator.serviceWorker.getRegistration().then((reg) => {
      if (cancelled || !reg) return;
      attachedReg = reg;
      setSwRegistration(reg);
      if (reg.waiting) setIsUpdateAvailable(true);
      reg.addEventListener('updatefound', onUpdateFound);
    });

    // Check for updates every 5 minutes (only while tab is visible)
    const interval = setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      navigator.serviceWorker.getRegistration().then((reg) => {
        reg?.update().catch(() => {});
      });
    }, 5 * 60 * 1000);

    return () => {
      cancelled = true;
      clearInterval(interval);
      attachedReg?.removeEventListener('updatefound', onUpdateFound);
    };
  }, []);

  const handleApplyUpdate = () => {
    if (swRegistration?.waiting) {
      swRegistration.waiting.postMessage({ type: 'SKIP_WAITING' });
    } else {
      window.location.reload();
    }
  };

  const handleSaveSecurityConfig = (newConfig: SecurityConfig) => {
    setSecurityConfig(newConfig);
    try {
      localStorage.setItem('time_app_security', JSON.stringify(newConfig));
    } catch {}
  };

  const handleLockNow = () => {
    setIsAppLocked(true);
  };

  useEffect(() => {
    const data = loadMonthData(monthKey, false);
    setHabits(data.habits || []);
    setLogs(data.logs || {});
    setDeadlines(data.deadlines || []);
    setWeeklyTasks(data.weeklyTasks || []);
  }, [monthKey]);

  const deleteKey = historyKey(user);
  const [editVersion, markEdited] = useState(0);
  const [syncRevision, setSyncRevision] = useState(0);
  const [syncStatus, setSyncStatus] = useState<'idle' | 'syncing' | 'synced' | 'pending' | 'local'>(
    user.isCloud ? 'idle' : 'local'
  );

  const persistCurrentMonth = useCallback(
    (
      newHabits: Habit[],
      newLogs: HabitLog,
      newDeadlines: TaskDeadline[],
      newWeekly: WeeklyTask[]
    ) => {
      const before = loadMonthData(monthKey, false);
      const after = {
        habits: newHabits, logs: newLogs, deadlines: newDeadlines, weeklyTasks: newWeekly,
      };
      recordMonthChanges(deleteKey, monthKey, before, after);
      if (user.isCloud) recordPendingMonthChanges(syncQueueKey(user), monthKey, before, after);
      markEdited(n => n + 1);
      saveMonthData(monthKey, after);
    },
    [monthKey, deleteKey, user]
  );

  const handleUpdateHabitIcon = useCallback(
    (habitId: string, iconMode: HabitIconMode, iconName?: string) => {
      const updated = habitsRef.current.map((h) =>
        h.id === habitId
          ? {
              ...h,
              iconMode,
              iconName: iconMode === 'custom' ? iconName : undefined,
              updatedAt: getTrustedNowIso(),
            }
          : h
      );
      habitsRef.current = updated;
      setHabits(updated);
      persistCurrentMonth(updated, logsRef.current, deadlinesRef.current, weeklyTasksRef.current);
    },
    [persistCurrentMonth]
  );

  const handleToggleCell = (habitId: string, day: number, nextState: CellState) => {
    const seq = ++localMutationSeqRef.current;
    pendingCellMutationsRef.current.set(cellMutationKey(monthKey, habitId, day), {
      monthKey,
      habitId,
      day,
      state: nextState,
      seq,
    });

    const updated = cloneHabitLog(logsRef.current);
    if (!updated[habitId]) updated[habitId] = {};
    updated[habitId][day] = nextState;

    if (user.isCloud) {
      recordPendingCells(syncQueueKey(user), monthKey, [{ habitId, day, state: nextState }]);
    }
    logsRef.current = updated;
    setLogs(updated);
    persistCurrentMonth(habitsRef.current, updated, deadlinesRef.current, weeklyTasksRef.current);

    if (nextState === 'completed') {
      triggerConfetti({
        particleCount: 15,
        spread: 40,
        origin: { y: 0.8 },
        colors: ['#00CFE8', '#10b981', '#f59e0b'],
      });
    }
  };

  const handleBatchDayAction = (
    day: number,
    action: 'complete_all' | 'miss_all' | 'reset_all'
  ) => {
    const nextState: CellState =
      action === 'complete_all' ? 'completed' : action === 'miss_all' ? 'missed' : 'blank';
    const seq = ++localMutationSeqRef.current;
    const updated = cloneHabitLog(logsRef.current);

    const batchMutations: Array<{ habitId: string; day: number; state: CellState }> = [];
    habitsRef.current.forEach((habit) => {
      pendingCellMutationsRef.current.set(cellMutationKey(monthKey, habit.id, day), {
        monthKey,
        habitId: habit.id,
        day,
        state: nextState,
        seq,
      });
      batchMutations.push({ habitId: habit.id, day, state: nextState });
      if (!updated[habit.id]) updated[habit.id] = {};
      updated[habit.id][day] = nextState;
    });

    if (user.isCloud && batchMutations.length > 0) {
      recordPendingCells(syncQueueKey(user), monthKey, batchMutations);
    }
    logsRef.current = updated;
    setLogs(updated);
    persistCurrentMonth(habitsRef.current, updated, deadlinesRef.current, weeklyTasksRef.current);
  };

  const chartsData = useMemo(() => {
    const q = habitSearchQuery.trim().toLowerCase();
    const filteredHabits = q
      ? habits.filter(
          (h) =>
            h.name.toLowerCase().includes(q) ||
            h.category.toLowerCase().includes(q)
        )
      : habits;

    const numCharts = Math.max(1, Math.ceil(filteredHabits.length / HABITS_PER_DIAL));
    const charts: Habit[][] = [];
    for (let c = 0; c < numCharts; c++) {
      charts.push(filteredHabits.slice(c * HABITS_PER_DIAL, (c + 1) * HABITS_PER_DIAL));
    }
    return charts;
  }, [habits, habitSearchQuery]);

  const visibleHabits = useMemo(() => chartsData.flat(), [chartsData]);

  const handleReorderHabit = (habitId: string, destinationIndex: number) => {
    const sourceIndex = visibleHabits.findIndex(({ id }) => id === habitId);
    if (sourceIndex < 0 || sourceIndex === destinationIndex || destinationIndex < 0 || destinationIndex >= visibleHabits.length) return;

    const reordered = [...visibleHabits];
    const [movedHabit] = reordered.splice(sourceIndex, 1);
    reordered.splice(destinationIndex, 0, movedHabit);

    // When filtering, reorder the visible habits in their existing slots and leave the other habits in place.
    const visibleIds = new Set(visibleHabits.map(({ id }) => id));
    const currentHabits = habitsRef.current;
    const nowIso = getTrustedNowIso();
    let nextVisibleIndex = 0;
    const updated = currentHabits.map((habit, order) => {
      if (!visibleIds.has(habit.id)) return habit;
      const reorderedHabit = reordered[nextVisibleIndex++];
      return reorderedHabit.order === order
        ? reorderedHabit
        : { ...reorderedHabit, order, updatedAt: nowIso };
    });
    habitsRef.current = updated;
    setHabits(updated);
    persistCurrentMonth(updated, logsRef.current, deadlinesRef.current, weeklyTasksRef.current);
  };

  // Open Direct Add Habit Modal (auto-overflows to next open or new dial if target is full)
  const handleOpenAddHabitModal = (chartIndex: number) => {
    const isTargetFull = (chartsData[chartIndex]?.length ?? 0) >= HABITS_PER_DIAL;
    if (isTargetFull) {
      const openDialIdx = chartsData.findIndex((c) => c.length < HABITS_PER_DIAL);
      setAddHabitTargetChartIndex(openDialIdx !== -1 ? openDialIdx : chartsData.length);
    } else {
      setAddHabitTargetChartIndex(chartIndex);
    }
    setIsAddHabitModalOpen(true);
  };

  // Add Habit directly with custom name, start date & optional icon preference
  const handleConfirmAddHabit = (
    name: string,
    category: CategoryId,
    startDay: number,
    chartIndex: number,
    iconMode?: HabitIconMode,
    iconName?: string
  ) => {
    const effectiveStartDay =
      startDay > 0
        ? startDay
        : isCurrentActiveMonth && currentDay > 0
        ? currentDay
        : 1;
    const startDayStr = String(effectiveStartDay).padStart(2, '0');
    const currentHabits = habitsRef.current;
    // Find the first empty/placeholder slot from index 0 upwards; otherwise append
    const firstEmptyIndex = currentHabits.findIndex((h) => !h || !h.name?.trim());
    const insertIndex = firstEmptyIndex !== -1 ? firstEmptyIndex : currentHabits.length;

    const newHabit: Habit = {
      id: `habit-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name,
      category,
      createdAt: `${monthKey}-${startDayStr}`,
      monthKey,
      order: insertIndex,
      updatedAt: getTrustedNowIso(),
      ...(iconMode ? { iconMode } : {}),
      ...(iconMode === 'custom' && iconName ? { iconName } : {}),
    };

    const newHabits = [...currentHabits];
    newHabits[insertIndex] = newHabit;
    habitsRef.current = newHabits;
    setHabits(newHabits);
    persistCurrentMonth(newHabits, logsRef.current, deadlinesRef.current, weeklyTasksRef.current);

    const placedDialIndex = Math.floor(insertIndex / HABITS_PER_DIAL);
    if (placedDialIndex !== chartIndex || placedDialIndex >= chartsData.length) {
      requestAnimationFrame(() => {
        setTimeout(() => {
          document
            .getElementById(`dial-card-${placedDialIndex}`)
            ?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }, 50);
      });
    }
  };

  const handleDeleteHabit = (habitId: string) => {
    const currentHabits = habitsRef.current;
    const currentLogs = cloneHabitLog(logsRef.current);
    const target = currentHabits.find((h) => h.id === habitId);
    if (!target) return;

    const previousHabits = [...currentHabits];
    const previousLogs = cloneHabitLog(logsRef.current);

    const targetIndex = currentHabits.findIndex((h) => h.id === habitId);
    const deletedLogs = previousLogs[habitId] ? { ...previousLogs[habitId] } : undefined;

    const newHabits = currentHabits.filter((h) => h.id !== habitId);
    delete currentLogs[habitId];
    habitsRef.current = newHabits;
    logsRef.current = currentLogs;
    setHabits(newHabits);
    setLogs(currentLogs);
    persistCurrentMonth(newHabits, currentLogs, deadlinesRef.current, weeklyTasksRef.current);

    setUndoItem({
      id: `undo-${Date.now()}`,
      description: `Habit "${target.name}" deleted`,
      timestamp: Date.now(),
      restore: () => {
        const latestHabits = [...habitsRef.current];
        if (!latestHabits.some((h) => h.id === target.id)) {
          const insertAt = Math.min(Math.max(0, targetIndex), latestHabits.length);
          latestHabits.splice(insertAt, 0, target);
        }
        const latestLogs = cloneHabitLog(logsRef.current);
        if (deletedLogs && !latestLogs[target.id]) {
          latestLogs[target.id] = deletedLogs;
        }
        habitsRef.current = latestHabits;
        logsRef.current = latestLogs;
        setHabits(latestHabits);
        setLogs(latestLogs);
        persistCurrentMonth(latestHabits, latestLogs, deadlinesRef.current, weeklyTasksRef.current);
      },
    });
  };

  const handleDeleteChart = (chartIndexToDelete: number) => {
    const currentHabits = habitsRef.current;
    const startIndex = chartIndexToDelete * HABITS_PER_DIAL;
    const habitsToDelete = currentHabits.slice(startIndex, startIndex + HABITS_PER_DIAL);
    if (habitsToDelete.length === 0) return;

    const deletedLogsById: Record<string, HabitLog[string]> = {};
    const nextLogs = cloneHabitLog(logsRef.current);

    const deleteIds = new Set(habitsToDelete.map((h) => h.id));
    const newHabits = currentHabits.filter((h) => !deleteIds.has(h.id));
    deleteIds.forEach((id) => {
      if (nextLogs[id]) deletedLogsById[id] = { ...nextLogs[id] };
      delete nextLogs[id];
    });

    habitsRef.current = newHabits;
    logsRef.current = nextLogs;
    setHabits(newHabits);
    setLogs(nextLogs);
    persistCurrentMonth(newHabits, nextLogs, deadlinesRef.current, weeklyTasksRef.current);

    setUndoItem({
      id: `undo-${Date.now()}`,
      description: `Chart ${chartIndexToDelete + 1} (${habitsToDelete.length} habits) deleted`,
      timestamp: Date.now(),
      restore: () => {
        const latestHabits = [...habitsRef.current];
        const existingIds = new Set(latestHabits.map((h) => h.id));
        const toRestore = habitsToDelete.filter((h) => !existingIds.has(h.id));
        const insertAt = Math.min(Math.max(0, startIndex), latestHabits.length);
        latestHabits.splice(insertAt, 0, ...toRestore);

        const latestLogs = cloneHabitLog(logsRef.current);
        for (const h of toRestore) {
          if (deletedLogsById[h.id] && !latestLogs[h.id]) {
            latestLogs[h.id] = deletedLogsById[h.id];
          }
        }
        habitsRef.current = latestHabits;
        logsRef.current = latestLogs;
        setHabits(latestHabits);
        setLogs(latestLogs);
        persistCurrentMonth(latestHabits, latestLogs, deadlinesRef.current, weeklyTasksRef.current);
      },
    });
  };

  const handleDeleteAllMonthTasks = () => {
    const currentHabits = habitsRef.current;
    if (currentHabits.length === 0) return;

    const deletedHabits = [...currentHabits];
    const deletedLogs = cloneHabitLog(logsRef.current);

    habitsRef.current = [];
    logsRef.current = {};
    setHabits([]);
    setLogs({});
    persistCurrentMonth([], {}, deadlinesRef.current, weeklyTasksRef.current);

    setUndoItem({
      id: `undo-${Date.now()}`,
      description: `All ${deletedHabits.length} month habits deleted`,
      timestamp: Date.now(),
      restore: () => {
        const latestHabits = [...habitsRef.current];
        const existingIds = new Set(latestHabits.map((h) => h.id));
        const toRestore = deletedHabits.filter((h) => !existingIds.has(h.id));
        const mergedHabits = [...toRestore, ...latestHabits];

        const latestLogs = cloneHabitLog(logsRef.current);
        for (const h of toRestore) {
          if (deletedLogs[h.id] && !latestLogs[h.id]) {
            latestLogs[h.id] = deletedLogs[h.id];
          }
        }
        habitsRef.current = mergedHabits;
        logsRef.current = latestLogs;
        setHabits(mergedHabits);
        setLogs(latestLogs);
        persistCurrentMonth(mergedHabits, latestLogs, deadlinesRef.current, weeklyTasksRef.current);
      },
    });
  };



  const handleCopyFromPrevMonth = () => {
    const prevKey =
      currentMonthIndex === 0
        ? formatMonthKey(currentYear - 1, 11)
        : formatMonthKey(currentYear, currentMonthIndex - 1);

    const prevData = loadMonthData(prevKey, false);
    const validPrevHabits = (prevData.habits || []).filter((h) => Boolean(h && h.name && h.name.trim()));
    if (validPrevHabits.length === 0) {
      setUndoItem({
        id: `info-prev-empty-${Date.now()}`,
        description: `No habits found in ${prevKey} to copy`,
        timestamp: Date.now(),
        restore: () => {},
      });
      return;
    }

    const previousHabits = [...habitsRef.current];
    const previousIds = new Set(previousHabits.map((h) => h.id));
    const previousLogs = cloneHabitLog(logsRef.current);
    const { habits: newHabits, logs: newLogs, copiedCount } = buildCopiedHabits(
      validPrevHabits,
      monthKey,
      previousHabits,
      previousLogs,
      'copied'
    );
    const copiedIds = new Set(newHabits.filter((h) => !previousIds.has(h.id)).map((h) => h.id));

    habitsRef.current = newHabits;
    logsRef.current = newLogs;
    setHabits(newHabits);
    setLogs(newLogs);
    persistCurrentMonth(newHabits, newLogs, deadlinesRef.current, weeklyTasksRef.current);

    setUndoItem({
      id: `undo-copy-prev-${Date.now()}`,
      description: `Copied ${copiedCount} habit(s) from ${prevKey}`,
      timestamp: Date.now(),
      restore: () => {
        const latestHabits = habitsRef.current.filter((h) => !copiedIds.has(h.id));
        const latestLogs = cloneHabitLog(logsRef.current);
        copiedIds.forEach((id) => { delete latestLogs[id]; });
        habitsRef.current = latestHabits;
        logsRef.current = latestLogs;
        setHabits(latestHabits);
        setLogs(latestLogs);
        persistCurrentMonth(latestHabits, latestLogs, deadlinesRef.current, weeklyTasksRef.current);
      },
    });
  };

  const handleConfirmCopyToOtherMonth = (targetYear: number, targetMonthIndex: number) => {
    const targetKey = formatMonthKey(targetYear, targetMonthIndex);
    if (targetKey === monthKey) return;

    // Respect explicit dial selection (do not fall back to all habits if an empty dial was chosen)
    const sourceSlice = copyTargetHabits !== null ? copyTargetHabits : habits;
    const validSource = sourceSlice.filter((h) => Boolean(h && h.name && h.name.trim()));
    if (validSource.length === 0) return;

    const targetData = loadMonthData(targetKey);
    const previousTargetHabits = [...(targetData.habits || [])];
    const previousTargetIds = new Set(previousTargetHabits.map((h) => h.id));
    const previousTargetLogs = { ...(targetData.logs || {}) };

    const { habits: combinedHabits, logs: nextTargetLogs, copiedCount } = buildCopiedHabits(
      validSource,
      targetKey,
      previousTargetHabits,
      previousTargetLogs,
      'copied-target'
    );
    const copiedIds = new Set(combinedHabits.filter((h) => !previousTargetIds.has(h.id)).map((h) => h.id));

    const nextTargetData = {
      ...targetData,
      habits: combinedHabits,
      logs: nextTargetLogs,
    };

    if (user.isCloud) recordPendingMonthChanges(syncQueueKey(user), targetKey, targetData, nextTargetData);
    saveMonthData(targetKey, nextTargetData);
    markEdited((n) => n + 1);

    setUndoItem({
      id: `undo-copy-target-${Date.now()}`,
      description: `Copied ${copiedCount} habit(s) to ${MONTH_NAMES[targetMonthIndex]} ${targetYear}`,
      timestamp: Date.now(),
      restore: () => {
        const latestTargetData = loadMonthData(targetKey);
        const latestHabits = latestTargetData.habits || [];
        const remainingHabits = latestHabits.filter((h) => !copiedIds.has(h.id));
        const remainingLogs = cloneHabitLog(latestTargetData.logs || {});
        copiedIds.forEach((id) => { delete remainingLogs[id]; });
        const restoredTarget = {
          ...latestTargetData,
          habits: remainingHabits,
          logs: remainingLogs,
        };
        recordChanges(deleteKey, 'habits', targetKey, latestHabits, remainingHabits);
        if (user.isCloud) recordPendingMonthChanges(syncQueueKey(user), targetKey, latestTargetData, restoredTarget);
        saveMonthData(targetKey, restoredTarget);
        markEdited((n) => n + 1);
      },
    });
  };

  const handleAddDeadline = (title: string, dueDay: number, category: CategoryId) => {
    const newDeadline: TaskDeadline = {
      id: `deadline-${Date.now()}`,
      title,
      dueDay,
      completed: false,
      category,
      monthKey,
      updatedAt: getTrustedNowIso(),
    };
    const newDeadlines = [...deadlinesRef.current, newDeadline];
    deadlinesRef.current = newDeadlines;
    setDeadlines(newDeadlines);
    persistCurrentMonth(habitsRef.current, logsRef.current, newDeadlines, weeklyTasksRef.current);
  };

  const handleToggleDeadline = (id: string) => {
    const nowIso = getTrustedNowIso();
    const updated = deadlinesRef.current.map((d) =>
      d.id === id ? { ...d, completed: !d.completed, updatedAt: nowIso } : d
    );
    deadlinesRef.current = updated;
    setDeadlines(updated);
    persistCurrentMonth(habitsRef.current, logsRef.current, updated, weeklyTasksRef.current);
  };

  const handleDeleteDeadline = (id: string) => {
    const updated = deadlinesRef.current.filter((d) => d.id !== id);
    deadlinesRef.current = updated;
    setDeadlines(updated);
    persistCurrentMonth(habitsRef.current, logsRef.current, updated, weeklyTasksRef.current);
  };

  const handleAddWeeklyTask = (
    name: string,
    targetDays: number[],
    targetValue: number,
    category: CategoryId
  ) => {
    const newWeekly: WeeklyTask = {
      id: `weekly-${Date.now()}`,
      name,
      targetDays,
      targetValue,
      completedDays: [],
      category,
      monthKey,
      updatedAt: getTrustedNowIso(),
    };
    const newWeeklyTasks = [...weeklyTasksRef.current, newWeekly];
    weeklyTasksRef.current = newWeeklyTasks;
    setWeeklyTasks(newWeeklyTasks);
    persistCurrentMonth(habitsRef.current, logsRef.current, deadlinesRef.current, newWeeklyTasks);
  };

  const handleToggleWeeklyDay = (taskId: string, dayIndex: number) => {
    const nowIso = getTrustedNowIso();
    const updated = weeklyTasksRef.current.map((w) => {
      if (w.id !== taskId) return w;
      const completed = w.completedDays || [];
      const newDays = completed.includes(dayIndex)
        ? completed.filter((d) => d !== dayIndex)
        : [...completed, dayIndex].sort();
      return { ...w, completedDays: newDays, updatedAt: nowIso };
    });
    weeklyTasksRef.current = updated;
    setWeeklyTasks(updated);
    persistCurrentMonth(habitsRef.current, logsRef.current, deadlinesRef.current, updated);
  };

  const handleDeleteWeeklyTask = (taskId: string) => {
    const updated = weeklyTasksRef.current.filter((w) => w.id !== taskId);
    weeklyTasksRef.current = updated;
    setWeeklyTasks(updated);
    persistCurrentMonth(habitsRef.current, logsRef.current, deadlinesRef.current, updated);
  };

  // ==========================================
  // 2. CHRONOINK (24H TIME DIARY) STATE
  // ==========================================
  useEffect(() => {
    if (appMode === 'flow' && flowView === 'diary') void loadChronoAnalytics();
  }, [appMode, flowView]);
  const selectedDiaryDateRef = useRef(chronoDate);
  selectedDiaryDateRef.current = chronoDate;
  const [chronoActivities, setChronoActivities] = useState<Activity[]>([]);
  const wallpaperScheduleRef = useRef<string | null>(null);

  useEffect(() => {
    if (!isNativeLockScreenWallpaperSupported()) return;
    let timer: number;
    const update = () => {
      const prefs = loadWallpaperPrefs();
      if (!prefs.autoUpdate) {
        wallpaperScheduleRef.current = null;
        return;
      }
      if (document.visibilityState !== 'visible' || !document.hasFocus() ||
          !getTrustedTimeSnapshot().verified) return;
      try {
        const summary = buildCurrentYearHeatmap();
        const native = window.TimeWallpaper;
        if (wallpaperScheduleRef.current !== summary.fingerprint && native?.configureAutoUpdate) {
          if (native.configureAutoUpdate(true, buildWallpaperSchedule(summary.year))) {
            wallpaperScheduleRef.current = summary.fingerprint;
          }
        }
        if (prefs.lastFingerprint === summary.fingerprint) return;
        const canvas = renderYearHeatmapWallpaperCanvas(summary);
        if (applyAutomaticWallpaper(canvasToPngDataUrl(canvas))) {
          saveWallpaperPrefs({ ...prefs, lastUpdatedAt: getTrustedNowMs(),
            lastYear: summary.year, lastFingerprint: summary.fingerprint });
        }
      } catch {
        // Settings still supports a manual retry if Android rejects the update.
      }
    };
    const queue = () => {
      clearTimeout(timer);
      // Disabling clears the native cache immediately, even on a rapid off/on toggle.
      if (!loadWallpaperPrefs().autoUpdate) {
        wallpaperScheduleRef.current = null;
        return;
      }
      timer = window.setTimeout(update, 1200);
    };
    queue();
    window.addEventListener('time-wallpaper-data', queue);
    window.addEventListener('time-trusted-epoch', queue);
    window.addEventListener('focus', queue);
    document.addEventListener('visibilitychange', queue);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('time-wallpaper-data', queue);
      window.removeEventListener('time-trusted-epoch', queue);
      window.removeEventListener('focus', queue);
      document.removeEventListener('visibilitychange', queue);
    };
  }, [currentRealTime]);

  // Windows Electron Desktop Wallpaper auto-sync (strictly no-op on browser/mobile/Android)
  useEffect(() => {
    if (!isWindowsElectron()) return;
    const bridge = window.timeDesktop?.wallpaper;
    if (!bridge) return;
    let timer: number;
    let cancelled = false;
    let savedSnapshot: string | undefined;
    let enabled: boolean | undefined;

    const runSync = async (forceApply = false) => {
      try {
        const { config, display } = await bridge.getState();
        if (cancelled) return;
        enabled = config.autoUpdate;
        const fresh = buildCurrentDesktopSnapshot();
        const fp = buildDesktopWallpaperFingerprint(fresh.summary, config, display);
        const snapshotKey = fresh.snapshot.fingerprint + ':' + fresh.snapshot.palette.join(',');
        if (!forceApply && (!config.autoUpdate || config.lastFingerprint === fp)) {
          if (savedSnapshot !== snapshotKey) {
            await bridge.saveSnapshot(fresh.snapshot);
            savedSnapshot = snapshotKey;
          }
          return;
        }
        // wp:apply already saves the snapshot. Avoid waking the file watcher twice.
        const canvas = renderDesktopHeatmapCanvas(fresh.snapshot, config, display);
        const result = await bridge.applyWallpaper({
          pngDataUrl: canvas.toDataURL('image/png'),
          fingerprint: fp,
          year: fresh.summary.year,
          snapshot: fresh.snapshot,
        });
        if (cancelled) return;
        if (!result.success) await bridge.saveSnapshot(fresh.snapshot);
        savedSnapshot = snapshotKey;
      } catch {
        // Wallpaper failures must never interfere with TIME.
      }
    };

    let forcePending = false;
    const queue = (force = false) => {
      forcePending ||= force;
      clearTimeout(timer);
      timer = window.setTimeout(() => {
        const requested = forcePending;
        forcePending = false;
        void runSync(requested);
      }, forcePending ? 150 : 1200);
    };

    queue(false);
    const onData = () => queue(false);
    const unsubscribe = subscribeTrustedTime(onData);
    window.addEventListener('time-wallpaper-data', onData);
    window.addEventListener('focus', onData);
    document.addEventListener('visibilitychange', onData);
    const offRefresh = bridge.onRefreshRequested(() => queue(true));
    const offConfig = bridge.onConfigChanged(config => {
      if (config.autoUpdate && !enabled) queue();
      enabled = config.autoUpdate;
    });
    return () => {
      cancelled = true;
      clearTimeout(timer);
      unsubscribe();
      window.removeEventListener('time-wallpaper-data', onData);
      window.removeEventListener('focus', onData);
      document.removeEventListener('visibilitychange', onData);
      offRefresh();
      offConfig();
    };
  }, [currentRealTime]);
  const [dailyPlans, setDailyPlans] = useState<Record<string, DailyPlanTask[]>>(() => loadAllDailyPlans());
  const [goals, setGoals] = useState<GoalItem[]>(() => loadGoals());

  const handleUpdateDailyPlans = useCallback((next: Record<string, DailyPlanTask[]>) => {
    const before = loadAllDailyPlans();
    const dates = new Set([...Object.keys(before), ...Object.keys(next)]);
    for (const date of dates) {
      recordChanges(deleteKey, 'dailyPlans', date, before[date] || [], next[date] || []);
    }
    if (user.isCloud) recordPendingDailyPlanChanges(syncQueueKey(user), before, next);
    markEdited(n => n + 1);
    setDailyPlans(next);
    saveAllDailyPlans(next);
  }, [deleteKey, user]);

  const handleUpdateGoals = useCallback((next: GoalItem[]) => {
    const before = loadGoals();
    recordChanges(deleteKey, 'goals', '', before, next);
    if (user.isCloud) recordPendingGoalChanges(syncQueueKey(user), before, next);
    markEdited(n => n + 1);
    setGoals(next);
    saveGoals(next);
  }, [deleteKey, user]);

  const handleLogFocusSession = useCallback(
    async (
      entries: FocusDiaryLogEntry[]
    ): Promise<{ saved: boolean; message: string; addedMins: number; totalMins?: number }> => {
      if (!entries.length) {
        return { saved: false, addedMins: 0, totalMins: 0, message: 'No active session time to log.' };
      }

      const nowIso = getTrustedNowIso();
      const byDate = new Map<string, FocusDiaryLogEntry[]>();
      for (const entry of entries) {
        if (!entry || entry.endMinute < entry.startMinute ||
            (entry.endMinute === entry.startMinute && !entry.focusRange)) continue;
        const list = byDate.get(entry.date) || [];
        list.push(entry);
        byDate.set(entry.date, list);
      }
      if (byDate.size === 0) {
        return { saved: false, addedMins: 0, totalMins: 0, message: 'No active session time to log.' };
      }

      let hasOverlap = false;
      let addedCount = 0;
      let addedMins = 0;
      let totalSessionMins = 0;

      for (const [date, dayEntries] of byDate.entries()) {
        const existing = loadDayActivities(date);
        const existingIds = new Set(existing.map((a) => a.id));
        const additions: Activity[] = [];
        let dateAddedMins = 0;

        for (const entry of dayEntries) {
          const entryMins = Math.max(0, entry.endMinute - entry.startMinute);
          totalSessionMins += entryMins;
          if (existingIds.has(entry.id)) continue;
          const catColor = CATEGORIES[entry.category]?.color || CATEGORIES.prod.color;
          if (existing.some((a) => entry.startMinute < a.endMinute && entry.endMinute > a.startMinute)) {
            hasOverlap = true;
          }
          existingIds.add(entry.id);
          dateAddedMins += entryMins;
          additions.push({
            id: entry.id,
            userId: user.id || 'local-user',
            date: entry.date,
            title: entry.title,
            category: entry.category,
            startMinute: entry.startMinute,
            endMinute: entry.endMinute,
            focusRange: entry.focusRange,
            color: catColor,
            notes: entry.notes,
            createdAt: nowIso,
            updatedAt: nowIso,
          });
        }

        if (additions.length === 0) continue;
        const updated = [...existing, ...additions].sort((a, b) => a.startMinute - b.startMinute);
        const persistRes = await saveDayActivitiesDurable(date, updated);
        if (!persistRes.saved) {
          return {
            saved: false,
            addedMins: 0,
            totalMins: totalSessionMins,
            message: 'Could not save session to device storage. Please free storage and retry.',
          };
        }
        addedCount += additions.length;
        addedMins += dateAddedMins;
        recordChanges(deleteKey, 'activities', date, existing, updated);
        if (user.isCloud) {
          trackDiarySave(diaryQueueKey(user), date, existing, updated);
          recordPendingDiaryChanges(syncQueueKey(user), date, existing, updated);
        }
        if (date === selectedDiaryDateRef.current) {
          setChronoActivities(updated);
        }
      }

      if (addedCount === 0) {
        return {
          saved: false,
          addedMins: 0,
          totalMins: totalSessionMins,
          message: 'This focus session was already logged.',
        };
      }

      setSyncRevision((n) => n + 1);
      markEdited((n) => n + 1);
      const firstTitle = entries[0].title;
      const hrs = Math.floor(totalSessionMins / 60);
      const rem = totalSessionMins % 60;
      const durText = hrs === 0 ? `${rem}m` : rem === 0 ? `${hrs}h` : `${hrs}h ${rem}m`;
      const partsText = addedCount > 1 ? ` across ${addedCount} blocks` : '';
      return {
        saved: true,
        addedMins,
        totalMins: totalSessionMins,
        message: hasOverlap
          ? `Logged "${firstTitle}" (${durText}${partsText}) to 24h Time Diary (note: overlaps an existing block).`
          : `Logged "${firstTitle}" (${durText}${partsText}) to your 24h Time Diary!`,
      };
    },
    [user.id, user.isCloud, chronoDate, deleteKey]
  );
  const [customSubjects, setCustomSubjects] = useState<CustomSubject[]>(() => loadCustomSubjects());
  const [chronoProfile, setChronoProfile] = useState<TimeDiaryProfile>(() => loadTimeDiaryProfile());

  const [editingActivity, setEditingActivity] = useState<Activity | null>(null);
  const [isActivityEditorOpen, setIsActivityEditorOpen] = useState(false);

  // Global laptop/web keyboard shortcuts (preserves Ctrl/Cmd+H and Esc via useModalKeyboard).
  // Uses a ref so the listener attaches once with zero churn and respects all typing/modal/lock guards.
  const shortcutDispatchRef = useRef<(action: ShortcutAction) => boolean>(() => false);
  const shortcutGuardRef = useRef<{ isLocked: boolean; hasOpenModal: boolean }>({
    isLocked: false,
    hasOpenModal: false,
  });

  shortcutGuardRef.current = {
    isLocked: Boolean(isAppLocked && securityConfig.enabled && securityConfig.pin),
    hasOpenModal: Boolean(
      isAddHabitModalOpen ||
        isPdfModalOpen ||
        isAuthModalOpen ||
        isCopyModalOpen ||
        isActivityEditorOpen ||
        activeDayModal !== null ||
        isSecurityModalOpen ||
        isDataSettingsOpen ||
        isTargetSetupOpen ||
        isEmailReportModalOpen ||
        isShortcutHelpOpen
    ),
  };

  shortcutDispatchRef.current = (action) => {
    const shiftDiaryDate = (deltaDays: number) => {
      const [y, m, d] = chronoDate.split('-').map(Number);
      const next = new Date(y, (m || 1) - 1, (d || 1) + deltaDays);
      setChronoDate(getTodayDateString(next));
    };

    switch (action) {
      case 'mode-habits':
        if (appMode !== 'radial') {
          handleNextQuote();
          navigate({ appMode: 'radial', flowView });
        }
        return true;
      case 'mode-diary':
        if (!(appMode === 'flow' && flowView === 'diary')) {
          handleNextQuote();
          navigate({ appMode: 'flow', flowView: 'diary' });
        }
        return true;
      case 'mode-focus':
        if (!(appMode === 'flow' && flowView === 'focus')) {
          handleNextQuote();
          setHasOpenedFocus(true);
          navigate({ appMode: 'flow', flowView: 'focus' });
        }
        return true;
      case 'mode-analytics':
        if (appMode !== 'analytics') {
          handleNextQuote();
          navigate({ appMode: 'analytics', flowView });
        }
        return true;
      case 'prev':
        if (appMode === 'flow' && flowView === 'diary') {
          shiftDiaryDate(-1);
          return true;
        }
        if (appMode === 'radial') {
          if (currentMonthIndex === 0) {
            setCurrentYear(currentYear - 1);
            setCurrentMonthIndex(11);
          } else {
            setCurrentMonthIndex(currentMonthIndex - 1);
          }
          return true;
        }
        return false;
      case 'next':
        if (appMode === 'flow' && flowView === 'diary') {
          shiftDiaryDate(1);
          return true;
        }
        if (appMode === 'radial') {
          if (currentMonthIndex === 11) {
            setCurrentYear(currentYear + 1);
            setCurrentMonthIndex(0);
          } else {
            setCurrentMonthIndex(currentMonthIndex + 1);
          }
          return true;
        }
        return false;
      case 'today':
        if (appMode === 'flow' && flowView === 'diary') {
          setChronoDate(getTodayDateString(getTrustedNow()));
          return true;
        }
        if (appMode === 'radial') {
          const t = getTrustedNow();
          setCurrentYear(t.getFullYear());
          setCurrentMonthIndex(t.getMonth());
          setQuickMarkDay(t.getDate());
          return true;
        }
        return false;
      case 'log-activity':
        if (appMode === 'flow' && flowView === 'diary') {
          window.dispatchEvent(new Event(SHORTCUT_EVENTS.logActivity));
          return true;
        }
        return false;
      case 'new-todo':
        if (!(appMode === 'flow' && flowView === 'focus')) {
          handleNextQuote();
          setHasOpenedFocus(true);
          navigate({ appMode: 'flow', flowView: 'focus' });
        }
        setMobileFocusPanel('Planner');
        requestTodoInputFocus();
        return true;
      case 'toggle-theme': {
        const nextDark = !document.documentElement.classList.contains('dark');
        document.documentElement.classList.toggle('dark', nextDark);
        try {
          localStorage.setItem('radial_theme', nextDark ? 'dark' : 'light');
        } catch {
          // ignore storage errors
        }
        window.dispatchEvent(
          new CustomEvent(SHORTCUT_EVENTS.themeChanged, { detail: { isDark: nextDark } })
        );
        return true;
      }
      case 'toggle-time-format':
        if (appMode === 'flow' && flowView === 'diary') {
          const nextFmt: '12h' | '24h' = chronoProfile.timeFormat === '24h' ? '12h' : '24h';
          const updated = { ...chronoProfile, timeFormat: nextFmt };
          if (user.isCloud) recordPendingMeta(syncQueueKey(user), 'profile');
          markEdited((n) => n + 1);
          setChronoProfile(updated);
          saveTimeDiaryProfile(updated);
          return true;
        }
        return false;
      case 'add-habit':
        handleOpenAddHabitModal(Math.max(0, chartsData.length - 1));
        return true;
      case 'finish-focus':
        if (!hasOpenedFocus) return false;
        window.dispatchEvent(new Event(SHORTCUT_EVENTS.finishFocus));
        return true;
      case 'shortcut-help':
        setIsShortcutHelpOpen(true);
        return true;
    }
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const action = resolveGlobalShortcut(e, {
        isLocked: shortcutGuardRef.current.isLocked,
        hasOpenModal:
          shortcutGuardRef.current.hasOpenModal ||
          hasOpenBackLayer() ||
          hasOpenDomDialog(),
      });
      if (!action) return;
      if (shortcutDispatchRef.current(action)) {
        e.preventDefault();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    const loaded = loadDayActivities(chronoDate);
    setChronoActivities(loaded);
  }, [chronoDate]);

  useEffect(() => {
    let active = true;
    const activeMonthKey = formatMonthKey(viewedMonthRef.current.year, viewedMonthRef.current.month);
    hydrateTimelogsFromIndexedDb((dateStr, activities) => {
      const result = reconcileDeletes(deleteKey, activeMonthKey, {
        habits: [],
        logs: {},
        deadlines: [],
        weeklyTasks: [],
        timelog_activities: { [dateStr]: activities },
        customSubjects: [],
        profile: null,
      });
      return result.data.timelog_activities?.[dateStr] || [];
    })
      .then((restoredDates) => {
        if (!active || restoredDates.length === 0) return;
        const currentDate = selectedDiaryDateRef.current;
        if (restoredDates.includes(currentDate)) {
          setChronoActivities(loadDayActivities(currentDate));
        }
        setSyncRevision((n) => n + 1);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [deleteKey]);

  const persistChronoActivitiesFor = (targetDate: string, newActs: Activity[]) => {
    const before = loadDayActivities(targetDate);
    recordChanges(deleteKey, 'activities', targetDate, before, newActs);
    if (user.isCloud) {
      trackDiarySave(diaryQueueKey(user), targetDate, before, newActs);
      recordPendingDiaryChanges(syncQueueKey(user), targetDate, before, newActs);
    }
    setSyncRevision(n => n + 1);
    markEdited(n => n + 1);
    saveDayActivities(targetDate, newActs);
    if (targetDate === selectedDiaryDateRef.current) {
      setChronoActivities(newActs);
    }
  };

  const persistChronoActivities = (newActs: Activity[]) => {
    persistChronoActivitiesFor(selectedDiaryDateRef.current, newActs);
  };

  const handleOpenCreateActivity = (startMin: number, endMin: number) => {
    const newAct: Activity = {
      id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      userId: user.id,
      date: chronoDate,
      title: '',
      category: 'prod',
      startMinute: startMin,
      endMinute: endMin,
      color: '#10b981',
      notes: '',
      createdAt: getTrustedNowIso(),
      updatedAt: getTrustedNowIso(),
    };
    setEditingActivity(newAct);
    setIsActivityEditorOpen(true);
  };

  const handleOpenEditActivity = (act: Activity) => {
    setEditingActivity(act);
    setIsActivityEditorOpen(true);
  };

  const handleSaveActivity = (saved: Activity) => {
    // Automatic Sleep Cap rule: If activity title represents sleep and exceeds 7 hours (420 minutes)
    // Keep 7 hours (420 min) as Health & Soul, and automatically split the excess into Procrastination!
    const isSleep = /sleep|slept|sleeping|nap|soya|soye/i.test(saved.title);
    const duration = saved.endMinute - saved.startMinute;
    const nowIso = getTrustedNowIso();
    const targetDate = saved.date || selectedDiaryDateRef.current;

    let activitiesToAdd: Activity[] = [];

    if (isSleep && duration > 420) {
      const splitTime = saved.startMinute + 420;
      const baseSleepActivity: Activity = {
        ...saved,
        endMinute: splitTime,
        category: 'sleep',
        updatedAt: nowIso,
      };
      const excessSleepActivity: Activity = {
        id: `chrono-oversleep-${Date.now()}`,
        userId: saved.userId || user.id,
        date: targetDate,
        title: `${saved.title} (Over-sleep)`,
        category: 'waste',
        startMinute: splitTime,
        endMinute: saved.endMinute,
        color: '#BE123C',
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      activitiesToAdd = [baseSleepActivity, excessSleepActivity];
    } else {
      activitiesToAdd = [{ ...saved, date: targetDate, updatedAt: nowIso }];
    }

    const currentActs = loadDayActivities(targetDate);
    const withoutCurrent = currentActs.filter((a) => a.id !== saved.id);
    const updated = [...withoutCurrent, ...activitiesToAdd];
    persistChronoActivitiesFor(targetDate, updated);
  };

  const handleDeleteActivity = (id: string) => {
    const targetDate = selectedDiaryDateRef.current;
    const currentActs = loadDayActivities(targetDate);
    const target = currentActs.find((a) => a.id === id);
    const updated = currentActs.filter((a) => a.id !== id);
    persistChronoActivitiesFor(targetDate, updated);

    if (target) {
      const targetLabel = getActivityDisplayTitle(
        target.title,
        (CATEGORIES[target.category] || CATEGORIES.prod).name
      );
      setUndoItem({
        id: `undo-chrono-${Date.now()}`,
        description: `Activity "${targetLabel}" deleted`,
        timestamp: Date.now(),
        restore: () => {
          const latest = loadDayActivities(targetDate);
          if (latest.some((a) => a.id === target.id)) return;
          const merged = [...latest, target].sort((a, b) => a.startMinute - b.startMinute);
          persistChronoActivitiesFor(targetDate, merged);
        },
      });
    }
  };

  const handleUpdateActivityTimes = (id: string, startMin: number, endMin: number) => {
    const targetDate = selectedDiaryDateRef.current;
    const currentActs = loadDayActivities(targetDate);
    // Prevent dragging/resizing over existing activities
    const isConflict = currentActs.some(
      (a) => a.id !== id && startMin < a.endMinute && endMin > a.startMinute
    );

    if (isConflict) {
      // Revert change - do not allow overlapping drag
      return;
    }

    const nowIso = getTrustedNowIso();
    const updated = currentActs.map((a) =>
      a.id === id
        ? { ...a, startMinute: startMin, endMinute: endMin, focusRange: undefined, updatedAt: nowIso }
        : a
    );
    persistChronoActivitiesFor(targetDate, updated);
  };

  const handleSplitActivity = (act: Activity, splitMin: number) => {
    const targetDate = act.date || selectedDiaryDateRef.current;
    const currentActs = loadDayActivities(targetDate);
    const [part1, part2] = splitActivity(act, splitMin);
    const filtered = currentActs.filter((a) => a.id !== act.id);
    persistChronoActivitiesFor(targetDate, [...filtered, part1, part2]);
  };

  const handleMergeActivities = (actA: Activity, actB: Activity) => {
    const targetDate = actA.date || selectedDiaryDateRef.current;
    const currentActs = loadDayActivities(targetDate);
    const merged = mergeActivities(actA, actB);
    const filtered = currentActs.filter((a) => a.id !== actA.id && a.id !== actB.id);
    persistChronoActivitiesFor(targetDate, [...filtered, merged]);
  };

  const handleClearDay = () => {
    const targetDate = selectedDiaryDateRef.current;
    const wiped = [...loadDayActivities(targetDate)];
    persistChronoActivitiesFor(targetDate, []);

    setUndoItem({
      id: `undo-day-${Date.now()}`,
      description: `Wiped all activities for ${targetDate}`,
      timestamp: Date.now(),
      restore: () => {
        const latest = loadDayActivities(targetDate);
        const existingIds = new Set(latest.map((a) => a.id));
        const toRestore = wiped.filter((a) => !existingIds.has(a.id));
        if (toRestore.length === 0) return;
        const merged = [...latest, ...toRestore].sort((a, b) => a.startMinute - b.startMinute);
        persistChronoActivitiesFor(targetDate, merged);
      },
    });
  };

  // Private Local Database + Optional Supabase Cloud Sync
  const lastSyncTimestampRef = useRef<number>(lastRestoreTime());
  const lastSyncUpdatedAtIsoRef = useRef<string | null>(null);
  const isSyncingRef = useRef<boolean>(false);
  const isPushingRef = useRef<boolean>(false);
  const lastPushCompletedAtRef = useRef<number>(0);
  const remoteRefreshPendingRef = useRef<boolean>(false);
  const pendingPullRetryRef = useRef<boolean>(false);
  const clientInstanceIdRef = useRef<string>(
    `c-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
  );

  // Authoritative state refs (keeps click handlers pure and avoids stale closures)
  const habitsRef = useRef<Habit[]>(habits);
  const logsRef = useRef<HabitLog>(logs);
  const deadlinesRef = useRef<TaskDeadline[]>(deadlines);
  const weeklyTasksRef = useRef<WeeklyTask[]>(weeklyTasks);
  useEffect(() => {
    habitsRef.current = habits;
  }, [habits]);
  useEffect(() => {
    logsRef.current = logs;
  }, [logs]);
  useEffect(() => {
    deadlinesRef.current = deadlines;
  }, [deadlines]);
  useEffect(() => {
    weeklyTasksRef.current = weeklyTasks;
  }, [weeklyTasks]);

  // Per-cell mutation ledger + loop-breaker + single-flight serialized push runner
  const localMutationSeqRef = useRef<number>(0);
  const ackedMutationSeqRef = useRef<number>(0);
  const pendingCellMutationsRef = useRef<Map<string, PendingCellMutation>>(new Map());

  const runSinglePushRef = useRef<() => Promise<void>>(async () => {});
  const pushRunnerRef = useRef<ReturnType<typeof createSerializedPushRunner> | null>(null);
  if (!pushRunnerRef.current) {
    pushRunnerRef.current = createSerializedPushRunner(() => runSinglePushRef.current());
  }

  const clearLocalWorkspaceCache = useCallback((prevAccount?: UserProfile) => {
    const accountToClear = prevAccount || userRef.current;
    try {
      const keysToRemove: string[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (
          k &&
          (k.startsWith('radial_journal_') ||
            k.startsWith('chronolog_act_') ||
            k === diaryQueueKey(accountToClear) ||
            k === syncQueueKey(accountToClear) ||
            k === 'chronolog_subjects' ||
            k === 'chronolog_profile')
        ) {
          keysToRemove.push(k);
        }
      }
      keysToRemove.forEach((k) => localStorage.removeItem(k));
    } catch {
      // ignore
    }
    clearMonthMemoryCache();
    clearDayActivityCache();
    clearDailyPlansStorage();
    void clearWorkspaceIndexedDb();
    lastSyncTimestampRef.current = 0;
    lastSyncUpdatedAtIsoRef.current = null;
    lastPushCompletedAtRef.current = 0;
    remoteRefreshPendingRef.current = false;
    pendingPullRetryRef.current = false;
    localMutationSeqRef.current = 0;
    ackedMutationSeqRef.current = 0;
    pendingCellMutationsRef.current.clear();
    logsRef.current = {};
    habitsRef.current = [];
    deadlinesRef.current = [];
    weeklyTasksRef.current = [];
    setUndoItem(null);
    setHabits([]);
    setLogs({});
    setDeadlines([]);
    setWeeklyTasks([]);
    setChronoActivities([]);
    setCustomSubjects([]);
    setChronoProfile(loadTimeDiaryProfile());
    setDailyPlans({});
    setGoals([]);
    setSyncRevision((n) => n + 1);
  }, []);

  const handleSignOut = () => {
    if (user.isCloud) {
      void cloudLogout();
      clearLocalWorkspaceCache(user);
    }
    const guest: UserProfile = {
      id: 'guest-user',
      username: 'Guest Traveler',
      isGuest: true,
    };
    setUser(guest);
    setSyncStatus('local');
    try {
      localStorage.removeItem('radial_auth_user');
    } catch {
      // ignore
    }
  };

  const buildWorkspacePayloadFor = useCallback(
    (account: UserProfile, scope: string): CloudWorkspacePayload => {
      const allMonthKeys = new Set<string>();
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.startsWith('radial_journal_')) {
          allMonthKeys.add(k.replace('radial_journal_', ''));
        }
      }
      const monthsData: Record<string, any> = {};
      allMonthKeys.forEach((mk) => {
        monthsData[mk] = loadMonthData(mk, false);
      });
      const activeMonthKey = formatMonthKey(viewedMonthRef.current.year, viewedMonthRef.current.month);
      const activeMonthData = loadMonthData(activeMonthKey, false);
      if (
        monthsData[activeMonthKey] ||
        activeMonthData.habits.length > 0 ||
        activeMonthData.deadlines.length > 0 ||
        activeMonthData.weeklyTasks.length > 0 ||
        Object.keys(activeMonthData.logs || {}).length > 0
      ) {
        monthsData[activeMonthKey] = activeMonthData;
      }

      const timelogData: Record<string, any[]> = {};
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.startsWith('chronolog_act_')) {
          const dateStr = k.replace('chronolog_act_', '');
          timelogData[dateStr] = loadDayActivities(dateStr);
        }
      }
      for (const fallbackDate of getFallbackTimelogDates()) {
        if (!timelogData[fallbackDate]) {
          timelogData[fallbackDate] = loadDayActivities(fallbackDate);
        }
      }
      const activeDate = selectedDiaryDateRef.current;
      const activeDayActs = loadDayActivities(activeDate);
      if (timelogData[activeDate] || activeDayActs.length > 0) {
        timelogData[activeDate] = activeDayActs;
      }

      const scopedTargets = scope.startsWith('cloud:')
        ? loadScopedDailyTargets(scope)
        : loadDailyTargets(scope);
      const scopedTargetsUpdatedAt = loadDailyTargetsUpdatedAt(scope);
      const scopedPrompted = scope.startsWith('cloud:')
        ? hasScopedTargetPrompt(scope) || scopedTargets !== undefined
        : hasCompletedTargetSetup(scope);

      return reconcileDeletes(historyKey(account), activeMonthKey, {
        monthsData,
        habits: activeMonthData.habits,
        logs: activeMonthData.logs,
        deadlines: activeMonthData.deadlines,
        weeklyTasks: activeMonthData.weeklyTasks,
        timelog_activities: timelogData,
        customSubjects: loadCustomSubjects(),
        profile: loadTimeDiaryProfile(),
        ...(scopedTargets !== undefined ? { dailyTargets: scopedTargets } : {}),
        ...(scopedTargetsUpdatedAt ? { dailyTargetsUpdatedAt: scopedTargetsUpdatedAt } : {}),
        dailyPlans: loadAllDailyPlans(),
        goals: loadGoals(),
        targetsPrompted: scopedPrompted,
      }).data;
    },
    []
  );

  const buildWorkspacePayload = useCallback(
    (): CloudWorkspacePayload => buildWorkspacePayloadFor(user, targetScope),
    [buildWorkspacePayloadFor, user, targetScope]
  );

  const persistMergedToLocal = useCallback(
    (sData: CloudWorkspacePayload, effectiveScope: string, activeMonthKey: string, activeDate: string) => {
      const pending = pendingCellMutationsRef.current;
      const acked = ackedMutationSeqRef.current;

      if (sData.monthsData) {
        Object.entries(sData.monthsData).forEach(([mKey, mVal]: [string, any]) => {
          if (!mVal) return;
          const mergedLogs = mergeMonthLogsWithPending(mKey, mVal.logs, pending, acked);
          saveMonthData(mKey, {
            habits: mVal.habits || [],
            logs: mergedLogs,
            deadlines: mVal.deadlines || [],
            weeklyTasks: mVal.weeklyTasks || [],
          });
        });
        if (sData.monthsData[activeMonthKey]) {
          const m = sData.monthsData[activeMonthKey];
          const mergedLogs = mergeMonthLogsWithPending(activeMonthKey, m.logs, pending, acked);
          habitsRef.current = m.habits || [];
          logsRef.current = mergedLogs;
          deadlinesRef.current = m.deadlines || [];
          weeklyTasksRef.current = m.weeklyTasks || [];
          setHabits(m.habits || []);
          setLogs(mergedLogs);
          setDeadlines(m.deadlines || []);
          setWeeklyTasks(m.weeklyTasks || []);
        }
      } else if (sData.habits) {
        const mergedLogs = mergeMonthLogsWithPending(activeMonthKey, sData.logs, pending, acked);
        saveMonthData(activeMonthKey, {
          habits: sData.habits,
          logs: mergedLogs,
          deadlines: sData.deadlines || [],
          weeklyTasks: sData.weeklyTasks || [],
        });
        habitsRef.current = sData.habits || [];
        logsRef.current = mergedLogs;
        deadlinesRef.current = sData.deadlines || [];
        weeklyTasksRef.current = sData.weeklyTasks || [];
        setHabits(sData.habits || []);
        setLogs(mergedLogs);
        setDeadlines(sData.deadlines || []);
        setWeeklyTasks(sData.weeklyTasks || []);
      }
      if (sData.timelog_activities && typeof sData.timelog_activities === 'object') {
        Object.entries(sData.timelog_activities).forEach(([dateStr, acts]: [string, any]) => {
          if (Array.isArray(acts)) saveDayActivities(dateStr, acts);
        });
        if (Array.isArray(sData.timelog_activities[activeDate])) {
          setChronoActivities(sData.timelog_activities[activeDate]);
        }
      }
      if (sData.customSubjects) {
        setCustomSubjects(sData.customSubjects);
        saveCustomSubjects(sData.customSubjects);
      }
      if (sData.profile) {
        setChronoProfile(sData.profile);
        saveTimeDiaryProfile(sData.profile);
      }
      if (sData.dailyPlans && typeof sData.dailyPlans === 'object') {
        setDailyPlans(sData.dailyPlans);
        saveAllDailyPlans(sData.dailyPlans);
      }
      if (Array.isArray(sData.goals)) {
        setGoals(sData.goals);
        saveGoals(sData.goals);
      }
      if (sData.dailyTargets) {
        const syncedTargets = saveDailyTargets(
          sData.dailyTargets,
          effectiveScope,
          sData.dailyTargetsUpdatedAt || ''
        );
        setDailyTargets(syncedTargets);
        setIsTargetSetupOpen(false);
      } else if (sData.targetsPrompted) {
        markTargetSetupCompleted(effectiveScope);
        setIsTargetSetupOpen(false);
      }
      setSyncRevision((n) => n + 1);
    },
    []
  );

  const applyWorkspacePayload = useCallback(
    (incoming: CloudWorkspacePayload, scopeOverride?: string, account = user) => {
      const effectiveScope = scopeOverride || targetScope;
      const activeMonthKey = formatMonthKey(viewedMonthRef.current.year, viewedMonthRef.current.month);
      const activeDate = selectedDiaryDateRef.current;

      const pendingDiary = account.isCloud ? readPendingDiary(diaryQueueKey(account)) : {};
      const withLegacyDiary = Object.keys(pendingDiary).length
        ? { ...incoming, timelog_activities: mergePendingDiary(incoming.timelog_activities || {}, pendingDiary) }
        : incoming;

      const pendingSync = account.isCloud ? readPendingSync(syncQueueKey(account)) : null;
      const localPayload = buildWorkspacePayloadFor(account, effectiveScope);
      // Always merge local + cloud (even when hasPendingSync is false) so a reload/app update
      // against an older or partial cloud snapshot never wipes today's or historical local data.
      // Account switching still clears the previous user's local cache before invoking this.
      const mergedIncoming = mergeWorkspacePayloads(
        localPayload,
        withLegacyDiary,
        pendingSync || createEmptyPendingSync(),
        activeMonthKey
      );

      const { data: sData, needsSync } = reconcileDeletes(historyKey(account), activeMonthKey, mergedIncoming);
      if (needsSync) {
        if (account.isCloud) recordPendingDeletesDirty(syncQueueKey(account));
        markEdited(n => n + 1);
      }
      const pending = pendingCellMutationsRef.current;
      for (const [key, edit] of pending) {
        const incomingMonth = sData.monthsData?.[edit.monthKey] ?? (edit.monthKey === activeMonthKey ? sData : undefined);
        if (incomingMonth?.habits && !incomingMonth.habits.some((h: Habit) => h.id === edit.habitId)) {
          pending.delete(key);
        }
      }
      persistMergedToLocal(sData, effectiveScope, activeMonthKey, activeDate);
    },
    [targetScope, user, buildWorkspacePayloadFor, persistMergedToLocal]
  );

  // Single-flight push worker (always reads the latest payloadRef snapshot)
  const buildWorkspacePayloadRef = useRef(buildWorkspacePayload);
  buildWorkspacePayloadRef.current = buildWorkspacePayload;

  const currentEditVersionRef = useRef(editVersion);
  currentEditVersionRef.current = editVersion;
  const userRef = useRef(user);
  userRef.current = user;

  runSinglePushRef.current = async () => {
    const activeUser = userRef.current;
    if (activeUser.isGuest || !activeUser.username || isBackupRestoring()) return;
    const pushSeq = localMutationSeqRef.current;
    try {
      if (activeUser.isCloud && isCloudSyncConfigured()) {
        isPushingRef.current = true;
        setSyncStatus('syncing');
        const queueKey = diaryQueueKey(activeUser);
        const sKey = syncQueueKey(activeUser);
        const activeMonthKey = formatMonthKey(viewedMonthRef.current.year, viewedMonthRef.current.month);
        const activeDate = selectedDiaryDateRef.current;
        const effectiveScope = getTargetUserScope(activeUser, isLocalDesktopRuntime());

        for (let attempt = 0; attempt < 3; attempt++) {
          const snapshot = pendingSnapshot(queueKey);
          const syncSnap = readPendingSyncSnapshot(sKey);
          const pendingSync = readPendingSync(sKey);
          const localPayload = buildWorkspacePayloadFor(activeUser, effectiveScope);

          // Always pull latest cloud state before pushing so concurrent edits on
          // any data type (habits, habit logs, tasks, goals, diary, targets, deletes)
          // are merged instead of overwritten.
          const latest = await cloudPullWorkspace(activeUser.id);
          if (!latest.success) {
            setSyncStatus('pending');
            return;
          }
          if (
            userRef.current.id !== activeUser.id ||
            isBackupRestoring() ||
            queueKey !== diaryQueueKey(activeUser) ||
            sKey !== syncQueueKey(activeUser)
          ) {
            return;
          }
          if (snapshot !== pendingSnapshot(queueKey) || syncSnap !== readPendingSyncSnapshot(sKey)) {
            continue;
          }

          let payloadToPush = localPayload;
          if (latest.data) {
            const legacyPendingDiary = readPendingDiary(queueKey);
            const effectivePending = {
              ...pendingSync,
              diary: { ...pendingSync.diary },
            };
            for (const [date, ids] of Object.entries(legacyPendingDiary)) {
              effectivePending.diary[date] = [...new Set([...(effectivePending.diary[date] || []), ...ids])];
            }
            const mergedPayload = mergeWorkspacePayloads(
              localPayload,
              latest.data,
              effectivePending,
              activeMonthKey
            );
            payloadToPush = reconcileDeletes(historyKey(activeUser), activeMonthKey, mergedPayload).data;
          }

          const expectedUpdatedAt = latest.data
            ? latest.updatedAtIso ?? undefined
            : null;
          const taggedPayload = { ...payloadToPush, _clientId: clientInstanceIdRef.current } as any;
          const res = await cloudPushWorkspace(
            activeUser.id,
            activeUser.username,
            taggedPayload,
            expectedUpdatedAt
          );
          lastPushCompletedAtRef.current = Date.now();

          if (res.conflict) {
            continue;
          }

          if (!res.success) {
            setSyncStatus('pending');
            return;
          }

          if (userRef.current.id !== activeUser.id || isBackupRestoring()) return;

          // Clear acknowledged pending records only if no new edit happened while pushing.
          const diaryUnchanged =
            diaryQueueKey(activeUser) === queueKey &&
            pendingSnapshot(queueKey) === snapshot &&
            editVersion === currentEditVersionRef.current;
          if (snapshot && diaryUnchanged) {
            localStorage.removeItem(queueKey);
          }
          if (syncQueueKey(activeUser) === sKey && readPendingSyncSnapshot(sKey) === syncSnap) {
            ackPendingSync(sKey, pendingSync);
          }

          // Persist merged cloud items back locally even when another slice received an in-flight edit,
          // so concurrent remote updates on other devices are never dropped from local state.
          if (latest.data && diaryUnchanged) {
            const currentPending = readPendingSync(sKey);
            if (!hasPendingSync(currentPending)) {
              persistMergedToLocal(payloadToPush, effectiveScope, activeMonthKey, activeDate);
            } else {
              const safeMerged = reconcileDeletes(
                historyKey(activeUser),
                activeMonthKey,
                mergeWorkspacePayloads(
                  buildWorkspacePayloadFor(activeUser, effectiveScope),
                  payloadToPush,
                  currentPending,
                  activeMonthKey
                )
              ).data;
              persistMergedToLocal(safeMerged, effectiveScope, activeMonthKey, activeDate);
            }
          } else if (latest.data && snapshot && diaryUnchanged) {
            for (const [date, rows] of Object.entries(payloadToPush.timelog_activities || {})) {
              const local = loadDayActivities(date);
              if (rows.length !== local.length || rows.some((row, i) => row.id !== local[i]?.id || row.updatedAt !== local[i]?.updatedAt)) {
                saveDayActivities(date, rows);
                if (date === selectedDiaryDateRef.current) setChronoActivities(rows);
              }
            }
            setSyncRevision((n) => n + 1);
          }

          ackedMutationSeqRef.current = Math.max(ackedMutationSeqRef.current, pushSeq);
          pruneAckedMutations(pendingCellMutationsRef.current, ackedMutationSeqRef.current);
          if (res.updatedAt) {
            lastSyncTimestampRef.current = Math.max(lastSyncTimestampRef.current, res.updatedAt);
          }
          if (res.updatedAtIso) {
            lastSyncUpdatedAtIsoRef.current = res.updatedAtIso;
          }
          const stillPending =
            hasPendingSync(readPendingSync(sKey)) || Boolean(pendingSnapshot(queueKey));
          setSyncStatus(stillPending ? 'pending' : 'synced');
          return;
        }
        setSyncStatus('pending');
        return;
      }
      const payload = buildWorkspacePayloadRef.current();
      if (!isLocalDesktopRuntime()) return;
      const res = await apiSyncUserData(activeUser.username, payload as any);
      if (res.success) {
        ackedMutationSeqRef.current = Math.max(ackedMutationSeqRef.current, pushSeq);
        pruneAckedMutations(pendingCellMutationsRef.current, ackedMutationSeqRef.current);
        if (res.lastUpdated) {
          lastSyncTimestampRef.current = Math.max(lastSyncTimestampRef.current, res.lastUpdated);
        }
      }
    } catch {
      if (activeUser.isCloud) setSyncStatus('pending');
      // Keep pending mutations intact so the next push / reconnect safely retries
    } finally {
      isPushingRef.current = false;
      if (remoteRefreshPendingRef.current) {
        remoteRefreshPendingRef.current = false;
        window.setTimeout(() => {
          void pullFromLocalDbRef.current();
        }, 0);
      }
    }
  };

  // Serialized push trigger (never allows overlapping out-of-order cloud pushes)
  const syncToLocalDb = useCallback(async () => {
    await pushRunnerRef.current?.schedule();
  }, []);

  // Pull from local database (desktop) or Supabase cloud
  const pullFromLocalDbRef = useRef<() => Promise<void>>(async () => {});
  const pullFromLocalDb = useCallback(async () => {
    if (user.isGuest || !user.username || isBackupRestoring()) return;
    if (isSyncingRef.current) {
      pendingPullRetryRef.current = true;
      return;
    }
    try {
      isSyncingRef.current = true;
      if (user.isCloud && isCloudSyncConfigured()) {
        if (isPushingRef.current) {
          remoteRefreshPendingRef.current = true;
          return;
        }
        if (
          pendingSnapshot(diaryQueueKey(user)) ||
          hasPendingSync(readPendingSync(syncQueueKey(user)))
        ) {
          await syncToLocalDb();
          return;
        }
        const res = await cloudPullWorkspace(user.id);
        if (userRef.current.id !== user.id || isBackupRestoring() || isPushingRef.current) return;
        if (!res.success) {
          setSyncStatus('pending');
          return;
        }
        const isNewerRemote = Boolean(
          res.data &&
            res.updatedAt &&
            (res.updatedAt > lastSyncTimestampRef.current ||
              (res.updatedAt === lastSyncTimestampRef.current &&
                Boolean(res.updatedAtIso) &&
                res.updatedAtIso !== lastSyncUpdatedAtIsoRef.current))
        );
        if (isNewerRemote && res.data && res.updatedAt) {
          if ((res.data as any)?._clientId === clientInstanceIdRef.current) {
            lastSyncTimestampRef.current = Math.max(lastSyncTimestampRef.current, res.updatedAt);
            if (res.updatedAtIso) lastSyncUpdatedAtIsoRef.current = res.updatedAtIso;
          } else {
            lastSyncTimestampRef.current = res.updatedAt;
            if (res.updatedAtIso) lastSyncUpdatedAtIsoRef.current = res.updatedAtIso;
            applyWorkspacePayload(res.data);
          }
        }
        const stillPending =
          hasPendingSync(readPendingSync(syncQueueKey(user))) ||
          Boolean(pendingSnapshot(diaryQueueKey(user)));
        setSyncStatus(stillPending ? 'pending' : 'synced');
        return;
      }
      if (!isLocalDesktopRuntime()) return;
      const res = await apiGetUserData(user.username);
      if (userRef.current.id !== user.id || isBackupRestoring() || isPushingRef.current) return;
      if (res.success && res.data) {
        const sData: any = res.data;
        if (sData.lastUpdated && sData.lastUpdated > lastSyncTimestampRef.current) {
          lastSyncTimestampRef.current = sData.lastUpdated;
          applyWorkspacePayload(sData);
        }
      }
    } catch {
      if (user.isCloud) setSyncStatus('pending');
    } finally {
      isSyncingRef.current = false;
      if (pendingPullRetryRef.current && !isPushingRef.current) {
        pendingPullRetryRef.current = false;
        window.setTimeout(() => {
          void pullFromLocalDbRef.current();
        }, 0);
      }
    }
  }, [user, applyWorkspacePayload, syncToLocalDb]);
  pullFromLocalDbRef.current = pullFromLocalDb;

  // Restore active Supabase session on startup (getSession -> getUser + onAuthStateChange)
  useEffect(() => {
    if (!isCloudSyncConfigured()) return;
    let active = true;

    const persistCloudUser = (cloudUser: UserProfile) => {
      const prevUser = userRef.current;
      if (prevUser.id !== cloudUser.id) {
        if (prevUser.isCloud && !prevUser.isGuest) {
          clearLocalWorkspaceCache(prevUser);
        }
        userRef.current = cloudUser;
        lastSyncTimestampRef.current = 0;
        lastSyncUpdatedAtIsoRef.current = null;
        localMutationSeqRef.current = 0;
        ackedMutationSeqRef.current = 0;
        pendingCellMutationsRef.current.clear();
        setSyncStatus('idle');
      }
      setUser(cloudUser);
      try {
        localStorage.setItem('radial_auth_user', JSON.stringify(cloudUser));
      } catch {
        // ignore
      }
    };

    // 1. Fast local session restore so reloads / offline launches never drop login
    cloudGetSessionUser().then((sessionUser) => {
      if (!active || !sessionUser) return;
      persistCloudUser(sessionUser);
    });

    // 2. Validate & refresh with Supabase when online (never logs out on network/offline failure)
    cloudGetCurrentUser().then((cloudUser) => {
      if (!active || !cloudUser) return;
      persistCloudUser(cloudUser);
    });

    // 3. Keep React state & cached profile synced on token refresh / sign-in events
    const unsubscribe = cloudSubscribeAuthChanges((event, changedUser) => {
      if (!active) return;
      if (
        changedUser &&
        (event === 'INITIAL_SESSION' ||
          event === 'SIGNED_IN' ||
          event === 'TOKEN_REFRESHED' ||
          event === 'USER_UPDATED')
      ) {
        persistCloudUser(changedUser);
      }
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  // Instant Realtime WebSocket sync + calm safety fallback poll
  useEffect(() => {
    if (user.isGuest) return;
    if (!user.isCloud && !isLocalDesktopRuntime()) return;
    pullFromLocalDb();

    let unsubscribeRealtime = () => {};
    if (user.isCloud && isCloudSyncConfigured() && user.id) {
      unsubscribeRealtime = cloudSubscribeWorkspace(user.id, (remotePayload, updatedAt, updatedAtIso) => {
        if (userRef.current.id !== user.id || isBackupRestoring()) return;
        // Ignore echoes of our own writes so local clicks never flicker or revert
        if ((remotePayload as any)?._clientId === clientInstanceIdRef.current) {
          lastSyncTimestampRef.current = Math.max(lastSyncTimestampRef.current, updatedAt);
          if (updatedAtIso) lastSyncUpdatedAtIsoRef.current = updatedAtIso;
          return;
        }
        if (isPushingRef.current) {
          remoteRefreshPendingRef.current = true;
          return;
        }
        const isNewer =
          updatedAt > lastSyncTimestampRef.current ||
          (updatedAt === lastSyncTimestampRef.current &&
            Boolean(updatedAtIso) &&
            updatedAtIso !== lastSyncUpdatedAtIsoRef.current);
        if (isNewer) {
          lastSyncTimestampRef.current = updatedAt;
          if (updatedAtIso) lastSyncUpdatedAtIsoRef.current = updatedAtIso;
          applyWorkspacePayload(remotePayload);
          setSyncStatus(
            hasPendingSync(readPendingSync(syncQueueKey(user))) || Boolean(pendingSnapshot(diaryQueueKey(user)))
              ? 'pending'
              : 'synced'
          );
        }
      });
    }

    const intervalMs = user.isCloud ? 60000 : 10000;
    const interval = setInterval(() => {
      if (document.visibilityState === 'visible') {
        pullFromLocalDb();
      }
    }, intervalMs);
    const onFocusOrOnline = () => pullFromLocalDb();
    const onVisibility = () => {
      if (document.visibilityState === 'visible') pullFromLocalDb();
    };
    window.addEventListener('focus', onFocusOrOnline);
    window.addEventListener('online', onFocusOrOnline);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      unsubscribeRealtime();
      clearInterval(interval);
      window.removeEventListener('focus', onFocusOrOnline);
      window.removeEventListener('online', onFocusOrOnline);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [user.isGuest, user.isCloud, user.id, user.username, pullFromLocalDb, applyWorkspacePayload]);

  // Only local edits and repaired snapshots may queue a write. Loading a workspace
  // or navigating to a different month must never upload stale cached records.
  useEffect(() => {
    if (!editVersion) return;
    if (user.isGuest) return;
    if (!user.isCloud && !isLocalDesktopRuntime()) return;
    const delayMs = user.isCloud ? 120 : 250;
    const timer = setTimeout(() => {
      if (userRef.current.id === user.id && userRef.current.username === user.username) {
        void syncToLocalDb();
      }
    }, delayMs);
    return () => clearTimeout(timer);
  }, [editVersion, syncToLocalDb]);

  // Automated End-of-Month & Smart Catch-Up Email Report Scheduler
  useEffect(() => {
    if (!isLocalDesktopRuntime() || !emailReportConfig.enabled || isAppLocked) return;

    const triggerCheck = async () => {
      const res = await runScheduledEmailChecks(user.username);
      if (res.sentKeys.length > 0 || res.error) {
        setEmailReportConfig(loadEmailReportConfig());
      }
    };

    // Delay initial check briefly after mount/unlock so initial UI paints smoothly first
    const initTimer = setTimeout(triggerCheck, 2000);
    const hourlyTimer = setInterval(triggerCheck, 60 * 60 * 1000);
    const onFocus = () => {
      triggerCheck();
    };
    window.addEventListener('focus', onFocus);
    window.addEventListener('online', onFocus);

    return () => {
      clearTimeout(initTimer);
      clearInterval(hourlyTimer);
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('online', onFocus);
    };
  }, [emailReportConfig.enabled, isAppLocked, user.username, currentRealTime]);

  const lockActive = Boolean(isAppLocked && securityConfig.enabled && securityConfig.pin);
  useEffect(() => {
    setBackNavigationLocked(lockActive);
  }, [lockActive]);

  // Full-Screen Security Passcode Lock
  if (lockActive) {
    return (
      <SecurityLockScreen
        storedPin={securityConfig.pin}
        hint={securityConfig.hint}
        onUnlock={() => setIsAppLocked(false)}
      />
    );
  }

  return (
    <div className="min-h-screen flex flex-col transition-colors selection:bg-cyan-500/20">
      {/* SVG Global Tactile Patterns */}
      <SvgPatterns />

      {/* Top Header with App Switcher */}
      <Header
        appMode={appMode}
        onSwitchAppMode={handleSwitchAppMode}
        currentYear={currentYear}
        currentMonthIndex={currentMonthIndex}
        onChangeMonth={(y, m) => {
          setCurrentYear(y);
          setCurrentMonthIndex(m);
        }}
        onJumpToToday={() => {
          const t = getTrustedNow();
          setCurrentYear(t.getFullYear());
          setCurrentMonthIndex(t.getMonth());
          setQuickMarkDay(t.getDate());
          setChronoDate(getTodayDateString(t));
        }}
        onOpenPdfExport={() => setIsPdfModalOpen(true)}
        user={user}
        syncStatus={user.isCloud ? syncStatus : 'local'}
        onOpenAuth={() => setIsAuthModalOpen(true)}
        onSignOut={handleSignOut}
        isSecurityEnabled={securityConfig.enabled}
        onOpenSecuritySettings={() => setIsSecurityModalOpen(true)}
        isEmailReportEnabled={emailReportConfig.enabled}
        onOpenEmailReportSettings={() => setIsEmailReportModalOpen(true)}
      />

      {/* ========================================================= */}
      {/* MODE 1: RADIAL HABIT TRACKER (RadialInk)                  */}
      {/* Restructured Layout: 2 charts in a row, analytics below   */}
      {/* ========================================================= */}
      {appMode === 'radial' && (
        <main data-panel={habitPanel} className="habits-view no-print flex-1 max-w-7xl xl:max-w-[1440px] w-full mx-auto px-2.5 sm:px-6 lg:px-8 xl:px-4 py-3 sm:py-6 xl:pt-5 xl:pb-3 space-y-4 sm:space-y-8 xl:space-y-2">
          {/* Month Masthead */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 xl:gap-3 border-b border-[var(--border-paper)] pb-5 xl:pb-2">
            <div className="flex-shrink-0">
              <div className="flex items-center gap-2 mb-1 xl:mb-0">
                <span className="font-sans text-xs xl:text-[10px] text-sky-700 dark:text-sky-300 uppercase tracking-[0.2em] font-bold">
                  Observation Cycle · {monthKey}
                </span>
                <span className="text-ink-muted">•</span>
                <span className="font-sans text-xs xl:text-[10px] text-ink-secondary font-medium tracking-wide">
                  {daysInMonth} Days in Horizon
                </span>
              </div>
              <h1 className="font-serif text-3xl sm:text-4xl xl:text-2xl font-extrabold tracking-tight text-ink-primary dark:text-ink-darkprimary leading-tight">
                {currentMonthName} {currentYear}
              </h1>
            </div>

            {/* Middle Blank-Space Quote Slot */}
            <QuoteBanner
              quote={activeQuote}
              onNext={handleNextQuote}
              className="flex-1 min-w-0 max-w-2xl"
            />

            <div className="flex items-stretch sm:items-center gap-2 w-full lg:w-auto flex-shrink-0">
              {/* Compact Minimalist Habit Search */}
              <div className="relative flex-1 sm:flex-initial flex items-center">
                <Search className="w-3.5 h-3.5 text-ink-muted absolute left-3 pointer-events-none" />
                <input
                  type="text"
                  value={habitSearchQuery}
                  onChange={(e) => {
                    setHabitSearchQuery(e.target.value);
                    if (habitPanel === 'Tasks & Routines') setHabitPanel('Habit Tracker');
                  }}
                  placeholder="Search habits..."
                  className="w-full sm:w-52 pl-8 pr-8 py-1.5 text-xs font-sans font-medium rounded-full border border-[var(--border-paper)] bg-paper-card text-ink-primary focus:outline-none focus:sm:w-64 focus:xl:w-52 transition-all shadow-sm"
                />
                {habitSearchQuery && (
                  <button
                    type="button"
                    onClick={() => setHabitSearchQuery('')}
                    className="absolute right-2.5 text-ink-muted hover:text-ink-primary p-0.5"
                    title="Clear search"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => handleOpenAddHabitModal(chartsData.length - 1)}
                className="flex items-center justify-center gap-1.5 px-3.5 py-1.5 text-xs font-sans font-semibold tracking-wide bg-paper-action hover:bg-paper-action-hover text-[var(--card-paper)] rounded-full border border-[var(--border-paper)] shadow-sm transition-all active:scale-95 whitespace-nowrap flex-shrink-0"
              >
                <Plus className="w-3.5 h-3.5 text-sky-400" />
                <span>Add Ring</span>
              </button>
            </div>
          </div>

          <CompactSections label="Habit sections" options={['Habit Tracker', 'Tasks & Routines']} value={habitPanel} onChange={setHabitPanel} />
          {/* 1. TOP: Radial Charts Stack (Mobile: unified dial+QuickMark cards; Desktop xl+: 3-col Right Marking Rail) */}
          <div className="dial-section">
            <div className="dial-caption flex items-center justify-between mb-3 xl:mb-1.5 flex-wrap gap-2">
              <span className="text-xs sm:text-sm xl:text-[11px] font-sans font-semibold uppercase tracking-[0.14em] text-ink-secondary">
                Horological Complication Dials · 5 Concentric Registers
              </span>
              <span className="text-xs sm:text-sm xl:text-[11px] font-sans tracking-wide text-ink-muted font-medium">
                {chartsData.length} Active {chartsData.length > 1 ? 'Dials' : 'Dial'}
              </span>
            </div>

            {habitSearchQuery.trim() && visibleHabits.length === 0 ? (
              <div className="paper-card rounded-2xl border border-dashed border-[var(--border-paper)] bg-paper-card px-6 py-12 text-center space-y-3">
                <p className="font-serif text-lg font-bold text-ink-primary">
                  No habits match “{habitSearchQuery.trim()}”
                </p>
                <p className="text-xs text-ink-secondary">
                  Try another keyword or clear your search filter to view all rings in {currentMonthName} {currentYear}.
                </p>
                <button
                  type="button"
                  onClick={() => setHabitSearchQuery('')}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-sans font-semibold rounded-full bg-[var(--ink-primary)] text-[var(--card-paper)] hover:opacity-90 transition-opacity"
                >
                  Clear search
                </button>
              </div>
            ) : (
              <HabitReorderGrid
                key={`${monthKey}:${habitSearchQuery}`}
                habits={visibleHabits}
                onReorder={handleReorderHabit}
                className="dial-list flex flex-col gap-4 xl:gap-3"
              >
                {Array.from({ length: Math.ceil(chartsData.length / 2) }, (_, pairIdx) => {
                  const pair = chartsData
                    .slice(pairIdx * 2, pairIdx * 2 + 2)
                    .map((chartHabits, offset) => ({ chartHabits, cIdx: pairIdx * 2 + offset }));

                  return (
                    <div
                      key={`dial-pair-${pairIdx}`}
                      className={`dial-pair grid grid-cols-1 gap-4 xl:gap-3 ${
                        pair.length === 2
                          ? 'xl:grid-cols-[repeat(2,minmax(0,1fr))_clamp(348px,27vw,396px)]'
                          : 'solo-dial'
                      }`}
                    >
                      {pair.map(({ chartHabits, cIdx }) => (
                        <div
                          key={cIdx}
                          id={`dial-card-${cIdx}`}
                          className="rounded-2xl border border-[var(--border-paper)] bg-paper-card shadow-sm xl:border-0 xl:bg-transparent xl:shadow-none xl:flex xl:flex-col"
                        >
                          <CircularRadialChart
                            chartIndex={cIdx}
                            totalCharts={chartsData.length}
                            habits={chartHabits}
                            logs={logs}
                            daysInMonth={daysInMonth}
                            monthKey={monthKey}
                            onToggleCell={handleToggleCell}
                            onOpenDayModal={(day) => setActiveDayModal(day)}
                            onAddTaskToChart={(idx) => handleOpenAddHabitModal(idx)}
                            onDeleteHabit={handleDeleteHabit}
                            onDeleteChart={handleDeleteChart}
                            onCopyFromPrevMonth={handleCopyFromPrevMonth}
                            onCopyToOtherMonth={(chartHabits) => {
                              setCopyTargetHabits(chartHabits ?? null);
                              setIsCopyModalOpen(true);
                            }}
                            onDeleteAllMonthTasks={handleDeleteAllMonthTasks}
                          />
                          {/* Each dial keeps its own Quick Mark controls. */}
                          <MonthlyAnalytics
                            habits={chartHabits}
                            logs={logs}
                            daysInMonth={daysInMonth}
                            monthKey={monthKey}
                            selectedDay={quickMarkDay}
                            onSelectDay={setQuickMarkDay}
                            onToggleCell={handleToggleCell}
                            onUpdateHabitIcon={handleUpdateHabitIcon}
                            onDeleteHabit={handleDeleteHabit}
                            embedded
                            hidePagination
                            className="xl:hidden"
                          />
                        </div>
                      ))}

                      {/* Desktop-only Right Marking Rail (vertically stacked Quick Mark cards) */}
                      <div className="mark-rail hidden xl:flex xl:flex-col xl:gap-3 xl:min-w-0">
                        {pair.map(({ chartHabits, cIdx }) => (
                          <MonthlyAnalytics
                            key={`rail-${cIdx}`}
                            habits={chartHabits}
                            logs={logs}
                            daysInMonth={daysInMonth}
                            monthKey={monthKey}
                            selectedDay={quickMarkDay}
                            onSelectDay={setQuickMarkDay}
                            onToggleCell={handleToggleCell}
                            onUpdateHabitIcon={handleUpdateHabitIcon}
                            onDeleteHabit={handleDeleteHabit}
                            dialLabel={`Dial ${String(cIdx + 1).padStart(2, '0')} · Quick Mark`}
                            rail
                            hidePagination
                          />
                        ))}
                      </div>
                    </div>
                  );
                })}
              </HabitReorderGrid>
            )}
          </div>

          {/* 2. BOTTOM: Tasks & Deadlines + Weekly Recurring (stacked on mobile, side-by-side on laptop) */}
          <div className="routine-cards grid grid-cols-1 md:grid-cols-2 gap-3.5 xl:gap-3 items-start pt-1 sm:pt-2 xl:pt-0">

            {/* Tasks & Deadlines Section */}
            <TaskDeadlineSection
              deadlines={deadlines}
              daysInMonth={daysInMonth}
              monthName={currentMonthName}
              onAddDeadline={handleAddDeadline}
              onToggleDeadline={handleToggleDeadline}
              onDeleteDeadline={handleDeleteDeadline}
            />

            {/* Weekly Recurring Tasks */}
            <WeeklyRecurringTasks
              weeklyTasks={weeklyTasks}
              onAddWeeklyTask={handleAddWeeklyTask}
              onToggleDayCompleted={handleToggleWeeklyDay}
              onDeleteWeeklyTask={handleDeleteWeeklyTask}
            />
          </div>
        </main>
      )}

      {appMode === 'flow' && (
        <main className={`no-print flex-1 max-w-5xl xl:max-w-[1312px] w-full mx-auto px-4 sm:px-6 lg:px-8 xl:px-4 py-5 sm:py-6 xl:pt-5 xl:pb-3 space-y-5 xl:space-y-3 ${flowView === 'focus' ? 'focus-view' : 'diary-view'}`}>
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 pb-3 xl:pb-2 border-b border-[var(--border-paper)]">
            <div className="min-w-0 lg:flex lg:items-center lg:gap-3 xl:gap-5">
              <h1 className="flex items-center gap-2.5 font-serif text-2xl sm:text-3xl font-bold text-ink-primary">
                <TimeLogo
                  className="h-8 w-8 shrink-0 text-ink-primary"
                  decorative
                />
                Flow
              </h1>
              {/* Desktop Flow switcher (unchanged) */}
              <div role="group" aria-label="Flow views" className="hidden lg:inline-flex mt-2 lg:mt-0 gap-1 p-0.5 rounded-xl bg-paper-inset border border-[var(--border-paper)]">
                <button
                  id="flow-diary-tab"
                  type="button"
                  aria-pressed={flowView === 'diary'}
                  aria-controls="flow-diary"
                  onClick={() => handleSwitchFlowView('diary')}
                  className={`flex min-w-0 items-center justify-center gap-1.5 px-2 sm:px-3 py-1.5 rounded-lg text-xs font-sans transition-colors ${
                    flowView === 'diary' ? 'diary-choice shadow-sm font-bold' : 'text-ink-secondary hover:text-ink-primary'
                  }`}
                >
                  <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  24h Time Diary
                </button>
                <button
                  id="flow-focus-tab"
                  type="button"
                  aria-pressed={flowView === 'focus'}
                  aria-controls="flow-focus"
                  onClick={() => handleSwitchFlowView('focus')}
                  className={`flex min-w-0 items-center justify-center gap-1.5 px-2 sm:px-3 py-1.5 rounded-lg text-xs font-sans transition-colors ${
                    flowView === 'focus' ? 'focus-choice shadow-sm font-bold' : 'text-ink-secondary hover:text-ink-primary'
                  }`}
                >
                  <Timer className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  Focus &amp; Daily Plan
                </button>
              </div>
              {/* Mobile flattened Flow switcher: Diary | Focus | Planner */}
              <div role="group" aria-label="Flow views" className="lg:hidden mt-1.5 grid grid-cols-3 gap-1 p-0.5 rounded-xl bg-paper-inset border border-[var(--border-paper)] w-full">
                <button
                  type="button"
                  aria-pressed={flowView === 'diary'}
                  onClick={() => handleSwitchFlowView('diary')}
                  className={`flex min-w-0 items-center justify-center gap-1 px-2 py-1.5 rounded-lg text-xs font-sans transition-colors ${
                    flowView === 'diary' ? 'diary-choice shadow-sm font-bold' : 'text-ink-secondary hover:text-ink-primary'
                  }`}
                >
                  <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  Diary
                </button>
                <button
                  type="button"
                  aria-pressed={flowView === 'focus' && mobileFocusPanel === 'Focus'}
                  onClick={() => {
                    const changed = flowView !== 'focus' || mobileFocusPanel !== 'Focus';
                    setMobileFocusPanel('Focus');
                    if (flowView !== 'focus') handleSwitchFlowView('focus');
                    else if (changed) handleNextQuote();
                  }}
                  className={`flex min-w-0 items-center justify-center gap-1 px-2 py-1.5 rounded-lg text-xs font-sans transition-colors ${
                    flowView === 'focus' && mobileFocusPanel === 'Focus' ? 'focus-choice shadow-sm font-bold' : 'text-ink-secondary hover:text-ink-primary'
                  }`}
                >
                  <Timer className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  Focus
                </button>
                <button
                  type="button"
                  aria-pressed={flowView === 'focus' && mobileFocusPanel === 'Planner'}
                  onClick={() => {
                    const changed = flowView !== 'focus' || mobileFocusPanel !== 'Planner';
                    setMobileFocusPanel('Planner');
                    if (flowView !== 'focus') handleSwitchFlowView('focus');
                    else if (changed) handleNextQuote();
                  }}
                  className={`flex min-w-0 items-center justify-center gap-1 px-2 py-1.5 rounded-lg text-xs font-sans transition-colors ${
                    flowView === 'focus' && mobileFocusPanel === 'Planner' ? 'focus-choice shadow-sm font-bold' : 'text-ink-secondary hover:text-ink-primary'
                  }`}
                >
                  Planner
                </button>
              </div>
            </div>
            <QuoteBanner
              quote={activeQuote}
              onNext={handleNextQuote}
              className="w-full lg:max-w-xl xl:max-w-3xl"
            />
          </div>
          <section id="flow-diary" aria-labelledby="flow-diary-tab" hidden={flowView !== 'diary'}>
            {flowView === 'diary' && (
              <React.Suspense fallback={
                <div role="status" aria-label="Loading Time Diary" className="flex justify-center py-6">
                  <TimeLogo className="h-10 w-10 text-[var(--ink-primary)]" decorative />
                </div>
              }>
                <TimelineView
                  currentDate={chronoDate}
                  onChangeDate={setChronoDate}
                  activities={chronoActivities}
                  timeFormat={chronoProfile.timeFormat}
                  onChangeTimeFormat={(fmt) => {
                    const updated = { ...chronoProfile, timeFormat: fmt };
                    if (user.isCloud) recordPendingMeta(syncQueueKey(user), 'profile');
                    markEdited(n => n + 1);
                    setChronoProfile(updated);
                    saveTimeDiaryProfile(updated);
                  }}
                  onOpenCreate={handleOpenCreateActivity}
                  onOpenEdit={handleOpenEditActivity}
                  onUpdateActivityTimes={handleUpdateActivityTimes}
                  onClearDay={handleClearDay}
                />
              </React.Suspense>
            )}
          </section>
          {/* Keep the timer and planner mounted so changing Flow views preserves drafts and alerts. */}
          <section id="flow-focus" aria-labelledby="flow-focus-tab" hidden={flowView !== 'focus'}>
            {hasOpenedFocus && (
              <React.Suspense fallback={
                <div role="status" aria-label="Loading Focus Mode" className="flex justify-center py-6">
                  <TimeLogo className="h-10 w-10 text-[var(--ink-primary)]" decorative />
                </div>
              }>
                <FocusModeView
                  dailyPlans={dailyPlans}
                  onUpdateDailyPlans={handleUpdateDailyPlans}
                  goals={goals}
                  onUpdateGoals={handleUpdateGoals}
                  dailyTargets={dailyTargets}
                  timeFormat={chronoProfile.timeFormat}
                  onLogFocusSession={handleLogFocusSession}
                  syncRevision={syncRevision}
                  mobilePanel={mobileFocusPanel}
                  onChangeMobilePanel={setMobileFocusPanel}
                />
              </React.Suspense>
            )}
          </section>
        </main>
      )}

      {/* ========================================================= */}
      {/* MODE 4: UNIFIED ANALYTICS                                 */}
      {/* ========================================================= */}
      {appMode === 'analytics' && (
        <main className="analytics-view no-print flex-1 max-w-5xl xl:max-w-[1312px] w-full mx-auto px-4 sm:px-6 lg:px-8 xl:px-4 py-5 sm:py-6 xl:pt-5 xl:pb-3">
          <React.Suspense
            fallback={
              <div role="status" aria-label="Loading Analytics" className="flex justify-center py-6">
                <TimeLogo className="h-10 w-10 text-[var(--ink-primary)]" decorative />
              </div>
            }
          >
            <ChronoAnalytics
              today={getTodayDateString(currentRealTime)}
              currentDate={chronoDate}
              activities={chronoActivities}
              syncRevision={syncRevision}
              timeFormat={chronoProfile.timeFormat}
              userName={user.username}
              quote={activeQuote}
              onNextQuote={handleNextQuote}
              targets={dailyTargets}
              dailyPlans={dailyPlans}
              goals={goals}
            />
          </React.Suspense>
        </main>
      )}

      {/* Direct Add Habit Ring Modal */}
      {isAddHabitModalOpen && (
        <AddHabitModal
          isOpen={isAddHabitModalOpen}
          onClose={() => setIsAddHabitModalOpen(false)}
          targetChartIndex={addHabitTargetChartIndex}
          totalCharts={chartsData.length}
          currentDay={currentDay}
          daysInMonth={daysInMonth}
          monthName={currentMonthName}
          onAddHabit={handleConfirmAddHabit}
        />
      )}

      {/* Floating Undo System Snackbar */}
      <UndoSnackbar
        undoItem={undoItem}
        onUndo={() => {
          if (undoItem) {
            undoItem.restore();
            setUndoItem(null);
          }
        }}
        onDismiss={() => setUndoItem(null)}
      />

      {/* Activity Editor Modal for 24-Hour Time Diary */}
      <React.Suspense fallback={null}>
        {isActivityEditorOpen && (
          <ActivityEditorModal
            isOpen={isActivityEditorOpen}
            onClose={() => setIsActivityEditorOpen(false)}
            activity={editingActivity}
            allDayActivities={chronoActivities}
            customSubjects={customSubjects}
            timeFormat={chronoProfile.timeFormat}
            onSave={handleSaveActivity}
            onDelete={handleDeleteActivity}
            onSplit={handleSplitActivity}
            onMerge={handleMergeActivities}
          />
        )}
      </React.Suspense>

      {/* Day Schedule Detail Modal (Radial Mode) */}
      <DayDetailModal
        isOpen={activeDayModal !== null}
        onClose={() => setActiveDayModal(null)}
        day={activeDayModal}
        monthName={currentMonthName}
        monthKey={monthKey}
        year={currentYear}
        habits={habits}
        logs={logs}
        onToggleHabitDay={handleToggleCell}
        onBatchAction={handleBatchDayAction}
      />

      {/* Heavy Lazy-Loaded Modals & Print Reports */}
      <React.Suspense fallback={null}>
        {isPdfModalOpen && (
          <PdfExportModal
            isOpen={isPdfModalOpen}
            onClose={() => setIsPdfModalOpen(false)}
            currentMonthIndex={currentMonthIndex}
            currentYear={currentYear}
            onTriggerPrint={(cfg) => {
              setExportConfig(cfg);
              setIsPdfModalOpen(false);
              setTimeout(() => {
                window.print();
              }, 300);
            }}
          />
        )}

        {isAuthModalOpen && (
          <AuthModal
            isOpen={isAuthModalOpen}
            onClose={() => setIsAuthModalOpen(false)}
            getCurrentWorkspacePayload={buildWorkspacePayload}
            isCloudAccountActive={Boolean(user.isCloud && !user.isGuest)}
            onLoginSuccess={(newAuthUser, initialData, initialUpdatedAtIso) => {
              const nextScope = getTargetUserScope(newAuthUser, isLocalDesktopRuntime());
              const prevUser = userRef.current;
              if (
                prevUser.isCloud &&
                !prevUser.isGuest &&
                newAuthUser.isCloud &&
                newAuthUser.id !== prevUser.id
              ) {
                clearLocalWorkspaceCache(prevUser);
              }
              if (newAuthUser.id !== prevUser.id) {
                userRef.current = newAuthUser;
                lastSyncTimestampRef.current = 0;
                lastSyncUpdatedAtIsoRef.current = null;
                localMutationSeqRef.current = 0;
                ackedMutationSeqRef.current = 0;
                pendingCellMutationsRef.current.clear();
              }
              setUser(newAuthUser);
              setSyncStatus(newAuthUser.isCloud ? 'idle' : 'local');
              if (initialData) {
                if (initialData.lastUpdated) {
                  lastSyncTimestampRef.current = initialData.lastUpdated;
                }
                if (initialUpdatedAtIso) {
                  lastSyncUpdatedAtIsoRef.current = initialUpdatedAtIso;
                }
                applyWorkspacePayload(initialData, nextScope, newAuthUser);
              }
            }}
          />
        )}

        {isCopyModalOpen && (
          <CopyMonthDialog
            isOpen={isCopyModalOpen}
            onClose={() => {
              setIsCopyModalOpen(false);
              setCopyTargetHabits(null);
            }}
            currentMonthName={currentMonthName}
            currentMonthIndex={currentMonthIndex}
            currentYear={currentYear}
            habitsCount={copyTargetHabits !== null ? copyTargetHabits.length : habits.length}
            isChartSpecific={copyTargetHabits !== null}
            onConfirmCopy={handleConfirmCopyToOtherMonth}
          />
        )}

        {exportConfig && (
          <PrintableReport
            config={exportConfig}
            currentMonthName={currentMonthName}
            currentYear={currentYear}
            currentMonthIndex={currentMonthIndex}
            monthKey={monthKey}
            habits={habits}
            logs={logs}
            deadlines={deadlines}
            weeklyTasks={weeklyTasks}
            daysInMonth={daysInMonth}
            username={user.username}
          />
        )}
      </React.Suspense>

      {/* Security & Passcode Settings Modal */}
      <SecuritySettingsModal
        isOpen={isSecurityModalOpen}
        onClose={() => setIsSecurityModalOpen(false)}
        config={securityConfig}
        onSaveConfig={handleSaveSecurityConfig}
        onLockNow={handleLockNow}
        onOpenDataSettings={() => { setIsSecurityModalOpen(false); setIsDataSettingsOpen(true); }}
      />
      {isDataSettingsOpen && (
        <LocalDataSettingsModal
          onClose={() => setIsDataSettingsOpen(false)}
          onTargetsSaved={(targets) => {
            if (user.isCloud) recordPendingMeta(syncQueueKey(user), 'targets');
            setDailyTargets(targets);
            markEdited(n => n + 1);
          }}
          targetScope={targetScope}
        />
      )}
      <TargetSetupModal
        isOpen={isTargetSetupOpen && !isDataSettingsOpen}
        onSave={(savedTargets) => {
          const clean = saveDailyTargets(savedTargets, targetScope);
          if (user.isCloud) recordPendingMeta(syncQueueKey(user), 'targets');
          markEdited(n => n + 1);
          setDailyTargets(clean);
          setIsTargetSetupOpen(false);
        }}
        onSkip={() => {
          if (user.isCloud) recordPendingMeta(syncQueueKey(user), 'targetsPrompted');
          markEdited(n => n + 1);
          markTargetSetupCompleted(targetScope);
          setIsTargetSetupOpen(false);
        }}
      />

      {/* Monthly Auto Email Report Settings Modal */}
      <React.Suspense fallback={null}>
        {isEmailReportModalOpen && (
          <EmailReportSettingsModal
            isOpen={isEmailReportModalOpen}
            onClose={() => setIsEmailReportModalOpen(false)}
            config={emailReportConfig}
            onSaveConfig={(nextCfg) => setEmailReportConfig(nextCfg)}
            currentYear={currentYear}
            currentMonthIndex={currentMonthIndex}
            username={user.username}
          />
        )}
      </React.Suspense>

      <ShortcutHelpModal
        isOpen={isShortcutHelpOpen}
        onClose={() => setIsShortcutHelpOpen(false)}
      />

      {isUpdateAvailable && (
        <UpdateToast
          onUpdate={handleApplyUpdate}
          onDismiss={() => setIsUpdateAvailable(false)}
        />
      )}

    </div>
  );
};

export default App;
