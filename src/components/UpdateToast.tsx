import React from 'react';
import { TimeLogo } from './TimeLogo';
import { RefreshCw, X } from 'lucide-react';

interface UpdateToastProps {
  onUpdate: () => void;
  onDismiss: () => void;
}

export const UpdateToast: React.FC<UpdateToastProps> = ({ onUpdate, onDismiss }) => {
  return (
    <div className="fixed left-4 right-4 sm:left-auto sm:right-5 bottom-[max(1.25rem,env(safe-area-inset-bottom))] z-[9999] animate-in fade-in slide-in-from-bottom-5 duration-300">
      <div className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 px-4 py-3 bg-paper-card text-ink-primary rounded-2xl shadow-2xl border border-[var(--border-paper)] backdrop-blur-md">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-[var(--gold-paper)] text-[var(--gold-ink)] flex items-center justify-center flex-shrink-0">
            <TimeLogo className="w-6 h-6 text-ink-primary" decorative />
          </div>
          <div className="min-w-0">
            <h4 className="text-xs font-bold font-sans text-ink-primary flex items-center gap-1.5">
              Update available
            </h4>
            <p className="text-[11px] text-ink-secondary font-sans">
              Refresh to load the latest version.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1.5 ml-auto flex-shrink-0">
          <button
            type="button"
            onClick={onUpdate}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-[var(--gold-paper)] text-[var(--gold-ink)] border border-[var(--gold-border)] hover:border-[var(--gold-ink)] font-sans font-bold text-xs rounded-xl shadow-md transition-all active:scale-95 whitespace-nowrap"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Update Now</span>
          </button>
          <button
            type="button"
            onClick={onDismiss}
            className="p-1.5 text-ink-muted hover:text-ink-primary rounded-lg hover:bg-paper-hover transition-colors"
            title="Dismiss"
            aria-label="Dismiss update notification"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
