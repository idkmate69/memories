-- Memories · ذكرياتنا — Supabase schema
-- Run once in the Supabase dashboard → SQL Editor (or `supabase db push`).
-- Safe to re-run: every statement is idempotent.
--
-- Accounts are created separately by scripts/supabase-setup.mjs (service role):
--   hozy_501 -> hozy_501@memories.local
--   6oo6il   -> 6oo6il@memories.local
-- The app signs in with the username mapped to that internal e-mail domain.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text not null unique,
  nickname text not null,
  avatar text not null default '💙',
  accent text not null default '#0fb5d6',
  created_at timestamptz not null default now(),
  must_change_password boolean not null default false,
  password_changed_at timestamptz,
  last_seen_at timestamptz
);

create table if not exists public.user_settings (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  data jsonb not null,
  updated_at timestamptz not null default now()
);

create table if not exists public.messages (
  id text primary key,
  chat_id text not null,
  sender_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null default 'text',
  text text,
  media text,
  file_name text,
  file_size bigint,
  mime text,
  duration double precision,
  big_emoji boolean,
  reactions jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  delivered_at timestamptz,
  read_at timestamptz
);
create index if not exists messages_chat_created_idx on public.messages (chat_id, created_at);

create table if not exists public.gifts (
  id text primary key,
  type text not null,
  template text not null,
  from_id uuid not null references public.profiles (id) on delete cascade,
  to_id uuid not null references public.profiles (id) on delete cascade,
  title text not null default '',
  message text not null default '',
  media jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  read_at timestamptz
);
create index if not exists gifts_to_created_idx on public.gifts (to_id, created_at desc);

create table if not exists public.stickers (
  id text primary key,
  owner_id uuid not null references public.profiles (id) on delete cascade,
  name text not null default 'Sticker',
  media text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.notifications (
  id text primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null,
  created_at timestamptz not null default now(),
  read_at timestamptz,
  actor_id uuid,
  meta_kind text,
  preview text,
  gift_id text,
  message_id text,
  title text,
  body text
);
create index if not exists notifications_user_created_idx on public.notifications (user_id, created_at desc);

create table if not exists public.devices (
  id text primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  name text not null,
  platform text not null default '',
  last_seen_at timestamptz not null default now(),
  push boolean not null default false
);

create table if not exists public.github_state (
  user_id uuid not null references public.profiles (id) on delete cascade,
  remote_id text not null,
  read_at timestamptz,
  hidden boolean not null default false,
  primary key (user_id, remote_id)
);

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------

-- True only for the two provisioned members (profiles are created by the setup script).
create or replace function public.is_member()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.profiles where id = auth.uid());
$$;
revoke all on function public.is_member() from public;
grant execute on function public.is_member() to authenticated;

-- Called by the app right after auth.updateUser({ password }) succeeds.
-- Members cannot edit must_change_password / password_changed_at directly.
create or replace function public.mark_password_changed()
returns void
language sql
security definer
set search_path = public
as $$
  update public.profiles
     set must_change_password = false,
         password_changed_at = now()
   where id = auth.uid();
$$;
revoke all on function public.mark_password_changed() from public;
grant execute on function public.mark_password_changed() to authenticated;

