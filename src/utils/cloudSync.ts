import type { UserProfile } from '../types';
import type { UserSyncPayload } from './localSync';
import type { DailyPlanTask, GoalItem } from './dailyPlanStorage';
import { getSupabaseClient, isCloudSyncConfigured } from './supabaseClient';

const DEFAULT_USERNAME_DOMAIN =
  (import.meta.env.VITE_SUPABASE_USERNAME_DOMAIN as string | undefined)?.trim() || 'timetracker.app';

export interface CloudWorkspacePayload extends UserSyncPayload {
  deletionVersions?: Record<string, number>;
  monthsData?: Record<string, any>;
  dailyPlans?: Record<string, DailyPlanTask[]>;
  goals?: GoalItem[];
  dailyTargetsUpdatedAt?: string;
  lastUpdated?: number;
}

export interface NormalizedIdentifier {
  email: string;
  displayUsername: string;
  isSyntheticEmail: boolean;
}

/**
 * Accepts either a real email ("user@example.com") OR a username ("alex_01")
 * and maps it deterministically to a Supabase Auth email address.
 */
export function normalizeAuthIdentifier(raw: string): {
  value?: NormalizedIdentifier;
  error?: string;
} {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { error: 'Please enter a username or email.' };
  }

  if (trimmed.includes('@')) {
    const email = trimmed.toLowerCase();
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      return { error: 'Please enter a valid email address.' };
    }
    return {
      value: {
        email,
        displayUsername: email.split('@')[0],
        isSyntheticEmail: false,
      },
    };
  }

  const normalized = trimmed.toLowerCase();
  if (normalized.length < 3 || normalized.length > 32) {
    return { error: 'Username must be between 3 and 32 characters.' };
  }
  if (!/^[a-z0-9._-]+$/.test(normalized)) {
    return { error: 'Username can only use letters, numbers, dots, underscores, or hyphens.' };
  }

  return {
    value: {
      email: `${normalized}@${DEFAULT_USERNAME_DOMAIN}`,
      displayUsername: trimmed,
      isSyntheticEmail: true,
    },
  };
}

function toUserProfile(supaUser: any, fallbackUsername: string): UserProfile {
  const metaUsername = supaUser?.user_metadata?.username;
  return {
    id: supaUser.id,
    username: metaUsername || fallbackUsername,
    email: supaUser.email,
    isGuest: false,
    isAdmin: false,
    isCloud: true,
  };
}

export async function cloudRegister(
  identifier: string,
  password: string,
  initialData?: CloudWorkspacePayload
): Promise<{
  success: boolean;
  user?: UserProfile;
  data?: CloudWorkspacePayload;
  needsEmailConfirmation?: boolean;
  error?: string;
}> {
  const client = getSupabaseClient();
  if (!client || !isCloudSyncConfigured()) {
    return { success: false, error: 'Cloud sync is not configured for this build.' };
  }

  const parsed = normalizeAuthIdentifier(identifier);
  if (!parsed.value) {
    return { success: false, error: parsed.error };
  }

  const { email, displayUsername, isSyntheticEmail } = parsed.value;

  const { data, error } = await client.auth.signUp({
    email,
    password,
    options: {
      data: {
        username: displayUsername,
        login_type: isSyntheticEmail ? 'username' : 'email',
      },
    },
  });

  if (error) {
    return { success: false, error: error.message || 'Cloud registration failed.' };
  }

  if (!data.user) {
    return { success: false, error: 'Account could not be created.' };
  }

  // If Supabase has "Confirm email" enabled, session will be null until confirmed.
  if (!data.session) {
    return {
      success: true,
      needsEmailConfirmation: true,
      user: toUserProfile(data.user, displayUsername),
    };
  }

  if (initialData) {
    const pushRes = await cloudPushWorkspace(data.user.id, displayUsername, initialData);
    if (!pushRes.success) {
      return {
        success: true,
        user: toUserProfile(data.user, displayUsername),
        data: initialData,
        error: pushRes.error || 'Account created, but initial cloud sync is pending.',
      };
    }
  }

  return {
    success: true,
    user: toUserProfile(data.user, displayUsername),
    data: initialData,
  };
}

