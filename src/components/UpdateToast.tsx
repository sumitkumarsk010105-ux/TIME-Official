import React from 'react';
import { RefreshCw, Sparkles, X } from 'lucide-react';

interface UpdateToastProps {
  onUpdate: () => void;
  onDismiss: () => void;
}

export const UpdateToast: React.FC<UpdateToastProps> = ({ onUpdate, onDismiss }) => {
  return (
    <div className="fixed left-4 right-4 sm:left-auto sm:right-5 bottom-[max(1.25rem,env(safe-area-inset-bottom))] z-[9999] animate-in fade-in slide-in-from-bottom-5 duration-300">
      <div className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 px-4 py-3 bg-stone-900/95 dark:bg-zinc-900/95 text-stone-100 rounded-2xl shadow-2xl border border-stone-700/80 dark:border-zinc-700/80 backdrop-blur-md">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-[#D2AF26]/20 text-[#D2AF26] flex items-center justify-center flex-shrink-0">
            <Sparkles className="w-4 h-4 animate-pulse" />
          </div>
          <div className="min-w-0">
            <h4 className="text-xs font-bold font-sans text-stone-100 flex items-center gap-1.5">
              New Update Available!
            </h4>
            <p className="text-[11px] text-stone-400 font-sans">
              A fresh update is ready to apply.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1.5 ml-auto flex-shrink-0">
          <button
            type="button"
            onClick={onUpdate}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-[#D2AF26] hover:bg-[#C09E1E] text-stone-950 font-sans font-bold text-xs rounded-xl shadow-md transition-all active:scale-95 whitespace-nowrap"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Update Now</span>
          </button>
          <button
            type="button"
            onClick={onDismiss}
            className="p-1.5 text-stone-400 hover:text-stone-200 rounded-lg hover:bg-stone-800 transition-colors"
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
