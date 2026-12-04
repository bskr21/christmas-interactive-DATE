import QRCode from 'qrcode'
import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'
import {resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {parseArgs} from 'node:util'

// Static host for the UI plus two tiny helpers (QR image, public Supabase settings).
// All event data lives in Supabase; this server never sees participant data or any secret key.
const files = new Map([
  ...['/', '/join', '/display', '/admin'].map(path => [path, ['index.html', 'text/html']]),
  ['/app.js', ['app.js', 'text/javascript']],
  ['/backend.js', ['backend.js', 'text/javascript']],
  ['/style.css', ['style.css', 'text/css']],
  ...['cabin-left.webp', 'cabin-right.webp', 'cabin.webp', 'hearth.webp', 'tree.webp', 'sharing-bg.webp', 'gratitude-bg.webp', 'memories-bg.webp'].map(file => ['/' + file, [file, 'image/webp']])
])
const reject = (status, message) => { throw Object.assign(new Error(message), {status}) }
const first = (env, names) => names.map(name => env[name]).find(Boolean) || ''

// Only the project URL and the publishable (anon) key are exposed. Service-role and secret keys are never read.
export function publicConfig(env = process.env) {
  const url = first(env, ['NEXT_PUBLIC_SUPABASE_URL', 'SUPABASE_URL']).replace(/\/+$/, '')
  const key = first(env, ['NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'SUPABASE_PUBLISHABLE_KEY', 'NEXT_PUBLIC_SUPABASE_ANON_KEY', 'SUPABASE_ANON_KEY'])
  return /^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url) && key ? {url, key} : null
}

export function makeServer({env = process.env} = {}) {
  const config = publicConfig(env)
  const origin = config?.url || 'https://*.supabase.co'
  const policy = `default-src 'self'; connect-src 'self' ${origin}; img-src 'self' blob: data: ${origin}; media-src 'self' blob: ${origin}; base-uri 'none'; frame-ancestors 'none'; form-action 'none'`
  return createServer(async (request, response) => {
    const send = (status, body, type = 'application/json') => {
      response.writeHead(status, {'Content-Type': /^(image\/webp|audio)/.test(type) ? type : type + '; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': policy})
      response.end(type === 'application/json' ? JSON.stringify(body) : body)
    }
    try {
      const route = new URL(request.url, 'http://localhost')
      if (request.method !== 'GET') reject(405, 'Metode tidak didukung.')
      if (route.pathname === '/api/config') return config ? send(200, config) : reject(503, 'Layanan data belum dikonfigurasi.')
      if (route.pathname === '/api/qr') {
        const address = route.searchParams.get('url') || ''
        if (!/^https?:\/\/[^/\s]{1,220}\/join(?:#(?:sharing|gratitude))?$/.test(address)) reject(400, 'Alamat QR tidak valid.')
        return send(200, await QRCode.toString(address, {type: 'svg', margin: 2}), 'image/svg+xml')
      }
      if (files.has(route.pathname)) {
        const [file, mime] = files.get(route.pathname)
        return send(200, await readFile(new URL('./public/' + file, import.meta.url)), mime)
      }
      send(404, {error: 'Halaman tidak ditemukan.'})
    } catch (error) {
      if (!error.status) console.error(error)
      if (!response.destroyed) send(error.status || 500, {error: error.status ? error.message : 'Server sedang bermasalah. Coba lagi.'})
    }
  })
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  const {values} = parseArgs({options: {port: {type: 'string'}, host: {type: 'string'}}})
  const server = makeServer()
  server.listen(Number(values.port || process.env.PORT || 3000), values.host || '0.0.0.0', () => {
    console.log('Christmas DATE listening on port ' + server.address().port)
    if (!publicConfig()) console.log('Peringatan: NEXT_PUBLIC_SUPABASE_URL dan NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY belum diatur.')
  })
}
