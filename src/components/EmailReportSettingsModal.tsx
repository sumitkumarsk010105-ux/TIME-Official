import React, { useState, useEffect } from 'react';
import {
  X,
  Mail,
  Send,
  CheckCircle2,
  AlertCircle,
  Eye,
  EyeOff,
  CalendarClock,
  FileText,
  Loader2,
  ShieldCheck,
  ExternalLink,
} from 'lucide-react';
import {
  type EmailReportConfig,
  sendMonthlyEmailReport,
  saveEmailReportConfig,
} from '../utils/emailReportService';
import { formatMonthKey, getDaysInMonth } from '../utils/storage';
import { MONTH_NAMES } from '../utils/pdfGenerators';
import { isLocalDesktopRuntime } from '../utils/runtimeEnv';
import { useModalKeyboard } from '../utils/useModalKeyboard';

interface EmailReportSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  config: EmailReportConfig;
  onSaveConfig: (nextConfig: EmailReportConfig) => void;
  currentYear: number;
  currentMonthIndex: number;
  username: string;
}

export const EmailReportSettingsModal: React.FC<EmailReportSettingsModalProps> = ({
  isOpen,
  onClose,
  config,
  onSaveConfig,
  currentYear,
  currentMonthIndex,
  username,
}) => {
  useModalKeyboard(isOpen, onClose);
  const [enabled, setEnabled] = useState(config.enabled);
  const [gmailAddress, setGmailAddress] = useState(config.gmailAddress);
  const [appPassword, setAppPassword] = useState(config.appPassword);
  const [includeHabitPdf, setIncludeHabitPdf] = useState(config.includeHabitPdf);
  const [includeDiaryPdf, setIncludeDiaryPdf] = useState(config.includeDiaryPdf);
  const [showPassword, setShowPassword] = useState(false);

  const [isSendingTest, setIsSendingTest] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setEnabled(config.enabled);
      setGmailAddress(config.gmailAddress);
      setAppPassword(config.appPassword);
      setIncludeHabitPdf(config.includeHabitPdf);
      setIncludeDiaryPdf(config.includeDiaryPdf);
      setError(null);
      setSuccessMsg(null);
    }
  }, [isOpen, config]);

  if (!isOpen) return null;

  const validateFields = (requireCredentials: boolean): string | null => {
    if (!includeHabitPdf && !includeDiaryPdf) {
      return 'Please select at least one PDF report attachment.';
    }
    if (requireCredentials || enabled) {
      const email = gmailAddress.trim();
      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return 'Please enter a valid Gmail address.';
      }
      if (!appPassword.replace(/\s+/g, '') || appPassword.replace(/\s+/g, '').length < 8) {
        return 'Please enter your Gmail App Password.';
      }
    }
    return null;
  };

  const buildDraftConfig = (): EmailReportConfig => {
    const now = new Date();
    const curKey = formatMonthKey(now.getFullYear(), now.getMonth());
    return {
      ...config,
      enabled,
      gmailAddress: gmailAddress.trim(),
      appPassword,
      includeHabitPdf,
      includeDiaryPdf,
      enabledSinceMonthKey: enabled
        ? config.enabledSinceMonthKey || curKey
        : config.enabledSinceMonthKey,
    };
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);

    const validationErr = validateFields(false);
    if (validationErr) {
      setError(validationErr);
      return;
    }

    const saved = saveEmailReportConfig(buildDraftConfig());
    onSaveConfig(saved);
    setSuccessMsg(enabled ? 'Auto monthly email report saved & armed.' : 'Settings saved (Auto-send is OFF).');
    setTimeout(() => {
      onClose();
    }, 650);
  };

  const handleSendTest = async () => {
    setError(null);
    setSuccessMsg(null);

    const validationErr = validateFields(true);
    if (validationErr) {
      setError(validationErr);
      return;
    }

    const draft = buildDraftConfig();
    const savedDraft = saveEmailReportConfig(draft);
    onSaveConfig(savedDraft);

    setIsSendingTest(true);
    try {
      const result = await sendMonthlyEmailReport({
        config: savedDraft,
        year: currentYear,
        monthIndex: currentMonthIndex,
        username,
        isTest: true,
      });

      const updated: EmailReportConfig = {
        ...savedDraft,
        lastSentAt: new Date().toISOString(),
        lastError: undefined,
      };
      saveEmailReportConfig(updated);
      onSaveConfig(updated);
      setSuccessMsg(
        `Test email sent (${result.attachmentCount} PDF${result.attachmentCount > 1 ? 's' : ''}): ${result.filenames.join(', ')}`
      );
    } catch (err: any) {
      const msg = err?.message || 'Failed to send test report.';
      setError(msg);
    } finally {
      setIsSendingTest(false);
    }
  };

  // Compute next end-of-month schedule info
  const now = new Date();
  const daysInThisMonth = getDaysInMonth(now.getFullYear(), now.getMonth());
  const nextScheduleLabel = `${daysInThisMonth} ${MONTH_NAMES[now.getMonth()].slice(0, 3)} ${now.getFullYear()}`;
  const sentKeys = Object.keys(config.sentMonths || {}).sort().reverse();

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-md max-h-[92vh] flex flex-col bg-paper-card dark:bg-paper-darkcard rounded-2xl shadow-2xl border border-zinc-200 dark:border-zinc-800 text-ink-primary dark:text-ink-darkprimary overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 bg-stone-50/50 dark:bg-zinc-900/40 flex-shrink-0">
          <div className="flex items-center gap-2">
            <Mail className="w-4 h-4 text-[#D2AF26]" />
            <h3 className="font-serif font-bold text-base">Monthly Email Reports</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-stone-400 hover:text-stone-600 dark:hover:text-stone-200 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Form Body */}
        <form onSubmit={handleSave} className="flex-1 overflow-y-auto p-5 space-y-4 text-xs font-sans">
          {!isLocalDesktopRuntime() && (
            <div className="p-3 rounded-xl border border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-300 leading-relaxed">
              Direct Gmail SMTP delivery runs only in the local desktop TIME server. In the public browser app, use <strong>Export Report</strong> or <strong>Analytics → Export PDF</strong> to download your PDFs directly offline.
            </div>
          )}
          {/* Main Toggle */}
          <div className="flex items-center justify-between p-3 rounded-xl bg-stone-100/60 dark:bg-zinc-900/60 border border-stone-200/80 dark:border-zinc-800">
            <div className="space-y-0.5 pr-3">
              <span className="font-semibold text-stone-900 dark:text-stone-100 flex items-center gap-1.5">
                <CalendarClock className={`w-3.5 h-3.5 ${enabled ? 'text-[#D2AF26]' : 'text-stone-400'}`} />
                Auto-Send Monthly PDFs
              </span>
              <p className="text-[11px] text-stone-500 dark:text-stone-400">
                {enabled
                  ? `Scheduled for last day of month (${nextScheduleLabel}) with catch-up.`
                  : 'Disabled by default. Turn ON to enable automated monthly emails.'}
              </p>
            </div>
            <label className="relative inline-flex items-center cursor-pointer flex-shrink-0">
              <input
                type="checkbox"
                checked={enabled}
                onChange={(e) => {
                  setEnabled(e.target.checked);
                  setError(null);
                  setSuccessMsg(null);
                }}
                className="sr-only peer"
              />
              <div className="w-10 h-5 bg-stone-300 peer-focus:outline-none rounded-full peer dark:bg-zinc-800 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-stone-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-[#D2AF26]"></div>
            </label>
          </div>

          {/* Gmail Credentials */}
          <div className="space-y-3">
            <div className="space-y-1">
              <label className="font-semibold text-stone-700 dark:text-stone-300 block">
                Gmail Address
              </label>
              <input
                type="email"
                value={gmailAddress}
                onChange={(e) => {
                  setGmailAddress(e.target.value);
                  setError(null);
                }}
                onBlur={() => {
                  const clean = gmailAddress.trim().toLowerCase();
                  if (clean.endsWith('@gmail.com') && clean.length > 10 && !appPassword.trim()) {
                    window.open('https://myaccount.google.com/apppasswords', '_blank', 'noopener,noreferrer');
                  }
                }}
                placeholder="yourname@gmail.com"
                className="w-full px-3 py-2 text-xs rounded-lg border border-stone-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 focus:outline-none focus:ring-1 focus:ring-[#D2AF26]"
              />
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <label className="font-semibold text-stone-700 dark:text-stone-300">
                  Gmail App Password
                </label>
                <a
                  href="https://myaccount.google.com/apppasswords"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[11px] font-semibold text-[#D2AF26] dark:text-[#D2AF26] hover:underline flex items-center gap-1"
                >
                  <span>Get App Password</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={appPassword}
                  onChange={(e) => {
                    setAppPassword(e.target.value);
                    setError(null);
                  }}
                  placeholder="xxxx xxxx xxxx xxxx"
                  className="w-full px-3 py-2 pr-9 text-xs font-mono tracking-wider rounded-lg border border-stone-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 focus:outline-none focus:ring-1 focus:ring-[#D2AF26]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-600 dark:hover:text-stone-200"
                  title={showPassword ? 'Hide App Password' : 'Show App Password'}
                >
                  {showPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                </button>
              </div>
              <p className="text-[10px] text-stone-400 leading-relaxed">
                Stored locally on this device. Spaces are stripped automatically.{' '}
                <a
                  href="https://myaccount.google.com/security"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[#D2AF26] dark:text-[#D2AF26] hover:underline font-medium"
                >
                  Enable 2-Step Verification first ↗
                </a>
              </p>
            </div>
          </div>

          {/* Individual Report Attachment Toggles */}
          <div className="space-y-2 pt-1">
            <span className="font-semibold text-stone-700 dark:text-stone-300 block">
              Included PDF Attachments
            </span>

            {/* Attachment 1: Habit Tracker */}
            <label className="flex items-start gap-2.5 p-2.5 rounded-xl border border-stone-200/80 dark:border-zinc-800 bg-stone-50/50 dark:bg-zinc-900/40 cursor-pointer hover:border-[#D2AF26]/40 transition-colors">
              <input
                type="checkbox"
                checked={includeHabitPdf}
                onChange={(e) => {
                  setIncludeHabitPdf(e.target.checked);
                  setError(null);
                }}
                className="mt-0.5 rounded border-stone-300 text-[#D2AF26] focus:ring-[#D2AF26]"
              />
              <div className="flex-1 min-w-0">
                <div className="font-semibold text-stone-900 dark:text-stone-100 flex items-center gap-1.5">
                  <FileText className="w-3.5 h-3.5 text-sky-500 flex-shrink-0" />
                  <span>Habit Tracker Circular Chart PDF</span>
                </div>
                <p className="text-[11px] text-stone-500 dark:text-stone-400 mt-0.5">
                  Exact PrintableReport dials + daily completion matrix for the month.
                </p>
              </div>
            </label>

            {/* Attachment 2: 24h Time Diary */}
            <label className="flex items-start gap-2.5 p-2.5 rounded-xl border border-stone-200/80 dark:border-zinc-800 bg-stone-50/50 dark:bg-zinc-900/40 cursor-pointer hover:border-[#D2AF26]/40 transition-colors">
              <input
                type="checkbox"
                checked={includeDiaryPdf}
                onChange={(e) => {
                  setIncludeDiaryPdf(e.target.checked);
                  setError(null);
                }}
                className="mt-0.5 rounded border-stone-300 text-[#D2AF26] focus:ring-[#D2AF26]"
              />
              <div className="flex-1 min-w-0">
                <div className="font-semibold text-stone-900 dark:text-stone-100 flex items-center gap-1.5">
                  <FileText className="w-3.5 h-3.5 text-emerald-500 flex-shrink-0" />
                  <span>24h Time Diary Monthly Report PDF</span>
                </div>
                <p className="text-[11px] text-stone-500 dark:text-stone-400 mt-0.5">
                  Full-month category totals, multi-day ledger matrix & timeline entries.
                </p>
              </div>
            </label>
          </div>

          {/* Delivery Tracking Info */}
          <div className="p-2.5 rounded-xl bg-stone-100/50 dark:bg-zinc-900/40 border border-stone-200/70 dark:border-zinc-800 space-y-1.5">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-stone-500 dark:text-stone-400 flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
                Sent History (Duplicate-Protected)
              </span>
              <span className="font-mono text-stone-600 dark:text-stone-300 font-semibold">
                {sentKeys.length > 0 ? sentKeys.slice(0, 3).join(', ') : 'None yet'}
              </span>
            </div>
            {config.lastError && !error && (
              <p className="text-[10px] text-rose-500 truncate" title={config.lastError}>
                Last auto-send error: {config.lastError}
              </p>
            )}
          </div>

          {/* Feedback Banners */}
          {error && (
            <div className="p-2.5 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-500 text-xs flex items-start gap-1.5 animate-in fade-in">
              <AlertCircle className="w-3.5 h-3.5 flex-shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {successMsg && (
            <div className="p-2.5 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 text-xs flex items-start gap-1.5 animate-in fade-in">
              <CheckCircle2 className="w-3.5 h-3.5 flex-shrink-0 mt-0.5" />
              <span>{successMsg}</span>
            </div>
          )}

          {/* Action Buttons */}
          <div className="pt-2 flex flex-col gap-2">
            <button
              type="button"
              disabled={isSendingTest}
              onClick={handleSendTest}
              className="w-full py-2.5 rounded-xl border border-[#D2AF26]/40 bg-[#D2AF26]/10 hover:bg-[#D2AF26]/20 disabled:opacity-60 text-[#D2AF26] dark:text-[#D2AF26] font-semibold flex items-center justify-center gap-1.5 transition-colors"
            >
              {isSendingTest ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Generating & Sending ({MONTH_NAMES[currentMonthIndex].slice(0, 3)} {currentYear})...</span>
                </>
              ) : (
                <>
                  <Send className="w-3.5 h-3.5" />
                  <span>Send Test Report ({MONTH_NAMES[currentMonthIndex].slice(0, 3)} {currentYear})</span>
                </>
              )}
            </button>

            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={onClose}
                className="flex-1 py-2.5 rounded-xl border border-stone-200 dark:border-zinc-800 hover:bg-stone-100 dark:hover:bg-zinc-800 font-semibold transition-colors"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="flex-1 py-2.5 rounded-xl bg-[#D2AF26] hover:bg-[#D2AF26]/90 text-stone-950 font-bold shadow-sm transition-colors"
              >
                Save Settings
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
