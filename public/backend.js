// Supabase backend for the three MVP features. Plain fetch against the public REST/Auth/Storage
// endpoints, so the browser only ever holds the project URL and the publishable (anon) key.
// `api(route, body)` keeps the shape the UI was built against; see docs/API_CONTRACT.md for the tables.
const EVENT = '00000000-0000-4000-8000-000000000001'
const TREE_SIZE = 24
const SESSION = 'christmas-date:session'
const CLIENT = 'christmas-date:client'
const limits = {sharing: 600, gratitude: 180}

let config
let clockOffset = 0
const signed = new Map() // storage path -> {url, until}
let lastRevision = null
let cachedPublic = null
let cachedAt = 0

const fail = (message, status) => { throw Object.assign(new Error(message), {status}) }
const read = (name, fallback) => { try { return JSON.parse(localStorage.getItem(name)) ?? fallback } catch { return fallback } }
const write = (name, value) => { try { value === null ? localStorage.removeItem(name) : localStorage.setItem(name, JSON.stringify(value)) } catch { /* private mode */ } }
const uuid = () => crypto.randomUUID()

async function settings() {
  if (config) return config
  const response = await fetch('/api/config', {signal: AbortSignal.timeout(6000)})
  const data = await response.json()
  if (!response.ok || !data.url || !data.key) fail('Layanan data belum dikonfigurasi.', 503)
  return config = data
}

// ---------- auth (admin only; participants and TV stay anonymous) ----------
let session = read(SESSION, null)
function keepSession(data) {
  session = data?.access_token ? {access_token: data.access_token, refresh_token: data.refresh_token, expires_at: data.expires_at || Math.floor(Date.now() / 1000) + (data.expires_in || 3600), email: data.user?.email || session?.email || ''} : null
  write(SESSION, session)
}
async function accessToken() {
  if (!session) return null
  if (session.expires_at - 60 > Date.now() / 1000) return session.access_token
  const {url, key} = await settings()
  const response = await fetch(url + '/auth/v1/token?grant_type=refresh_token', {method: 'POST', headers: {apikey: key, 'Content-Type': 'application/json'}, body: JSON.stringify({refresh_token: session.refresh_token}), signal: AbortSignal.timeout(8000)})
  if (!response.ok) { keepSession(null); return null }
  keepSession(await response.json())
  return session?.access_token || null
}
// Magic-link return: tokens arrive in the URL fragment.
export function consumeAuthRedirect() {
  const params = new URLSearchParams(location.hash.slice(1))
  if (params.get('error_description')) { history.replaceState(null, '', location.pathname); return params.get('error_description').replace(/\+/g, ' ') }
  if (!params.get('access_token')) return ''
  keepSession({access_token: params.get('access_token'), refresh_token: params.get('refresh_token'), expires_in: Number(params.get('expires_in')) || 3600, expires_at: Number(params.get('expires_at')) || 0})
  history.replaceState(null, '', location.pathname)
  return ''
}
export async function sendMagicLink(email) {
  const {url, key} = await settings()
  const response = await fetch(url + '/auth/v1/otp?redirect_to=' + encodeURIComponent(location.origin + '/admin'), {method: 'POST', headers: {apikey: key, 'Content-Type': 'application/json'}, body: JSON.stringify({email: email.trim().toLowerCase(), create_user: true}), signal: AbortSignal.timeout(10000)})
  if (!response.ok) fail(response.status === 429 ? 'Terlalu sering meminta tautan. Tunggu sebentar lalu coba lagi.' : 'Tautan masuk gagal dikirim. Periksa alamat email.', response.status)
}
export const signedInEmail = () => session?.email || ''
export const hasSession = () => Boolean(session)
export function signOut() { keepSession(null); cachedPublic = null; lastRevision = null }

