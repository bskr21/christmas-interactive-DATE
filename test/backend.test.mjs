import test from 'node:test'
import assert from 'node:assert/strict'
import {makeServer, publicConfig} from '../server.mjs'

const env = {NEXT_PUBLIC_SUPABASE_URL: 'https://abc.supabase.co', NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test', SUPABASE_SERVICE_ROLE_KEY: 'must-not-leak'}

test('server exposes only the public Supabase URL and publishable key', async t => {
  const server = makeServer({env}).listen(0)
  t.after(() => server.close())
  const base = 'http://127.0.0.1:' + server.address().port
  const config = await (await fetch(base + '/api/config')).json()
  assert.deepEqual(config, {url: 'https://abc.supabase.co', key: 'sb_publishable_test'})
  const page = await fetch(base + '/admin')
  assert.match(page.headers.get('content-security-policy'), /connect-src 'self' https:\/\/abc\.supabase\.co/)
  assert.equal((await fetch(base + '/backend.js')).status, 200)
  assert.equal((await fetch(base + '/api/state')).status, 404) // old file-backed API is gone
  assert.equal((await fetch(base + '/api/admin/state', {method: 'POST'})).status, 405)
  assert.equal((await fetch(base + '/api/qr?url=' + encodeURIComponent('http://x.test/join'))).status, 200)
  assert.equal((await fetch(base + '/api/qr?url=' + encodeURIComponent('http://x.test/join#sharing'))).status, 200)
  assert.equal((await fetch(base + '/api/qr?url=' + encodeURIComponent('http://x.test/join#gratitude'))).status, 200)
  assert.equal((await fetch(base + '/api/qr?url=' + encodeURIComponent('http://x.test/join#evil'))).status, 400)
  assert.equal((await fetch(base + '/api/qr?url=' + encodeURIComponent('http://x.test/evil'))).status, 400)
})

test('config is refused when missing or pointing outside supabase.co', () => {
  assert.equal(publicConfig({}), null)
  assert.equal(publicConfig({...env, NEXT_PUBLIC_SUPABASE_URL: 'https://evil.example'}), null)
  assert.equal(publicConfig({SUPABASE_URL: 'https://abc.supabase.co/', SUPABASE_ANON_KEY: 'anon'}).url, 'https://abc.supabase.co')
})

// ---- client adapter against a stubbed Supabase ----
const realFetch = globalThis.fetch
async function load(handler) {
  const store = new Map()
  globalThis.localStorage = {getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: k => store.delete(k)}
  const calls = []
  globalThis.fetch = async (url, init = {}) => {
    url = String(url)
    if (url === '/api/config') return Response.json({url: 'https://abc.supabase.co', key: 'sb_publishable_test'})
    const path = url.replace('https://abc.supabase.co', '')
    calls.push({path, method: init.method || 'GET', body: init.body ? JSON.parse(init.body) : undefined, headers: init.headers})
    const result = handler(path, init)
    return Response.json(result.body ?? result, {status: result.status || 200})
  }
  return {backend: await import('../public/backend.js?' + Math.random()), calls}
}
const state = {event_id: '00000000-0000-4000-8000-000000000001', active_activity: 'sharing', submissions_open: true, active_prompt_id: null, slide_duration_sec: 5, slide_loop: true, slide_paused: true, slide_index: 0, slide_started_at: null, revision: 7, spotlight: {}, music_playing: false}
const prompts = [{id: 'p1', activity: 'sharing', text: 'Cerita?', sort_order: 1, created_at: '2026-01-01'}, {id: 'p2', activity: 'gratitude', text: 'Syukur?', sort_order: 1, created_at: '2026-01-01'}]
const shown = (id, body, extra = {}) => ({id, kind: 'sharing', prompt_id: 'p1', author_name: null, body, status: 'shown', created_at: '2026-01-02', ...extra})

function stub(extra = {}) {
  return path => {
    if (path.startsWith('/rest/v1/event_state')) return [state]
    if (path.startsWith('/rest/v1/prompts')) return prompts
    if (path.startsWith('/rest/v1/photos')) return []
    if (path.startsWith('/rest/v1/background_music')) return []
    if (path.startsWith('/rest/v1/submissions')) {
      assert.doesNotMatch(path, /select=[^&]*status/, 'anon has no grant on submissions.status')
      return [shown('s1', 'Halo'), shown('s2', 'Lain', {prompt_id: 'other'})].map(({status, ...row}) => row)
    }
    return extra[path]?.() ?? {body: {message: 'unexpected ' + path}, status: 500}
  }
}

test('TV state only shows shown stories for the current prompt and follows the spotlight', async t => {
  t.after(() => { globalThis.fetch = realFetch })
  const {backend, calls} = await load(stub())
  const view = await backend.api('/api/state')
  assert.equal(view.prompts.sharing.text, 'Cerita?')
  assert.equal(view.prompts.gratitude.text, 'Syukur?', 'every feature is present, whatever event_state.active_activity says')
  assert.equal(view.tree.total, 0)
  assert.ok(view.slideshow && view.music)
  assert.deepEqual(view.stories.map(s => s.id), ['s1'])
  assert.equal(view.story, null)
  assert.ok(calls.every(call => !call.headers.Authorization), 'TV reads anonymously')
  state.spotlight = {story: 's1', page: 2}
  state.revision++
  const next = await backend.api('/api/state')
  assert.deepEqual(next.story, {id: 's1', name: '', message: 'Halo', page: 2})
  state.spotlight = {}
})

test('state is only refetched when the revision moves', async t => {
  t.after(() => { globalThis.fetch = realFetch })
  const {backend, calls} = await load(stub())
  await backend.api('/api/state')
  const before = calls.length
  await backend.api('/api/state')
  assert.equal(calls.length - before, 1, 'second poll is a single revision check')
})

test('a retry reuses the idempotency key and a closed session is explained', async t => {
  t.after(() => { globalThis.fetch = realFetch })
  const sent = []
  const {backend} = await load(stub({'/rest/v1/rpc/submit_entry': () => ({body: {id: 'x', status: 'shown', duplicate: sent.length > 1}})}))
  const stubbed = globalThis.fetch
  globalThis.fetch = async (url, init) => { if (String(url).includes('submit_entry')) sent.push(JSON.parse(init.body)); return stubbed(url, init) }
  const payload = {id: '11111111-1111-4111-8111-111111111111', activity: 'sharing', prompt: 'Cerita?', name: ' ', message: ' Halo '}
  assert.equal((await backend.api('/api/response', payload)).received, true)
  assert.equal((await backend.api('/api/response', payload)).duplicate, true)
  assert.equal(sent[0].p_idempotency_key, sent[1].p_idempotency_key)
  assert.equal(sent[0].p_client_id, sent[1].p_client_id)
  assert.equal(sent[0].p_author_name, null)
  assert.equal(sent[0].p_body, 'Halo')
  await assert.rejects(backend.api('/api/response', {...payload, prompt: 'Lama?'}), /mengganti pertanyaan/)
  const closed = await load(stub({'/rest/v1/rpc/submit_entry': () => ({body: {message: 'submissions_closed'}, status: 400})}))
  await assert.rejects(closed.backend.api('/api/response', payload), /ditutup oleh host/)
})

test('admin calls without a session never reach Supabase writes', async t => {
  t.after(() => { globalThis.fetch = realFetch })
  const {backend, calls} = await load(stub())
  await assert.rejects(backend.api('/api/admin/session', {open: false}), /Sesi admin berakhir/)
  assert.equal(calls.filter(call => call.method !== 'GET').length, 0)
})
