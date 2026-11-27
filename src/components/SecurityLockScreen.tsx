import React, { useState, useEffect } from 'react';
import { Lock, Delete, ShieldAlert, Sparkles, KeyRound } from 'lucide-react';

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
      } else if (e.key === 'Backspace') {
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
    <div className="fixed inset-0 z-[100] flex flex-col items-center justify-center p-4 bg-[#09090b] text-stone-100 select-none animate-in fade-in duration-200">
      {/* Subtle luxury ambient backlight */}
      <div className="absolute w-72 h-72 rounded-full bg-[#D2AF26]/5 blur-3xl pointer-events-none" />

      <div className="relative w-full max-w-xs flex flex-col items-center text-center space-y-6">
        {/* Brand Icon & Logo - Clean Floating Silhouette without any box */}
        <div className="flex flex-col items-center space-y-2">
          <div className="relative flex items-center justify-center">
            <img
              src="/logo.png?v=108"
              alt="TIME Logo"
              className="w-14 h-14 object-contain drop-shadow-[0_2px_12px_rgba(210,175,38,0.35)]"
            />
          </div>
          <h1 className="font-serif font-black text-2xl tracking-[0.16em] text-[#D2AF26] uppercase">
            TIME
          </h1>
          <p className="text-xs font-mono uppercase tracking-widest text-stone-400 flex items-center gap-1.5">
            <Lock className="w-3.5 h-3.5 text-[#D2AF26]" />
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
                  ? 'bg-[#D2AF26] border-[#D2AF26] shadow-[0_0_12px_rgba(210,175,38,0.5)] scale-110'
                  : error
                  ? 'border-rose-500 bg-rose-500/20 animate-shake'
                  : 'border-stone-700 bg-stone-900/80'
              }`}
            />
          ))}
        </div>

        {/* Error Feedback */}
        {error && (
          <p className="text-xs font-sans font-medium text-rose-400 animate-in fade-in duration-150 flex items-center gap-1">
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
              className="h-14 rounded-full bg-stone-900/90 hover:bg-stone-800 active:bg-[#D2AF26]/20 border border-stone-800/80 active:border-[#D2AF26]/60 font-mono text-xl font-medium text-stone-100 transition-all active:scale-95 shadow-sm"
            >
              {digit}
            </button>
          ))}
          <button
            type="button"
            onClick={handleClear}
            className="h-14 rounded-full font-mono text-xs font-semibold text-stone-400 hover:text-stone-200 transition-colors uppercase tracking-wider"
          >
            Clear
          </button>
          <button
            type="button"
            onClick={() => handleKeyPress('0')}
            className="h-14 rounded-full bg-stone-900/90 hover:bg-stone-800 active:bg-[#D2AF26]/20 border border-stone-800/80 active:border-[#D2AF26]/60 font-mono text-xl font-medium text-stone-100 transition-all active:scale-95 shadow-sm"
          >
            0
          </button>
          <button
            type="button"
            onClick={handleDelete}
            className="h-14 rounded-full flex items-center justify-center text-stone-400 hover:text-stone-200 transition-colors active:scale-95"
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
                className="text-[11px] font-sans text-stone-500 hover:text-stone-300 underline underline-offset-2 transition-colors"
              >
                Forgot passcode? View Hint
              </button>
            ) : (
              <p className="text-xs font-mono text-[#D2AF26] bg-[#D2AF26]/10 border border-[#D2AF26]/25 px-3 py-1.5 rounded-lg">
                Hint: {hint}
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