// ---------- REST ----------
async function call(path, {method = 'GET', body, headers = {}, auth = false, raw = false, timeout = 8000} = {}) {
  const {url, key} = await settings()
  const token = auth ? await accessToken() : null
  if (auth && !token) fail('Sesi admin berakhir. Masuk lagi.', 401)
  let response
  try {
    response = await fetch(url + path, {method, headers: {apikey: key, ...(token ? {Authorization: 'Bearer ' + token} : {}), ...(body !== undefined && !(body instanceof Blob) ? {'Content-Type': 'application/json'} : {}), ...headers}, body: body === undefined || body instanceof Blob ? body : JSON.stringify(body), signal: AbortSignal.timeout(timeout)})
  } catch { fail('Tidak bisa terhubung ke server. Coba lagi.', 0) }
  const date = Date.parse(response.headers.get('date') || '')
  if (date) clockOffset = date - Date.now()
  if (raw) return response
  const text = await response.text()
  let data = null
  try { data = text ? JSON.parse(text) : null } catch { /* non-JSON body */ }
  if (!response.ok) {
    const message = data?.message || data?.error || ''
    if (response.status === 401 || response.status === 403) fail('Akun ini tidak punya akses admin.', response.status)
    fail(message || 'Server menolak permintaan.', response.status)
  }
  return data
}
const rest = (table, query = '', options = {}) => call('/rest/v1/' + table + (query ? '?' + query : ''), options)
const one = async (table, query, options) => (await rest(table, query, options))?.[0]

async function signUrls(bucket, paths) {
  const now = Date.now()
  const missing = [...new Set(paths)].filter(path => !(signed.get(path)?.until > now))
  if (missing.length) {
    const data = await call('/storage/v1/object/sign/' + bucket, {method: 'POST', body: {expiresIn: 3600, paths: missing}})
    const {url} = await settings()
    for (const entry of data || []) {
      if (entry.signedURL) signed.set(entry.path, {url: url + '/storage/v1' + entry.signedURL, until: now + 50 * 60 * 1000})
    }
  }
  return paths.map(path => signed.get(path)?.url || '')
}

// ---------- reading state ----------
function pickPrompt(prompts, activity, activeId) {
  const rows = prompts.filter(row => row.activity === activity).sort((a, b) => a.sort_order - b.sort_order || a.created_at.localeCompare(b.created_at))
  return rows.find(row => row.id === activeId) || rows[0] || null
}
const view = row => ({id: row.id, name: row.author_name || '', message: row.body})

async function snapshot(admin) {
  const [state, prompts, photos, music, submissions] = await Promise.all([
    one('event_state', 'select=*&event_id=eq.' + EVENT),
    rest('prompts', 'select=id,activity,text,sort_order,created_at&event_id=eq.' + EVENT),
    rest('photos', 'select=id,storage_path,caption,original_name,sort_order,status,created_at&event_id=eq.' + EVENT + (admin ? '' : '&status=eq.ready') + '&order=sort_order.asc,created_at.asc'),
    one('background_music', 'select=title,storage_path&event_id=eq.' + EVENT),
    // RLS already limits anon to shown rows; anon has no grant on the status column, so it cannot be filtered on either
    rest('submissions', 'select=id,kind,prompt_id,author_name,body,' + (admin ? 'status,' : '') + 'created_at&event_id=eq.' + EVENT + '&order=created_at.asc&limit=500', {auth: admin})
  ])
  if (!state) fail('Acara belum disiapkan.', 404)
  const ready = photos.filter(photo => photo.status === 'ready')
  const urls = await signUrls('event-photos', admin ? photos.map(photo => photo.storage_path) : ready.map(photo => photo.storage_path))
  const bySource = new Map((admin ? photos : ready).map((photo, i) => [photo.id, urls[i]]))
  const album = (admin ? photos : ready).map(photo => ({id: photo.id, src: bySource.get(photo.id), name: photo.caption || photo.original_name || 'Foto', failed: photo.status === 'failed', status: photo.status, path: photo.storage_path}))
  const musicUrl = music?.storage_path ? (await signUrls('event-audio', [music.storage_path]))[0] : ''
  return {state, prompts, album, music, musicUrl, submissions}
}

