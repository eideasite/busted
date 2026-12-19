import { getTranslationLanguage } from '../utils/languages.js'

const MYMEMORY_URL = 'https://api.mymemory.translated.net/get'
const MYMEMORY_MAX_CHARS_PER_DAY = 5000
const MYMEMORY_MAX_BYTES_PER_REQUEST = 450
const REQUEST_TIMEOUT_MS = 7000
const LIBRETRANSLATE_TIMEOUT_MS = 2800
const LIBRETRANSLATE_MIRRORS = [
  'https://translate.fedilab.app/translate',
  'https://translate.cutie.dating/translate',
]
const encoder = new TextEncoder()

function detectedSourceLanguage(text) {
  if (/[\u0B80-\u0BFF]/u.test(text)) return 'ta'
  if (/[\u0D00-\u0D7F]/u.test(text)) return 'ml'
  if (/[\u0C00-\u0C7F]/u.test(text)) return 'te'
  if (/[\u0900-\u097F]/u.test(text)) return 'hi'
  if (/[\u0D80-\u0DFF]/u.test(text)) return 'si'
  if (/[\u0400-\u04FF]/u.test(text)) return /[іїєґ]/iu.test(text) ? 'uk' : 'ru'
  if (/[\u3040-\u30FF\u4E00-\u9FFF]/u.test(text)) return 'ja'
  return null
}

function reportProviderStatus(onStatus, status) {
  if (typeof onStatus === 'function') onStatus(status)
}

function splitText(text, maxBytes) {
  const characters = Array.from(text)
  const parts = []
  const separators = []
  let start = 0

  while (start < characters.length) {
    let end = start
    let byteCount = 0
    while (end < characters.length) {
      const characterBytes = encoder.encode(characters[end]).byteLength
      if (byteCount + characterBytes > maxBytes) break
      byteCount += characterBytes
      end += 1
    }

    if (end < characters.length) {
      let wordBoundary = end
      while (wordBoundary > start && !/\s/u.test(characters[wordBoundary - 1])) wordBoundary -= 1
      if (wordBoundary > start) {
        end = wordBoundary
        while (end > start && /\s/u.test(characters[end - 1])) end -= 1
      }
    }
    if (end === start) end += 1

    parts.push(characters.slice(start, end).join(''))
    start = end
    const separatorStart = start
    while (start < characters.length && /\s/u.test(characters[start])) start += 1
    separators.push(characters.slice(separatorStart, start).join(''))
  }

  return { parts, separators }
}

async function fetchWithTimeout(url, options = {}, timeoutMs = REQUEST_TIMEOUT_MS) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    return await fetch(url, { ...options, signal: controller.signal })
  } finally {
    clearTimeout(timer)
  }
}

async function translateWithMyMemory(text, targetLanguage, sourceLanguage) {
  if (text.length > MYMEMORY_MAX_CHARS_PER_DAY) {
    throw new Error('MyMemory daily text limit reached.')
  }

  const { parts, separators } = splitText(text, MYMEMORY_MAX_BYTES_PER_REQUEST)
  const translations = []
  for (const part of parts) {
    const url = new URL(MYMEMORY_URL)
    url.searchParams.set('q', part)
    url.searchParams.set('langpair', `${sourceLanguage}|${targetLanguage}`)
    const response = await fetchWithTimeout(url)
    if (!response.ok) throw new Error(`MyMemory returned ${response.status}.`)
    const result = await response.json()
    if (result.responseStatus !== 200) {
      throw new Error(result.responseDetails || 'MyMemory could not translate this text.')
    }
    const translation = result.responseData?.translatedText
      ?.replace(/^[\s•·]+/u, '')
      .trim()
    if (!translation) throw new Error('MyMemory returned an empty translation.')
    translations.push(translation)
  }

  return {
    translation: translations.map((translation, index) => `${translation}${separators[index] || ''}`).join(''),
    engine: 'MyMemory',
    targetLanguage,
  }
}

async function translateWithLibreTranslate(text, targetLanguage) {
  const { parts, separators } = splitText(text, 4500)
  const errors = []
  for (const endpoint of LIBRETRANSLATE_MIRRORS) {
    try {
      const translations = []
      for (const part of parts) {
        const response = await fetchWithTimeout(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ q: part, source: 'auto', target: targetLanguage, format: 'text' }),
        }, LIBRETRANSLATE_TIMEOUT_MS)
        if (!response.ok) throw new Error(`LibreTranslate returned ${response.status}.`)
        const result = await response.json()
        if (typeof result.translatedText !== 'string' || !result.translatedText.trim()) {
          throw new Error('LibreTranslate returned an empty translation.')
        }
        translations.push(result.translatedText.trim())
      }
      return {
        translation: translations.map((translation, index) => `${translation}${separators[index] || ''}`).join(''),
        engine: 'LibreTranslate',
        targetLanguage,
      }
    } catch (error) {
      errors.push(error instanceof Error ? error.message : 'LibreTranslate is unavailable.')
    }
  }
  throw new Error(errors.join(' '))
}

export async function translatePostText(text, requestedTargetLanguage, { onStatus } = {}) {
  if (typeof text !== 'string' || !text.trim()) throw new Error('Enter text to translate.')

  const sourceLanguage = detectedSourceLanguage(text)
  const targetLanguage = requestedTargetLanguage
    ? getTranslationLanguage(requestedTargetLanguage)
    : sourceLanguage === 'ta' ? 'en' : 'ta'
  if (sourceLanguage && sourceLanguage === targetLanguage) {
    return { translation: text, engine: 'Local', targetLanguage }
  }

  reportProviderStatus(onStatus, { stage: 1, total: 3, provider: 'Google Translate', message: 'Gear 1/3 · Google Translate' })
  let primaryError
  try {
    const response = await fetchWithTimeout('/api/translate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, targetLanguage }),
    }, REQUEST_TIMEOUT_MS + 3000)
    const result = await response.json()
    if (!response.ok) throw new Error(result.error || `Google Translate returned ${response.status}.`)
    if (typeof result.translation !== 'string' || !result.translation.trim()) {
      throw new Error('Google Translate returned an invalid response.')
    }
    return { translation: result.translation, engine: result.engine || 'Google', targetLanguage: result.targetLanguage }
  } catch (error) {
    primaryError = error
  }

  reportProviderStatus(onStatus, {
    stage: 2,
    total: 3,
    provider: 'Open-source translator',
    message: 'Google unavailable. Shifting to gear 2/3 · Open-source translator',
  })
  let libreError
  try {
    return await translateWithLibreTranslate(text, targetLanguage)
  } catch (error) {
    libreError = error
  }

  reportProviderStatus(onStatus, {
    stage: 3,
    total: 3,
    provider: 'MyMemory',
    message: 'Open-source translator unavailable. Shifting to gear 3/3 · MyMemory',
  })
  let myMemoryError
  try {
    return await translateWithMyMemory(text, targetLanguage, sourceLanguage || 'en')
  } catch (error) {
    myMemoryError = error
    const primaryMessage = primaryError instanceof Error ? primaryError.message : 'Provider unavailable.'
    const myMemoryMessage = myMemoryError instanceof Error ? myMemoryError.message : 'MyMemory unavailable.'
    const libreMessage = libreError instanceof Error ? libreError.message : 'LibreTranslate unavailable.'
    throw new Error(
      `Primary translation failed: ${primaryMessage} Open-source fallback failed: ${libreMessage} MyMemory fallback failed: ${myMemoryMessage}`,
      { cause: error },
    )
  }
}
