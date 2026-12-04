// Local smoke test of the migration on PGlite with stubbed auth/storage (not a Supabase replacement).
// Run: npm i @electric-sql/pglite in a scratch dir, copy this file there, node it (all migrations in supabase/migrations are applied in order).
import { PGlite } from '@electric-sql/pglite';
import fs from 'fs';
const db = new PGlite();
await db.exec(`
create role anon nologin; create role authenticated nologin;
create schema auth; create table auth.users(id uuid primary key, email text, email_confirmed_at timestamptz);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.uid',true),'')::uuid $$;
grant usage on schema public, auth to anon, authenticated; grant execute on function auth.uid() to anon, authenticated;
create schema storage; create table storage.buckets(id text primary key,name text,public bool,file_size_limit bigint,allowed_mime_types text[]);
create table storage.objects(id uuid default gen_random_uuid(), bucket_id text, name text); alter table storage.objects enable row level security;
grant usage on schema storage to anon, authenticated; grant all on storage.objects to anon, authenticated;
create publication supabase_realtime;
`);
const mdir = new URL('../migrations/', import.meta.url).pathname;
for (const f of fs.readdirSync(mdir).filter(n => n.endsWith('.sql')).sort()) await db.exec(fs.readFileSync(mdir + f, 'utf8'));
console.log('migration OK');
const E='00000000-0000-4000-8000-000000000001';
const admin='11111111-1111-4111-8111-111111111111';
await db.exec(`insert into auth.users values ('${admin}'); insert into public.admins values ('${admin}');`);
async function as(role, uid, sql){ await db.exec(`set role ${role}; select set_config('request.uid','${uid||''}',false);`);
  try { const r = await db.query(sql); return r.rows; } catch(e){ return 'ERR: '+e.message; } finally { await db.exec('reset role'); } }
const log=(n,v)=>console.log(n,JSON.stringify(v));
const c1='22222222-2222-4222-8222-222222222222';
const k=(n)=>`aaaaaaaa-0000-4000-8000-00000000000${n}`;
const sub=(kind,body,key,c=c1)=>`select public.submit_entry('${E}','${kind}','${body}','Budi','${key}','${c}')`;
log('closed', await as('anon','',sub('sharing','hi',k(1))));
log('admin open', await as('authenticated',admin,`update public.event_state set submissions_open=true where event_id='${E}' returning revision`));
log('anon cannot open', await as('anon','',`update public.event_state set submissions_open=false where event_id='${E}' returning 1`));
log('submit', await as('anon','',sub('sharing','hello',k(1))));
log('dup replay', await as('anon','',sub('sharing','hello',k(1))));
log('other kind w/o active session (ok)', await as('anon','',sub('gratitude','x',k(2),'44444444-4444-4444-8444-444444444444')));
log('too long', await as('anon','',sub('sharing','x'.repeat(601),k(3))));
log('anon sees pending?', await as('anon','',`select count(*) from public.submissions`));
log('anon keys', await as('anon','',`select * from public.submission_keys`));
log('anon direct insert', await as('anon','',`insert into public.submissions(event_id,kind,body) values ('${E}','sharing','x')`));
for (let i=10;i<16;i++) var rl = await as('anon','',sub('sharing','r'+i,k(i%10)+'' ).replace(k(i%10), `bbbbbbbb-0000-4000-8000-0000000000${i}`));
log('rate limit last', rl);
log('admin approve', await as('authenticated',admin,`update public.submissions set status='shown' where body='hello' returning status,moderated_at is not null m`));
log('anon sees shown', await as('anon','',`select body,author_name from public.submissions`));
log('anon select status col', await as('anon','',`select status from public.submissions`));
// gratitude
await db.exec(`reset role`);
log('grat submit', await as('anon','',sub('gratitude','syukur','cccccccc-0000-4000-8000-000000000001','33333333-3333-4333-8333-333333333333')));
const gid=(await db.query(`select id from public.submissions where kind='gratitude'`)).rows[0].id;
log('approve x3', await as('authenticated',admin,`update public.submissions set status='shown' where id='${gid}'`));
await as('authenticated',admin,`update public.submissions set status='skipped' where id='${gid}'`);
await as('authenticated',admin,`update public.submissions set status='shown' where id='${gid}'`);
await as('authenticated',admin,`update public.submissions set status='shown' where id='${gid}'`);
log('ornaments', await as('anon','',`select ornament,pos_x,pos_y from public.ornaments`));
await as('authenticated',admin,`update public.submissions set status='hidden' where id='${gid}'`);
log('ornaments after hide', await as('anon','',`select count(*) from public.ornaments`));
log('photos anon', await as('anon','',`select count(*) from public.photos`));
log('storage anon', await as('anon','',`select count(*) from storage.objects`));
log('revision', (await db.query(`select revision from public.event_state`)).rows);
// BLSS-107 admin_delete_entry
{
  const sid=(await db.query(`select id from public.submissions where kind='gratitude'`)).rows[0].id;
  await as('authenticated',admin,`update public.submissions set status='shown' where id='${sid}'`);
  const rev0=(await db.query(`select revision from public.event_state`)).rows[0].revision;
  log('del anon (denied)', await as('anon','',`select public.admin_delete_entry('${sid}')`));
  log('del non-admin (denied)', await as('authenticated','99999999-9999-4999-8999-999999999999',`select public.admin_delete_entry('${sid}')`));
  log('del admin', await as('authenticated',admin,`select public.admin_delete_entry('${sid}')`));
  log('del again (not_found)', await as('authenticated',admin,`select public.admin_delete_entry('${sid}')`));
  log('ornament cascaded', (await db.query(`select count(*) from public.ornaments where submission_id='${sid}'`)).rows);
  log('revision bumped', (await db.query(`select revision > ${rev0} as bumped from public.event_state`)).rows);
}
