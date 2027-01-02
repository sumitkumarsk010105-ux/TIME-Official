import React, { useEffect, useRef, useState } from 'react';
import { TimeLogo } from './TimeLogo';
import { LockScreenWallpaperSection } from './LockScreenWallpaperSection';
import { useBackLayer } from '../utils/backNavigation';
import { DesktopWallpaperModal } from './DesktopWallpaperModal';
import { isWindowsElectron } from '../utils/windowsDesktopWallpaper';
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
  ShieldCheck,
  Clock,
  CalendarCheck,
  ChartNoAxesColumn,
  Ellipsis,
  Wallpaper,
  Lock,
  Mail,
  ChevronDown,
  Check,
} from 'lucide-react';
import type { UserProfile } from '../types';
import { setSoundMuted, getSoundMuted } from '../utils/sound';
import { getTrustedNow } from '../utils/trustedTime';

export type ActiveAppMode = 'radial' | 'flow' | 'analytics';

interface HeaderProps {
  appMode: ActiveAppMode;
  onSwitchAppMode: (mode: ActiveAppMode) => void;
  // Radial props
  currentYear: number;
  currentMonthIndex: number;
  onChangeMonth: (year: number, monthIndex: number) => void;
  onJumpToToday: () => void;
  onOpenPdfExport: () => void;
  // Common
  user: UserProfile;
  syncStatus?: 'idle' | 'syncing' | 'synced' | 'pending' | 'local';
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
  user,
  syncStatus = user.isCloud ? 'idle' : 'local',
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
  const [wallpaperOpen, setWallpaperOpen] = useState(false);
  const [desktopWallpaperOpen, setDesktopWallpaperOpen] = useState(false);
  const isWinDesktop = isWindowsElectron();
  const [isProfileMenuOpen, setIsProfileMenuOpen] = useState(false);
  const [isLogoutModalOpen, setIsLogoutModalOpen] = useState(false);

  useBackLayer(isDarkMenuOpen, () => setIsDarkMenuOpen(false));
  useBackLayer(isLightMenuOpen, () => setIsLightMenuOpen(false));
  useBackLayer(isProfileMenuOpen, () => setIsProfileMenuOpen(false));
  useBackLayer(isMobileMenuOpen, () => setIsMobileMenuOpen(false));
  useBackLayer(isLogoutModalOpen, () => {
    setIsLogoutModalOpen(false);
    setLogoutInput('');
  });
  const [logoutInput, setLogoutInput] = useState('');
  const mobileMenuRef = useRef<HTMLDivElement>(null);

