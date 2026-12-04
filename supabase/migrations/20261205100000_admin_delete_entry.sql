-- BLSS-107: admin deletes one Christmas Sharing / Gratitude Tree answer by id.
-- Raw DELETE on submissions already works for admins via RLS, but it is silent when the id does not
-- exist and does not bump event_state.revision (TV/phones refetch on revision). This RPC fixes both.
-- Errors: not_authorized (42501 -> HTTP 403), not_found (PT404 -> HTTP 404).
create or replace function public.admin_delete_entry(p_id uuid)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_event uuid;
  v_kind text;
begin
  if not (select private.is_admin()) then
    raise exception 'not_authorized' using errcode = '42501';
  end if;
  delete from public.submissions
  where id = p_id and kind in ('sharing', 'gratitude')
  returning event_id, kind into v_event, v_kind;
  if not found then
    raise exception 'not_found' using errcode = 'PT404';
  end if;
  -- ornament + submission_keys rows go via ON DELETE CASCADE; bump revision so displays refetch.
  perform private.bump_revision(v_event);
  return jsonb_build_object('id', p_id, 'kind', v_kind, 'deleted', true);
end $$;
revoke all on function public.admin_delete_entry(uuid) from public, anon;
grant execute on function public.admin_delete_entry(uuid) to authenticated;
