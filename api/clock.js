// Existing APKs request HEAD /?clock=<elapsedRealtime> and reject cached
// responses and redirects. Serve a fresh Date without touching the app shell.
export default function clock(req, res) {
  res.setHeader('Cache-Control', 'private, no-store')
  res.setHeader('Vercel-CDN-Cache-Control', 'no-store')
  res.setHeader('Date', new Date().toUTCString())
  res.setHeader('Allow', 'HEAD')
  res.statusCode = req.method === 'HEAD' ? 200 : 405
  res.end()
}
