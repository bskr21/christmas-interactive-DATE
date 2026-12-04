-- MVP backend: Our Memories, Christmas Sharing, Gratitude Tree (+ admin/session control).
-- Additive only: the existing public.christmas_event table and christmas-photos bucket are NOT touched.
-- Roles: anon = participant/TV (no account), authenticated + row in public.admins = host/admin.

------------------------------------------------------------------ admin helper
create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to anon, authenticated;

create table public.admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.admins enable row level security;
revoke all on public.admins from anon, authenticated;
grant select on public.admins to authenticated;
create policy admins_self_read on public.admins for select to authenticated
  using (user_id = (select auth.uid()));

create function private.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.admins where user_id = (select auth.uid()))
$$;
revoke all on function private.is_admin() from public;
grant execute on function private.is_admin() to anon, authenticated;

------------------------------------------------------------------ core tables
create table public.events (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 120),
  created_at timestamptz not null default now()
);

create table public.prompts (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete cascade,
  activity text not null check (activity in ('sharing', 'gratitude')),
  text text not null check (char_length(btrim(text)) between 1 and 200),
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);
create index prompts_event_idx on public.prompts (event_id, activity, sort_order);

-- One row per event: the single source of truth that TV, phones and admin follow.
create table public.event_state (
  event_id uuid primary key references public.events (id) on delete cascade,
  active_activity text not null default 'home'
    check (active_activity in ('home', 'memories', 'sharing', 'gratitude')),
  submissions_open boolean not null default false,
  moderation_required boolean not null default true,
  active_prompt_id uuid references public.prompts (id) on delete set null,
  slide_duration_sec int not null default 5 check (slide_duration_sec between 2 and 60),
  slide_loop boolean not null default true,
  slide_shuffle boolean not null default false,
  slide_paused boolean not null default false,
  slide_index int not null default 0 check (slide_index >= 0),
  revision bigint not null default 0,
  updated_at timestamptz not null default now()
);
create index event_state_prompt_idx on public.event_state (active_prompt_id);

create table public.photos (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete cascade,
  storage_path text not null unique check (char_length(storage_path) between 1 and 300),
  caption text check (caption is null or char_length(caption) <= 200),
  sort_order int not null default 0,
  status text not null default 'uploading' check (status in ('uploading', 'ready', 'failed')),
  original_name text check (original_name is null or char_length(original_name) <= 255),
  mime text not null default 'image/jpeg' check (mime in ('image/jpeg', 'image/png', 'image/webp')),
  size_bytes bigint check (size_bytes is null or size_bytes between 1 and 15728640),
  width int check (width is null or width > 0),
  height int check (height is null or height > 0),
  created_at timestamptz not null default now()
);
create index photos_event_order_idx on public.photos (event_id, sort_order, created_at);

create table public.background_music (
  event_id uuid primary key references public.events (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 200),
  storage_path text not null check (char_length(storage_path) between 1 and 300),
  default_volume numeric(3, 2) not null default 0.5 check (default_volume between 0 and 1),
  updated_at timestamptz not null default now()
);

create table public.submissions (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete cascade,
  kind text not null check (kind in ('sharing', 'gratitude')),
  prompt_id uuid references public.prompts (id) on delete set null,
  author_name text check (author_name is null or char_length(author_name) between 1 and 40),
  body text not null check (char_length(btrim(body)) >= 1),
  status text not null default 'pending' check (status in ('pending', 'shown', 'skipped', 'hidden')),
  created_at timestamptz not null default now(),
  moderated_at timestamptz,
  constraint submissions_body_len check (
    (kind = 'sharing' and char_length(body) <= 600) or (kind = 'gratitude' and char_length(body) <= 180))
);
create index submissions_feed_idx on public.submissions (event_id, kind, status, created_at desc, id desc);
create index submissions_prompt_idx on public.submissions (prompt_id);

-- Client identifiers live apart from submissions so Realtime/public reads never expose them.
create table public.submission_keys (
  submission_id uuid primary key references public.submissions (id) on delete cascade,
  event_id uuid not null references public.events (id) on delete cascade,
  client_id uuid not null,
  idempotency_key uuid not null,
  created_at timestamptz not null default now(),
  unique (event_id, idempotency_key)
);
create index submission_keys_client_idx on public.submission_keys (client_id, created_at desc);

create table public.ornaments (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete cascade,
  submission_id uuid not null unique references public.submissions (id) on delete cascade,
  ornament text not null check (ornament in ('star', 'ball', 'bell', 'heart', 'candy', 'gift')),
  pos_x numeric(5, 4) not null check (pos_x between 0 and 1),
  pos_y numeric(5, 4) not null check (pos_y between 0 and 1),
  created_at timestamptz not null default now()
);
create index ornaments_event_idx on public.ornaments (event_id, created_at);

------------------------------------------------------------------ triggers
create function private.event_state_before_update() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.revision := old.revision + 1;
  new.updated_at := now();
  return new;
