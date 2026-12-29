import http from 'node:http'

const port = Number(process.env.PORT || 8080)
const allowedOrigins = new Set((process.env.ALLOWED_ORIGINS || '').split(',').map(origin => origin.trim()).filter(Boolean))
const sender = process.env.NOTES_FROM_EMAIL?.trim() || ''
const resendApiKey = process.env.RESEND_API_KEY?.trim() || ''
const rateLimits = new Map()
const maxBodyBytes = 24 * 1024
const maxSendsPerHour = 8

function json(response, status, body, origin) {
  response.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...(origin ? {
      'Access-Control-Allow-Origin': origin,
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
      Vary: 'Origin',
    } : {}),
  })
  response.end(status === 204 ? undefined : JSON.stringify(body))
}

function escapeHtml(value) {
  return value.replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character])
}

function validEmail(value) {
  return typeof value === 'string' && value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)
}

function checkRateLimit(key) {
  const now = Date.now()
  const recent = (rateLimits.get(key) ?? []).filter(timestamp => now - timestamp < 60 * 60 * 1000)
  if (recent.length >= maxSendsPerHour) return false
  recent.push(now)
  rateLimits.set(key, recent)
  if (rateLimits.size > 2000) {
    for (const [entry, timestamps] of rateLimits) {
      if (timestamps.every(timestamp => now - timestamp >= 60 * 60 * 1000)) rateLimits.delete(entry)
    }
  }
  return true
}

const server = http.createServer(async (request, response) => {
  if (request.url === '/healthz' && request.method === 'GET') return json(response, 200, { status: 'ok' })
  if (request.url !== '/api/send-checklist') return json(response, 404, { error: 'Not found.' })

  const origin = request.headers.origin
  if (!origin || !allowedOrigins.has(origin)) return json(response, 403, { error: 'This app origin is not allowed to send checklists.' })
  if (request.method === 'OPTIONS') return json(response, 204, {}, origin)
  if (request.method !== 'POST') return json(response, 405, { error: 'Method not allowed.' }, origin)
  if (!request.headers['content-type']?.toLowerCase().startsWith('application/json')) return json(response, 415, { error: 'Send checklist data as JSON.' }, origin)
  if (!sender || !validEmail(sender) || !resendApiKey) return json(response, 503, { error: 'Checklist email is not configured on the server.' }, origin)

  const forwardedFor = request.headers['x-forwarded-for']
  const clientIp = typeof forwardedFor === 'string' ? forwardedFor.split(',')[0].trim() : 'unknown'
  if (!checkRateLimit(clientIp)) return json(response, 429, { error: 'Too many checklist emails. Try again later.' }, origin)

  let raw = ''
  try {
    for await (const chunk of request) {
      raw += chunk
      if (Buffer.byteLength(raw) > maxBodyBytes) return json(response, 413, { error: 'Checklist is too large to email.' }, origin)
    }
    const payload = JSON.parse(raw)
    if (!validEmail(payload.to)) return json(response, 400, { error: 'Enter a valid recipient email address.' }, origin)
    if (typeof payload.title !== 'string' || !payload.title.trim() || payload.title.length > 100 || /[\r\n]/.test(payload.title)) return json(response, 400, { error: 'Checklist title is required and must be under 100 characters.' }, origin)
    if (!Array.isArray(payload.items) || payload.items.length < 1 || payload.items.length > 100) return json(response, 400, { error: 'A checklist must contain between 1 and 100 items.' }, origin)
    if (!payload.items.every(item => item && typeof item.text === 'string' && item.text.trim() && item.text.length <= 200 && typeof item.checked === 'boolean')) {
      return json(response, 400, { error: 'Checklist items must have text and a checked state.' }, origin)
    }

    const title = payload.title.trim()
    const items = payload.items.map(item => `${item.checked ? '[x]' : '[ ]'} ${item.text.trim()}`)
    const text = `${title}\n\n${items.join('\n')}`
    const html = `<h1>${escapeHtml(title)}</h1><ul>${payload.items.map(item => `<li>${item.checked ? '&#9745;' : '&#9744;'} ${escapeHtml(item.text.trim())}</li>`).join('')}</ul>`
    const providerResponse = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${resendApiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: sender, to: [payload.to], subject: `Checklist: ${title}`, text, html }),
      signal: AbortSignal.timeout(15_000),
    })
    if (!providerResponse.ok) {
      console.error('Email provider rejected checklist email:', providerResponse.status)
      return json(response, 502, { error: 'The email service could not send this checklist. Check the configured sender and try again.' }, origin)
    }
    return json(response, 200, { sent: true }, origin)
  } catch (error) {
    if (error instanceof SyntaxError) return json(response, 400, { error: 'Invalid request body.' }, origin)
    console.error('Checklist email request failed:', error instanceof Error ? error.message : 'Unknown error')
    return json(response, 502, { error: 'Could not send the checklist. Try again later.' }, origin)
  }
})

server.listen(port, '0.0.0.0', () => console.log(`Checklist email service listening on ${port}`))