export async function cloudLogin(
  identifier: string,
  password: string
): Promise<{
  success: boolean;
  user?: UserProfile;
  data?: CloudWorkspacePayload | null;
  updatedAtIso?: string | null;
  pullError?: string;
  error?: string;
}> {
  const client = getSupabaseClient();
  if (!client || !isCloudSyncConfigured()) {
    return { success: false, error: 'Cloud sync is not configured for this build.' };
  }

  const parsed = normalizeAuthIdentifier(identifier);
  if (!parsed.value) {
    return { success: false, error: parsed.error };
  }

  const { email, displayUsername } = parsed.value;

  const { data, error } = await client.auth.signInWithPassword({
    email,
    password,
  });

  if (error) {
    return { success: false, error: error.message || 'Invalid credentials.' };
  }

  if (!data.user) {
    return { success: false, error: 'Unable to sign in.' };
  }

  const pulled = await cloudPullWorkspace(data.user.id);

  return {
    success: true,
    user: toUserProfile(data.user, displayUsername),
    data: pulled.success ? pulled.data || null : null,
    updatedAtIso: pulled.success ? pulled.updatedAtIso ?? null : null,
    pullError: pulled.success ? undefined : pulled.error || 'Could not load cloud workspace.',
  };
}

export async function cloudLogout(): Promise<void> {
  const client = getSupabaseClient();
  if (!client) return;
  try {
    await client.auth.signOut();
  } catch {
    // ignore
  }
}

export async function cloudGetSessionUser(): Promise<UserProfile | null> {
  const client = getSupabaseClient();
  if (!client) return null;
  try {
    const { data, error } = await client.auth.getSession();
    const sessionUser = data?.session?.user;
    if (error || !sessionUser) return null;
    const fallback = sessionUser.email ? sessionUser.email.split('@')[0] : 'User';
    return toUserProfile(sessionUser, fallback);
  } catch {
    return null;
  }
}

export async function cloudGetCurrentUser(): Promise<UserProfile | null> {
  const client = getSupabaseClient();
  if (!client) return null;
  try {
    const { data, error } = await client.auth.getUser();
    if (error || !data.user) return null;
    const fallback = data.user.email ? data.user.email.split('@')[0] : 'User';
    return toUserProfile(data.user, fallback);
  } catch {
    return null;
  }
}

export function cloudSubscribeAuthChanges(
  onUserChange: (event: string, user: UserProfile | null) => void
): () => void {
  const client = getSupabaseClient();
  if (!client) return () => {};

  const {
    data: { subscription },
  } = client.auth.onAuthStateChange((event, session) => {
    const sessionUser = session?.user;
    if (sessionUser) {
      const fallback = sessionUser.email ? sessionUser.email.split('@')[0] : 'User';
      onUserChange(event, toUserProfile(sessionUser, fallback));
    } else if (event === 'SIGNED_OUT') {
      onUserChange(event, null);
    }
  });

  return () => {
    subscription.unsubscribe();
  };
}

export async function cloudPullWorkspace(
  userId: string
): Promise<{
  success: boolean;
  data?: CloudWorkspacePayload | null;
  updatedAt?: number;
  updatedAtIso?: string | null;
  error?: string;
}> {
  const client = getSupabaseClient();
  if (!client) return { success: false, error: 'Cloud sync is not configured.' };

  try {
    const { data, error } = await client
      .from('user_workspaces')
      .select('payload, updated_at')
      .eq('user_id', userId)
      .maybeSingle();

    if (error) {
      return { success: false, error: error.message };
    }
    if (!data) {
      return { success: true, data: null, updatedAt: 0, updatedAtIso: null };
    }

    const updatedAtIso = typeof data.updated_at === 'string' ? data.updated_at : null;
    const updatedAt = updatedAtIso ? new Date(updatedAtIso).getTime() : 0;
    const payload = (data.payload || {}) as CloudWorkspacePayload;
    return {
      success: true,
      data: { ...payload, lastUpdated: updatedAt || payload.lastUpdated || 0 },
      updatedAt,
      updatedAtIso,
    };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Failed to load cloud workspace.' };
  }
}