end $$;
create trigger event_state_rev before update on public.event_state
  for each row execute function private.event_state_before_update();

create function private.bump_revision(p_event uuid) returns void
language sql security definer set search_path = '' as $$
  update public.event_state set submissions_open = submissions_open where event_id = p_event
$$;
revoke all on function private.bump_revision(uuid) from public, anon, authenticated;

create function private.submission_before_update() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.status is distinct from old.status then new.moderated_at := now(); end if;
  return new;
end $$;
create trigger submissions_mod before update on public.submissions
  for each row execute function private.submission_before_update();

-- Approving a gratitude = exactly one ornament (unique submission_id => repeats are no-ops);
-- skipping/hiding removes it. Position/type are deterministic from the submission id.
create function private.submission_after_change() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  h1 numeric := abs(hashtextextended(new.id::text, 1) % 10000) / 10000.0;
  h2 numeric := abs(hashtextextended(new.id::text, 2) % 10000) / 10000.0;
  half numeric := 0.06 + 0.34 * h1;
begin
  if new.kind = 'gratitude' then
    if new.status = 'shown' then
      insert into public.ornaments (event_id, submission_id, ornament, pos_x, pos_y)
      values (new.event_id, new.id,
        (array['star','ball','bell','heart','candy','gift'])[1 + abs(hashtextextended(new.id::text, 3) % 6)::int],
        round(0.5 + (h2 - 0.5) * 2 * half, 4), round(0.12 + 0.76 * h1, 4))
      on conflict (submission_id) do nothing;
    else
      delete from public.ornaments where submission_id = new.id;
    end if;
  end if;
  perform private.bump_revision(new.event_id);
  return null;
end $$;
revoke all on function private.submission_after_change() from public, anon, authenticated;
create trigger submissions_after after insert or update of status on public.submissions
  for each row execute function private.submission_after_change();

create function private.photo_after_change() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform private.bump_revision(coalesce(new.event_id, old.event_id));
  return null;
end $$;
revoke all on function private.photo_after_change() from public, anon, authenticated;
create trigger photos_after after insert or update or delete on public.photos
  for each row execute function private.photo_after_change();

------------------------------------------------------------------ participant RPC
-- The only write path for participants. Idempotent per (event, idempotency_key), rate limited,
-- rejected when submissions are closed or the active activity does not match.
create function public.submit_entry(
  p_event_id uuid, p_kind text, p_body text, p_author_name text,
  p_idempotency_key uuid, p_client_id uuid, p_prompt_id uuid default null
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  st public.event_state;
  v_id uuid;
  v_status text;
  v_body text := btrim(coalesce(p_body, ''));
  v_author text := nullif(btrim(coalesce(p_author_name, '')), '');
  v_max int;
begin
  if p_kind not in ('sharing', 'gratitude') then
    raise exception 'invalid_kind' using errcode = '22023';
  end if;
  if p_idempotency_key is null or p_client_id is null then
    raise exception 'missing_keys' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_event_id::text || p_idempotency_key::text, 0));

  select s.id, s.status into v_id, v_status
  from public.submission_keys k join public.submissions s on s.id = k.submission_id
  where k.event_id = p_event_id and k.idempotency_key = p_idempotency_key;
  if found then
    return jsonb_build_object('id', v_id, 'status', v_status, 'duplicate', true);
  end if;

  select * into st from public.event_state where event_id = p_event_id;
  if not found then raise exception 'event_not_found' using errcode = 'P0002'; end if;
  if not st.submissions_open or st.active_activity <> p_kind then
    raise exception 'submissions_closed' using errcode = 'P0001';
  end if;

  v_max := case p_kind when 'sharing' then 600 else 180 end;
  if char_length(v_body) < 1 or char_length(v_body) > v_max
     or (v_author is not null and char_length(v_author) > 40) then
    raise exception 'invalid_body' using errcode = '22023';
  end if;
  if p_prompt_id is not null and not exists (
    select 1 from public.prompts where id = p_prompt_id and event_id = p_event_id and activity = p_kind) then
    raise exception 'invalid_prompt' using errcode = '22023';
  end if;
  if (select count(*) from public.submission_keys
      where client_id = p_client_id and created_at > now() - interval '1 minute') >= 5 then
    raise exception 'rate_limited' using errcode = 'P0001';
  end if;

  insert into public.submissions (event_id, kind, prompt_id, author_name, body, status)
  values (p_event_id, p_kind, p_prompt_id, v_author, v_body,
          case when st.moderation_required then 'pending' else 'shown' end)
  returning id, status into v_id, v_status;
  insert into public.submission_keys (submission_id, event_id, client_id, idempotency_key)
  values (v_id, p_event_id, p_client_id, p_idempotency_key);

  return jsonb_build_object('id', v_id, 'status', v_status, 'duplicate', false);
