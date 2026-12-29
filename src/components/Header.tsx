import React, { useState } from 'react';
import { TimeLogo } from './TimeLogo';
import {
  ChevronLeft,
  ChevronRight,
  Sun,
  Moon,
  Volume2,
  VolumeX,
  FileDown,
  LogOut,
  User,
  Sparkles,
  Clock,
  CircleDot,
  BarChart2,
  MoreVertical,
  Lock,
  Mail,
  ChevronDown,
  Check,
  Monitor,
  Smartphone,
} from 'lucide-react';
import type { UserProfile } from '../types';
import { setSoundMuted, getSoundMuted } from '../utils/sound';
import { getViewMode, initViewMode, toggleViewMode, type ViewMode } from '../utils/viewMode';

export type ActiveAppMode = 'radial' | 'chrono';
export type ChronoTab = 'timelog' | 'analytics';

interface HeaderProps {
  appMode: ActiveAppMode;
  onSwitchAppMode: (mode: ActiveAppMode) => void;
  // Radial props
  currentYear: number;
  currentMonthIndex: number;
  onChangeMonth: (year: number, monthIndex: number) => void;
  onJumpToToday: () => void;
  onOpenPdfExport: () => void;
  // Chrono props
  chronoTab: ChronoTab;
  onChangeChronoTab: (tab: ChronoTab) => void;
  // Common
  user: UserProfile;
  onOpenAuth: () => void;
  onSignOut: () => void;
  // Security Passcode Lock
  isSecurityEnabled?: boolean;
  onOpenSecuritySettings?: () => void;
  // Monthly Email Reports
  isEmailReportEnabled?: boolean;
  onOpenEmailReportSettings?: () => void;
}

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

const YEARS = [2024, 2025, 2026, 2027, 2028, 2029, 2030];

