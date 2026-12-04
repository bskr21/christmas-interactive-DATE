import {publicConfig} from '../server.mjs'

// Vercel function twin of GET /api/config in server.mjs: only the project URL and publishable key.
export default function handler(request, response) {
  response.setHeader('Cache-Control', 'no-store')
  if (request.method !== 'GET') return response.status(405).json({error: 'Metode tidak didukung.'})
  const config = publicConfig()
  return config ? response.status(200).json(config) : response.status(503).json({error: 'Layanan data belum dikonfigurasi.'})
}
