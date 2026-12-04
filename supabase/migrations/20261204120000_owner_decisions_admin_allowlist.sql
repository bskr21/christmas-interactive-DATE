-- Owner decisions: no host approval needed (content shows on TV immediately), spam limit 20/min,
-- admin by verified email allowlist.
alter table public.event_state alter column moderation_required set default false;
update public.event_state set moderation_required = false;

create or replace function public.submit_entry(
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
      where client_id = p_client_id and created_at > now() - interval '1 minute') >= 20 then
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

-- Admin allowlist: a user becomes admin only once their email is CONFIRMED and is listed here.
create table public.admin_emails (email text primary key check (email = lower(email)));
alter table public.admin_emails enable row level security;
revoke all on public.admin_emails from anon, authenticated;

create function private.promote_allowlisted_admin() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.email_confirmed_at is not null and exists (
    select 1 from public.admin_emails where email = lower(new.email)) then
    insert into public.admins (user_id) values (new.id) on conflict do nothing;
  end if;
  return null;
end $$;
revoke all on function private.promote_allowlisted_admin() from public, anon, authenticated;
create trigger on_auth_user_promote_admin after insert or update of email_confirmed_at, email on auth.users
  for each row execute function private.promote_allowlisted_admin();

insert into public.admin_emails (email) values ('baskara.widhi@gmail.com');
