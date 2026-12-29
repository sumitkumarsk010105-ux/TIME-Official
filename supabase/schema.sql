-- TIME Cloud Sync Schema (Supabase Postgres)
-- Run this once in your Supabase Dashboard -> SQL Editor.

create table if not exists public.user_workspaces (
  user_id uuid primary key references auth.users(id) on delete cascade,
  username text,
  payload jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- Enable Row Level Security so every user can only access their own workspace.
alter table public.user_workspaces enable row level security;

drop policy if exists "Users can read own workspace" on public.user_workspaces;
create policy "Users can read own workspace"
  on public.user_workspaces
  for select
  using (auth.uid() = user_id);

drop policy if exists "Users can insert own workspace" on public.user_workspaces;
create policy "Users can insert own workspace"
  on public.user_workspaces
  for insert
  with check (auth.uid() = user_id);

drop policy if exists "Users can update own workspace" on public.user_workspaces;
create policy "Users can update own workspace"
  on public.user_workspaces
  for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users can delete own workspace" on public.user_workspaces;
create policy "Users can delete own workspace"
  on public.user_workspaces
  for delete
  using (auth.uid() = user_id);

-- Auto-update updated_at on every write
create or replace function public.set_user_workspaces_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_user_workspaces_updated_at on public.user_workspaces;
create trigger trg_user_workspaces_updated_at
  before update on public.user_workspaces
  for each row
  execute function public.set_user_workspaces_updated_at();

-- Note for Username + Password sign-in:
-- In Supabase Dashboard -> Authentication -> Providers -> Email,
-- turn OFF "Confirm email" so users signing up with a username (mapped to
-- @time-app.local) can sign in immediately across all devices.
