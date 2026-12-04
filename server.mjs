import QRCode from 'qrcode'
import {createServer} from 'node:http'
import {randomUUID, timingSafeEqual} from 'node:crypto'
import {mkdir, readFile, rename, writeFile} from 'node:fs/promises'
import {resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {parseArgs} from 'node:util'

const prompts = {
  sharing: 'Apa momen Natal yang paling berkesan tahun ini?',
  gratitude: 'Apa yang paling kamu syukuri tahun ini?',
  prayer: 'Apa harapan atau pokok doamu untuk 2027?'
}

const files = new Map([
  ...['/', '/join', '/display', '/admin'].map(path => [path, ['index.html', 'text/html']]),
  ['/app.js', ['app.js', 'text/javascript']],
  ...['cabin-left.webp', 'cabin-right.webp', 'cabin.webp', 'hearth.webp', 'tree.webp', 'memories-demo.webp'].map(file => ['/' + file, [file, 'image/webp']]),
  ['/style.css', ['style.css', 'text/css']]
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
    const {activity, revision} = state
    return {
      activity, revision, prompt: has(state.prompts, activity) ? state.prompts[activity] : '',
      messages: state.responses.filter(item => item.activity === activity && item.prompt === state.prompts[activity] && item.approved && item.consent)
        .slice(-24).map(({id, name, message}) => ({id, name, message}))
    }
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
      response.writeHead(status, {'Content-Type': type.startsWith('image/') ? type : type + '; charset=utf-8', 'Cache-Control':'no-store', 'X-Content-Type-Options':'nosniff', 'Content-Security-Policy': "default-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'"})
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
      if (pathname === '/api/admin/state' && request.method === 'GET') return send(200, state)
      if (pathname === '/api/response' && request.method === 'POST') {
        const input = await json(request)
        const id = clean(input.id, 36)
        const message = clean(input.message, 400)
        const name = clean(input.name, 40)
        if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(id) || !message || !has(prompts, input.activity)) reject(400, 'Isi pesan dengan 1–400 karakter.')
        const consent = input.activity !== 'prayer' || input.consent === true
        const result = await change(next => {
          const existing = next.responses.find(item => item.id === id)
          if (existing) {
            if (existing.activity !== input.activity || existing.message !== message || existing.name !== name || existing.consent !== consent) reject(409, 'Kiriman ini sudah diterima dengan isi berbeda.')
            return {value:{received:true}}
          }
          if (next.activity !== input.activity || next.prompts[input.activity] !== input.prompt) reject(409, 'Host sudah mengganti sesi atau pertanyaan. Drafmu masih tersedia.')
          if (next.responses.length >= 1000) reject(409, 'Kapasitas uji sudah penuh.')
          next.responses.push({id, name, message, consent, activity: input.activity, prompt: input.prompt, approved:false})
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
          if (!promptless) next.prompts[activity] = prompt.trim()
          return {changed:true}
        })
        return send(200, state)
      }
      if (pathname === '/api/admin/moderation' && request.method === 'POST') {
        const {id, approved} = await json(request)
        if (typeof approved !== 'boolean') reject(400, 'Tindakan moderasi tidak valid.')
        await change(next => {
          const item = next.responses.find(entry => entry.id === id)
          if (!item) reject(404, 'Kiriman tidak ditemukan.')
          if (approved && !item.consent) reject(409, 'Kiriman ini hanya untuk host.')
          item.approved = approved
          return {changed:true}
        })
        return send(200, state)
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