  // Close the 3-dot overflow panel when tapping/clicking anywhere outside it or pressing Escape
  useEffect(() => {
    if (!isMobileMenuOpen) return;
    const handleOutside = (event: PointerEvent) => {
      if (mobileMenuRef.current && !mobileMenuRef.current.contains(event.target as Node)) {
        setIsMobileMenuOpen(false);
      }
    };
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsMobileMenuOpen(false);
    };
    document.addEventListener('pointerdown', handleOutside, true);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('pointerdown', handleOutside, true);
      document.removeEventListener('keydown', handleKey);
    };
  }, [isMobileMenuOpen]);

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

  useEffect(() => {
    const onThemeChanged = (e: Event) => {
      const nextDark = Boolean((e as CustomEvent<{ isDark?: boolean }>).detail?.isDark);
      setIsDark(nextDark);
    };
    window.addEventListener('time-theme-changed', onThemeChanged);
    return () => window.removeEventListener('time-theme-changed', onThemeChanged);
  }, []);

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

  const now = getTrustedNow();
  const isCurrentMonthNow =
    now.getFullYear() === currentYear && now.getMonth() === currentMonthIndex;

  return (
    <header className="no-print sticky top-0 z-40 w-full border-b border-[var(--border-paper)] bg-paper-card">
      {/* ================= DESKTOP HEADER (xl / 1080px and above) ================= */}
      <div
        className="app-desktop-nav mx-auto max-w-[1408px] hidden xl:flex flex-wrap lg:flex-nowrap px-3 xl:px-3 py-2 lg:py-0 lg:h-16 xl:h-12 items-center justify-between gap-2 xl:gap-2.5"
        onKeyDown={(event) => {
          if (event.key !== 'Escape' || !window.matchMedia('(min-width: 1080px)').matches) return;
          if (!isDarkMenuOpen && !isLightMenuOpen && !isProfileMenuOpen) return;
          event.currentTarget.querySelector<HTMLButtonElement>('button[aria-expanded="true"]')?.focus();
          setIsDarkMenuOpen(false);
          setIsLightMenuOpen(false);
          setIsProfileMenuOpen(false);
        }}
      >
        {/* Left: Brand Identity & Precision App Switcher */}
        <div className="flex items-center gap-2.5 xl:gap-2.5 flex-shrink-0">
          <div className="flex items-center gap-2 xl:gap-3">
            {/* TIME Brand Logo */}
            <div className="h-9 w-9 xl:h-9 xl:w-9 flex items-center justify-center flex-shrink-0">
              <TimeLogo
                className="h-8 w-8 xl:h-8 xl:w-8 text-[var(--ink-primary)]"
                label="TIME Logo"
              />
            </div>

            <div>
              <span className="font-serif font-black text-xl xl:text-[22px] tracking-[0.12em] xl:tracking-[0.18em] brand-wordmark block leading-none">
                TIME
              </span>
            </div>
          </div>

          {/* Precision Executive Mode Segmented Switcher */}
          <div role="group" aria-label="Main views" className="flex items-center p-0.5 rounded-full bg-paper-track border border-[var(--border-paper)]">
            <button
              type="button"
              onClick={() => onSwitchAppMode('radial')}
              aria-pressed={appMode === 'radial'}
              className={`flex items-center gap-1.5 px-2.5 xl:px-2.5 py-1 xl:py-1.5 rounded-full text-[11px] xl:text-xs font-sans whitespace-nowrap transition-all ${
                appMode === 'radial'
                  ? 'bg-[var(--gold-paper)] text-ink-primary shadow-sm border border-[var(--gold-border)] font-semibold'
                  : 'text-ink-secondary hover:text-ink-primary font-medium'
              }`}
            >
              <CalendarCheck className="w-4 h-4" aria-hidden="true" />
              <span>Habit Tracker</span>
            </button>

            <button
              type="button"
              onClick={() => onSwitchAppMode('flow')}
              aria-pressed={appMode === 'flow'}
              className={`flex items-center gap-1.5 px-2.5 xl:px-2.5 py-1 xl:py-1.5 rounded-full text-[11px] xl:text-xs font-sans whitespace-nowrap transition-all ${
                appMode === 'flow'
                  ? 'focus-nav-active shadow-sm border font-semibold'
                  : 'text-ink-muted hover:text-ink-primary font-medium'
              }`}
            >
              <Clock className="w-4 h-4" aria-hidden="true" />
              <span>Flow</span>
            </button>

            <button
              type="button"
              onClick={() => onSwitchAppMode('analytics')}
              aria-pressed={appMode === 'analytics'}
              className={`flex items-center gap-1.5 px-2.5 xl:px-2.5 py-1 xl:py-1.5 rounded-full text-[11px] xl:text-xs font-sans whitespace-nowrap transition-all ${
                appMode === 'analytics'
                  ? 'analytics-nav-active shadow-sm border font-semibold'
                  : 'text-ink-muted hover:text-ink-primary font-medium'
              }`}
            >
              <ChartNoAxesColumn className="w-4 h-4" aria-hidden="true" />
              <span>Analytics</span>
            </button>
          </div>
        </div>

        {/* Center: Chronometer Month Navigator or Sub-Tabs */}
        {appMode === 'radial' ? (
          <div className="app-month-nav flex items-center gap-0.5 xl:gap-1.5 px-2 xl:px-2 py-1 rounded-full bg-paper-inset border border-[var(--border-paper)] flex-shrink-0">
            <button
              type="button"
              onClick={handlePrevMonth}
              aria-label="Previous Month"
              className="p-0.5 xl:p-1 rounded-full text-ink-secondary hover:text-ink-primary hover:bg-paper-hover transition-colors"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>

            <div className="flex items-center gap-1 px-1">
              <select
                value={currentMonthIndex}
                onChange={(e) => onChangeMonth(currentYear, parseInt(e.target.value, 10))}
                className="bg-transparent font-serif font-bold text-xs xl:text-sm text-ink-primary cursor-pointer focus:outline-none"
              >
                {MONTH_NAMES.map((name, idx) => (
                  <option key={name} value={idx} className="bg-paper-card text-ink-primary font-serif">
                    {name}
                  </option>
                ))}
              </select>

              <select
                value={currentYear}
                onChange={(e) => onChangeMonth(parseInt(e.target.value, 10), currentMonthIndex)}
                className="bg-transparent font-sans text-xs xl:text-sm font-semibold text-ink-secondary cursor-pointer focus:outline-none"
              >
                {YEARS.map((y) => (
                  <option key={y} value={y} className="bg-paper-card text-ink-primary">
                    {y}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={handleNextMonth}
              aria-label="Next Month"
              className="p-0.5 xl:p-1 rounded-full text-ink-secondary hover:text-ink-primary hover:bg-paper-hover transition-colors"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={onJumpToToday}
              className={`ml-0.5 xl:ml-1 px-2 xl:px-2.5 py-0.5 text-[11px] xl:text-xs font-sans font-semibold rounded-full transition-all flex items-center gap-1 whitespace-nowrap ${
                isCurrentMonthNow
                  ? 'bg-sky-500/10 text-sky-800 dark:text-sky-300 border border-sky-500/30 font-semibold'
                  : 'bg-paper-card text-ink-secondary border border-[var(--border-paper)] font-medium'
              }`}
            >
              <span className={`w-1.5 h-1.5 rounded-full ${isCurrentMonthNow ? 'bg-sky-500' : 'bg-[var(--ink-muted)]'}`} />
              Today
            </button>
          </div>
        ) : appMode === 'analytics' ? (
          <div className="flex items-center gap-1.5 px-3 py-1 rounded-full analytics-nav-active border text-xs font-sans font-semibold">
            <ChartNoAxesColumn className="w-3.5 h-3.5" />
            <span>Unified Analytics</span>
          </div>
        ) : null}

        {/* Right: Harmonious Executive Toolbar */}
        <div className="flex items-center gap-1 xl:gap-1.5 flex-shrink-0">
          <button
            type="button"
            onClick={toggleSound}
            title={isMuted ? 'Unmute Audio Rewards' : 'Mute Audio Rewards'}
            className="p-1.5 xl:p-2 rounded-full border border-[var(--border-paper)] bg-paper-card text-ink-secondary hover:text-ink-primary transition-colors"
          >
            {isMuted ? <VolumeX className="w-4 h-4 text-ink-muted" /> : <Volume2 className="w-4 h-4 text-ink-secondary" />}
          </button>

          {appMode === 'radial' && (
            <button
              type="button"
              onClick={onOpenPdfExport}
              title="Export Curated PDF Report"
              className="p-1.5 xl:p-2 rounded-full border border-[var(--border-paper)] bg-paper-card text-ink-secondary hover:text-ink-primary transition-colors"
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
                aria-expanded={isDarkMenuOpen}
                className="flex items-center gap-1 xl:gap-1.5 px-2 xl:px-2.5 py-1.5 rounded-full border border-[var(--border-paper)] bg-paper-card hover:bg-paper-hover text-ink-secondary text-xs font-sans font-medium transition-colors"
              >
                <span className="max-w-[76px] xl:max-w-[110px] truncate">
                  {DARK_THEMES.find((t) => t.id === darkTheme)?.label || 'Default Dark'}
                </span>
                <ChevronDown className="w-3.5 h-3.5 text-ink-muted flex-shrink-0" />
              </button>

              {isDarkMenuOpen && (
                <>
                  <div
                    className="fixed inset-0 z-40"
                    onClick={() => setIsDarkMenuOpen(false)}
                  />
                  <div className="absolute right-0 mt-1.5 w-48 max-h-80 overflow-y-auto rounded-xl border border-[var(--border-paper)] bg-paper-card shadow-xl py-1 z-50">
                    {DARK_THEMES.map((t) => {
                      const active = darkTheme === t.id;
                      return (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => selectDarkTheme(t.id)}
                          className={`w-full px-3 py-1.5 text-left text-xs font-sans flex items-center justify-between gap-2 transition-colors ${
                            active
                              ? 'bg-paper-inset text-ink-primary font-semibold'
                              : 'text-ink-muted hover:bg-paper-hover hover:text-ink-primary'
                          }`}
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            <span className="flex items-center -space-x-1 flex-shrink-0" aria-hidden="true">
                              <span className="w-2.5 h-2.5 rounded-full border border-[var(--border-paper-inner)]" style={{ backgroundColor: t.bg }} />
                              <span className="w-2.5 h-2.5 rounded-full border border-[var(--border-paper-inner)]" style={{ backgroundColor: t.card }} />
                            </span>
                            <span className="truncate">{t.label}</span>
                          </span>
                          {active && <Check className="w-3.5 h-3.5 text-[var(--gold-ink)] flex-shrink-0" />}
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
                aria-expanded={isLightMenuOpen}
                className="flex items-center gap-1 xl:gap-1.5 px-2 xl:px-2.5 py-1.5 rounded-full border border-[var(--border-paper)] bg-paper-inset hover:bg-paper-hover text-ink-secondary text-xs font-sans font-medium transition-colors"
              >
                <span className="max-w-[76px] xl:max-w-[110px] truncate">
                  {LIGHT_THEMES.find((t) => t.id === lightTheme)?.label || 'Default Light'}
                </span>
                <ChevronDown className="w-3.5 h-3.5 text-ink-muted flex-shrink-0" />
              </button>

              {isLightMenuOpen && (
                <>
                  <div
                    className="fixed inset-0 z-40"
                    onClick={() => setIsLightMenuOpen(false)}
                  />
                  <div className="absolute right-0 mt-1.5 w-48 rounded-xl border border-[var(--border-paper)] bg-paper-card shadow-lg py-1 z-50">
                    {LIGHT_THEMES.map((t) => {
                      const active = lightTheme === t.id;
                      return (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => selectLightTheme(t.id)}
                          className={`w-full px-3 py-1.5 text-left text-xs font-sans flex items-center justify-between gap-2 transition-colors ${
                            active
                              ? 'bg-paper-inset text-ink-primary font-semibold'
                              : 'text-ink-secondary hover:bg-paper-hover hover:text-ink-primary'
                          }`}
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            <span className="flex items-center -space-x-1 flex-shrink-0" aria-hidden="true">
                              <span className="w-2.5 h-2.5 rounded-full border border-[var(--border-paper)]" style={{ backgroundColor: t.bg }} />
                              <span className="w-2.5 h-2.5 rounded-full border border-[var(--border-paper)]" style={{ backgroundColor: t.card }} />
                            </span>
                            <span className="truncate">{t.label}</span>
                          </span>
                          {active && <Check className="w-3.5 h-3.5 text-ink-primary flex-shrink-0" />}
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
            className="p-1.5 xl:p-2 rounded-full border border-[var(--border-paper)] bg-paper-card text-ink-secondary hover:text-[var(--gold-ink)] transition-colors"
          >
            {isDark ? <Sun className="w-4 h-4 text-[var(--gold-ink)]" /> : <Moon className="w-4 h-4 text-ink-secondary" />}
          </button>

          {onOpenEmailReportSettings && (
            <button
              type="button"
              onClick={onOpenEmailReportSettings}
              title={isEmailReportEnabled ? 'Monthly Email Reports Active (Click to manage)' : 'Monthly Email Reports (Disabled)'}
              className={`p-1.5 xl:p-2 rounded-full border transition-colors relative ${
                isEmailReportEnabled
                  ? 'border-emerald-500/50 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/20'
                  : 'border-[var(--border-paper)] bg-paper-card text-ink-muted hover:text-ink-primary'
              }`}
            >
              <Mail className="w-4 h-4" />
              {isEmailReportEnabled && (
                <span className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-emerald-500 shadow-[0_0_6px_rgba(16,185,129,0.8)]" />
              )}
            </button>
          )}

          {isWinDesktop && (
            <button
              type="button"
              onClick={() => setDesktopWallpaperOpen(true)}
              title="Desktop Wallpaper"
              aria-label="Desktop Wallpaper"
              className="p-1.5 xl:p-2 rounded-full border border-[var(--border-paper)] bg-paper-card text-ink-secondary hover:text-[var(--gold-ink)] transition-colors"
            >
              <Wallpaper className="w-4 h-4" />
            </button>
          )}

          {onOpenSecuritySettings && (
            <button
              type="button"
              onClick={onOpenSecuritySettings}
              title={isSecurityEnabled ? 'Passcode Lock Active (Click to manage)' : 'Passcode Lock Disabled (Click to enable)'}
              className={`p-1.5 xl:p-2 rounded-full border transition-colors relative ${
                isSecurityEnabled
                  ? 'border-[#D2AF26]/50 bg-[#D2AF26]/10 text-[var(--gold-ink)] hover:bg-[#D2AF26]/20'
                  : 'border-[var(--border-paper)] bg-paper-card text-ink-muted hover:text-ink-primary'
              }`}
            >
              <Lock className="w-4 h-4" />
              {isSecurityEnabled && (
                <span className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-[#D2AF26] shadow-[0_0_6px_rgba(210,175,38,0.8)]" />
              )}
            </button>
          )}

          <div className="h-5 w-px bg-paper-track mx-0.5 xl:mx-1" />

          {/* User Account Popover */}
          <div className="relative">
            {user.isGuest ? (
              <button
                type="button"
                onClick={onOpenAuth}
                className="flex items-center gap-1.5 px-2.5 xl:px-3.5 py-1.5 text-xs font-sans font-semibold rounded-full border border-[var(--border-paper)] bg-paper-inset hover:bg-paper-hover text-ink-primary transition-all active:scale-95 shadow-sm whitespace-nowrap flex-shrink-0"
              >
                <User className="w-3.5 h-3.5 text-ink-muted" />
                <span>Sign In</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setIsProfileMenuOpen(!isProfileMenuOpen)}
                className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-paper-inset hover:bg-paper-hover border border-[var(--border-paper)] text-xs transition-all cursor-pointer"
                title="Account Settings"
                aria-expanded={isProfileMenuOpen}
              >
                {user.isAdmin && <ShieldCheck className="w-3 h-3 text-[var(--category-sleep-ink)] flex-shrink-0" />}
                <span className="font-sans font-medium text-ink-primary max-w-[120px] truncate">
                  {user.username}
                </span>
                <span className="text-sm text-ink-muted">▼</span>
              </button>
            )}

            {/* Profile Dropdown Card */}
            {isProfileMenuOpen && !user.isGuest && (
              <>
                <div
                  className="fixed inset-0 z-40"
                  onClick={() => setIsProfileMenuOpen(false)}
                />
                <div className="absolute right-0 top-full mt-2 w-64 xl:max-h-[calc(100dvh-5rem)] xl:overflow-y-auto p-3 bg-paper-card border border-[var(--border-paper)] rounded-2xl shadow-xl z-50 animate-in fade-in zoom-in-95 duration-100 space-y-3">
                  <div className="flex items-center gap-2.5 pb-2.5 border-b border-[var(--border-paper-inner)]">
                    <div className="w-8 h-8 rounded-full bg-sky-500/10 text-[var(--category-sleep-ink)] flex items-center justify-center font-bold text-xs">
                      {user.username.slice(0, 2).toUpperCase()}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="font-sans font-bold text-xs text-ink-primary truncate">
                        {user.username}
                      </p>
                      {user.email && (
                        <p className="text-[11px] text-ink-muted font-mono truncate" title={user.email}>
                          {user.email}
                        </p>
                      )}
                      <p className="text-[10px] text-ink-muted font-mono truncate" title={user.id}>
                        ID: {user.id.length > 14 ? `${user.id.slice(0, 8)}…${user.id.slice(-4)}` : user.id}
                      </p>
                      <p className={`text-xs font-mono ${
                        !user.isCloud
                          ? 'text-ink-muted'
                          : syncStatus === 'pending'
                          ? 'text-amber-600 dark:text-amber-400'
                          : syncStatus === 'syncing'
                          ? 'text-sky-600 dark:text-sky-400'
                          : 'text-emerald-600 dark:text-emerald-400'
                      }`}>
                        {!user.isCloud
                          ? '● Local Only'
                          : syncStatus === 'pending'
                          ? '● Sync Pending'
                          : syncStatus === 'syncing'
                          ? '● Syncing…'
                          : syncStatus === 'synced'
                          ? '● Cloud Synced'
                          : '● Cloud Ready'}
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
                      className="w-full px-3 py-2 text-left text-xs font-sans rounded-xl hover:bg-paper-hover text-ink-secondary flex items-center gap-2 transition-colors"
                    >
                      <User className="w-3.5 h-3.5 text-ink-muted" />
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

      {/* ================= MOBILE RESPONSIVE HEADER (< xl / 1080px) ================= */}
      <div className="mobile-nav xl:hidden flex flex-col w-full">
        {/* Mobile Top Bar: Logo + TIME + Essential Controls */}
        <div className="h-14 px-3 flex items-center justify-between border-b border-[var(--border-paper)]">
          {/* Logo & TIME */}
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 flex items-center justify-center flex-shrink-0">
              <TimeLogo
                className="h-8 w-8 text-[var(--ink-primary)]"
                label="TIME Logo"
              />
            </div>
            <span className="font-serif font-black text-xl tracking-[0.14em] brand-wordmark block leading-none">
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
              className="p-2 rounded-full border border-[var(--border-paper)] bg-paper-card text-ink-secondary hover:bg-paper-hover transition-colors"
            >
              {isDark ? <Sun className="w-4 h-4 text-[var(--gold-ink)]" /> : <Moon className="w-4 h-4 text-ink-secondary" />}
            </button>

            {/* Sound Toggle */}
            <button
              type="button"
              onClick={toggleSound}
              title="Toggle Sound"
              className="p-2 rounded-full border border-[var(--border-paper)] bg-paper-card text-ink-secondary hover:bg-paper-hover transition-colors"
            >
              {isMuted ? <VolumeX className="w-4 h-4 text-ink-muted" /> : <Volume2 className="w-4 h-4 text-ink-secondary" />}
            </button>

            {/* Auth Pill */}
            {user.isGuest ? (
              <button
                type="button"
                onClick={onOpenAuth}
                className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-sans font-semibold rounded-full border border-[var(--border-paper)] bg-paper-inset text-ink-primary"
              >
                <User className="w-3.5 h-3.5 text-ink-muted" />
                <span>Sign In</span>
              </button>
            ) : (
              <span className="px-2.5 py-1 rounded-full bg-paper-inset border border-[var(--border-paper)] text-xs font-sans font-semibold text-ink-primary max-w-[90px] truncate">
                {user.username}
              </span>
            )}

            {/* Overflow Menu (3-dots) */}
            <div className="relative" ref={mobileMenuRef}>
              <button
                type="button"
                onClick={() => setIsMobileMenuOpen((prev) => !prev)}
                className="p-2 rounded-full border border-[var(--border-paper)] bg-paper-card text-ink-secondary hover:bg-paper-hover transition-colors"
                aria-expanded={isMobileMenuOpen}
                title="More Options"
              >
                <Ellipsis className="w-4 h-4" />
              </button>

              {isMobileMenuOpen && (
                <>
                  <div className="absolute right-0 top-full mt-1.5 w-60 max-w-[calc(100vw-2rem)] max-h-[75dvh] overflow-y-auto py-1.5 bg-paper-card border border-[var(--border-paper)] rounded-xl shadow-xl z-50 animate-in fade-in zoom-in-95 duration-100">
                    {!user.isGuest && (
                      <div className="px-3 py-1.5 border-b border-[var(--border-paper)] space-y-0.5">
                        <p className="text-xs font-sans font-semibold text-ink-primary truncate">{user.username}</p>
                        {user.email && (
                          <p className="text-[10px] font-mono text-ink-muted truncate" title={user.email}>{user.email}</p>
                        )}
                        <p className="text-[10px] font-mono text-ink-muted truncate" title={user.id}>
                          ID: {user.id.length > 14 ? `${user.id.slice(0, 8)}…${user.id.slice(-4)}` : user.id}
                        </p>
                        <p className={`text-[10px] font-mono ${
                          !user.isCloud
                            ? 'text-ink-muted'
                            : syncStatus === 'pending'
                            ? 'text-amber-600 dark:text-amber-400'
                            : syncStatus === 'syncing'
                            ? 'text-sky-600 dark:text-sky-400'
                            : 'text-emerald-600 dark:text-emerald-400'
                        }`}>
                          {!user.isCloud
                            ? '● Local Only'
                            : syncStatus === 'pending'
                            ? '● Sync Pending'
                            : syncStatus === 'syncing'
                            ? '● Syncing…'
                            : syncStatus === 'synced'
                            ? '● Cloud Synced'
                            : '● Cloud Ready'}
                        </p>
                      </div>
                    )}
                    {/* Theme Picker (All 7 Light + 12 Dark themes) */}
                    <div className="px-3 py-1.5 border-b border-[var(--border-paper)]">
                      <div className="flex items-center justify-between mb-1.5">
                        <span className="text-[10px] font-mono uppercase tracking-wider font-semibold text-ink-muted">
                          {isDark ? 'Dark Themes (12)' : 'Light Themes (7)'}
                        </span>
                        <button
                          type="button"
                          onClick={() => toggleTheme()}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-sans font-semibold border border-[var(--border-paper)] bg-paper-inset text-ink-secondary"
                        >
                          {isDark ? <Sun className="w-3 h-3 text-[var(--gold-ink)]" /> : <Moon className="w-3 h-3 text-[var(--category-fitness-ink)]" />}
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
                                  ? 'bg-paper-inset font-semibold text-ink-primary'
                                  : 'hover:bg-paper-hover text-ink-secondary'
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
                              {isSelected && <Check className="w-3.5 h-3.5 text-[var(--gold-ink)] flex-shrink-0" />}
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
                        className="w-full px-3.5 py-2 text-left text-xs font-sans flex items-center gap-2.5 hover:bg-paper-hover text-ink-secondary"
                      >
                        <FileDown className="w-4 h-4 text-[var(--category-prod-ink)]" />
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
                        className="w-full px-3.5 py-2 text-left text-xs font-sans flex items-center gap-2.5 hover:bg-paper-hover text-ink-secondary"
                      >
                        <Mail className="w-4 h-4 text-[var(--category-prod-ink)]" />
                        <span>Monthly Email Reports</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setIsMobileMenuOpen(false);
                        setWallpaperOpen(true);
                      }}
                      className="w-full px-3.5 py-2 text-left text-xs font-sans flex items-center gap-2.5 hover:bg-paper-hover disabled:opacity-40 text-ink-secondary"
                    >
                      <Wallpaper className="w-4 h-4 text-[var(--gold-ink)]" />
                      Wallpaper
                    </button>
                    {onOpenSecuritySettings && (
                      <button
                        type="button"
                        onClick={() => {
                          onOpenSecuritySettings();
                          setIsMobileMenuOpen(false);
                        }}
                        className="w-full px-3.5 py-2 text-left text-xs font-sans flex items-center gap-2.5 hover:bg-paper-hover text-ink-secondary"
                      >
                        <Lock className="w-4 h-4 text-[var(--gold-ink)]" />
                        <span>Security & Passcode</span>
                      </button>
                    )}
                  </div>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Mobile App Switcher */}
        <div className="px-2.5 py-1 bg-paper-inset border-b border-[var(--border-paper-inner)]">
          <div role="group" aria-label="Main views" className="grid grid-cols-3 p-0.5 rounded-xl bg-paper-track border border-[var(--border-paper)]">
            <button
              type="button"
              onClick={() => onSwitchAppMode('radial')}
              aria-pressed={appMode === 'radial'}
              className={`flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-xs font-sans transition-all ${
                appMode === 'radial'
                  ? 'bg-[var(--gold-paper)] text-ink-primary shadow-sm font-bold'
                  : 'text-ink-muted font-medium'
              }`}
            >
              <CalendarCheck className="w-4 h-4" aria-hidden="true" />
              <span>Habits</span>
            </button>

            <button
              type="button"
              onClick={() => onSwitchAppMode('flow')}
              aria-pressed={appMode === 'flow'}
              className={`flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-xs font-sans transition-all ${
                appMode === 'flow'
                  ? 'focus-nav-active shadow-sm font-bold'
                  : 'text-ink-muted font-medium'
              }`}
            >
              <Clock className="w-4 h-4" aria-hidden="true" />
              <span>Flow</span>
            </button>

            <button
              type="button"
              onClick={() => onSwitchAppMode('analytics')}
              aria-pressed={appMode === 'analytics'}
              className={`flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-xs font-sans transition-all ${
                appMode === 'analytics'
                  ? 'analytics-nav-active shadow-sm font-bold'
                  : 'text-ink-muted font-medium'
              }`}
            >
              <ChartNoAxesColumn className="w-4 h-4" aria-hidden="true" />
              <span>Stats</span>
            </button>
          </div>
        </div>

        {/* Mobile Bottom Bar: Mode-Specific Sub-Navigation */}
        {appMode === 'radial' ? (
          <div className="px-2.5 py-1 flex items-center justify-between bg-paper-inset">
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={handlePrevMonth}
                aria-label="Previous Month"
                className="p-1 rounded-lg text-ink-secondary hover:bg-paper-hover"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>

              <div className="flex items-center gap-1 px-1">
                <select
                  value={currentMonthIndex}
                  onChange={(e) => onChangeMonth(currentYear, parseInt(e.target.value, 10))}
                  className="bg-transparent font-serif font-bold text-sm text-ink-primary cursor-pointer focus:outline-none"
                >
                  {MONTH_NAMES.map((name, idx) => (
                    <option key={name} value={idx} className="bg-paper-card text-ink-primary">
                      {name}
                    </option>
                  ))}
                </select>

                <select
                  value={currentYear}
                  onChange={(e) => onChangeMonth(parseInt(e.target.value, 10), currentMonthIndex)}
                  className="bg-transparent font-sans text-xs font-semibold text-ink-secondary cursor-pointer focus:outline-none"
                >
                  {YEARS.map((y) => (
                    <option key={y} value={y} className="bg-paper-card text-ink-primary">
                      {y}
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="button"
                onClick={handleNextMonth}
                aria-label="Next Month"
                className="p-1 rounded-lg text-ink-secondary hover:bg-paper-hover"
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
                  : 'bg-paper-card text-ink-secondary border border-[var(--border-paper)]'
              }`}
            >
              <span className={`w-1.5 h-1.5 rounded-full ${isCurrentMonthNow ? 'bg-sky-500' : 'bg-[var(--ink-muted)]'}`} />
              Today
            </button>
          </div>
        ) : null}
      </div>
      {/* ================= HIGH-SECURITY LOGOUT CONFIRMATION MODAL ================= */}
      {isLogoutModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="w-full max-w-sm rounded-3xl p-6 bg-paper-card border border-[var(--border-paper)] shadow-2xl space-y-4 animate-in zoom-in-95 duration-150">
            <div className="flex items-center gap-3 pb-3 border-b border-[var(--border-paper-inner)]">
              <div className="p-2.5 rounded-2xl bg-red-500/10 text-red-600 dark:text-red-400 border border-red-500/20">
                <LogOut className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-serif font-bold text-base text-ink-primary dark:text-ink-darkprimary leading-tight">
                  Confirm Sign Out
                </h3>
                <p className="text-sm text-ink-muted font-sans">
                  Account: <span className="font-semibold text-ink-primary">{user.username}</span>
                </p>
              </div>
            </div>

            <p className="text-xs text-ink-secondary font-sans leading-relaxed">
              To prevent accidental logout, please type <span className="font-mono font-bold text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/40 px-1.5 py-0.5 rounded border border-red-200 dark:border-red-900/50">LOGOUT</span> below to confirm.
            </p>

            <div>
              <input
                type="text"
                autoFocus
                value={logoutInput}
                onChange={(e) => setLogoutInput(e.target.value)}
                placeholder='Type "LOGOUT"'
                className="w-full px-3.5 py-2 text-xs font-mono font-bold tracking-wider rounded-xl border border-[var(--border-paper)] bg-paper-inset text-ink-primary focus:outline-none focus:ring-2 focus:ring-red-500/30 focus:border-red-500 uppercase transition-all"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setIsLogoutModalOpen(false);
                  setLogoutInput('');
                }}
                className="px-4 py-2 text-xs font-sans font-semibold rounded-xl text-ink-secondary hover:bg-paper-hover transition-colors"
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
      {wallpaperOpen && <LockScreenWallpaperSection onClose={() => setWallpaperOpen(false)} />}
      {isWinDesktop && desktopWallpaperOpen && (
        <DesktopWallpaperModal onClose={() => setDesktopWallpaperOpen(false)} />
      )}
    </header>
  );
};
