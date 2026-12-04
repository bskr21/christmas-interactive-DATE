# Backend contract (Supabase) — MVP: Our Memories, Christmas Sharing, Gratitude Tree

Status: implemented in `supabase/migrations/20261204100000_mvp_memories_sharing_gratitude.sql`; **not yet applied** to the hosted project (needs write access, see PR). Client uses only the project URL + publishable key. Admin = Supabase Auth user listed in `public.admins` (insert manually with service role / SQL editor). The older `christmas_event` table and `christmas-photos` bucket are untouched.

Single event, id `00000000-0000-4000-8000-000000000001`.

## Tables (RLS on everywhere)
| Table | anon (TV/phone) | admin |
|---|---|---|
| `event_state` (1 row) | select | update `active_activity` (`home|memories|sharing|gratitude`), `submissions_open`, `moderation_required` (default false: kiriman langsung tayang), `active_prompt_id`, `slide_duration_sec` (2–60, default 5), `slide_loop`, `slide_shuffle`, `slide_paused`, `slide_index` |
| `prompts` | select | CRUD |
| `photos` | select `status='ready'` | CRUD (`uploading|ready|failed`) |
| `background_music` (≤1 per event) | select | CRUD |
| `submissions` | select shown rows, cols `id,event_id,kind,prompt_id,author_name,body,created_at` | select all, update `status/body/author_name`, delete |
| `ornaments` | select | delete |
| `submission_keys` | none | select |

`submissions.status`: `pending | shown | skipped | hidden`. Limits: sharing ≤600, gratitude ≤180 chars, author ≤40 (optional → show "Anonim").

## Participant write: `submit_entry` (only write path)
```ts
const { data, error } = await supabase.rpc('submit_entry', {
  p_event_id, p_kind: 'sharing' | 'gratitude', p_body, p_author_name /* nullable */,
  p_idempotency_key: attemptUuid, // generate once per attempt, REUSE on retry
  p_client_id: localStorageUuid,   // stable per device
  p_prompt_id: null,
})
// data = { id, status: 'pending'|'shown', duplicate: boolean }
```
Retry with the same `p_idempotency_key` returns the same row with `duplicate:true` (zero duplicates). Errors (`error.message`, HTTP 400): `submissions_closed` (closed or activity mismatch), `invalid_body`, `invalid_kind`, `invalid_prompt`, `rate_limited` (>20/min per client), `missing_keys`, `event_not_found`. Success means persisted; if `status` is `pending` (moderation on), show "menunggu persetujuan host".

## Moderation / ornaments (admin)
`update submissions set status='shown' where id=…`. Gratitude → exactly one ornament (repeat approvals do nothing); `skipped|hidden` removes it. Ornament `ornament` ∈ `star|ball|bell|heart|candy|gift`, `pos_x/pos_y` 0..1 relative to the tree image (server-assigned, deterministic; FE may nudge to avoid overlap).
Queue = `submissions where status='pending' order by created_at` (admin only; anon sees nothing pending).

## Photos (Our Memories)
- HEIC: convert in the browser (e.g. heic2any) to JPEG/WebP before upload; bucket accepts jpeg/png/webp ≤15 MB. Keep `original_name`.
- Flow: insert `photos` row (`status:'uploading'`, `storage_path:'{event}/{photoId}.jpg'`) → upload to bucket `event-photos` → update `status:'ready'` (or `failed`). Delete = delete row + storage object.
- Slideshow read: `photos` where ready order by `sort_order, created_at`; images via `storage.from('event-photos').createSignedUrls(paths, 3600)` (policy only signs registered ready photos). Use `width/height` + `object-fit: contain` to avoid distortion.
- Music: bucket `event-audio` (mp3/mp4/ogg/wav ≤20 MB), one row in `background_music`; TV starts playback after a user gesture.

## Realtime (target ≤3 s)
Publication includes `event_state, submissions, ornaments, photos, prompts, background_music`. TV/phone: load snapshot, subscribe, and **refetch whenever `event_state.revision` changes** (it increments on every state change, every submission insert/status change, every photo change — this also covers hide/skip, which Realtime does not push to anon). Reconcile on reconnect by comparing `revision`.

## Pagination
Keyset on `(created_at desc, id desc)`: `.or('created_at.lt.T,and(created_at.eq.T,id.lt.ID)').limit(20)`; index `submissions_feed_idx`.

## Open decisions
Retention of photos/submissions (no auto-delete implemented); moderation default (off, per owner); anonymity display; whether TV needs an admin-less "operator" token (currently TV = anon read-only, controls require admin login).

## Admin access
Admin = Supabase Auth user whose **confirmed** email is in `public.admin_emails` (a trigger adds them to `public.admins` on sign-up/confirmation). Add more: `insert into public.admin_emails values ('lowercase@email')`.