-- Atomic reaction toggle for the DM (one reaction of the same emoji per member,
-- several emojis per member allowed). Runs as definer so concurrent taps from both
-- phones never overwrite each other.
create or replace function public.toggle_reaction(p_message_id text, p_emoji text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  cur jsonb;
  arr jsonb;
  me text := auth.uid()::text;
  nxt jsonb;
begin
  if not public.is_member() then
    raise exception 'not a member';
  end if;
  select coalesce(reactions, '{}'::jsonb) into cur from public.messages where id = p_message_id for update;
  if not found then
    return null;
  end if;
  arr := coalesce(cur -> p_emoji, '[]'::jsonb);
  if arr ? me then
    arr := arr - me;
    if jsonb_array_length(arr) = 0 then
      nxt := cur - p_emoji;
    else
      nxt := jsonb_set(cur, array[p_emoji], arr, true);
    end if;
  else
    nxt := jsonb_set(cur, array[p_emoji], arr || to_jsonb(me), true);
  end if;
  update public.messages set reactions = nxt where id = p_message_id;
  return nxt;
end;
$$;
revoke all on function public.toggle_reaction(text, text) from public;
grant execute on function public.toggle_reaction(text, text) to authenticated;

-- "Partner is online" notification. The app tells the signed-in member that their partner just
-- came online: the recipient is always auth.uid() and the actor is the other member. Runs as
-- definer so the strict actor_id = auth.uid() insert policy for direct inserts stays untouched.
create or replace function public.notify_partner_online()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  other uuid;
  online_pref text;
begin
  if me is null or not exists (select 1 from public.profiles where id = me) then
    raise exception 'not a member';
  end if;
  select data -> 'notifications' ->> 'online' into online_pref from public.user_settings where user_id = me;
  if online_pref = 'false' then
    return;
  end if;
  select id into other from public.profiles where id <> me order by created_at limit 1;
  if other is null then
    return;
  end if;
  if exists (
    select 1 from public.notifications
     where user_id = me and kind = 'online' and actor_id = other
       and created_at > now() - interval '60 seconds'
  ) then
    return;
  end if;
  insert into public.notifications (id, user_id, kind, actor_id, created_at, read_at)
  values ('ntf-' || replace(gen_random_uuid()::text, '-', ''), me, 'online', other, now(), null);
end;
$$;
revoke all on function public.notify_partner_online() from public;
grant execute on function public.notify_partner_online() to authenticated;

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.user_settings enable row level security;
alter table public.messages enable row level security;
alter table public.gifts enable row level security;
alter table public.stickers enable row level security;
alter table public.notifications enable row level security;
alter table public.devices enable row level security;
alter table public.github_state enable row level security;

-- No anonymous access to anything.
revoke all on public.profiles, public.user_settings, public.messages, public.gifts,
  public.stickers, public.notifications, public.devices, public.github_state from anon;

-- profiles: members see each other; each member may only edit their own display fields.
revoke update on public.profiles from authenticated;
grant update (nickname, avatar, accent, last_seen_at) on public.profiles to authenticated;

drop policy if exists "profiles_select_members" on public.profiles;
create policy "profiles_select_members" on public.profiles
  for select to authenticated using (public.is_member());

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own" on public.profiles
  for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

-- user_settings: both read (needed for notification preferences / language), each edits own.
drop policy if exists "settings_select_members" on public.user_settings;
create policy "settings_select_members" on public.user_settings
  for select to authenticated using (public.is_member());

drop policy if exists "settings_insert_own" on public.user_settings;
create policy "settings_insert_own" on public.user_settings
  for insert to authenticated with check (user_id = auth.uid());

drop policy if exists "settings_update_own" on public.user_settings;
create policy "settings_update_own" on public.user_settings
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- messages: the single DM is visible to both members; you can only send as yourself,
-- and both can update (read receipts, reactions).
drop policy if exists "messages_select_members" on public.messages;
create policy "messages_select_members" on public.messages
  for select to authenticated using (public.is_member());

drop policy if exists "messages_insert_own" on public.messages;
create policy "messages_insert_own" on public.messages
  for insert to authenticated with check (sender_id = auth.uid());

drop policy if exists "messages_update_members" on public.messages;
create policy "messages_update_members" on public.messages
  for update to authenticated using (public.is_member()) with check (public.is_member());

-- gifts: only sender and recipient.
drop policy if exists "gifts_select_participants" on public.gifts;
create policy "gifts_select_participants" on public.gifts
  for select to authenticated using (from_id = auth.uid() or to_id = auth.uid());

drop policy if exists "gifts_insert_sender" on public.gifts;
create policy "gifts_insert_sender" on public.gifts
  for insert to authenticated with check (from_id = auth.uid());

drop policy if exists "gifts_update_participants" on public.gifts;
create policy "gifts_update_participants" on public.gifts
  for update to authenticated
  using (from_id = auth.uid() or to_id = auth.uid())
  with check (from_id = auth.uid() or to_id = auth.uid());

-- stickers: private to their owner.
drop policy if exists "stickers_select_own" on public.stickers;
create policy "stickers_select_own" on public.stickers
  for select to authenticated using (owner_id = auth.uid());

drop policy if exists "stickers_insert_own" on public.stickers;
create policy "stickers_insert_own" on public.stickers
  for insert to authenticated with check (owner_id = auth.uid());

drop policy if exists "stickers_update_own" on public.stickers;
create policy "stickers_update_own" on public.stickers
  for update to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());