// The TV is one screen that the operator navigates with the mouse, so every feature's data is always present.
function compose({state, prompts, album, music, musicUrl, submissions}) {
  const picked = {sharing: pickPrompt(prompts, 'sharing', state.active_prompt_id), gratitude: pickPrompt(prompts, 'gratitude', state.active_prompt_id)}
  const spot = state.spotlight || {}
  const slideshow = {items: album.filter(item => !item.failed).map(({id, src, name}) => ({id, src, name, failed: false})), playing: !state.slide_paused, duration: state.slide_duration_sec, repeat: state.slide_loop, counter: state.slide_index, since: state.slide_started_at ? Date.parse(state.slide_started_at) : 0}
  const shown = submissions.filter(item => (item.status ?? 'shown') === 'shown') // anon only ever receives shown rows (and has no grant on the status column)
  const stories = shown.filter(item => item.kind === 'sharing' && (!item.prompt_id || item.prompt_id === picked.sharing?.id)).slice(-50)
  const story = stories.find(item => item.id === spot.story)
  const all = shown.filter(item => item.kind === 'gratitude')
  const pages = Math.max(1, Math.ceil(all.length / TREE_SIZE))
  const page = Math.min(Number.isInteger(spot.treePage) ? spot.treePage : pages - 1, pages - 1)
  const card = all.find(item => item.id === spot.card) || all.at(-1)
  const result = {
    revision: state.revision, open: state.submissions_open, now: Date.now() + clockOffset,
    prompts: {sharing: {id: picked.sharing?.id || null, text: picked.sharing?.text || ''}, gratitude: {id: picked.gratitude?.id || null, text: picked.gratitude?.text || ''}},
    story: story ? {...view(story), page: Number.isInteger(spot.page) ? spot.page : 0} : null,
    stories: stories.map(view),
    messages: all.slice(page * TREE_SIZE, (page + 1) * TREE_SIZE).map(view),
    tree: {total: all.length, page, pages, size: TREE_SIZE, card: card ? view(card) : null},
    slideshow: {...slideshow, index: 0},
    music: {src: musicUrl, name: music?.title || '', enabled: state.music_playing && Boolean(musicUrl)}
  }
  return {result, slideshow, picked, album, state, submissions, prompts, music}
}

// Realtime target is ≤3 s: poll the revision (every state, submission and photo change bumps it) and refetch only when it moves.
async function publicState() {
  const head = await one('event_state', 'select=revision&event_id=eq.' + EVENT)
  if (!head) fail('Acara belum disiapkan.', 404)
  const stale = Date.now() - cachedAt > 40 * 60 * 1000 // signed URLs last an hour
  if (head.revision !== lastRevision || !cachedPublic || stale) {
    cachedPublic = compose(await snapshot(false)).result
    lastRevision = head.revision
    cachedAt = Date.now()
  }
  return {...cachedPublic, now: Date.now() + clockOffset}
}

async function adminState() {
  const ok = await one('admins', 'select=user_id', {auth: true})
  if (!ok) fail('Akun ini belum terdaftar sebagai admin. Gunakan email yang sudah didaftarkan dan sudah terverifikasi.', 403)
  const data = compose(await snapshot(true))
  const {state, picked, album, submissions, prompts, music} = data
  const text = id => prompts.find(row => row.id === id)?.text
  const now = Date.now() + clockOffset
  const count = album.filter(item => !item.failed).length
  const raw = state.slide_index + (!state.slide_paused && state.slide_started_at ? Math.floor((now - Date.parse(state.slide_started_at)) / (state.slide_duration_sec * 1000)) : 0)
  return {
    revision: state.revision, open: state.submissions_open, now, limits,
    prompts: {sharing: picked.sharing?.text || '', gratitude: picked.gratitude?.text || ''},
    slideshow: {playing: !state.slide_paused, duration: state.slide_duration_sec, repeat: state.slide_loop, counter: state.slide_index, since: state.slide_started_at ? Date.parse(state.slide_started_at) : 0},
    index: count ? (state.slide_loop ? raw % count : Math.min(raw, count - 1)) : 0,
    album, music: {name: music?.title || 'Belum ada lagu', playing: state.music_playing, has: Boolean(music?.storage_path)}, spotlight: state.spotlight || {},
    responses: submissions.map(item => ({id: item.id, activity: item.kind, name: item.author_name || '', message: item.body, status: item.status === 'shown' ? 'approved' : item.status, consent: true, prompt: text(item.prompt_id) || picked[item.kind]?.text || ''})),
    _playable: count, _state: state
  }
}

