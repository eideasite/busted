import { Buffer } from 'node:buffer'
import process from 'node:process'

const GOOGLE_TRANSLATE_URL = 'https://translation.googleapis.com/language/translate/v2'
const MAX_TEXT_BYTES = 100_000
const ALLOWED_LANGUAGES = new Set(['en', 'si', 'ta', 'de', 'ru', 'ja', 'ms', 'hi', 'te', 'ml', 'uk'])

function respond(response, status, body) {
  response.statusCode = status
  response.setHeader('Content-Type', 'application/json; charset=utf-8')
  response.end(JSON.stringify(body))
}

function allowedOrigins() {
  const origins = new Set(
    (process.env.TRANSLATION_ALLOWED_ORIGINS || '')
      .split(',')
      .map((origin) => origin.trim())
      .filter(Boolean),
  )

  for (const host of [process.env.VERCEL_URL, process.env.VERCEL_PROJECT_PRODUCTION_URL]) {
    if (host) origins.add(`https://${host}`)
  }

  if (process.env.NODE_ENV !== 'production') {
    origins.add('http://127.0.0.1:5173')
    origins.add('http://localhost:5173')
  }

  return origins
}

async function readJsonBody(request) {
  if (typeof request.body === 'string') return JSON.parse(request.body)
  if (Buffer.isBuffer(request.body)) return JSON.parse(request.body.toString('utf8'))
  if (request.body && typeof request.body === 'object') return request.body

  let rawBody = ''
  for await (const chunk of request) {
    rawBody += chunk.toString()
    if (Buffer.byteLength(rawBody, 'utf8') > MAX_TEXT_BYTES + 1024) {
      throw new Error('TRANSLATION_BODY_TOO_LARGE')
    }
  }
  return JSON.parse(rawBody)
}

function decodeHtmlEntities(text) {
  const namedEntities = {
    amp: '&',
    lt: '<',
    gt: '>',
    quot: '"',
    apos: "'",
  }

  return text.replace(/&(#x[\da-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (entity, value) => {
    if (value.startsWith('#x')) return String.fromCodePoint(Number.parseInt(value.slice(2), 16))
    if (value.startsWith('#')) return String.fromCodePoint(Number.parseInt(value.slice(1), 10))
    return namedEntities[value.toLowerCase()] ?? entity
  })
}

async function requestGoogleTranslation(text, targetLanguage, apiKey) {
  const url = new URL(GOOGLE_TRANSLATE_URL)
  url.searchParams.set('key', apiKey)
  let response
  try {
    response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ q: text, target: targetLanguage, format: 'text' }),
      signal: AbortSignal.timeout(10_000),
    })
  } catch {
    throw new Error('Could not reach Google Translate.')
  }

  if (!response.ok) throw new Error(`Google Translate returned ${response.status}.`)
  const result = await response.json()
  const translation = result.data?.translations?.[0]
  if (!translation || typeof translation.translatedText !== 'string') {
    throw new Error('Google Translate returned an invalid response.')
  }

  return {
    translation: decodeHtmlEntities(translation.translatedText),
    detectedLanguage: typeof translation.detectedSourceLanguage === 'string'
      ? translation.detectedSourceLanguage.split('-')[0]
      : '',
  }
}

export default async function translateHandler(request, response) {
  if (request.method !== 'POST') {
    response.setHeader('Allow', 'POST')
    respond(response, 405, { error: 'Use POST to translate text.' })
    return
  }

  const origin = request.headers.origin
  if (!origin || !allowedOrigins().has(origin)) {
    respond(response, 403, { error: 'This origin is not allowed to use translation.' })
    return
  }

  const apiKey = process.env.GOOGLE_TRANSLATE_API_KEY
  if (!apiKey) {
    respond(response, 503, { error: 'Google Translate is not configured on the server.' })
    return
  }

  let body
  try {
    body = await readJsonBody(request)
  } catch (error) {
    const isTooLarge = error instanceof Error && error.message === 'TRANSLATION_BODY_TOO_LARGE'
    respond(response, isTooLarge ? 413 : 400, {
      error: isTooLarge
        ? 'Google Translate accepts up to 100 KB of text per request.'
        : 'The translation request must be valid JSON.',
    })
    return
  }

  const text = typeof body?.text === 'string' ? body.text : ''
  const requestedTarget = body?.targetLanguage
  if (!text.trim() || !ALLOWED_LANGUAGES.has(requestedTarget)) {
    respond(response, 400, { error: 'Provide text and a supported target language.' })
    return
  }
  if (Buffer.byteLength(text, 'utf8') > MAX_TEXT_BYTES) {
    respond(response, 413, { error: 'Google Translate accepts up to 100 KB of text per request.' })
    return
  }

  try {
    let targetLanguage = requestedTarget
    let result = await requestGoogleTranslation(text, targetLanguage, apiKey)
    if (result.detectedLanguage && result.detectedLanguage === targetLanguage) {
      targetLanguage = targetLanguage === 'ta' ? 'en' : 'ta'
      result = await requestGoogleTranslation(text, targetLanguage, apiKey)
    }

    respond(response, 200, {
      translation: result.translation,
      engine: 'Google',
      sourceLanguage: result.detectedLanguage || null,
      targetLanguage,
    })
  } catch (error) {
    respond(response, 502, {
      error: error instanceof Error ? error.message : 'Google Translate is temporarily unavailable.',
    })
  }
}