drop policy if exists "stickers_delete_own" on public.stickers;
create policy "stickers_delete_own" on public.stickers
  for delete to authenticated using (owner_id = auth.uid());

-- notifications: each member only reads/updates/deletes their own; the sender creates them
-- for the partner (actor_id must be the caller).
drop policy if exists "notifications_select_own" on public.notifications;
create policy "notifications_select_own" on public.notifications
  for select to authenticated using (user_id = auth.uid());

drop policy if exists "notifications_insert_actor" on public.notifications;
create policy "notifications_insert_actor" on public.notifications
  for insert to authenticated with check (actor_id = auth.uid() and public.is_member());

drop policy if exists "notifications_update_own" on public.notifications;
create policy "notifications_update_own" on public.notifications
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "notifications_delete_own" on public.notifications;
create policy "notifications_delete_own" on public.notifications
  for delete to authenticated using (user_id = auth.uid());

-- devices: each member manages only their own devices.
drop policy if exists "devices_select_own" on public.devices;
create policy "devices_select_own" on public.devices
  for select to authenticated using (user_id = auth.uid());

drop policy if exists "devices_insert_own" on public.devices;
create policy "devices_insert_own" on public.devices
  for insert to authenticated with check (user_id = auth.uid());

drop policy if exists "devices_update_own" on public.devices;
create policy "devices_update_own" on public.devices
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "devices_delete_own" on public.devices;
create policy "devices_delete_own" on public.devices
  for delete to authenticated using (user_id = auth.uid());

-- github_state: read / hidden flags of GitHub gifts, private to each member.
drop policy if exists "github_state_select_own" on public.github_state;
create policy "github_state_select_own" on public.github_state
  for select to authenticated using (user_id = auth.uid());

drop policy if exists "github_state_insert_own" on public.github_state;
create policy "github_state_insert_own" on public.github_state
  for insert to authenticated with check (user_id = auth.uid());

drop policy if exists "github_state_update_own" on public.github_state;
create policy "github_state_update_own" on public.github_state
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "github_state_delete_own" on public.github_state;
create policy "github_state_delete_own" on public.github_state
  for delete to authenticated using (user_id = auth.uid());

-- ---------------------------------------------------------------------------
-- Realtime
-- ---------------------------------------------------------------------------

alter table public.profiles replica identity full;
alter table public.user_settings replica identity full;
alter table public.messages replica identity full;
alter table public.gifts replica identity full;
alter table public.stickers replica identity full;
alter table public.notifications replica identity full;
alter table public.devices replica identity full;
alter table public.github_state replica identity full;

do $$
declare
  t text;
begin
  foreach t in array array[
    'profiles', 'user_settings', 'messages', 'gifts', 'stickers',
    'notifications', 'devices', 'github_state'
  ] loop
    if not exists (
      select 1 from pg_publication_tables
       where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t
    ) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- Storage bucket: memories-media (private)
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public)
values ('memories-media', 'memories-media', false)
on conflict (id) do nothing;