// ---------- writes ----------
const patchState = fields => rest('event_state', 'event_id=eq.' + EVENT, {method: 'PATCH', auth: true, body: fields, headers: {Prefer: 'return=minimal'}})
const isoNow = () => new Date(Date.now() + clockOffset).toISOString()
const submitErrors = {
  submissions_closed: 'Pengiriman sedang ditutup oleh host. Drafmu tetap tersimpan di HP ini.',
  rate_limited: 'Terlalu banyak kiriman dalam semenit. Tunggu sebentar lalu coba lagi.',
  invalid_body: 'Isi pesan harus 1–%LIMIT% karakter.', invalid_kind: 'Sesi tidak dikenal.', invalid_prompt: 'Pertanyaan sudah diganti host. Drafmu masih tersedia.',
  missing_keys: 'Kiriman tidak lengkap. Muat ulang halaman.', event_not_found: 'Acara belum disiapkan.'
}
async function submit(input) {
  const kind = input.activity
  if (!(kind in limits)) fail('Fitur tidak dikenal.', 400)
  const current = await publicState()
  const target = current.prompts[kind]
  if (target.text !== input.prompt) fail('Host sudah mengganti pertanyaan. Drafmu masih tersedia.', 409)
  const clientId = read(CLIENT, null) || (write(CLIENT, uuid()), read(CLIENT, null))
  try {
    const data = await call('/rest/v1/rpc/submit_entry', {method: 'POST', body: {p_event_id: EVENT, p_kind: kind, p_body: String(input.message).trim(), p_author_name: String(input.name || '').trim() || null, p_idempotency_key: input.id, p_client_id: clientId, p_prompt_id: target.id}})
    return {received: true, status: data?.status, duplicate: Boolean(data?.duplicate)}
  } catch (error) {
    const code = Object.keys(submitErrors).find(name => error.message.includes(name))
    if (code) fail(submitErrors[code].replace('%LIMIT%', limits[kind]), 400)
    throw error
  }
}

async function slideshow(input) {
  const admin = await adminState()
  const s = admin.slideshow
  const here = admin.index
  const count = admin._playable
  const settle = {slide_index: here, slide_started_at: isoNow()}
  const fields = {}
  if ('duration' in input) {
    if (!Number.isInteger(input.duration) || input.duration < 2 || input.duration > 60) fail('Durasi harus 2–60 detik.', 400)
    Object.assign(fields, settle, {slide_duration_sec: input.duration})
  }
  if ('repeat' in input) {
    if (typeof input.repeat !== 'boolean') fail('Pengaturan ulang tidak valid.', 400)
    Object.assign(fields, settle, {slide_loop: input.repeat})
  }
  if (input.action) {
    if (!['play', 'pause', 'next', 'prev'].includes(input.action)) fail('Aksi slideshow tidak valid.', 400)
    if (!count) fail('Album kosong. Tambahkan foto sebelum memulai.', 409)
    Object.assign(fields, settle)
    if (input.action === 'play') fields.slide_paused = false
    if (input.action === 'pause') fields.slide_paused = true
    if (input.action === 'next') fields.slide_index = s.repeat ? (here + 1) % count : Math.min(here + 1, count - 1)
    if (input.action === 'prev') fields.slide_index = s.repeat ? (here - 1 + count) % count : Math.max(here - 1, 0)
  }
  if (Object.keys(fields).length) await patchState(fields)
}

async function setPrompt({activity, prompt}) {
  if (!(activity in limits)) fail('Pilih fitur yang tersedia.', 400)
  const text = String(prompt || '').trim()
  if (!text || text.length > 200) fail('Isi pertanyaan dengan 1–200 karakter.', 400)
  const prompts = await rest('prompts', 'select=id,activity,text,sort_order,created_at&event_id=eq.' + EVENT, {auth: true})
  const state = await one('event_state', 'select=active_prompt_id&event_id=eq.' + EVENT)
  const row = pickPrompt(prompts, activity, state.active_prompt_id)
  if (row) {
    if (row.text !== text) await rest('prompts', 'id=eq.' + row.id, {method: 'PATCH', auth: true, body: {text}, headers: {Prefer: 'return=minimal'}})
  } else await rest('prompts', '', {method: 'POST', auth: true, body: {event_id: EVENT, activity, text, sort_order: 1}, headers: {Prefer: 'return=minimal'}})
}

