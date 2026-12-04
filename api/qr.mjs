import QRCode from 'qrcode'

// Vercel function twin of GET /api/qr in server.mjs.
export default async function handler(request, response) {
  response.setHeader('Cache-Control', 'no-store')
  if (request.method !== 'GET') return response.status(405).json({error: 'Metode tidak didukung.'})
  const address = String(request.query.url || '')
  if (!/^https?:\/\/[^/\s]{1,220}\/join(?:#(?:sharing|gratitude))?$/.test(address)) return response.status(400).json({error: 'Alamat QR tidak valid.'})
  response.setHeader('Content-Type', 'image/svg+xml; charset=utf-8')
  return response.status(200).send(await QRCode.toString(address, {type: 'svg', margin: 2}))
}