drop policy if exists "memories_media_read" on storage.objects;
create policy "memories_media_read" on storage.objects
  for select to authenticated using (bucket_id = 'memories-media' and public.is_member());

drop policy if exists "memories_media_upload" on storage.objects;
create policy "memories_media_upload" on storage.objects
  for insert to authenticated with check (
    bucket_id = 'memories-media'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "memories_media_remove" on storage.objects;
create policy "memories_media_remove" on storage.objects
  for delete to authenticated using (
    bucket_id = 'memories-media'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- ---------------------------------------------------------------------------
-- Stickers 2.0: publishing, saved copies, reports, admin dashboard
-- Idempotent migration (safe to re-run on top of the base schema above).
-- ---------------------------------------------------------------------------

alter table public.profiles add column if not exists is_admin boolean not null default false;

alter table public.stickers add column if not exists kind text not null default 'image';
alter table public.stickers add column if not exists mime text;
alter table public.stickers add column if not exists duration double precision;
alter table public.stickers add column if not exists is_public boolean not null default false;
alter table public.stickers add column if not exists published_at timestamptz;

create table if not exists public.saved_stickers (
  id text primary key,
  owner_id uuid not null references public.profiles (id) on delete cascade,
  name text not null default 'Sticker',
  media text not null,
  kind text not null default 'image',
  mime text,
  duration double precision,
  source_sticker_id text,
  source_owner_id uuid,
  created_at timestamptz not null default now()
);
create index if not exists saved_stickers_owner_created_idx on public.saved_stickers (owner_id, created_at desc);

create table if not exists public.reports (
  id text primary key,
  reporter_id uuid not null references public.profiles (id) on delete cascade,
  target_type text not null,
  target_id text not null,
  target_owner_id uuid references public.profiles (id) on delete set null,
  reason text not null,
  details text,
  sticker_name text,
  sticker_media text,
  sticker_kind text,
  created_at timestamptz not null default now(),
  hide_at timestamptz not null,
  status text not null default 'open',
  resolved_at timestamptz,
  resolved_by uuid references public.profiles (id) on delete set null
);
create index if not exists reports_status_created_idx on public.reports (status, created_at desc);
create index if not exists reports_reporter_target_idx on public.reports (reporter_id, target_id, status);

-- The admin account is Hozy. Non-admin members cannot change this column:
-- update privileges on profiles cover only nickname / avatar / accent / last_seen_at.
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.profiles where id = auth.uid() and is_admin = true);
$$;
revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to authenticated;

update public.profiles set is_admin = true where username = 'hozy_501';

-- Community stickers are readable by every signed-in member; private studio stickers stay owner-only.
drop policy if exists "stickers_select_own" on public.stickers;
drop policy if exists "stickers_select_visible" on public.stickers;
create policy "stickers_select_visible" on public.stickers
  for select to authenticated using (owner_id = auth.uid() or (is_public = true and public.is_member()));

-- Saved copies are private to their owner and independent from the original sticker row.
drop policy if exists "saved_stickers_select_own" on public.saved_stickers;
create policy "saved_stickers_select_own" on public.saved_stickers
  for select to authenticated using (owner_id = auth.uid());

drop policy if exists "saved_stickers_insert_own" on public.saved_stickers;
create policy "saved_stickers_insert_own" on public.saved_stickers
  for insert to authenticated with check (owner_id = auth.uid());

drop policy if exists "saved_stickers_update_own" on public.saved_stickers;
create policy "saved_stickers_update_own" on public.saved_stickers
  for update to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());

drop policy if exists "saved_stickers_delete_own" on public.saved_stickers;
create policy "saved_stickers_delete_own" on public.saved_stickers
  for delete to authenticated using (owner_id = auth.uid());

