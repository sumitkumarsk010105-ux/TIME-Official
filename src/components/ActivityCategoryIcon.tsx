import { BookOpen, Dumbbell, Hourglass, Moon } from 'lucide-react';
import type { CategoryId } from '../types';

const CATEGORY_ICONS = { prod: BookOpen, fitness: Dumbbell, sleep: Moon, waste: Hourglass };

export function ActivityCategoryIcon({ category }: { category: CategoryId }) {
  const Icon = CATEGORY_ICONS[category];
  return (
    <Icon
      aria-hidden="true"
      className="h-4 w-4 shrink-0"
      style={{ color: `var(--category-${category}-ink)` }}
    />
  );
}
