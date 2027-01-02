export type CategoryId = 'prod' | 'fitness' | 'sleep' | 'waste';

export interface CategoryDef {
  id: CategoryId;
  name: string;
  color: string;
  badge: string;
  patternClass: string;
  svgPatternId: string;
  description: string;
}

export const CATEGORIES: Record<string, CategoryDef> = {
  prod: {
    id: 'prod',
    name: 'Productive',
    color: '#15803D', // Emerald Green
    badge: 'Productive',
    patternClass: 'pattern-prod',
    svgPatternId: 'svg-pat-prod',
    description: 'Study, Coding, Work & Growth',
  },
  fitness: {
    id: 'fitness',
    name: 'Fitness & Wellness',
    color: '#8B5CF6', // Purple/Violet
    badge: 'Fitness & Wellness',
    patternClass: 'pattern-ent',
    svgPatternId: 'svg-pat-ent',
    description: 'Workout, Gym, Running, Walking, Meditation & Yoga',
  },
  sleep: {
    id: 'sleep',
    name: 'Sleep & Recovery',
    color: '#0284C7', // Lapis Azure Blue
    badge: 'Sleep & Recovery',
    patternClass: 'pattern-rest',
    svgPatternId: 'svg-pat-rest',
    description: '6-8h Night Sleep & Power Naps',
  },
  waste: {
    id: 'waste',
    name: 'Procrastination',
    color: '#BE123C', // Oxblood Crimson Red
    badge: 'Procrastination',
    patternClass: 'pattern-alert',
    svgPatternId: 'svg-pat-alert',
    description: 'Reels, Shorts, Movies, Extra Sleep & Timepass',
  },
};

export type CellState = 'completed' | 'missed' | 'blank';

export type HabitIconMode = 'auto' | 'custom' | 'none';

export interface Habit {
  id: string;
  name: string;
  category: CategoryId;
  createdAt: string; // ISO date 'YYYY-MM-DD'
  monthKey: string; // 'YYYY-MM'
  chartIndex?: number; // 0, 1, 2, 3
  order: number;
  iconMode?: HabitIconMode; // optional: 'auto' (default) | 'custom' | 'none'
  iconName?: string; // icon id when iconMode === 'custom'
  updatedAt?: string;
}

export interface HabitLog {
  [habitId: string]: {
    [day: number]: CellState; // 1..31 -> 'completed' | 'missed' | 'blank'
  };
}

export interface TaskDeadline {
  id: string;
  title: string;
  dueDay: number; // 1..31
  completed: boolean;
  category: CategoryId;
  monthKey: string; // 'YYYY-MM'
  updatedAt?: string;
}

export interface WeeklyTask {
  id: string;
  name: string;
  targetDays: number[]; // 0 = Mon, 1 = Tue, ..., 6 = Sun
  targetValue: number; // e.g. 4
  completedDays: number[]; // days completed this week
  category: CategoryId;
  monthKey: string;
  updatedAt?: string;
}

export interface UserProfile {
  id: string;
  username: string;
  isGuest: boolean;
  isAdmin?: boolean;
  isCloud?: boolean;
  email?: string;
}

export interface UndoItem {
  id: string;
  description: string;
  restore: () => void;
  timestamp: number;
}