end $$;
revoke all on function public.submit_entry(uuid, text, text, text, uuid, uuid, uuid) from public;
grant execute on function public.submit_entry(uuid, text, text, text, uuid, uuid, uuid) to anon, authenticated;

------------------------------------------------------------------ RLS + grants
alter table public.events enable row level security;
alter table public.prompts enable row level security;
alter table public.event_state enable row level security;
alter table public.photos enable row level security;
alter table public.background_music enable row level security;
alter table public.submissions enable row level security;
alter table public.submission_keys enable row level security;
alter table public.ornaments enable row level security;

revoke all on public.events, public.prompts, public.event_state, public.photos,
  public.background_music, public.submissions, public.submission_keys, public.ornaments
  from anon, authenticated;

-- Public (TV/participant) reads: display-safe rows/columns only.
grant select on public.events, public.prompts, public.event_state, public.background_music,
  public.ornaments, public.photos to anon, authenticated;
grant select (id, event_id, kind, prompt_id, author_name, body, created_at) on public.submissions to anon;
grant select on public.submissions, public.submission_keys to authenticated;

-- Admin writes (RLS restricts every one of these to rows where private.is_admin()).
grant insert, update, delete on public.events, public.prompts, public.photos,
  public.background_music to authenticated;
grant insert, delete on public.event_state to authenticated;
grant update (active_activity, submissions_open, moderation_required, active_prompt_id,
  slide_duration_sec, slide_loop, slide_shuffle, slide_paused, slide_index) on public.event_state to authenticated;
grant update (status, body, author_name) on public.submissions to authenticated;
grant delete on public.submissions, public.ornaments to authenticated;

create policy events_read on public.events for select to anon, authenticated using (true);
create policy events_admin on public.events for all to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));
create policy prompts_read on public.prompts for select to anon, authenticated using (true);
create policy prompts_admin on public.prompts for all to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));
create policy event_state_read on public.event_state for select to anon, authenticated using (true);
create policy event_state_admin on public.event_state for all to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));
create policy music_read on public.background_music for select to anon, authenticated using (true);
create policy music_admin on public.background_music for all to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));
create policy photos_read on public.photos for select to anon, authenticated
  using (status = 'ready' or (select private.is_admin()));
create policy photos_admin on public.photos for all to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));
create policy ornaments_read on public.ornaments for select to anon, authenticated using (true);
create policy ornaments_admin on public.ornaments for delete to authenticated
  using ((select private.is_admin()));
create policy submissions_read on public.submissions for select to anon, authenticated
  using (status = 'shown' or (select private.is_admin()));
create policy submissions_admin_update on public.submissions for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));
create policy submissions_admin_delete on public.submissions for delete to authenticated
  using ((select private.is_admin()));
create policy submission_keys_admin on public.submission_keys for select to authenticated
  using ((select private.is_admin()));

------------------------------------------------------------------ storage
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('event-photos', 'event-photos', false, 15728640, array['image/jpeg', 'image/png', 'image/webp']),
  ('event-audio', 'event-audio', false, 20971520, array['audio/mpeg', 'audio/mp4', 'audio/ogg', 'audio/wav'])
on conflict (id) do nothing;

-- Signed URLs only for registered, ready photos / the registered song (admin: everything).
create policy event_media_read on storage.objects for select to anon, authenticated
  using (
    bucket_id in ('event-photos', 'event-audio') and (
      (select private.is_admin())
      or exists (select 1 from public.photos p where p.storage_path = storage.objects.name and p.status = 'ready')
      or exists (select 1 from public.background_music m where m.storage_path = storage.objects.name)));
create policy event_media_admin_write on storage.objects for insert to authenticated
  with check (bucket_id in ('event-photos', 'event-audio') and (select private.is_admin()));
create policy event_media_admin_update on storage.objects for update to authenticated
  using (bucket_id in ('event-photos', 'event-audio') and (select private.is_admin()))
  with check (bucket_id in ('event-photos', 'event-audio') and (select private.is_admin()));
create policy event_media_admin_delete on storage.objects for delete to authenticated
  using (bucket_id in ('event-photos', 'event-audio') and (select private.is_admin()));

------------------------------------------------------------------ realtime + seed
alter publication supabase_realtime add table
  public.event_state, public.submissions, public.ornaments, public.photos,
  public.prompts, public.background_music;

insert into public.events (id, name) values
  ('00000000-0000-4000-8000-000000000001', 'Christmas DATE GRAHA RAYA 3');
insert into public.event_state (event_id) values ('00000000-0000-4000-8000-000000000001');
insert into public.prompts (event_id, activity, text, sort_order) values
  ('00000000-0000-4000-8000-000000000001', 'sharing', 'Ceritakan momen Natal yang paling berkesan buatmu.', 1),
  ('00000000-0000-4000-8000-000000000001', 'gratitude', 'Untuk apa kamu bersyukur tahun ini?', 1);
