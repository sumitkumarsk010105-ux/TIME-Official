import React, { useMemo, useState, useEffect } from 'react';
import { Ban, Search, Sparkles, X } from 'lucide-react';
import type { HabitIconMode } from '../types';
import {
  HABIT_ICON_CATALOG,
  ICON_CATEGORIES,
  getIconById,
  getRecommendedIcons,
  loadRecentIconIds,
  saveRecentIconId,
  type IconCategoryId,
} from '../utils/habitIcons';
import { useModalKeyboard } from '../utils/useModalKeyboard';

interface HabitIconPickerModalProps {
  isOpen: boolean;
  habitName: string;
  initialMode: HabitIconMode;
  initialIconName?: string;
  onClose: () => void;
  onSelect: (mode: HabitIconMode, iconName?: string) => void;
}

export const HabitIconPickerModal: React.FC<HabitIconPickerModalProps> = ({
  isOpen,
  habitName,
  initialMode,
  initialIconName,
  onClose,
  onSelect,
}) => {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<IconCategoryId>('all');
  const [selectedId, setSelectedId] = useState<string | undefined>(initialIconName);
  const [recentIds, setRecentIds] = useState<string[]>([]);

  useEffect(() => {
    if (!isOpen) return;
    setQuery('');
    setCategory('all');
    setSelectedId(initialMode === 'custom' ? initialIconName : undefined);
    setRecentIds(loadRecentIconIds());
  }, [isOpen, initialMode, initialIconName]);

  useModalKeyboard(isOpen, onClose);

  const recommended = useMemo(() => {
    const q = query.trim() || habitName.trim();
    return getRecommendedIcons(q, 6);
  }, [query, habitName]);

  const recentIcons = useMemo(
    () => recentIds.map((id) => getIconById(id)).filter((item): item is NonNullable<typeof item> => Boolean(item)),
    [recentIds]
  );

  const filteredIcons = useMemo(() => {
    const q = query.trim().toLowerCase();
    return HABIT_ICON_CATALOG.filter((item) => {
      if (category !== 'all' && item.category !== category) return false;
      if (!q) return true;
      if (item.label.toLowerCase().includes(q) || item.id.includes(q)) return true;
      return item.keywords.some((kw) => kw.includes(q) || q.includes(kw));
    });
  }, [query, category]);

  if (!isOpen) return null;

  const handleConfirmCustom = () => {
    if (selectedId) {
      saveRecentIconId(selectedId);
      onSelect('custom', selectedId);
    } else {
      onSelect('auto', undefined);
    }
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/55 backdrop-blur-xs animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-md max-h-[85dvh] flex flex-col rounded-t-2xl sm:rounded-2xl bg-paper-card border border-[var(--border-paper)] shadow-2xl text-ink-primary overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-[var(--border-paper)] flex-shrink-0">
          <div className="min-w-0">
            <h3 className="font-serif text-base font-bold leading-tight">Find an icon</h3>
            {habitName && (
              <p className="text-[11px] font-sans text-ink-secondary truncate">
                For &ldquo;{habitName}&rdquo;
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close icon picker"
            className="p-1.5 rounded-lg text-ink-muted hover:text-ink-primary hover:bg-paper-hover"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Search */}
        <div className="px-4 pt-3 pb-2 flex-shrink-0">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search English, Hindi or Hinglish..."
              className="w-full pl-8 pr-8 py-2 text-xs font-sans rounded-xl border border-[var(--border-paper)] bg-paper-inset text-ink-primary focus:outline-none focus:ring-1 focus:ring-[var(--gold-ink)]"
              autoFocus
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear search"
                className="p-1 text-ink-muted hover:text-ink-primary absolute right-1.5 top-1/2 -translate-y-1/2"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="px-4 pb-3 space-y-3 overflow-y-auto flex-1 min-h-0">
          {/* Recommended (Top 6) */}
          {recommended.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-[10.5px] font-sans font-semibold text-ink-secondary">
                Recommended{query.trim() || habitName.trim() ? ` for "${query.trim() || habitName.trim()}"` : ''}
              </p>
              <div className="grid grid-cols-6 gap-1.5">
                {recommended.map(({ id, label, Icon }) => {
                  const active = selectedId === id;
                  return (
                    <button
                      key={`rec-${id}`}
                      type="button"
                      onClick={() => {
                        setSelectedId(id);
                        saveRecentIconId(id);
                      }}
                      title={label}
                      className={`h-10 rounded-xl border flex items-center justify-center transition-colors ${
                        active
                          ? 'bg-[var(--gold-paper)] text-[var(--gold-ink)] border-[var(--gold-border)]'
                          : 'bg-paper-inset text-ink-primary border-[var(--border-paper)] hover:bg-paper-hover'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Recently Used */}
          {recentIcons.length > 0 && !query.trim() && (
            <div className="space-y-1.5">
              <p className="text-[10.5px] font-sans font-semibold text-ink-secondary">Recently used</p>
              <div className="flex flex-wrap gap-1.5">
                {recentIcons.map(({ id, label, Icon }) => {
                  const active = selectedId === id;
                  return (
                    <button
                      key={`recent-${id}`}
                      type="button"
                      onClick={() => setSelectedId(id)}
                      title={label}
                      className={`w-9 h-9 rounded-xl border flex items-center justify-center transition-colors ${
                        active
                          ? 'bg-[var(--gold-paper)] text-[var(--gold-ink)] border-[var(--gold-border)]'
                          : 'bg-paper-inset text-ink-primary border-[var(--border-paper)] hover:bg-paper-hover'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Category Filter Chips */}
          <div className="space-y-1.5">
            <p className="text-[10.5px] font-sans font-semibold text-ink-secondary">Categories</p>
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              {ICON_CATEGORIES.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setCategory(cat.id)}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-sans whitespace-nowrap border transition-colors ${
                    category === cat.id
                      ? 'bg-[var(--ink-primary)] text-[var(--card-paper)] border-transparent font-semibold'
                      : 'bg-paper-inset text-ink-secondary border-[var(--border-paper)] hover:text-ink-primary'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>
          </div>

          {/* Complete Icon Grid */}
          <div className="grid grid-cols-5 sm:grid-cols-6 gap-1.5">
            {filteredIcons.map(({ id, label, Icon }) => {
              const active = selectedId === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setSelectedId(id)}
                  title={label}
                  className={`flex flex-col items-center justify-center gap-0.5 py-2 px-1 rounded-xl border transition-colors ${
                    active
                      ? 'bg-[var(--gold-paper)] text-[var(--gold-ink)] border-[var(--gold-border)]'
                      : 'bg-paper-inset text-ink-primary border-[var(--border-paper)] hover:bg-paper-hover'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span className="text-[9px] font-sans text-ink-secondary truncate max-w-full leading-tight">
                    {label}
                  </span>
                </button>
              );
            })}
          </div>

          {filteredIcons.length === 0 && (
            <p className="text-center text-xs font-sans text-ink-muted py-6">
              No matching icons found. Try another keyword or switch to Auto / No Icon.
            </p>
          )}
        </div>

        {/* Footer */}
        <div className="px-4 py-3 border-t border-[var(--border-paper)] bg-paper-inset flex items-center justify-between gap-2 flex-shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 rounded-xl border border-[var(--border-paper)] text-xs font-sans font-medium text-ink-secondary hover:text-ink-primary"
          >
            Cancel
          </button>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                onSelect('auto', undefined);
                onClose();
              }}
              className="px-2.5 py-1.5 rounded-xl border border-[var(--border-paper)] text-xs font-sans font-medium text-ink-secondary hover:text-ink-primary flex items-center gap-1"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Auto</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onSelect('none', undefined);
                onClose();
              }}
              className="px-2.5 py-1.5 rounded-xl border border-[var(--border-paper)] text-xs font-sans font-medium text-ink-secondary hover:text-ink-primary flex items-center gap-1"
            >
              <Ban className="w-3.5 h-3.5" />
              <span>No Icon</span>
            </button>
            <button
              type="button"
              onClick={handleConfirmCustom}
              className="px-3.5 py-1.5 rounded-xl bg-[var(--ink-primary)] text-[var(--card-paper)] text-xs font-sans font-bold hover:opacity-90"
            >
              Done
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