async function setSpotlight(input) {
  const state = await one('event_state', 'select=spotlight&event_id=eq.' + EVENT)
  const next = {...(state?.spotlight || {})}
  const pageOf = value => Number.isInteger(value) && value >= 0 && value < 1000 ? value : fail('Halaman tidak valid.', 400)
  const reveal = async id => {
    const row = await one('submissions', 'select=id,status&id=eq.' + encodeURIComponent(id), {auth: true})
    if (!row) fail('Kiriman tidak ditemukan.', 404)
    if (row.status !== 'shown') await rest('submissions', 'id=eq.' + row.id, {method: 'PATCH', auth: true, body: {status: 'shown'}, headers: {Prefer: 'return=minimal'}})
  }
  if ('story' in input) {
    if (input.story !== null) await reveal(input.story)
    if (next.story !== input.story) next.page = 0
    if (input.story === null) { delete next.story; delete next.page } else next.story = input.story
  }
  if ('page' in input) next.page = pageOf(input.page)
  if ('card' in input) {
    if (input.card !== null) await reveal(input.card)
    if (input.card === null) delete next.card; else next.card = input.card
  }
  if ('treePage' in input) {
    if (input.treePage === null) delete next.treePage; else next.treePage = pageOf(input.treePage)
  }
  await patchState({spotlight: next})
}

async function moderate({id, status}) {
  const map = {approved: 'shown', skipped: 'skipped', hidden: 'hidden', pending: 'pending'}
  if (!map[status]) fail('Tindakan moderasi tidak valid.', 400)
  await rest('submissions', 'id=eq.' + encodeURIComponent(id), {method: 'PATCH', auth: true, body: {status: map[status]}, headers: {Prefer: 'return=minimal'}})
  if (status !== 'approved') {
    const state = await one('event_state', 'select=spotlight&event_id=eq.' + EVENT)
    const spot = {...(state?.spotlight || {})}
    let changed = false
    for (const field of ['story', 'card']) if (spot[field] === id) { delete spot[field]; if (field === 'story') delete spot.page; changed = true }
    if (changed) await patchState({spotlight: spot})
  }
}

// Permanent delete (admin RLS policy submissions_admin_delete; ornaments/keys cascade). Clears the TV spotlight if it points at the row.
async function removeSubmission({id}) {
  if (!id) fail('Kiriman tidak valid.', 400)
  const gone = await rest('submissions', 'id=eq.' + encodeURIComponent(id), {method: 'DELETE', auth: true, headers: {Prefer: 'return=representation'}})
  if (!gone?.length) fail('Kiriman tidak ditemukan atau sudah dihapus.', 404)
  const state = await one('event_state', 'select=spotlight&event_id=eq.' + EVENT)
  const spot = {...(state?.spotlight || {})}
  let changed = false
  for (const field of ['story', 'card']) if (spot[field] === id) { delete spot[field]; if (field === 'story') delete spot.page; changed = true }
  if (changed) await patchState({spotlight: spot})
}

async function album(input) {
  const rows = await rest('photos', 'select=id,storage_path,sort_order,created_at&event_id=eq.' + EVENT + '&order=sort_order.asc,created_at.asc', {auth: true})
  const index = rows.findIndex(row => row.id === input.id)
  if (index < 0) fail('Foto tidak ditemukan.', 404)
  const patch = (id, body) => rest('photos', 'id=eq.' + id, {method: 'PATCH', auth: true, body, headers: {Prefer: 'return=minimal'}})
  if (input.action === 'remove') {
    await rest('photos', 'id=eq.' + input.id, {method: 'DELETE', auth: true, headers: {Prefer: 'return=minimal'}})
    await call('/storage/v1/object/event-photos/' + rows[index].storage_path, {method: 'DELETE', auth: true}).catch(() => {}) // row is gone; a leftover object is harmless
    signed.delete(rows[index].storage_path)
  } else if (input.action === 'retry') await patch(input.id, {status: 'ready'})
  else if (input.action === 'move' && (input.dir === -1 || input.dir === 1)) {
    const target = index + input.dir
    if (target < 0 || target >= rows.length) return
    const order = rows.map(row => row.id)
    ;[order[index], order[target]] = [order[target], order[index]]
    await Promise.all(order.map((id, position) => patch(id, {sort_order: position})))
  } else fail('Aksi album tidak valid.', 400)
}

