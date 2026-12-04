import QRCode from 'qrcode'
import {createServer} from 'node:http'
import {randomUUID, timingSafeEqual} from 'node:crypto'
import {mkdir, readFile, rename, writeFile} from 'node:fs/promises'
import {resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {parseArgs} from 'node:util'

const limits = {sharing: 600, gratitude: 180, prayer: 400}
const statuses = ['pending', 'approved', 'skipped', 'hidden']
// Mock album for the rehearsal build. Real uploads arrive with the Supabase integration (BLSS-90).
const mockAlbum = () => [
  ['m1', '/memories-demo.webp', 'Foto grup (contoh)'],
  ['m2', '/hearth.webp', 'Ruang keluarga (contoh)'],
  ['m3', '/tree.webp', 'Pohon Natal, potret (contoh)'],
  ['m4', '/cabin.webp', 'Rumah Natal (contoh)']
].map(([id, src, name]) => ({id, src, name, failed: false}))
const prompts = {
  sharing: 'Apa momen Natal yang paling berkesan tahun ini?',
  gratitude: 'Apa yang paling kamu syukuri tahun ini?',
  prayer: 'Apa harapan atau pokok doamu untuk 2027?'
}

const files = new Map([
  ...['/', '/join', '/display', '/admin'].map(path => [path, ['index.html', 'text/html']]),
  ['/app.js', ['app.js', 'text/javascript']],
  ...['cabin-left.webp', 'cabin-right.webp', 'cabin.webp', 'hearth.webp', 'tree.webp', 'memories-demo.webp', 'sharing-bg.webp', 'gratitude-bg.webp'].map(file => ['/' + file, [file, 'image/webp']]),
  ['/style.css', ['style.css', 'text/css']],
  ['/mock-music.wav', ['mock-music.wav', 'audio/wav']]
])
const reject = (status, message) => { throw Object.assign(new Error(message), {status}) }
const clean = (value, max) => typeof value === 'string' && value.trim().length <= max ? value.trim() : ''
const has = (object, key) => Object.hasOwn(object, key)

export async function makeServer({directory = '.event-data', adminKey = process.env.ADMIN_KEY || randomUUID()} = {}) {
  await mkdir(directory, {recursive:true, mode:0o700})
  const database = resolve(directory, 'event.json')
  let state = {activity:'home', revision:0, prompts:{...prompts}, responses:[]}
  try { state = JSON.parse(await readFile(database, 'utf8')) }
  catch (error) { if (error.code !== 'ENOENT') throw error }
  state = {
    open:true, seq:0, album:mockAlbum(), music:{src:'/mock-music.wav', name:'Nada contoh (mock)', playing:false},
    slideshow:{playing:false, counter:0, since:0, duration:5, repeat:true},
    spotlight:{story:null, page:0, card:null, treePage:null}, ...state
  }
  for (const item of state.responses) item.status ??= item.approved ? 'approved' : 'pending'
  const playable = source => source.album.filter(item => !item.failed).length
  const position = (source, now = Date.now()) => {
    const {playing, counter, since, duration, repeat} = source.slideshow
    const count = playable(source)
    const raw = counter + (playing ? Math.floor((now - since) / (duration * 1000)) : 0)
    return count ? (repeat ? raw % count : Math.min(raw, count - 1)) : 0
  }
  const approved = (source, activity) => source.responses.filter(item => item.activity === activity && item.prompt === source.prompts[activity] && item.status === 'approved' && item.consent).sort((a, b) => (a.seq || 0) - (b.seq || 0))
  const treeSize = 24

  let queue = Promise.resolve()
  function change(update) {
    const transaction = queue.then(async () => {
      const next = structuredClone(state)
      const result = update(next)
      if (!result.changed) return result.value
      next.revision++
      await writeFile(database + '.tmp', JSON.stringify(next), {mode:0o600})
      await rename(database + '.tmp', database)
      state = next
      return result.value
    })
    queue = transaction.catch(() => {})
    return transaction
  }

  function authorized(request) {
    const actual = Buffer.from(request.headers.authorization || '')
    const expected = Buffer.from('Bearer ' + adminKey)
    return actual.length === expected.length && timingSafeEqual(actual, expected)
  }
  function publicState() {
    const {activity, revision, open} = state
    const prompt = has(state.prompts, activity) ? state.prompts[activity] : ''
    const view = ({id, name, message}) => ({id, name, message})
    const result = {activity, revision, open, prompt, now: Date.now(), messages: [], music: {...state.music, enabled: activity === 'memories' && state.music.playing}}
    if (activity === 'sharing') {
      const story = approved(state, 'sharing').find(item => item.id === state.spotlight.story)
      result.story = story ? {...view(story), page: state.spotlight.page} : null
      result.messages = story ? [view(story)] : []
      result.stories = approved(state, 'sharing').slice(-50).map(view) // approved for TV; lets the TV browse all stories
    }
    if (activity === 'prayer') result.messages = approved(state, 'prayer').slice(-24).map(view)
    if (activity === 'gratitude') {
      const all = approved(state, 'gratitude')
      const pages = Math.max(1, Math.ceil(all.length / treeSize))
      const page = Math.min(state.spotlight.treePage ?? pages - 1, pages - 1)
      const card = all.find(item => item.id === state.spotlight.card) || all.at(-1)
      result.messages = all.slice(page * treeSize, (page + 1) * treeSize).map(view)
      result.tree = {total: all.length, page, pages, size: treeSize, card: card ? view(card) : null}
    }
    if (activity === 'memories') {
      const {playing, duration, repeat, since} = state.slideshow
      result.slideshow = {items: state.album.map(({id, src, name, failed}) => ({id, src, name, failed})), playing, duration, repeat, index: position(state), since, counter: state.slideshow.counter}
    }
    return result
  }
  function adminView() {
    return {...state, index: position(state), now: Date.now(), limits}
  }
  async function json(request) {
    if (request.headers['content-type']?.split(';')[0] !== 'application/json') reject(415, 'Format kiriman tidak sesuai.')
    const chunks = []
    let size = 0
    for await (const chunk of request) {
      size += chunk.length
      if (size > 8192) {
        request.resume()
        reject(413, 'Kiriman terlalu besar.')
      }
      chunks.push(chunk)
    }
    try {
      const data = JSON.parse(Buffer.concat(chunks).toString())
      if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error()
      return data
    } catch { reject(400, 'Kiriman tidak valid.') }
  }

  const server = createServer(async (request, response) => {
    const send = (status, body, type = 'application/json') => {
      response.writeHead(status, {'Content-Type': /^(image|audio)\//.test(type) ? type : type + '; charset=utf-8', 'Cache-Control':'no-store', 'X-Content-Type-Options':'nosniff', 'Content-Security-Policy': "default-src 'self'; img-src 'self' blob: data:; media-src 'self' blob:; base-uri 'none'; frame-ancestors 'none'; form-action 'none'"})
      response.end(type === 'application/json' ? JSON.stringify(body) : body)
    }
    try {
      const route = new URL(request.url, 'http://localhost')
      const {pathname} = route
      if (pathname === '/api/qr' && request.method === 'GET') {
        const address = route.searchParams.get('url') || ''
        if (!/^https?:\/\/[^/\s]{1,220}\/join$/.test(address)) reject(400, 'Alamat QR tidak valid.')
        return send(200, await QRCode.toString(address, {type:'svg', margin:2}), 'image/svg+xml')
      }
      if (request.method === 'GET' && files.has(pathname)) {
        const [file, mime] = files.get(pathname)
        return send(200, await readFile(new URL('./public/' + file, import.meta.url)), mime)
      }
      if (pathname.startsWith('/api/admin/') && !authorized(request)) reject(401, 'Kode admin salah.')
      if (pathname === '/api/state' && request.method === 'GET') return send(200, publicState())
      if (pathname === '/api/admin/state' && request.method === 'GET') return send(200, adminView())
      if (pathname === '/api/response' && request.method === 'POST') {
        const input = await json(request)
        const id = clean(input.id, 36)
        if (!has(limits, input.activity) || typeof input.message !== 'string') reject(400, 'Sesi tidak dikenal.')
        const message = clean(input.message, limits[input.activity] || 0)
        const name = clean(input.name, 40)
        if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(id) || !message || !has(prompts, input.activity)) reject(400, 'Isi pesan dengan 1–' + limits[input.activity] + ' karakter.')
        const consent = input.activity !== 'prayer' || input.consent === true
        const result = await change(next => {
          const existing = next.responses.find(item => item.id === id)
          if (existing) {
            if (existing.activity !== input.activity || existing.message !== message || existing.name !== name || existing.consent !== consent) reject(409, 'Kiriman ini sudah diterima dengan isi berbeda.')
            return {value:{received:true}}
          }
          if (!next.open) reject(423, 'Pengiriman sedang ditutup oleh host. Drafmu tetap tersimpan di HP ini.')
          if (next.activity !== input.activity || next.prompts[input.activity] !== input.prompt) reject(409, 'Host sudah mengganti sesi atau pertanyaan. Drafmu masih tersedia.')
          if (next.responses.length >= 1000) reject(409, 'Kapasitas uji sudah penuh.')
          next.responses.push({id, name, message, consent, activity: input.activity, prompt: input.prompt, approved:false, status:'pending'})
          return {changed:true, value:{received:true}}
        })
        return send(200, result)
      }
      if (pathname === '/api/admin/activity' && request.method === 'POST') {
        const {activity, prompt} = await json(request)
        const promptless = activity === 'home' || activity === 'memories'
        if (!promptless && !has(prompts, activity)) reject(400, 'Pilih sesi yang tersedia.')
        if (!promptless && !clean(prompt, 200)) reject(400, 'Isi pertanyaan dengan 1–200 karakter.')
        await change(next => {
          next.activity = activity
          next.spotlight = {story:null, page:0, card:null, treePage:null}
          if (activity === 'memories' && next.album.some(item => !item.failed)) next.slideshow = {...next.slideshow, playing:true, counter:0, since:Date.now()}
          if (activity !== 'memories') next.slideshow.playing = false
          if (!promptless) next.prompts[activity] = prompt.trim()
          return {changed:true}
        })
        return send(200, adminView())
      }
      if (pathname === '/api/admin/moderation' && request.method === 'POST') {
        const input = await json(request)
        const status = typeof input.approved === 'boolean' ? (input.approved ? 'approved' : 'hidden') : input.status
        if (!statuses.includes(status)) reject(400, 'Tindakan moderasi tidak valid.')
        await change(next => {
          const item = next.responses.find(entry => entry.id === input.id)
          if (!item) reject(404, 'Kiriman tidak ditemukan.')
          if (status === 'approved' && !item.consent) reject(409, 'Kiriman ini hanya untuk host.')
          if (item.status === status) return {value:null}
          if (status === 'approved') item.seq = ++next.seq
          item.status = status
          item.approved = status === 'approved'
          if (status !== 'approved') {
            if (next.spotlight.story === item.id) next.spotlight.story = null
            if (next.spotlight.card === item.id) next.spotlight.card = null
          }
          return {changed:true}
        })
        return send(200, adminView())
      }
      if (pathname === '/api/admin/spotlight' && request.method === 'POST') {
        const input = await json(request)
        await change(next => {
          const find = (id, activity) => {
            const item = next.responses.find(entry => entry.id === id && entry.activity === activity)
            if (!item || !item.consent) reject(404, 'Kiriman tidak ditemukan.')
            if (item.status !== 'approved') { item.status = 'approved'; item.approved = true; item.seq = ++next.seq }
          }
          const page = value => Number.isInteger(value) && value >= 0 && value < 1000 ? value : reject(400, 'Halaman tidak valid.')
          if (has(input, 'story')) {
            if (input.story !== null) find(input.story, 'sharing')
            if (next.spotlight.story !== input.story) next.spotlight.page = 0
            next.spotlight.story = input.story
          }
          if (has(input, 'page')) next.spotlight.page = page(input.page)
          if (has(input, 'card')) {
            if (input.card !== null) find(input.card, 'gratitude')
            next.spotlight.card = input.card
          }
          if (has(input, 'treePage')) next.spotlight.treePage = input.treePage === null ? null : page(input.treePage)
          return {changed:true}
        })
        return send(200, adminView())
      }
      if (pathname === '/api/admin/session' && request.method === 'POST') {
        const {open} = await json(request)
        if (typeof open !== 'boolean') reject(400, 'Status sesi tidak valid.')
        await change(next => { const changed = next.open !== open; next.open = open; return {changed} })
        return send(200, adminView())
      }
      if (pathname === '/api/admin/slideshow' && request.method === 'POST') {
        const input = await json(request)
        await change(next => {
          const show = next.slideshow
          const now = Date.now()
          const here = position(next, now)
          const settle = () => { show.counter = here; show.since = now }
          if (has(input, 'duration')) {
            if (!Number.isInteger(input.duration) || input.duration < 2 || input.duration > 60) reject(400, 'Durasi harus 2–60 detik.')
            settle()
            show.duration = input.duration
          }
          if (has(input, 'repeat')) {
            if (typeof input.repeat !== 'boolean') reject(400, 'Pengaturan ulang tidak valid.')
            settle()
            show.repeat = input.repeat
          }
          if (input.action) {
            if (!['play', 'pause', 'next', 'prev'].includes(input.action)) reject(400, 'Aksi slideshow tidak valid.')
            const count = playable(next)
            if (!count) reject(409, 'Album kosong. Tambahkan foto sebelum memulai.')
            settle()
            if (input.action === 'play') show.playing = true
            if (input.action === 'pause') show.playing = false
            if (input.action === 'next') show.counter = show.repeat ? here + 1 : Math.min(here + 1, count - 1)
            if (input.action === 'prev') show.counter = show.repeat ? (here - 1 + count) % count : Math.max(here - 1, 0)
          }
          return {changed:true}
        })
        return send(200, adminView())
      }
      if (pathname === '/api/admin/album' && request.method === 'POST') {
        const input = await json(request)
        await change(next => {
          const index = next.album.findIndex(item => item.id === input.id)
          const here = position(next)
          const keepPlace = () => { next.slideshow.counter = Math.min(here, Math.max(playable(next) - 1, 0)); next.slideshow.since = Date.now() }
          if (input.action === 'reset') { next.album = mockAlbum(); keepPlace(); return {changed:true} }
          if (index < 0) reject(404, 'Foto tidak ditemukan.')
          if (input.action === 'remove') next.album.splice(index, 1)
          else if (input.action === 'retry') next.album[index].failed = false
          else if (input.action === 'move' && (input.dir === -1 || input.dir === 1)) {
            const target = index + input.dir
            if (target < 0 || target >= next.album.length) return {value:null}
            ;[next.album[index], next.album[target]] = [next.album[target], next.album[index]]
          } else reject(400, 'Aksi album tidak valid.')
          if (!playable(next)) next.slideshow.playing = false
          keepPlace()
          return {changed:true}
        })
        return send(200, adminView())
      }
      if (pathname === '/api/admin/music' && request.method === 'POST') {
        const {playing} = await json(request)
        if (typeof playing !== 'boolean') reject(400, 'Pengaturan musik tidak valid.')
        await change(next => { const changed = next.music.playing !== playing; next.music.playing = playing; return {changed} })
        return send(200, adminView())
      }
      if (pathname === '/api/media-failed' && request.method === 'POST') {
        const {id} = await json(request)
        await change(next => {
          const item = next.album.find(entry => entry.id === id)
          if (!item || item.failed) return {value:null}
          const here = position(next)
          item.failed = true
          if (!playable(next)) next.slideshow.playing = false
          next.slideshow.counter = Math.min(here, Math.max(playable(next) - 1, 0))
          next.slideshow.since = Date.now()
          return {changed:true}
        })
        return send(200, {received:true})
      }
      send(404, {error:'Halaman tidak ditemukan.'})
    } catch (error) {
      if (!error.status) console.error(error)
      if (!response.destroyed) send(error.status || 500, {error:error.status ? error.message : 'Server sedang bermasalah. Coba lagi.'})
    }
  })
  return {server, adminKey}
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  const {values} = parseArgs({options:{port:{type:'string'},host:{type:'string'},strictPort:{type:'boolean'}}})
  const {server, adminKey} = await makeServer()
  server.listen(Number(values.port || process.env.PORT || 3000), values.host || '0.0.0.0', () => {
    console.log('Christmas DATE listening on port ' + server.address().port)
    if (!process.env.ADMIN_KEY) console.log('Kode admin untuk sesi ini: ' + adminKey)
  })
}