export async function cloudPushWorkspace(
  userId: string,
  username: string,
  payload: CloudWorkspacePayload,
  expectedUpdatedAt?: string | null
): Promise<{
  success: boolean;
  updatedAt?: number;
  updatedAtIso?: string | null;
  conflict?: boolean;
  error?: string;
}> {
  const client = getSupabaseClient();
  if (!client) return { success: false, error: 'Cloud sync is not configured.' };
  if (!userId) return { success: false, error: 'Missing account ID.' };

  try {
    const nowIso = new Date().toISOString();
    const nextPayload = { ...payload, lastUpdated: Date.now() };

    // Compare-and-swap update when the caller pulled an existing row timestamp.
    if (typeof expectedUpdatedAt === 'string' && expectedUpdatedAt.length > 0) {
      const { data, error } = await client
        .from('user_workspaces')
        .update({
          username,
          payload: nextPayload,
          updated_at: nowIso,
        })
        .eq('user_id', userId)
        .eq('updated_at', expectedUpdatedAt)
        .select('updated_at');

      if (error) {
        return { success: false, error: error.message };
      }
      if (!Array.isArray(data) || data.length === 0) {
        return { success: false, conflict: true, error: 'Cloud workspace updated by another device.' };
      }
      const updatedAtIso = typeof data[0]?.updated_at === 'string' ? data[0].updated_at : nowIso;
      return { success: true, updatedAt: new Date(updatedAtIso).getTime(), updatedAtIso };
    }

    // Insert when caller observed no cloud row yet so a simultaneous first write triggers conflict retry.
    if (expectedUpdatedAt === null) {
      const { data, error } = await client
        .from('user_workspaces')
        .insert({
          user_id: userId,
          username,
          payload: nextPayload,
          updated_at: nowIso,
        })
        .select('updated_at')
        .single();

      if (error) {
        if (error.code === '23505') {
          return { success: false, conflict: true, error: 'Cloud workspace created by another device.' };
        }
        return { success: false, error: error.message };
      }
      const updatedAtIso = typeof data?.updated_at === 'string' ? data.updated_at : nowIso;
      return { success: true, updatedAt: new Date(updatedAtIso).getTime(), updatedAtIso };
    }

    const { data, error } = await client
      .from('user_workspaces')
      .upsert(
        {
          user_id: userId,
          username,
          payload: nextPayload,
          updated_at: nowIso,
        },
        { onConflict: 'user_id' }
      )
      .select('updated_at')
      .single();

    if (error) {
      return { success: false, error: error.message };
    }
    const updatedAtIso = typeof data?.updated_at === 'string' ? data.updated_at : nowIso;
    const updatedAt = new Date(updatedAtIso).getTime();
    return { success: true, updatedAt, updatedAtIso };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Failed to sync cloud workspace.' };
  }
}

/**
 * Subscribe to instant WebSocket updates for this user's workspace via Supabase Realtime.
 * Delivers cross-device changes in ~50–200ms with zero polling overhead.
 */
export function cloudSubscribeWorkspace(
  userId: string,
  onRemoteUpdate: (payload: CloudWorkspacePayload, updatedAt: number, updatedAtIso: string | null) => void
): () => void {
  const client = getSupabaseClient();
  if (!client || !userId) return () => {};

  const channel = client
    .channel(`workspace-sync:${userId}`)
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'user_workspaces',
        filter: `user_id=eq.${userId}`,
      },
      (change: any) => {
        const row = change?.new;
        if (!row || !row.payload) return;
        const updatedAtIso = typeof row.updated_at === 'string' ? row.updated_at : null;
        const updatedAt = updatedAtIso ? new Date(updatedAtIso).getTime() : Date.now();
        const payload = row.payload as CloudWorkspacePayload;
        onRemoteUpdate(
          { ...payload, lastUpdated: updatedAt || payload.lastUpdated || 0 },
          updatedAt,
          updatedAtIso
        );
      }
    )
    .subscribe();

  return () => {
    void client.removeChannel(channel);
  };
}
