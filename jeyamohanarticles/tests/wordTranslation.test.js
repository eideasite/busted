import assert from 'node:assert/strict'
import test from 'node:test'
import { translatePostText } from '../src/services/wordTranslation.js'

const originalFetch = globalThis.fetch

test('sends the entire post to Google and returns its translation', async (t) => {
  t.after(() => { globalThis.fetch = originalFetch })
  const postText = 'A full post.\nSecond line.'
  let request
  globalThis.fetch = async (url, options) => {
    request = { url, options }
    return {
      ok: true,
      json: async () => ({
        translation: 'முழு இடுகை.\nஇரண்டாவது வரி.',
        engine: 'Google',
        targetLanguage: 'ta',
      }),
    }
  }

  const result = await translatePostText(postText)

  assert.equal(request.url, '/api/translate')
  assert.equal(request.options.method, 'POST')
  assert.equal(JSON.parse(request.options.body).text, postText)
  assert.equal(JSON.parse(request.options.body).targetLanguage, 'ta')
  assert.deepEqual(result, {
    translation: 'முழு இடுகை.\nஇரண்டாவது வரி.',
    engine: 'Google',
    targetLanguage: 'ta',
  })
})

test('falls back to MyMemory and chooses English for Tamil source text', async (t) => {
  t.after(() => { globalThis.fetch = originalFetch })
  const requests = []
  globalThis.fetch = async (url) => {
    requests.push(new URL(url, 'https://app.example'))
    if (url === '/api/translate') {
      return { ok: false, status: 503, json: async () => ({ error: 'Google is not configured.' }) }
    }
    return {
      ok: true,
      json: async () => ({
        responseStatus: 200,
        responseData: { translatedText: 'Writing' },
      }),
    }
  }

  const result = await translatePostText('எழுத்து')

  assert.equal(requests[0].pathname, '/api/translate')
  assert.equal(requests[1].searchParams.get('q'), 'எழுத்து')
  assert.equal(requests[1].searchParams.get('langpair'), 'ta|en')
  assert.deepEqual(result, {
    translation: 'Writing',
    engine: 'MyMemory',
    targetLanguage: 'en',
  })
})

test('rejects empty input before calling a provider', async (t) => {
  t.after(() => { globalThis.fetch = originalFetch })
  let requestCount = 0
  globalThis.fetch = async () => {
    requestCount += 1
    throw new Error('Providers should not be called for empty input.')
  }

  await assert.rejects(translatePostText(' \n '), /Enter text to translate/)
  assert.equal(requestCount, 0)
})

test('reports both provider failures instead of returning empty text', async (t) => {
  t.after(() => { globalThis.fetch = originalFetch })
  globalThis.fetch = async (url) => {
    if (url === '/api/translate') {
      return { ok: false, status: 502, json: async () => ({ error: 'Google is unavailable.' }) }
    }
    return { ok: false, status: 503 }
  }

  await assert.rejects(
    translatePostText('A post'),
    /Google Translate failed: Google is unavailable\. MyMemory fallback failed: MyMemory returned 503\./,
  )
})

test('preserves spaces between MyMemory chunks', async (t) => {
  t.after(() => { globalThis.fetch = originalFetch })
  const requestedParts = []
  globalThis.fetch = async (url) => {
    if (url === '/api/translate') {
      return { ok: false, status: 503, json: async () => ({ error: 'Google is unavailable.' }) }
    }

    const requestUrl = new URL(url)
    requestedParts.push(requestUrl.searchParams.get('q'))
    return {
      ok: true,
      json: async () => ({
        responseStatus: 200,
        responseData: { translatedText: 'translated' },
      }),
    }
  }
  const postText = `${'a'.repeat(440)} ${'b'.repeat(20)}`

  const result = await translatePostText(postText)

  assert.deepEqual(requestedParts, ['a'.repeat(440), 'b'.repeat(20)])
  assert.equal(result.translation, 'translated translated')
})