-- Reports: the reporter sees their own reports, the admin sees every report.
-- Writes go through the security-definer RPCs below, so neither member can forge
-- status changes or dismiss their own report.
drop policy if exists "reports_select_reporter_or_admin" on public.reports;
create policy "reports_select_reporter_or_admin" on public.reports
  for select to authenticated using (reporter_id = auth.uid() or public.is_admin());

alter table public.saved_stickers enable row level security;
alter table public.reports enable row level security;
revoke all on public.saved_stickers, public.reports from anon;
grant select, insert, update, delete on public.saved_stickers to authenticated;
grant select on public.reports to authenticated;

-- Member reports a public sticker they do not own. hide_at gets a random 3–5 minute grace period.
create or replace function public.create_sticker_report(p_target_id text, p_reason text, p_details text default null)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  st public.stickers%rowtype;
  r public.reports%rowtype;
  secs integer;
begin
  if me is null or not public.is_member() then
    raise exception 'NOT_MEMBER';
  end if;
  if p_reason is null or p_reason not in ('sexual', 'bullying', 'hate', 'violence', 'spam', 'other') then
    raise exception 'INVALID_REASON';
  end if;
  select * into st from public.stickers where id = p_target_id;
  if not found or st.is_public is not true then
    raise exception 'STICKER_NOT_FOUND';
  end if;
  if st.owner_id = me then
    raise exception 'CANNOT_REPORT_OWN';
  end if;
  if exists (
    select 1 from public.reports
     where reporter_id = me and target_type = 'sticker' and target_id = p_target_id and status = 'open'
  ) then
    raise exception 'DUPLICATE_REPORT';
  end if;
  secs := 180 + floor(random() * 121)::integer;
  insert into public.reports (
    id, reporter_id, target_type, target_id, target_owner_id, reason, details,
    sticker_name, sticker_media, sticker_kind, created_at, hide_at, status
  ) values (
    'rep-' || replace(gen_random_uuid()::text, '-', ''),
    me, 'sticker', st.id, st.owner_id, p_reason, nullif(trim(coalesce(p_details, '')), ''),
    st.name, st.media, st.kind, now(), now() + make_interval(secs => secs), 'open'
  ) returning * into r;
  return to_jsonb(r);
end;
$$;
revoke all on function public.create_sticker_report(text, text, text) from public;
grant execute on function public.create_sticker_report(text, text, text) to authenticated;

-- Admin dismisses a report: the sticker becomes visible to the reporter again.
create or replace function public.admin_dismiss_report(p_report_id text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'FORBIDDEN';
  end if;
  update public.reports
     set status = 'dismissed', resolved_at = now(), resolved_by = auth.uid()
   where id = p_report_id and status = 'open';
end;
$$;
revoke all on function public.admin_dismiss_report(text) from public;
grant execute on function public.admin_dismiss_report(text) to authenticated;

-- Admin removes the reported sticker from the community for everyone and closes all its open reports.
create or replace function public.admin_remove_reported_sticker(p_report_id text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  t_type text;
  t_id text;
begin
  if not public.is_admin() then
    raise exception 'FORBIDDEN';
  end if;
  select target_type, target_id into t_type, t_id from public.reports where id = p_report_id;
  if t_id is null then
    return;
  end if;
  if t_type = 'sticker' then
    update public.stickers set is_public = false, published_at = null where id = t_id;
  end if;
  update public.reports
     set status = 'removed', resolved_at = now(), resolved_by = auth.uid()
   where target_type = t_type and target_id = t_id and status = 'open';
end;
$$;
revoke all on function public.admin_remove_reported_sticker(text) from public;
grant execute on function public.admin_remove_reported_sticker(text) to authenticated;

-- Realtime for the new tables.
alter table public.saved_stickers replica identity full;
alter table public.reports replica identity full;
do $$
declare
  t text;
begin
  foreach t in array array['saved_stickers', 'reports'] loop
    if not exists (
      select 1 from pg_publication_tables
       where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t
    ) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;
