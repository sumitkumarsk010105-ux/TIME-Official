import React from 'react';
import { RefreshCw, Sparkles, X } from 'lucide-react';

interface UpdateToastProps {
  onUpdate: () => void;
  onDismiss: () => void;
}

export const UpdateToast: React.FC<UpdateToastProps> = ({ onUpdate, onDismiss }) => {
  return (
    <div className="fixed bottom-5 right-5 z-[9999] animate-in fade-in slide-in-from-bottom-5 duration-300">
      <div className="flex items-center gap-3.5 px-4 py-3 bg-stone-900/95 dark:bg-zinc-900/95 text-stone-100 rounded-2xl shadow-2xl border border-stone-700/80 dark:border-zinc-700/80 backdrop-blur-md">
        <div className="w-8 h-8 rounded-xl bg-amber-500/20 text-amber-400 flex items-center justify-center flex-shrink-0">
          <Sparkles className="w-4 h-4 animate-pulse" />
        </div>
        <div>
          <h4 className="text-xs font-bold font-sans text-stone-100 flex items-center gap-1.5">
            New Update Available!
          </h4>
          <p className="text-[11px] text-stone-400 font-sans">
            A fresh update is ready to apply.
          </p>
        </div>
        <div className="flex items-center gap-1.5 ml-2">
          <button
            type="button"
            onClick={onUpdate}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 text-stone-950 font-sans font-bold text-xs rounded-xl shadow-md transition-all active:scale-95"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Update Now</span>
          </button>
          <button
            type="button"
            onClick={onDismiss}
            className="p-1.5 text-stone-400 hover:text-stone-200 rounded-lg hover:bg-stone-800 transition-colors"
            title="Dismiss"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
