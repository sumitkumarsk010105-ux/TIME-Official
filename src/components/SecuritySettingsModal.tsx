import React, { useState } from 'react';
import { X, Lock, Unlock, KeyRound, ShieldCheck, Check, AlertCircle } from 'lucide-react';
import { useModalKeyboard } from '../utils/useModalKeyboard';

export interface SecurityConfig {
  enabled: boolean;
  pin: string;
  hint?: string;
}

interface SecuritySettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  config: SecurityConfig;
  onSaveConfig: (newConfig: SecurityConfig) => void;
  onLockNow: () => void;
  onOpenDataSettings: () => void;
}

export const SecuritySettingsModal: React.FC<SecuritySettingsModalProps> = ({
  isOpen,
  onClose,
  config,
  onSaveConfig,
  onLockNow,
  onOpenDataSettings,
}) => {
  const [isEnabled, setIsEnabled] = useState(config.enabled);
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [currentPinCheck, setCurrentPinCheck] = useState('');
  const [hint, setHint] = useState(config.hint || '');
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useModalKeyboard(isOpen, onClose);

  if (!isOpen) return null;

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);

    // If turning OFF security
    if (!isEnabled) {
      if (config.enabled) {
        if (currentPinCheck !== config.pin) {
          setError('Please enter your current passcode to disable security.');
          return;
        }
      }
      onSaveConfig({
        enabled: false,
        pin: config.pin, // retain for easy re-enabling
        hint: hint.trim(),
      });
      setSuccessMsg('Passcode lock disabled successfully.');
      setTimeout(onClose, 800);
      return;
    }

    // If enabling or updating passcode
    if (!config.enabled || newPin) {
      if (newPin.length < 4) {
        setError('Passcode must be at least 4 digits.');
        return;
      }
      if (!/^\d+$/.test(newPin)) {
        setError('Passcode must contain numbers only.');
        return;
      }
      if (newPin !== confirmPin) {
        setError('Passcodes do not match.');
        return;
      }

      onSaveConfig({
        enabled: true,
        pin: newPin,
        hint: hint.trim(),
      });
      setSuccessMsg('Passcode saved & Security Lock enabled!');
      setTimeout(onClose, 800);
    } else {
      // Just re-enabled with existing pin
      onSaveConfig({
        enabled: true,
        pin: config.pin,
        hint: hint.trim(),
      });
      setSuccessMsg('Security Lock enabled!');
      setTimeout(onClose, 800);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-sm flex flex-col bg-paper-card dark:bg-paper-darkcard rounded-2xl shadow-2xl border border-zinc-200 dark:border-zinc-800 text-ink-primary dark:text-ink-darkprimary overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 bg-stone-50/50 dark:bg-zinc-900/40">
          <div className="flex items-center gap-2">
            <Lock className="w-4 h-4 text-[#D2AF26]" />
            <h3 className="font-serif font-bold text-base">App Security Lock</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-stone-400 hover:text-stone-600 dark:hover:text-stone-200 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSave} className="p-5 space-y-4 text-xs font-sans">
          {/* Main Toggle */}
          <div className="flex items-center justify-between p-3 rounded-xl bg-stone-100/60 dark:bg-zinc-900/60 border border-stone-200/80 dark:border-zinc-800">
            <div className="space-y-0.5 pr-2">
              <span className="font-semibold text-stone-900 dark:text-stone-100 flex items-center gap-1.5">
                {isEnabled ? <Lock className="w-3.5 h-3.5 text-[#D2AF26]" /> : <Unlock className="w-3.5 h-3.5 text-stone-400" />}
                Require Passcode on Launch
              </span>
              <p className="text-[11px] text-stone-500 dark:text-stone-400">
                {isEnabled ? 'App will ask for passcode whenever opened.' : 'App opens directly without passcode.'}
              </p>
            </div>
            <label className="relative inline-flex items-center cursor-pointer flex-shrink-0">
              <input
                type="checkbox"
                checked={isEnabled}
                onChange={(e) => {
                  setIsEnabled(e.target.checked);
                  setError(null);
                }}
                className="sr-only peer"
              />
              <div className="w-10 h-5 bg-stone-300 peer-focus:outline-none rounded-full peer dark:bg-zinc-800 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-stone-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-[#D2AF26]"></div>
            </label>
          </div>
          <p className="text-[11px] text-stone-500 dark:text-stone-400 leading-relaxed">
            Privacy note: This passcode locks the on-screen interface against casual access and is not cryptographic browser storage encryption.
          </p>

          {/* If Turning OFF and previously had a PIN -> verify current PIN */}
          {!isEnabled && config.enabled && (
            <div className="space-y-1.5 pt-1 animate-in fade-in duration-150">
              <label className="font-semibold text-stone-700 dark:text-stone-300">
                Enter Current Passcode to Turn OFF:
              </label>
              <input
                type="password"
                maxLength={8}
                value={currentPinCheck}
                onChange={(e) => setCurrentPinCheck(e.target.value)}
                placeholder="Current Passcode"
                className="w-full px-3 py-2 text-center text-sm font-mono tracking-widest rounded-lg border border-stone-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 focus:outline-none focus:ring-1 focus:ring-[#D2AF26]"
              />
            </div>
          )}

          {/* If Enabling or Changing PIN */}
          {isEnabled && (!config.enabled || !config.pin || isEnabled) && (
            <div className="space-y-3 pt-1 animate-in fade-in duration-150">
              <div className="space-y-1">
                <label className="font-semibold text-stone-700 dark:text-stone-300">
                  {config.enabled && config.pin ? 'New Passcode (Leave blank to keep current):' : 'Set 4-Digit Passcode:'}
                </label>
                <input
                  type="password"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  maxLength={8}
                  value={newPin}
                  onChange={(e) => setNewPin(e.target.value.replace(/\D/g, ''))}
                  placeholder={config.enabled && config.pin ? '•••• (Unchanged)' : 'Enter 4-8 digits'}
                  className="w-full px-3 py-2 text-center text-sm font-mono tracking-widest rounded-lg border border-stone-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 focus:outline-none focus:ring-1 focus:ring-[#D2AF26]"
                />
              </div>

              {newPin.length > 0 && (
                <div className="space-y-1">
                  <label className="font-semibold text-stone-700 dark:text-stone-300">
                    Confirm Passcode:
                  </label>
                  <input
                    type="password"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    maxLength={8}
                    value={confirmPin}
                    onChange={(e) => setConfirmPin(e.target.value.replace(/\D/g, ''))}
                    placeholder="Repeat passcode"
                    className="w-full px-3 py-2 text-center text-sm font-mono tracking-widest rounded-lg border border-stone-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 focus:outline-none focus:ring-1 focus:ring-[#D2AF26]"
                  />
                </div>
              )}

              <div className="space-y-1">
                <label className="text-stone-500 dark:text-stone-400">
                  Passcode Hint (Optional):
                </label>
                <input
                  type="text"
                  maxLength={30}
                  value={hint}
                  onChange={(e) => setHint(e.target.value)}
                  placeholder="e.g. Birth year or ATM pin"
                  className="w-full px-3 py-1.5 text-xs rounded-lg border border-stone-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 focus:outline-none focus:ring-1 focus:ring-[#D2AF26]"
                />
              </div>
            </div>
          )}

          {/* Feedback messages */}
          {error && (
            <div className="p-2.5 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-500 text-xs flex items-center gap-1.5 animate-in fade-in">
              <AlertCircle className="w-3.5 h-3.5 flex-shrink-0" />
              <span>{error}</span>
            </div>
          )}
          {successMsg && (
            <div className="p-2.5 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 text-xs flex items-center gap-1.5 animate-in fade-in">
              <Check className="w-3.5 h-3.5 flex-shrink-0" />
              <span>{successMsg}</span>
            </div>
          )}

          {/* Actions */}
          <button type="button" onClick={onOpenDataSettings}
            className="w-full rounded-xl border border-[var(--border-paper)] px-3 py-2 text-left text-xs font-semibold text-ink-primary hover:bg-paper-light">
            Backup &amp; Restore and Daily Targets
          </button>
          <div className="pt-2 flex items-center justify-between gap-2 border-t border-stone-200 dark:border-zinc-800">
            {config.enabled && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onLockNow();
                }}
                className="px-3 py-2 text-xs font-semibold rounded-xl text-[#D2AF26] dark:text-[#D2AF26] hover:bg-[#D2AF26]/10 dark:hover:bg-[#D2AF26]/15 border border-[#D2AF26]/30 transition-colors flex items-center gap-1"
              >
                <Lock className="w-3.5 h-3.5" />
                <span>Lock Now</span>
              </button>
            )}

            <div className="flex items-center gap-2 ml-auto">
              <button
                type="button"
                onClick={onClose}
                className="px-3 py-2 text-xs font-medium text-stone-500 hover:text-stone-800 dark:hover:text-stone-200"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold rounded-xl bg-stone-900 hover:bg-stone-800 text-stone-50 dark:bg-stone-100 dark:hover:bg-white dark:text-stone-900 transition-all shadow-sm active:scale-95"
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
