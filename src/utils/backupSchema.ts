export const BACKUP_STORES = ['radial_months', 'chrono_timelogs', 'app_preferences'] as const;

const PREFERENCES = new Set([
  'active_app_mode', 'radial_auth_user', 'time_app_security', 'time_email_report_config',
  'radial_theme', 'radial_dark_theme', 'radial_light_theme', 'radial_sound_muted',
  'chronolog_subjects', 'chronolog_profile', 'quote_voice_pref', 'time_daily_targets',
  'time_daily_targets_prompted', 'time_daily_targets_migrated_v1',
  'time_daily_plans_v1', 'time_long_term_goals_v1',
  'time_active_focus_session_v1', 'focus_timer_presets_v1',
  'time_recent_habit_icons_v1', 'time_quote_bag_v1',
]);

export interface BrowserBackup {
  local: Record<string, string>;
  stores: Record<typeof BACKUP_STORES[number], Record<string, unknown>[]>;
}

export function isBackupKey(key: string): boolean {
  return (
    PREFERENCES.has(key) ||
    key.startsWith('time_daily_targets__') ||
    key.startsWith('time_daily_targets_prompted__') ||
    /^radial_journal_\d{4}-\d{2}$/.test(key) ||
    /^chronolog_act_\d{4}-\d{2}-\d{2}$/.test(key)
  );
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value));
}

export function isBrowserBackup(value: unknown): value is BrowserBackup {
  if (!isRecord(value) || !isRecord(value.local) || !isRecord(value.stores)) return false;
  if (!Object.entries(value.local).every(([key, data]) => isBackupKey(key) && typeof data === 'string')) return false;
  const stores = value.stores;
  return BACKUP_STORES.every((name) => {
    const rows = stores[name];
    if (!Array.isArray(rows)) return false;
    const keyPath = name === 'radial_months' ? 'monthKey' : name === 'chrono_timelogs' ? 'date' : 'key';
    return rows.every((row) => isRecord(row) && typeof row[keyPath] === 'string');
  });
}
