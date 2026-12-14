import React from 'react';
import { X, SlidersHorizontal } from 'lucide-react';
import type { DailyTargets } from '../utils/dailyTargets';
import { cloneEmptyTargets } from '../utils/dailyTargets';
import { DailyTargetsEditor } from './DailyTargetsEditor';
import { useModalKeyboard } from '../utils/useModalKeyboard';

interface TargetSetupModalProps {
  isOpen: boolean;
  onSave: (targets: DailyTargets) => void;
  onSkip: () => void;
}

export const TargetSetupModal: React.FC<TargetSetupModalProps> = ({
  isOpen,
  onSave,
  onSkip,
}) => {
  useModalKeyboard(isOpen, onSkip);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[color-mix(in_srgb,var(--bg-paper)_72%,transparent)] p-3 backdrop-blur-xs animate-in fade-in duration-150"
      onClick={onSkip}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="target-setup-modal-title"
        className="flex max-h-[92vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-[var(--border-paper)] bg-paper-card text-ink-primary shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-[var(--border-paper)] px-5 py-4">
          <div className="space-y-1">
            <h2 id="target-setup-modal-title" className="font-serif text-lg font-semibold flex items-center gap-2">
              <SlidersHorizontal className="h-4 w-4 text-[var(--horo-lapis)]" />
              <span>Personalise Daily Targets</span>
            </h2>
            <p className="text-xs text-ink-secondary leading-relaxed">
              Optionally set daily goals for 24h Time Diary analytics and PDF reports, or skip to view recorded durations without target judgments. You can update these anytime in Data Settings.
            </p>
          </div>
          <button
            type="button"
            aria-label="Skip target setup"
            onClick={onSkip}
            className="rounded-lg border border-[var(--border-paper)] p-1.5 text-ink-secondary hover:bg-paper-light transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="overflow-y-auto p-5">
          <DailyTargetsEditor
            initialTargets={cloneEmptyTargets()}
            onSave={onSave}
            onSkipOrReset={onSkip}
            resetLabel="Skip for Now"
            saveLabel="Save Preferences"
          />
        </div>
      </div>
    </div>
  );
};
