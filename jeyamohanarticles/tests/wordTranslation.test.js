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
        translation: '\u0bae\u0bc1\u0bb4\u0bc1 \u0b87\u0b9f\u0bc1\u0b95\u0bc8.\n\u0b87\u0bb0\u0ba3\u0bcd\u0b9f\u0bbe\u0bb5\u0ba4\u0bc1 \u0bb5\u0bb0\u0bbf.',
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
    translation: '\u0bae\u0bc1\u0bb4\u0bc1 \u0b87\u0b9f\u0bc1\u0b95\u0bc8.\n\u0b87\u0bb0\u0ba3\u0bcd\u0b9f\u0bbe\u0bb5\u0ba4\u0bc1 \u0bb5\u0bb0\u0bbf.',
    engine: 'Google',
    targetLanguage: 'ta',
  })
})

test('falls back directly to MyMemory when Google is unavailable', async (t) => {
  t.after(() => { globalThis.fetch = originalFetch })
  const requests = []
  const providerUpdates = []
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

  const sourceText = '\u0b8e\u0bb4\u0bc1\u0ba4\u0bcd\u0ba4\u0bc1'
  const result = await translatePostText(sourceText, undefined, {
    onStatus: (status) => providerUpdates.push(status),
  })
  const myMemoryRequest = requests.find((request) => request.hostname === 'api.mymemory.translated.net')

  assert.equal(requests.length, 2)
  assert.equal(requests[0].pathname, '/api/translate')
  assert.equal(myMemoryRequest.searchParams.get('q'), sourceText)
  assert.equal(myMemoryRequest.searchParams.get('langpair'), 'ta|en')
  assert.deepEqual(providerUpdates.map(({ stage }) => stage), [1, 2])
  assert.match(providerUpdates[1].message, /Google unavailable.*gear 2\/2.*MyMemory/)
  assert.deepEqual(result, {
    translation: 'Writing',
    engine: 'MyMemory',
    targetLanguage: 'en',
  })
})

test('switches targets when the post already uses the selected language', async (t) => {
  t.after(() => { globalThis.fetch = originalFetch })
  let googleTarget
  globalThis.fetch = async (url, options) => {
    if (url === '/api/translate') {
      googleTarget = JSON.parse(options.body).targetLanguage
      return {
        ok: true,
        json: async () => ({
          translation: 'Hello',
          engine: 'Google',
          targetLanguage: 'en',
        }),
      }
    }
    throw new Error('The Google translation should succeed.')
  }

  const result = await translatePostText('\u0b89\u0bb2\u0b95\u0bae\u0bcd', 'ta')

  assert.equal(googleTarget, 'en')
  assert.deepEqual(result, {
    translation: 'Hello',
    engine: 'Google',
    targetLanguage: 'en',
  })
})

test('retries in the opposite direction when MyMemory rejects a same-language pair', async (t) => {
  t.after(() => { globalThis.fetch = originalFetch })
  const requestedPairs = []
  globalThis.fetch = async (url) => {
    if (url === '/api/translate') {
      return { ok: false, status: 503, json: async () => ({ error: 'Google is unavailable.' }) }
    }

    const requestUrl = new URL(url)
    const langpair = requestUrl.searchParams.get('langpair')
    requestedPairs.push(langpair)
    if (langpair === 'autodetect|en') {
      return {
        ok: true,
        json: async () => ({
          responseStatus: 403,
          responseDetails: 'PLEASE SELECT TWO DISTINCT LANGUAGES',
        }),
      }
    }
    return {
      ok: true,
      json: async () => ({
        responseStatus: 200,
        responseData: { translatedText: '\u0bb5\u0ba3\u0b95\u0bcd\u0b95\u0bae\u0bcd' },
      }),
    }
  }

  const result = await translatePostText('Hello', 'en')

  assert.deepEqual(requestedPairs, ['autodetect|en', 'autodetect|ta'])
  assert.deepEqual(result, {
    translation: '\u0bb5\u0ba3\u0b95\u0bcd\u0b95\u0bae\u0bcd',
    engine: 'MyMemory',
    targetLanguage: 'ta',
  })
})

test('tries a source-language pair when MyMemory cannot detect romanized text', async (t) => {
  t.after(() => { globalThis.fetch = originalFetch })
  const requestedPairs = []
  globalThis.fetch = async (url) => {
    if (url === '/api/translate') {
      return { ok: false, status: 503, json: async () => ({ error: 'Google is unavailable.' }) }
    }

    const requestUrl = new URL(url)
    const langpair = requestUrl.searchParams.get('langpair')
    requestedPairs.push(langpair)
    return {
      ok: true,
      json: async () => ({
        responseStatus: 200,
        responseData: {
          translatedText: langpair === 'autodetect|ta' ? null : '\u0bb5\u0ba3\u0b95\u0bcd\u0b95\u0bae\u0bcd \u0b89\u0bb2\u0b95\u0bae\u0bcd',
        },
      }),
    }
  }

  const result = await translatePostText('Vanakkam ulagam', 'ta')

  assert.deepEqual(requestedPairs, ['autodetect|ta', 'en|ta'])
  assert.deepEqual(result, {
    translation: '\u0bb5\u0ba3\u0b95\u0bcd\u0b95\u0bae\u0bcd \u0b89\u0bb2\u0b95\u0bae\u0bcd',
    engine: 'MyMemory',
    targetLanguage: 'ta',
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
    /Primary translation failed: Google is unavailable\. MyMemory fallback failed: MyMemory returned 503\./,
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
    if (requestUrl.hostname === 'api.mymemory.translated.net') requestedParts.push(requestUrl.searchParams.get('q'))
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