export async function uploadPhoto(file) {
  const types = {'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp'}
  let blob = file
  let type = file.type
  if (/\.(heic|heif)$/i.test(file.name) || /hei[cf]/.test(type)) {
    // Convert in the browser; only browsers that can decode HEIC (Safari) manage this.
    try {
      const bitmap = await createImageBitmap(file)
      const canvas = Object.assign(document.createElement('canvas'), {width: bitmap.width, height: bitmap.height})
      canvas.getContext('2d').drawImage(bitmap, 0, 0)
      blob = await new Promise((resolve, reject) => canvas.toBlob(out => out ? resolve(out) : reject(new Error('x')), 'image/jpeg', .9))
      type = 'image/jpeg'
    } catch { fail('HEIC tidak bisa dikonversi di browser ini. Ekspor ke JPEG atau gunakan Safari.', 415) }
  }
  if (!types[type]) fail('Format tidak didukung. Gunakan JPEG, PNG, WebP, atau HEIC.', 415)
  if (blob.size > 15 * 1024 * 1024) fail('Lebih dari 15 MB.', 413)
  const size = await createImageBitmap(blob).then(bitmap => ({width: bitmap.width, height: bitmap.height}), () => ({}))
  const id = uuid()
  const path = EVENT + '/' + id + '.' + types[type]
  const last = await one('photos', 'select=sort_order&event_id=eq.' + EVENT + '&order=sort_order.desc&limit=1', {auth: true})
  await rest('photos', '', {method: 'POST', auth: true, headers: {Prefer: 'return=minimal'}, body: {id, event_id: EVENT, storage_path: path, original_name: file.name.slice(0, 120), mime: type, size_bytes: blob.size, status: 'uploading', sort_order: (last?.sort_order ?? -1) + 1, ...size}})
  try {
    const response = await call('/storage/v1/object/event-photos/' + path, {method: 'POST', auth: true, raw: true, body: blob, headers: {'Content-Type': type, 'x-upsert': 'true'}, timeout: 60000})
    if (!response.ok) throw new Error('upload')
    await rest('photos', 'id=eq.' + id, {method: 'PATCH', auth: true, body: {status: 'ready'}, headers: {Prefer: 'return=minimal'}})
  } catch (error) {
    await rest('photos', 'id=eq.' + id, {method: 'PATCH', auth: true, body: {status: 'failed'}, headers: {Prefer: 'return=minimal'}}).catch(() => {})
    fail(error.status ? error.message : 'Unggahan gagal. Coba lagi.', error.status || 0)
  }
}

export async function uploadMusic(file) {
  const types = {'audio/mpeg': 'mp3', 'audio/mp4': 'm4a', 'audio/ogg': 'ogg', 'audio/wav': 'wav', 'audio/x-wav': 'wav'}
  if (!types[file.type]) fail('Format musik tidak didukung. Gunakan MP3, M4A, OGG, atau WAV.', 415)
  if (file.size > 20 * 1024 * 1024) fail('Lebih dari 20 MB.', 413)
  const path = EVENT + '/' + uuid() + '.' + types[file.type]
  const response = await call('/storage/v1/object/event-audio/' + path, {method: 'POST', auth: true, raw: true, body: file, headers: {'Content-Type': file.type}, timeout: 90000})
  if (!response.ok) fail('Unggahan musik gagal. Coba lagi.', response.status)
  await rest('background_music', 'on_conflict=event_id', {method: 'POST', auth: true, headers: {Prefer: 'resolution=merge-duplicates,return=minimal'}, body: {event_id: EVENT, title: file.name.replace(/\.[^.]+$/, '').slice(0, 120), storage_path: path}})
}

export async function headRevision() {
  const head = await one('event_state', 'select=revision&event_id=eq.' + EVENT)
  return head?.revision
}

export async function api(route, body) {
  switch (route) {
    case '/api/state': return publicState()
    case '/api/response': return submit(body)
    case '/api/media-failed': return {received: true} // the TV just skips unreadable photos; anonymous clients cannot write
    case '/api/admin/state': return adminState()
  }
  if (!route.startsWith('/api/admin/')) fail('Halaman tidak ditemukan.', 404)
  if (route === '/api/admin/prompt') await setPrompt(body)
  else if (route === '/api/admin/session') { if (typeof body.open !== 'boolean') fail('Status sesi tidak valid.', 400); await patchState({submissions_open: body.open}) }
  else if (route === '/api/admin/moderation') await moderate(body)
  else if (route === '/api/admin/submission-delete') await removeSubmission(body)
  else if (route === '/api/admin/spotlight') await setSpotlight(body)
  else if (route === '/api/admin/slideshow') await slideshow(body)
  else if (route === '/api/admin/album') await album(body)
  else if (route === '/api/admin/music') { if (typeof body.playing !== 'boolean') fail('Pengaturan musik tidak valid.', 400); await patchState({music_playing: body.playing}) }
  else fail('Halaman tidak ditemukan.', 404)
  return adminState()
}
