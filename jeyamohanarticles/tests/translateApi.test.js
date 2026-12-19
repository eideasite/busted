import assert from 'node:assert/strict'
import process from 'node:process'
import test from 'node:test'
import translateHandler from '../api/translate.js'

const originalFetch = globalThis.fetch
const originalNodeEnv = process.env.NODE_ENV
const originalApiKey = process.env.GOOGLE_TRANSLATE_API_KEY
const originalOrigins = process.env.TRANSLATION_ALLOWED_ORIGINS

function restoreEnvironment() {
  globalThis.fetch = originalFetch
  if (originalNodeEnv === undefined) delete process.env.NODE_ENV
  else process.env.NODE_ENV = originalNodeEnv
  if (originalApiKey === undefined) delete process.env.GOOGLE_TRANSLATE_API_KEY
  else process.env.GOOGLE_TRANSLATE_API_KEY = originalApiKey
  if (originalOrigins === undefined) delete process.env.TRANSLATION_ALLOWED_ORIGINS
  else process.env.TRANSLATION_ALLOWED_ORIGINS = originalOrigins
}

async function invokeHandler(body, { origin = 'http://127.0.0.1:5173', method = 'POST' } = {}) {
  const result = {
    headers: {},
    statusCode: 0,
    setHeader(name, value) {
      this.headers[name] = value
    },
    end(value) {
      this.body = JSON.parse(value)
    },
  }
  await translateHandler({
    method,
    headers: { origin },
    body: JSON.stringify(body),
  }, result)
  return result
}

test('forwards the full text through Google without exposing its key', async (t) => {
  t.after(restoreEnvironment)
  process.env.NODE_ENV = 'test'
  process.env.GOOGLE_TRANSLATE_API_KEY = 'test-server-only-key'
  delete process.env.TRANSLATION_ALLOWED_ORIGINS
  const postText = `First paragraph.\n\n${'second '.repeat(800)}`
  let googleRequest
  globalThis.fetch = async (url, options) => {
    googleRequest = { url: new URL(url), options }
    return {
      ok: true,
      json: async () => ({
        data: {
          translations: [{
            translatedText: '\u0bae\u0bc1\u0ba4\u0bb2\u0bcd \u0baa\u0ba4\u0bcd\u0ba4\u0bbf.\n\n\u0b87\u0bb0\u0ba3\u0bcd\u0b9f\u0bbe\u0bb5\u0ba4\u0bc1 &amp; \u0baa\u0ba4\u0bcd\u0ba4\u0bbf.',
            detectedSourceLanguage: 'en',
          }],
        },
      }),
    }
  }

  const response = await invokeHandler({ text: postText, targetLanguage: 'ta' })

  assert.equal(response.statusCode, 200)
  assert.equal(googleRequest.url.searchParams.get('key'), 'test-server-only-key')
  assert.equal(googleRequest.options.method, 'POST')
  assert.deepEqual(JSON.parse(googleRequest.options.body), {
    q: postText,
    target: 'ta',
    format: 'text',
  })
  assert.deepEqual(response.body, {
    translation: '\u0bae\u0bc1\u0ba4\u0bb2\u0bcd \u0baa\u0ba4\u0bcd\u0ba4\u0bbf.\n\n\u0b87\u0bb0\u0ba3\u0bcd\u0b9f\u0bbe\u0bb5\u0ba4\u0bc1 & \u0baa\u0ba4\u0bcd\u0ba4\u0bbf.',
    engine: 'Google',
    sourceLanguage: 'en',
    targetLanguage: 'ta',
  })
  assert.equal(JSON.stringify(response.body).includes('test-server-only-key'), false)
})

test('switches translation direction when Google detects the requested target as source', async (t) => {
  t.after(restoreEnvironment)
  process.env.NODE_ENV = 'test'
  process.env.GOOGLE_TRANSLATE_API_KEY = 'test-server-only-key'
  delete process.env.TRANSLATION_ALLOWED_ORIGINS
  const requestedTargets = []
  globalThis.fetch = async (url, options) => {
    requestedTargets.push(JSON.parse(options.body).target)
    return {
      ok: true,
      json: async () => ({
        data: {
          translations: [{
            translatedText: requestedTargets.length === 1 ? 'Tamil result' : 'English result',
            detectedSourceLanguage: 'ta',
          }],
        },
      }),
    }
  }

  const response = await invokeHandler({ text: 'romanized Tamil', targetLanguage: 'ta' })

  assert.deepEqual(requestedTargets, ['ta', 'en'])
  assert.equal(response.statusCode, 200)
  assert.equal(response.body.translation, 'English result')
  assert.equal(response.body.targetLanguage, 'en')
})

test('rejects origins not explicitly allowed', async (t) => {
  t.after(restoreEnvironment)
  process.env.NODE_ENV = 'production'
  process.env.GOOGLE_TRANSLATE_API_KEY = 'test-server-only-key'
  process.env.TRANSLATION_ALLOWED_ORIGINS = 'https://app.example'
  let requestCount = 0
  globalThis.fetch = async () => {
    requestCount += 1
    throw new Error('Google should not be called for a disallowed origin.')
  }

  const response = await invokeHandler(
    { text: 'Post text', targetLanguage: 'ta' },
    { origin: 'https://attacker.example' },
  )

  assert.equal(response.statusCode, 403)
  assert.equal(requestCount, 0)
})

test('returns a clear configuration error when the server key is missing', async (t) => {
  t.after(restoreEnvironment)
  process.env.NODE_ENV = 'test'
  delete process.env.GOOGLE_TRANSLATE_API_KEY
  delete process.env.TRANSLATION_ALLOWED_ORIGINS

  const response = await invokeHandler({ text: 'Post text', targetLanguage: 'ta' })

  assert.equal(response.statusCode, 503)
  assert.match(response.body.error, /not configured on the server/)
})

test('returns a payload-too-large response for oversized streamed bodies', async (t) => {
  t.after(restoreEnvironment)
  process.env.NODE_ENV = 'test'
  process.env.GOOGLE_TRANSLATE_API_KEY = 'test-server-only-key'
  delete process.env.TRANSLATION_ALLOWED_ORIGINS
  const response = {
    statusCode: 0,
    setHeader() {},
    end(value) {
      this.body = JSON.parse(value)
    },
  }
  const request = {
    method: 'POST',
    headers: { origin: 'http://127.0.0.1:5173' },
    async *[Symbol.asyncIterator]() {
      yield 'x'.repeat(101_025)
    },
  }

  await translateHandler(request, response)

  assert.equal(response.statusCode, 413)
  assert.match(response.body.error, /up to 100 KB/)
})
