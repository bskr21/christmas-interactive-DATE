-- TV sync fields on event_state. Written only by admins (existing RLS policy
-- event_state_admin_update + column-level UPDATE grant below). revision still
-- bumps via the existing BEFORE UPDATE trigger (private.event_state_before_update).
alter table public.event_state
  add column if not exists spotlight jsonb not null default '{}'::jsonb,
  add column if not exists slide_started_at timestamptz,
  add column if not exists music_playing boolean not null default false;

alter table public.event_state
  drop constraint if exists event_state_spotlight_is_object;
alter table public.event_state
  add constraint event_state_spotlight_is_object check (jsonb_typeof(spotlight) = 'object');

grant update (spotlight, slide_started_at, music_playing) on public.event_state to authenticated;
