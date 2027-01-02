import React from 'react';
import { Keyboard, X } from 'lucide-react';
import { useModalKeyboard } from '../utils/useModalKeyboard';

interface ShortcutHelpModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const SHORTCUT_GROUPS: { title: string; items: { keys: string[]; label: string }[] }[] = [
  {
    title: 'Navigation',
    items: [
      { keys: ['1'], label: 'Habit Tracker' },
      { keys: ['2'], label: '24h Time Diary' },
      { keys: ['3'], label: 'Focus & Daily Plan' },
      { keys: ['4'], label: 'Analytics' },
      { keys: ['['], label: 'Previous day / month' },
      { keys: [']'], label: 'Next day / month' },
      { keys: ['T'], label: 'Jump to Today' },
    ],
  },
  {
    title: 'Diary',
    items: [
      { keys: ['L'], label: 'Open Log Activity' },
      { keys: ['F'], label: 'Toggle 12h / 24h format' },
    ],
  },
  {
    title: 'Focus',
    items: [
      { keys: ['N'], label: 'New To-Do (focuses input)' },
      { keys: ['Ctrl', 'Enter'], label: 'Finish & Log session' },
    ],
  },
  {
    title: 'General',
    items: [
      { keys: ['D'], label: 'Toggle Dark / Light theme' },
      { keys: ['Ctrl', 'H'], label: 'Add Habit modal' },
      { keys: ['?'], label: 'Show this cheat sheet' },
      { keys: ['Esc'], label: 'Close open modal / popover' },
    ],
  },
];

export const ShortcutHelpModal: React.FC<ShortcutHelpModalProps> = ({ isOpen, onClose }) => {
  useModalKeyboard(isOpen, onClose);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="shortcut-help-title"
        className="relative w-full max-w-lg max-h-[88dvh] flex flex-col bg-paper-card dark:bg-paper-darkcard rounded-2xl shadow-2xl border border-[var(--border-paper)] text-ink-primary dark:text-ink-darkprimary overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[var(--border-paper)] bg-paper-inset flex-shrink-0">
          <div className="flex items-center gap-2">
            <Keyboard className="w-4 h-4 text-ink-secondary" aria-hidden="true" />
            <h2 id="shortcut-help-title" className="font-serif font-bold text-base">
              Keyboard Shortcuts
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close keyboard shortcuts"
            className="p-1 rounded-lg text-ink-muted hover:text-ink-primary hover:bg-paper-hover transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 sm:p-5 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs font-sans">
          {SHORTCUT_GROUPS.map((group) => (
            <section key={group.title} className="space-y-2">
              <h3 className="text-[10.5px] font-semibold uppercase tracking-wider text-ink-secondary border-b border-[var(--border-paper-inner)] pb-1">
                {group.title}
              </h3>
              <ul className="space-y-1.5">
                {group.items.map((item) => (
                  <li key={`${group.title}-${item.label}`} className="flex items-center justify-between gap-2">
                    <span className="text-ink-primary truncate">{item.label}</span>
                    <span className="inline-flex items-center gap-1 flex-shrink-0">
                      {item.keys.map((key, idx) => (
                        <React.Fragment key={key}>
                          {idx > 0 && <span className="text-ink-muted text-[10px]">+</span>}
                          <kbd className="min-w-[1.5rem] px-1.5 py-0.5 text-center font-mono text-[10.5px] font-semibold rounded-md border border-[var(--border-paper)] bg-paper-inset text-ink-primary shadow-2xs">
                            {key}
                          </kbd>
                        </React.Fragment>
                      ))}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>

        <div className="px-5 py-2.5 border-t border-[var(--border-paper)] bg-paper-inset text-[11px] font-sans text-ink-muted flex items-center justify-between flex-shrink-0">
          <span>Ignored while typing or inside modals.</span>
          <span className="font-mono">Cmd = Ctrl on Mac</span>
        </div>
      </div>
    </div>
  );
};