export const Header: React.FC<HeaderProps> = ({
  appMode,
  onSwitchAppMode,
  currentYear,
  currentMonthIndex,
  onChangeMonth,
  onJumpToToday,
  onOpenPdfExport,
  chronoTab,
  onChangeChronoTab,
  user,
  onOpenAuth,
  onSignOut,
  isSecurityEnabled = false,
  onOpenSecuritySettings,
  isEmailReportEnabled = false,
  onOpenEmailReportSettings,
}) => {
  const [isDark, setIsDark] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return document.documentElement.classList.contains('dark');
  });

  const [viewMode, setViewModeState] = useState<ViewMode>(() => getViewMode());

  React.useEffect(() => {
    initViewMode();
  }, []);

  const handleToggleViewMode = () => {
    const next = toggleViewMode();
    setViewModeState(next);
  };

  const LIGHT_THEMES = [
    { id: 'default', label: 'Default Light', bg: '#EEF2F6', card: '#FFFFFF' },
    { id: 'legacy', label: 'Legacy Light', bg: '#F4F4F5', card: '#FFFFFF' },
    { id: 'catppuccin', label: 'Catppuccin', bg: '#EFF1F5', card: '#FFFFFF' },
    { id: 'everforest', label: 'Everforest', bg: '#F3EAD3', card: '#FDF6E3' },
    { id: 'gruvbox', label: 'Gruvbox Material', bg: '#F2E5BC', card: '#FBF1C7' },
    { id: 'one', label: 'One Light', bg: '#EAEAEB', card: '#FAFAFA' },
    { id: 'solarized', label: 'Solarized Light', bg: '#EEE8D5', card: '#FDF6E3' },
  ] as const;

  const DARK_THEMES = [
    { id: 'default', label: 'Default Dark', bg: '#0B0C0E', card: '#16181D' },
    { id: 'legacy', label: 'Legacy Dark', bg: '#121212', card: '#1E1E1E' },
    { id: 'catppuccin', label: 'Catppuccin', bg: '#1E1E2E', card: '#181825' },
    { id: 'dracula', label: 'Dracula', bg: '#282A36', card: '#21222C' },
    { id: 'everforest', label: 'Everforest', bg: '#2D353B', card: '#232A2E' },
    { id: 'gruvbox', label: 'Gruvbox Material', bg: '#282828', card: '#1D2021' },
    { id: 'monokai', label: 'Monokai', bg: '#272822', card: '#1E1F1C' },
    { id: 'nord', label: 'Nord', bg: '#2E3440', card: '#242933' },
    { id: 'onedark', label: 'One Dark Pro', bg: '#282C34', card: '#21252B' },
    { id: 'tokyonight', label: 'Tokyo Night', bg: '#1A1B26', card: '#16161E' },
    { id: 'solarized', label: 'Solarized Dark', bg: '#002B36', card: '#073642' },
    { id: 'vesper', label: 'Vesper', bg: '#101010', card: '#181818' },
  ] as const;

  const [darkTheme, setDarkTheme] = useState<string>(() => {
    try {
      return localStorage.getItem('radial_dark_theme') || 'default';
    } catch {
      return 'default';
    }
  });
  const [isDarkMenuOpen, setIsDarkMenuOpen] = useState(false);

  const selectDarkTheme = (id: string) => {
    setDarkTheme(id);
    setIsDarkMenuOpen(false);
    if (!isDark) {
      setIsDark(true);
      document.documentElement.classList.add('dark');
    }
    if (id === 'default') {
      document.documentElement.removeAttribute('data-dark-theme');
    } else {
      document.documentElement.setAttribute('data-dark-theme', id);
    }
    try {
      localStorage.setItem('radial_theme', 'dark');
      localStorage.setItem('radial_dark_theme', id);
    } catch {
      // ignore
    }
  };

  const [lightTheme, setLightTheme] = useState<string>(() => {
    try {
      return localStorage.getItem('radial_light_theme') || 'default';
    } catch {
      return 'default';
    }
  });
  const [isLightMenuOpen, setIsLightMenuOpen] = useState(false);

  const selectLightTheme = (id: string) => {
    setLightTheme(id);
    setIsLightMenuOpen(false);
    if (isDark) {
      setIsDark(false);
      document.documentElement.classList.remove('dark');
    }
    if (id === 'default') {
      document.documentElement.removeAttribute('data-light-theme');
    } else {
      document.documentElement.setAttribute('data-light-theme', id);
    }
    try {
      localStorage.setItem('radial_theme', 'light');
      localStorage.setItem('radial_light_theme', id);
    } catch {
      // ignore
    }
  };

  const [isMuted, setIsMuted] = useState<boolean>(() => getSoundMuted());
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isProfileMenuOpen, setIsProfileMenuOpen] = useState(false);
  const [isLogoutModalOpen, setIsLogoutModalOpen] = useState(false);
  const [logoutInput, setLogoutInput] = useState('');

  const toggleTheme = () => {
    const nextDark = !isDark;
    setIsDark(nextDark);
    if (nextDark) {
      document.documentElement.classList.add('dark');
      localStorage.setItem('radial_theme', 'dark');
    } else {
      document.documentElement.classList.remove('dark');
      localStorage.setItem('radial_theme', 'light');
    }
  };

  const toggleSound = () => {
    const next = !isMuted;
    setIsMuted(next);
    setSoundMuted(next);
  };

  const handlePrevMonth = () => {
    if (currentMonthIndex === 0) {
      onChangeMonth(currentYear - 1, 11);
    } else {
      onChangeMonth(currentYear, currentMonthIndex - 1);
    }
  };

  const handleNextMonth = () => {
    if (currentMonthIndex === 11) {
      onChangeMonth(currentYear + 1, 0);
    } else {
      onChangeMonth(currentYear, currentMonthIndex + 1);
    }
  };

  const now = new Date();
  const isCurrentMonthNow =
    now.getFullYear() === currentYear && now.getMonth() === currentMonthIndex;

  return (
    <header className="no-print sticky top-2 z-40 mx-auto w-[calc(100%-1rem)] max-w-7xl rounded-2xl border border-[var(--border-paper)] bg-[color-mix(in_srgb,var(--card-paper)_86%,transparent)] backdrop-blur-xl transition-all duration-200 shadow-[0_6px_24px_-6px_rgba(15,23,42,0.08)] dark:shadow-[0_8px_28px_-6px_rgba(0,0,0,0.55)]">
      {/* ================= DESKTOP HEADER (md and above) ================= */}
      <div className="hidden md:flex flex-wrap lg:flex-nowrap px-3 xl:px-5 py-2 lg:py-0 lg:h-16 items-center justify-between gap-2 xl:gap-4">
        {/* Left: Brand Identity & Precision App Switcher */}
        <div className="flex items-center gap-2.5 xl:gap-4 flex-shrink-0">
          <div className="flex items-center gap-2 xl:gap-3">
            {/* TIME Brand Logo */}
            <div className="h-9 w-9 xl:h-11 xl:w-11 flex items-center justify-center flex-shrink-0">
              <TimeLogo
                className="h-8 w-8 xl:h-10 xl:w-10 text-[var(--ink-primary)]"
                label="TIME Logo"
              />
            </div>

            <div>
              <span className="font-serif font-black text-xl xl:text-[26px] tracking-[0.12em] xl:tracking-[0.18em] bg-gradient-to-r from-[#6E5007] via-[#D2AF26] to-[#9A6B0A] dark:from-[#FFF0A3] dark:via-[#D2AF26] dark:to-[#F59E0B] bg-clip-text text-transparent drop-shadow-[0_2px_10px_rgba(210,175,38,0.45)] block leading-none">
                TIME
              </span>
            </div>
          </div>

          {/* Precision Executive Mode Segmented Switcher */}
          <div className="flex items-center p-0.5 rounded-full bg-stone-200/80 dark:bg-zinc-900 border border-stone-300 dark:border-zinc-700">
            <button
              type="button"
              onClick={() => onSwitchAppMode('radial')}
              className={`flex items-center gap-1.5 px-2.5 xl:px-3 py-1 xl:py-1.5 rounded-full text-[11px] xl:text-xs font-sans whitespace-nowrap transition-all ${
                appMode === 'radial'
                  ? 'bg-white dark:bg-zinc-800 text-stone-900 dark:text-stone-100 shadow-sm border border-[#D2AF26]/60 font-semibold'
                  : 'text-stone-600 hover:text-stone-900 dark:text-stone-400 dark:hover:text-stone-200 font-medium'
              }`}
            >
              <CircleDot className={`w-3.5 h-3.5 ${appMode === 'radial' ? 'text-[#D2AF26]' : 'text-stone-700 dark:text-stone-300'}`} />
              <span>Habit Tracker</span>
            </button>

            <button
              type="button"
              onClick={() => onSwitchAppMode('chrono')}
              className={`flex items-center gap-1.5 px-2.5 xl:px-3 py-1 xl:py-1.5 rounded-full text-[11px] xl:text-xs font-sans whitespace-nowrap transition-all ${
                appMode === 'chrono'
                  ? 'bg-white dark:bg-zinc-800 text-stone-900 dark:text-stone-100 shadow-sm border border-[#D2AF26]/60 font-semibold'
                  : 'text-stone-500 hover:text-stone-800 dark:hover:text-stone-200 font-medium'
              }`}
            >
              <Clock className={`w-3.5 h-3.5 ${appMode === 'chrono' ? 'text-[#D2AF26]' : 'text-stone-700 dark:text-stone-300'}`} />
              <span>24h Time Diary</span>
            </button>
          </div>
        </div>

        {/* Center: Chronometer Month Navigator or Sub-Tabs */}
        {appMode === 'radial' ? (
          <div className="flex items-center gap-0.5 xl:gap-1.5 px-2 xl:px-3 py-1 rounded-full bg-stone-100 dark:bg-zinc-900/80 border border-stone-200 dark:border-zinc-700 flex-shrink-0">
            <button
              type="button"
              onClick={handlePrevMonth}
              aria-label="Previous Month"
              className="p-0.5 xl:p-1 rounded-full text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100 hover:bg-white dark:hover:bg-stone-800 transition-colors"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>

            <div className="flex items-center gap-1 px-1">
              <select
                value={currentMonthIndex}
                onChange={(e) => onChangeMonth(currentYear, parseInt(e.target.value, 10))}
                className="bg-transparent font-serif font-bold text-xs xl:text-base text-stone-900 dark:text-stone-100 cursor-pointer focus:outline-none"
              >
                {MONTH_NAMES.map((name, idx) => (
                  <option key={name} value={idx} className="bg-white dark:bg-stone-900 text-stone-900 dark:text-stone-100 font-serif">
                    {name}
                  </option>
                ))}
              </select>

              <select
                value={currentYear}
                onChange={(e) => onChangeMonth(parseInt(e.target.value, 10), currentMonthIndex)}
                className="bg-transparent font-sans text-xs xl:text-sm font-semibold text-stone-600 dark:text-stone-400 cursor-pointer focus:outline-none"
              >
                {YEARS.map((y) => (
                  <option key={y} value={y} className="bg-white dark:bg-stone-900 text-stone-900 dark:text-stone-100">
                    {y}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={handleNextMonth}
              aria-label="Next Month"
              className="p-0.5 xl:p-1 rounded-full text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100 hover:bg-white dark:hover:bg-stone-800 transition-colors"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={onJumpToToday}
              className={`ml-0.5 xl:ml-1 px-2 xl:px-2.5 py-0.5 text-[11px] xl:text-xs font-sans font-semibold rounded-full transition-all flex items-center gap-1 whitespace-nowrap ${
                isCurrentMonthNow
                  ? 'bg-sky-500/10 text-sky-800 dark:text-sky-300 border border-sky-500/30 font-semibold'
                  : 'bg-white dark:bg-stone-800 text-stone-700 dark:text-stone-300 border border-stone-200 dark:border-stone-700 font-medium'
              }`}
            >
              <span className={`w-1.5 h-1.5 rounded-full ${isCurrentMonthNow ? 'bg-sky-500' : 'bg-stone-400'}`} />
              Today
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-stone-100/70 dark:bg-stone-900/70 border border-stone-200/80 dark:border-stone-800/80">
            {(
              [
                ['timelog', 'Timeline', Clock],
                ['analytics', 'Analytics', BarChart2],
              ] as const
            ).map(([tabKey, label, IconComponent]) => (
              <button
                key={tabKey}
                type="button"
                onClick={() => onChangeChronoTab(tabKey)}
                className={`flex items-center gap-1.5 px-3 py-1 text-xs font-sans rounded-full transition-all ${
                  chronoTab === tabKey
                    ? 'bg-white dark:bg-stone-800 text-stone-900 dark:text-stone-100 shadow-sm font-semibold border border-[#D2AF26]/60'
                    : 'text-stone-500 hover:text-stone-900 dark:hover:text-stone-100 font-medium'
                }`}
              >
                <IconComponent className={`w-3.5 h-3.5 ${chronoTab === tabKey ? 'text-[#D2AF26]' : ''}`} />
                <span>{label}</span>
              </button>
            ))}
          </div>
        )}

        {/* Right: Harmonious Executive Toolbar */}
        <div className="flex items-center gap-1 xl:gap-1.5 flex-shrink-0">
          <button
            type="button"
            onClick={toggleSound}
            title={isMuted ? 'Unmute Audio Rewards' : 'Mute Audio Rewards'}
            className="p-1.5 xl:p-2 rounded-full border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100 transition-colors"
          >
            {isMuted ? <VolumeX className="w-4 h-4 text-stone-400" /> : <Volume2 className="w-4 h-4 text-stone-700 dark:text-stone-300" />}
          </button>

          {appMode === 'radial' && (
            <button
              type="button"
              onClick={onOpenPdfExport}
              title="Export Curated PDF Report"
              className="p-1.5 xl:p-2 rounded-full border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100 transition-colors"
            >
              <FileDown className="w-4 h-4" />
            </button>
          )}

          {isDark ? (
            <div className="relative">
              <button
                type="button"
                onClick={() => setIsDarkMenuOpen((prev) => !prev)}
                title="Choose Dark Theme"
                className="flex items-center gap-1 xl:gap-1.5 px-2 xl:px-2.5 py-1.5 rounded-full border border-stone-800 bg-stone-900 hover:bg-stone-800 text-stone-200 text-xs font-sans font-medium transition-colors"
              >
                <span className="max-w-[76px] xl:max-w-[110px] truncate">
                  {DARK_THEMES.find((t) => t.id === darkTheme)?.label || 'Default Dark'}
                </span>
                <ChevronDown className="w-3.5 h-3.5 text-stone-400 flex-shrink-0" />
              </button>

              {isDarkMenuOpen && (
                <>
                  <div
                    className="fixed inset-0 z-40"
                    onClick={() => setIsDarkMenuOpen(false)}
                  />
                  <div className="absolute right-0 mt-1.5 w-48 max-h-80 overflow-y-auto rounded-xl border border-zinc-800 bg-zinc-900 shadow-xl py-1 z-50">
                    {DARK_THEMES.map((t) => {
                      const active = darkTheme === t.id;
                      return (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => selectDarkTheme(t.id)}
                          className={`w-full px-3 py-1.5 text-left text-xs font-sans flex items-center justify-between gap-2 transition-colors ${
                            active
                              ? 'bg-zinc-800 text-white font-semibold'
                              : 'text-zinc-300 hover:bg-zinc-800/60 hover:text-white'
                          }`}
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            <span className="flex items-center -space-x-1 flex-shrink-0" aria-hidden="true">
                              <span className="w-2.5 h-2.5 rounded-full border border-white/25" style={{ backgroundColor: t.bg }} />
                              <span className="w-2.5 h-2.5 rounded-full border border-white/25" style={{ backgroundColor: t.card }} />
                            </span>
                            <span className="truncate">{t.label}</span>
                          </span>
                          {active && <Check className="w-3.5 h-3.5 text-sky-400 flex-shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                </>
              )}
            </div>
          ) : (
            <div className="relative">
              <button
                type="button"
                onClick={() => setIsLightMenuOpen((prev) => !prev)}
                title="Choose Light Theme"
                className="flex items-center gap-1 xl:gap-1.5 px-2 xl:px-2.5 py-1.5 rounded-full border border-stone-200 bg-stone-100/80 hover:bg-stone-200/70 text-stone-700 text-xs font-sans font-medium transition-colors"
              >
                <span className="max-w-[76px] xl:max-w-[110px] truncate">
                  {LIGHT_THEMES.find((t) => t.id === lightTheme)?.label || 'Default Light'}
                </span>
                <ChevronDown className="w-3.5 h-3.5 text-stone-500 flex-shrink-0" />
              </button>

              {isLightMenuOpen && (
                <>
                  <div
                    className="fixed inset-0 z-40"
                    onClick={() => setIsLightMenuOpen(false)}
                  />
                  <div className="absolute right-0 mt-1.5 w-48 rounded-xl border border-stone-200 bg-white shadow-lg py-1 z-50">
                    {LIGHT_THEMES.map((t) => {
                      const active = lightTheme === t.id;
                      return (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => selectLightTheme(t.id)}
                          className={`w-full px-3 py-1.5 text-left text-xs font-sans flex items-center justify-between gap-2 transition-colors ${
                            active
                              ? 'bg-stone-100 text-stone-900 font-semibold'
                              : 'text-stone-600 hover:bg-stone-50 hover:text-stone-900'
                          }`}
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            <span className="flex items-center -space-x-1 flex-shrink-0" aria-hidden="true">
                              <span className="w-2.5 h-2.5 rounded-full border border-stone-300" style={{ backgroundColor: t.bg }} />
                              <span className="w-2.5 h-2.5 rounded-full border border-stone-300" style={{ backgroundColor: t.card }} />
                            </span>
                            <span className="truncate">{t.label}</span>
                          </span>
                          {active && <Check className="w-3.5 h-3.5 text-stone-800 flex-shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                </>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={toggleTheme}
            title={isDark ? 'Switch to Light Mode' : 'Switch to Dark Obsidian'}
            className="p-1.5 xl:p-2 rounded-full border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 text-stone-600 dark:text-stone-400 hover:text-sky-500 transition-colors"
          >
            {isDark ? <Sun className="w-4 h-4 text-sky-400" /> : <Moon className="w-4 h-4 text-stone-600" />}
          </button>

          {onOpenEmailReportSettings && (
            <button
              type="button"
              onClick={onOpenEmailReportSettings}
              title={isEmailReportEnabled ? 'Monthly Email Reports Active (Click to manage)' : 'Monthly Email Reports (Disabled)'}
              className={`p-1.5 xl:p-2 rounded-full border transition-colors relative ${
                isEmailReportEnabled
                  ? 'border-emerald-500/50 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/20'
                  : 'border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 text-stone-400 hover:text-stone-700 dark:hover:text-stone-200'
              }`}
            >
              <Mail className="w-4 h-4" />
              {isEmailReportEnabled && (
                <span className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-emerald-500 shadow-[0_0_6px_rgba(16,185,129,0.8)]" />
              )}
            </button>
          )}

          <button
            type="button"
            onClick={handleToggleViewMode}
            title={viewMode === 'desktop' ? 'Switch to Mobile View' : 'Switch to Desktop View'}
            aria-label={viewMode === 'desktop' ? 'Switch to Mobile View' : 'Switch to Desktop View'}
            className={`p-1.5 xl:p-2 rounded-full border transition-colors ${
              viewMode === 'desktop'
                ? 'border-sky-500/50 bg-sky-500/10 text-sky-600 dark:text-sky-400 hover:bg-sky-500/20'
                : 'border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 text-stone-500 hover:text-stone-900 dark:hover:text-stone-100'
            }`}
          >
            {viewMode === 'desktop' ? <Smartphone className="w-4 h-4" /> : <Monitor className="w-4 h-4" />}
          </button>

          {onOpenSecuritySettings && (
            <button
              type="button"
              onClick={onOpenSecuritySettings}
              title={isSecurityEnabled ? 'Passcode Lock Active (Click to manage)' : 'Passcode Lock Disabled (Click to enable)'}
              className={`p-1.5 xl:p-2 rounded-full border transition-colors relative ${
                isSecurityEnabled
                  ? 'border-[#D2AF26]/50 bg-[#D2AF26]/10 text-[#9A7B0C] dark:text-[#D2AF26] hover:bg-[#D2AF26]/20'
                  : 'border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 text-stone-400 hover:text-stone-700 dark:hover:text-stone-200'
              }`}
            >
              <Lock className="w-4 h-4" />
              {isSecurityEnabled && (
                <span className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-[#D2AF26] shadow-[0_0_6px_rgba(210,175,38,0.8)]" />
              )}
            </button>
          )}

          <div className="h-5 w-px bg-stone-200 dark:bg-stone-800 mx-0.5 xl:mx-1" />

          {/* User Account Popover */}
          <div className="relative">
            {user.isGuest ? (
              <button
                type="button"
                onClick={onOpenAuth}
                className="flex items-center gap-1.5 px-2.5 xl:px-3.5 py-1.5 text-xs font-sans font-semibold rounded-full border border-stone-300 dark:border-stone-700 bg-stone-100 hover:bg-stone-200 dark:bg-stone-800 dark:hover:bg-stone-700 text-stone-900 dark:text-stone-100 transition-all active:scale-95 shadow-sm whitespace-nowrap flex-shrink-0"
              >
                <User className="w-3.5 h-3.5 text-stone-500" />
                <span>Sign In</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setIsProfileMenuOpen(!isProfileMenuOpen)}
                className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-stone-100 hover:bg-stone-200 dark:bg-stone-800 dark:hover:bg-stone-700 border border-stone-200 dark:border-stone-700 text-xs transition-all cursor-pointer"
                title="Account Settings"
              >
                {user.isAdmin && <Sparkles className="w-3 h-3 text-sky-500 flex-shrink-0" />}
                <span className="font-sans font-medium text-stone-800 dark:text-stone-200 max-w-[120px] truncate">
                  {user.username}
                </span>
                <span className="text-sm text-stone-400">▼</span>
              </button>
            )}

            {/* Profile Dropdown Card */}
            {isProfileMenuOpen && !user.isGuest && (
              <>
                <div
                  className="fixed inset-0 z-40"
                  onClick={() => setIsProfileMenuOpen(false)}
                />
                <div className="absolute right-0 top-full mt-2 w-64 p-3 bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-700 rounded-2xl shadow-xl z-50 animate-in fade-in zoom-in-95 duration-100 space-y-3">
                  <div className="flex items-center gap-2.5 pb-2.5 border-b border-stone-100 dark:border-zinc-800">
                    <div className="w-8 h-8 rounded-full bg-sky-500/10 text-sky-600 dark:text-sky-400 flex items-center justify-center font-bold text-xs">
                      {user.username.slice(0, 2).toUpperCase()}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="font-sans font-bold text-xs text-stone-900 dark:text-stone-100 truncate">
                        {user.username}
                      </p>
                      <p className="text-xs text-emerald-600 dark:text-emerald-400 font-mono">
                        ● Cloud Synced
                      </p>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <button
                      type="button"
                      onClick={() => {
                        setIsProfileMenuOpen(false);
                        onOpenAuth();
                      }}
                      className="w-full px-3 py-2 text-left text-xs font-sans rounded-xl hover:bg-stone-100 dark:hover:bg-zinc-800 text-stone-700 dark:text-stone-300 flex items-center gap-2 transition-colors"
                    >
                      <User className="w-3.5 h-3.5 text-stone-500" />
                      <span>Switch Account</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setIsProfileMenuOpen(false);
                        setLogoutInput('');
                        setIsLogoutModalOpen(true);
                      }}
                      className="w-full px-3 py-2 text-left text-xs font-sans rounded-xl hover:bg-red-50 dark:hover:bg-red-950/20 text-red-600 dark:text-red-400 flex items-center gap-2 transition-colors font-medium"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      <span>Logout...</span>
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {/* ================= MOBILE RESPONSIVE HEADER (< md) ================= */}
      <div className="md:hidden flex flex-col w-full">
        {/* Mobile Top Bar: Logo + TIME + Essential Controls */}
        <div className="h-14 px-3 flex items-center justify-between border-b border-stone-200/60 dark:border-stone-800/60">
          {/* Logo & TIME */}
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 flex items-center justify-center flex-shrink-0">
              <TimeLogo
                className="h-8 w-8 text-[var(--ink-primary)]"
                label="TIME Logo"
              />
            </div>
            <span className="font-serif font-black text-xl tracking-[0.14em] bg-gradient-to-r from-[#6E5007] via-[#D2AF26] to-[#9A6B0A] dark:from-[#FFF0A3] dark:via-[#D2AF26] dark:to-[#F59E0B] bg-clip-text text-transparent block leading-none">
              TIME
            </span>
          </div>

          {/* Quick Actions Toolbar */}
          <div className="flex items-center gap-1.5">
            {/* Theme Toggle */}
            <button
              type="button"
              onClick={toggleTheme}
              title="Toggle Theme"
              className="p-2 rounded-full border border-stone-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-stone-600 dark:text-stone-300"
            >
              {isDark ? <Sun className="w-4 h-4 text-sky-400" /> : <Moon className="w-4 h-4 text-stone-600" />}
            </button>

            {/* Sound Toggle */}
            <button
              type="button"
              onClick={toggleSound}
              title="Toggle Sound"
              className="p-2 rounded-full border border-stone-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-stone-600 dark:text-stone-300"
            >
              {isMuted ? <VolumeX className="w-4 h-4 text-stone-400" /> : <Volume2 className="w-4 h-4 text-stone-700 dark:text-stone-300" />}
            </button>

            {/* Auth Pill */}
            {user.isGuest ? (
              <button
                type="button"
                onClick={onOpenAuth}
                className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-sans font-semibold rounded-full border border-stone-300 dark:border-zinc-600 bg-stone-100 dark:bg-zinc-800 text-stone-900 dark:text-stone-100"
              >
                <User className="w-3.5 h-3.5 text-stone-500" />
                <span>Sign In</span>
              </button>
            ) : (
              <span className="px-2.5 py-1 rounded-full bg-stone-100 dark:bg-zinc-800 border border-stone-200 dark:border-zinc-700 text-xs font-sans font-semibold text-stone-800 dark:text-stone-200 max-w-[90px] truncate">
                {user.username}
              </span>
            )}

            {/* Overflow Menu (3-dots) */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
                className="p-2 rounded-full border border-stone-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-stone-600 dark:text-stone-300"
                title="More Options"
              >
                <MoreVertical className="w-4 h-4" />
              </button>

              {isMobileMenuOpen && (
                <>
                  <div
                    className="fixed inset-0 z-40"
                    onClick={() => setIsMobileMenuOpen(false)}
                  />
                  <div className="absolute right-0 top-full mt-1.5 w-56 max-h-[75vh] overflow-y-auto py-1.5 bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-700 rounded-xl shadow-xl z-50 animate-in fade-in zoom-in-95 duration-100">
                    {/* Theme Picker (All 7 Light + 12 Dark themes) */}
                    <div className="px-3 py-1.5 border-b border-stone-200/70 dark:border-zinc-800">
                      <div className="flex items-center justify-between mb-1.5">
                        <span className="text-[10px] font-mono uppercase tracking-wider font-semibold text-stone-500 dark:text-stone-400">
                          {isDark ? 'Dark Themes (12)' : 'Light Themes (7)'}
                        </span>
                        <button
                          type="button"
                          onClick={() => toggleTheme()}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-sans font-semibold border border-stone-200 dark:border-zinc-700 bg-stone-50 dark:bg-zinc-800 text-stone-700 dark:text-stone-200"
                        >
                          {isDark ? <Sun className="w-3 h-3 text-[#D2AF26]" /> : <Moon className="w-3 h-3 text-indigo-500" />}
                          <span>{isDark ? 'Light' : 'Dark'}</span>
                        </button>
                      </div>
                      <div className="max-h-44 overflow-y-auto space-y-0.5 pr-0.5">
                        {(isDark ? DARK_THEMES : LIGHT_THEMES).map((t) => {
                          const isSelected = isDark ? darkTheme === t.id : lightTheme === t.id;
                          return (
                            <button
                              key={t.id}
                              type="button"
                              onClick={() => {
                                if (isDark) {
                                  selectDarkTheme(t.id);
                                } else {
                                  selectLightTheme(t.id);
                                }
                                setIsMobileMenuOpen(false);
                              }}
                              className={`w-full px-2 py-1.5 rounded-lg text-left text-xs font-sans flex items-center justify-between transition-colors ${
                                isSelected
                                  ? 'bg-stone-100 dark:bg-zinc-800 font-semibold text-stone-900 dark:text-stone-100'
                                  : 'hover:bg-stone-50 dark:hover:bg-zinc-800/60 text-stone-700 dark:text-stone-300'
                              }`}
                            >
                              <span className="flex items-center gap-2 min-w-0">
                                <span className="flex items-center -space-x-1 flex-shrink-0">
                                  <span
                                    className="w-3 h-3 rounded-full border border-black/15 dark:border-white/20"
                                    style={{ backgroundColor: t.bg }}
                                  />
                                  <span
                                    className="w-3 h-3 rounded-full border border-black/15 dark:border-white/20"
                                    style={{ backgroundColor: t.card }}
                                  />
                                </span>
                                <span className="truncate">{t.label}</span>
                              </span>
                              {isSelected && <Check className="w-3.5 h-3.5 text-[#D2AF26] flex-shrink-0" />}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {appMode === 'radial' && (
                      <button
                        type="button"
                        onClick={() => {
                          onOpenPdfExport();
                          setIsMobileMenuOpen(false);
                        }}
                        className="w-full px-3.5 py-2 text-left text-xs font-sans flex items-center gap-2.5 hover:bg-stone-100 dark:hover:bg-stone-800 text-stone-700 dark:text-stone-300"
                      >
                        <FileDown className="w-4 h-4 text-emerald-500" />
                        <span>Export PDF Report</span>
                      </button>
                    )}
                    {onOpenEmailReportSettings && (
                      <button
                        type="button"
                        onClick={() => {
                          onOpenEmailReportSettings();
                          setIsMobileMenuOpen(false);
                        }}
                        className="w-full px-3.5 py-2 text-left text-xs font-sans flex items-center gap-2.5 hover:bg-stone-100 dark:hover:bg-stone-800 text-stone-700 dark:text-stone-300"
                      >
                        <Mail className="w-4 h-4 text-emerald-500" />
                        <span>Monthly Email Reports</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        handleToggleViewMode();
                        setIsMobileMenuOpen(false);
                      }}
                      className="w-full px-3.5 py-2 text-left text-xs font-sans flex items-center gap-2.5 hover:bg-stone-100 dark:hover:bg-stone-800 text-stone-700 dark:text-stone-300"
                    >
                      {viewMode === 'desktop' ? (
                        <Smartphone className="w-4 h-4 text-sky-500" />
                      ) : (
                        <Monitor className="w-4 h-4 text-sky-500" />
                      )}
                      <span>{viewMode === 'desktop' ? 'Mobile View' : 'Desktop View'}</span>
                    </button>
                    {onOpenSecuritySettings && (
                      <button
                        type="button"
                        onClick={() => {
                          onOpenSecuritySettings();
                          setIsMobileMenuOpen(false);
                        }}
                        className="w-full px-3.5 py-2 text-left text-xs font-sans flex items-center gap-2.5 hover:bg-stone-100 dark:hover:bg-stone-800 text-stone-700 dark:text-stone-300"
                      >
                        <Lock className="w-4 h-4 text-[#D2AF26]" />
                        <span>Security & Passcode</span>
                      </button>
                    )}
                  </div>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Mobile Middle Bar: Segmented App Switcher (50/50 width) */}
        <div className="px-3 py-2 bg-stone-50/70 dark:bg-stone-900/40 border-b border-stone-200/50 dark:border-stone-800/50">
          <div className="grid grid-cols-2 p-0.5 rounded-xl bg-stone-200/70 dark:bg-stone-900 border border-stone-200 dark:border-stone-800">
            <button
              type="button"
              onClick={() => onSwitchAppMode('radial')}
              className={`flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-xs font-sans transition-all ${
                appMode === 'radial'
                  ? 'bg-white dark:bg-stone-800 text-stone-950 dark:text-stone-50 shadow-sm font-bold'
                  : 'text-stone-500 font-medium'
              }`}
            >
              <CircleDot className="w-3.5 h-3.5" />
              <span>Habit Tracker</span>
            </button>

            <button
              type="button"
              onClick={() => onSwitchAppMode('chrono')}
              className={`flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-xs font-sans transition-all ${
                appMode === 'chrono'
                  ? 'bg-white dark:bg-stone-800 text-stone-950 dark:text-stone-50 shadow-sm font-bold'
                  : 'text-stone-500 font-medium'
              }`}
            >
              <Clock className="w-3.5 h-3.5" />
              <span>24h Time Diary</span>
            </button>
          </div>
        </div>

        {/* Mobile Bottom Bar: Mode-Specific Sub-Navigation */}
        {appMode === 'radial' ? (
          <div className="px-3 py-1.5 flex items-center justify-between bg-stone-100/40 dark:bg-stone-900/20">
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={handlePrevMonth}
                aria-label="Previous Month"
                className="p-1 rounded-lg text-stone-600 dark:text-stone-400 hover:bg-stone-200 dark:hover:bg-stone-800"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>

              <div className="flex items-center gap-1 px-1">
                <select
                  value={currentMonthIndex}
                  onChange={(e) => onChangeMonth(currentYear, parseInt(e.target.value, 10))}
                  className="bg-transparent font-serif font-bold text-sm text-stone-900 dark:text-stone-100 cursor-pointer focus:outline-none"
                >
                  {MONTH_NAMES.map((name, idx) => (
                    <option key={name} value={idx} className="bg-white dark:bg-stone-900 text-stone-900 dark:text-stone-100">
                      {name}
                    </option>
                  ))}
                </select>

                <select
                  value={currentYear}
                  onChange={(e) => onChangeMonth(parseInt(e.target.value, 10), currentMonthIndex)}
                  className="bg-transparent font-sans text-xs font-semibold text-stone-600 dark:text-stone-400 cursor-pointer focus:outline-none"
                >
                  {YEARS.map((y) => (
                    <option key={y} value={y} className="bg-white dark:bg-stone-900 text-stone-900 dark:text-stone-100">
                      {y}
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="button"
                onClick={handleNextMonth}
                aria-label="Next Month"
                className="p-1 rounded-lg text-stone-600 dark:text-stone-400 hover:bg-stone-200 dark:hover:bg-stone-800"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            <button
              type="button"
              onClick={onJumpToToday}
              className={`px-3 py-1 text-xs font-sans font-bold rounded-full transition-all flex items-center gap-1.5 ${
                isCurrentMonthNow
                  ? 'bg-sky-500/10 text-sky-800 dark:text-sky-300 border border-sky-500/30'
                  : 'bg-white dark:bg-stone-800 text-stone-700 dark:text-stone-300 border border-stone-200 dark:border-stone-700'
              }`}
            >
              <span className={`w-1.5 h-1.5 rounded-full ${isCurrentMonthNow ? 'bg-sky-500' : 'bg-stone-400'}`} />
              Today
            </button>
          </div>
        ) : (
          <div className="px-3 py-1.5 grid grid-cols-2 gap-1 bg-stone-100/40 dark:bg-stone-900/20">
            {(
              [
                ['timelog', 'Timeline', Clock],
                ['analytics', 'Analytics', BarChart2],
              ] as const
            ).map(([tabKey, label, IconComponent]) => (
              <button
                key={tabKey}
                type="button"
                onClick={() => onChangeChronoTab(tabKey)}
                className={`flex items-center justify-center gap-1 py-1 text-xs font-mono font-semibold rounded-lg transition-all ${
                  chronoTab === tabKey
                    ? 'bg-white dark:bg-stone-800 text-sky-600 dark:text-sky-400 shadow-sm border border-stone-200 dark:border-stone-700'
                    : 'text-stone-500'
                }`}
              >
                <IconComponent className="w-3.5 h-3.5" />
                <span>{label}</span>
              </button>
            ))}
          </div>
        )}
      </div>
      {/* ================= HIGH-SECURITY LOGOUT CONFIRMATION MODAL ================= */}
      {isLogoutModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="w-full max-w-sm rounded-3xl p-6 bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-700 shadow-2xl space-y-4 animate-in zoom-in-95 duration-150">
            <div className="flex items-center gap-3 pb-3 border-b border-stone-100 dark:border-zinc-800">
              <div className="p-2.5 rounded-2xl bg-red-500/10 text-red-600 dark:text-red-400 border border-red-500/20">
                <LogOut className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-serif font-bold text-base text-ink-primary dark:text-ink-darkprimary leading-tight">
                  Confirm Sign Out
                </h3>
                <p className="text-sm text-stone-500 dark:text-stone-400 font-sans">
                  Account: <span className="font-semibold text-stone-800 dark:text-stone-200">{user.username}</span>
                </p>
              </div>
            </div>

            <p className="text-xs text-stone-600 dark:text-stone-300 font-sans leading-relaxed">
              To prevent accidental logout, please type <span className="font-mono font-bold text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/40 px-1.5 py-0.5 rounded border border-red-200 dark:border-red-900/50">LOGOUT</span> below to confirm.
            </p>

            <div>
              <input
                type="text"
                autoFocus
                value={logoutInput}
                onChange={(e) => setLogoutInput(e.target.value)}
                placeholder='Type "LOGOUT"'
                className="w-full px-3.5 py-2 text-xs font-mono font-bold tracking-wider rounded-xl border border-stone-300 dark:border-zinc-700 bg-stone-50 dark:bg-zinc-800/80 text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-red-500/30 focus:border-red-500 uppercase transition-all"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setIsLogoutModalOpen(false);
                  setLogoutInput('');
                }}
                className="px-4 py-2 text-xs font-sans font-semibold rounded-xl text-stone-600 dark:text-stone-400 hover:bg-stone-100 dark:hover:bg-zinc-800 transition-colors"
              >
                Cancel
              </button>

              <button
                type="button"
                disabled={logoutInput.trim().toUpperCase() !== 'LOGOUT'}
                onClick={() => {
                  if (logoutInput.trim().toUpperCase() === 'LOGOUT') {
                    setIsLogoutModalOpen(false);
                    setLogoutInput('');
                    onSignOut();
                  }
                }}
                className="px-4 py-2 text-xs font-sans font-bold rounded-xl bg-red-600 hover:bg-red-500 disabled:opacity-40 disabled:hover:bg-red-600 text-white shadow-sm transition-all active:scale-95 disabled:cursor-not-allowed"
              >
                Confirm Logout
              </button>
            </div>
          </div>
        </div>
      )}
    </header>
  );
};
