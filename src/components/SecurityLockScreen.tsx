import React, { useState, useEffect } from 'react';
import { Lock, Delete, ShieldAlert } from 'lucide-react';

const digitButtonClassName = `h-14 rounded-full border border-[var(--border-paper)]
  bg-[var(--card-paper)] text-[var(--ink-primary)] font-mono text-xl font-medium shadow-sm
  hover:bg-[color-mix(in_srgb,var(--gilt-accent)_15%,var(--card-paper))]
  active:bg-[color-mix(in_srgb,var(--gilt-accent)_25%,var(--card-paper))]
  hover:border-[var(--gilt-accent)] active:border-[var(--gilt-accent)] transition-all active:scale-95`;

interface SecurityLockScreenProps {
  storedPin: string;
  hint?: string;
  onUnlock: () => void;
}

export const SecurityLockScreen: React.FC<SecurityLockScreenProps> = ({
  storedPin,
  hint,
  onUnlock,
}) => {
  const [enteredPin, setEnteredPin] = useState('');
  const [error, setError] = useState(false);
  const [showHint, setShowHint] = useState(false);

  const handleKeyPress = (num: string) => {
    if (enteredPin.length < 8) {
      const next = enteredPin + num;
      setEnteredPin(next);
      setError(false);
      // Auto-unlock if matching stored pin
      if (next === storedPin) {
        setTimeout(onUnlock, 150);
      }
    }
  };

  const handleDelete = () => {
    setEnteredPin((prev) => prev.slice(0, -1));
    setError(false);
  };

  const handleClear = () => {
    setEnteredPin('');
    setError(false);
  };

  const handleVerify = () => {
    if (enteredPin === storedPin) {
      onUnlock();
    } else {
      setError(true);
      setEnteredPin('');
    }
  };

  // Physical keyboard listener
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (/^[0-9]$/.test(e.key)) {
        handleKeyPress(e.key);
      } else if (e.key === 'Backspace' || e.key === 'Delete') {
        e.preventDefault();
        handleDelete();
      } else if (e.key === 'Enter') {
        handleVerify();
      } else if (e.key === 'Escape') {
        handleClear();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [enteredPin, storedPin]);

  return (
    <div
      className="fixed inset-0 z-[100] flex flex-col items-center justify-center p-4 bg-[var(--bg-paper)] text-[var(--ink-primary)] select-none animate-in fade-in duration-200 transition-colors"
      style={{ backgroundImage: 'var(--paper-background-image)' }}
    >
      <div className="relative w-full max-w-xs flex flex-col items-center text-center space-y-6">
        {/* Brand Icon & Logo matching Header */}
        <div className="flex flex-col items-center space-y-2.5">
          <div className="relative h-14 w-14 rounded-none bg-[var(--card-paper)] flex items-center justify-center flex-shrink-0 shadow-md border border-[var(--border-paper)] overflow-hidden">
            <img
              src="/time-clock.svg"
              alt="TIME Logo"
              className="time-brand-mark h-12 w-12 object-contain"
            />
          </div>
          <h1 className="font-serif font-black text-2xl tracking-[0.18em] text-[var(--gilt-accent)] uppercase">
            TIME
          </h1>
          <p className="text-xs font-mono uppercase tracking-widest text-[var(--ink-secondary)] flex items-center gap-1.5">
            <Lock className="w-3.5 h-3.5 text-[var(--gilt-accent)]" />
            <span>App Locked · Enter Passcode</span>
          </p>
        </div>

        {/* PIN Indicators */}
        <div className="flex items-center justify-center gap-3.5 py-2">
          {Array.from({ length: Math.max(4, storedPin.length) }).map((_, i) => (
            <div
              key={i}
              className={`w-3.5 h-3.5 rounded-full border transition-all duration-150 ${
                i < enteredPin.length
                  ? 'bg-[var(--gilt-accent)] border-[var(--gilt-accent)] shadow-[0_0_12px_color-mix(in_srgb,var(--gilt-accent)_50%,transparent)] scale-110'
                  : error
                  ? 'border-rose-500 bg-rose-500/20 animate-shake'
                  : 'border-[var(--border-paper)] bg-[var(--card-paper)] shadow-inner'
              }`}
            />
          ))}
        </div>

        {/* Error Feedback */}
        {error && (
          <p className="text-xs font-sans font-medium text-rose-600 dark:text-rose-400 animate-in fade-in duration-150 flex items-center gap-1">
            <ShieldAlert className="w-3.5 h-3.5" />
            Incorrect passcode. Please try again.
          </p>
        )}

        {/* Keypad */}
        <div className="grid grid-cols-3 gap-3 w-full max-w-[240px] pt-2">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
            <button
              key={digit}
              type="button"
              onClick={() => handleKeyPress(digit)}
              className={digitButtonClassName}
            >
              {digit}
            </button>
          ))}
          <button
            type="button"
            onClick={handleClear}
            className="h-14 rounded-full font-mono text-xs font-semibold text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] transition-colors uppercase tracking-wider"
          >
            Clear
          </button>
          <button
            type="button"
            onClick={() => handleKeyPress('0')}
            className={digitButtonClassName}
          >
            0
          </button>
          <button
            type="button"
            onClick={handleDelete}
            className="h-14 rounded-full flex items-center justify-center text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] transition-colors active:scale-95"
            title="Delete digit"
          >
            <Delete className="w-5 h-5" />
          </button>
        </div>

        {/* Optional Hint Fallback */}
        {hint && (
          <div className="pt-2">
            {!showHint ? (
              <button
                type="button"
                onClick={() => setShowHint(true)}
                className="text-[11px] font-sans text-[var(--ink-muted)] hover:text-[var(--ink-primary)] underline underline-offset-2 transition-colors"
              >
                Forgot passcode? View Hint
              </button>
            ) : (
              <p className="text-xs font-mono text-[var(--gilt-accent)] bg-[color-mix(in_srgb,var(--gilt-accent)_12%,transparent)] border border-[color-mix(in_srgb,var(--gilt-accent)_30%,transparent)] px-3 py-1.5 rounded-lg">
                Hint: {hint}
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
