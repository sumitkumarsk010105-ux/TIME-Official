import type { CategoryId } from './index';

export interface Activity {
  id: string;
  userId: string;
  date: string; // 'YYYY-MM-DD'
  title: string;
  category: CategoryId;
  startMinute: number; // 0..1439
  endMinute: number; // 1..1440
  focusRange?: [number, number]; // Exact local minutes for rendering partial minutes.
  color: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CustomSubject {
  id: string;
  userId: string;
  name: string;
  shortcuts: string[]; // e.g. ["OS", "unix", "sysprog"]
  category: CategoryId; // usually 'prod'
}

export interface TimeDiaryProfile {
  id: string;
  email: string;
  fullName: string;
  timeFormat: '12h' | '24h';
  theme: 'light' | 'dark';
  notificationsEnabled: boolean;
  dailyReminderEnabled: boolean;
}

export interface ClassificationResult {
  category: CategoryId;
  confidence: 'high' | 'medium' | 'low';
  matchedKeyword: string;
  reason: string;
  priority: number;
}
