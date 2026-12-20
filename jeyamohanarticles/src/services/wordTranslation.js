import { getTranslationLanguage } from '../utils/languages.js'

const MYMEMORY_URL = 'https://api.mymemory.translated.net/get'
const MYMEMORY_MAX_CHARS_PER_DAY = 5000
const MYMEMORY_MAX_BYTES_PER_REQUEST = 450
const REQUEST_TIMEOUT_MS = 7000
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

async function translateMyMemoryPart(text, targetLanguage, sourceLanguage) {
  const url = new URL(MYMEMORY_URL)
  url.searchParams.set('q', text)
  url.searchParams.set('langpair', `${sourceLanguage}|${targetLanguage}`)
  const response = await fetchWithTimeout(url)
  if (!response.ok) throw new Error(`MyMemory returned ${response.status}.`)
  const result = await response.json()
  if (Number(result.responseStatus) !== 200) {
    if (
      Number(result.responseStatus) === 403
      && /TWO DISTINCT LANGUAGES/i.test(result.responseDetails || '')
    ) {
      const error = new Error('MyMemory needs a different target language.')
      error.code = 'MYMEMORY_SAME_LANGUAGE'
      throw error
    }
    throw new Error(result.responseDetails || `MyMemory returned ${result.responseStatus}.`)
  }

  return result.responseData?.translatedText
    ?.replace(/^[\s•·]+/u, '')
    .trim() || ''
}

async function translateWithMyMemory(text, targetLanguage, sourceLanguage) {
  if (text.length > MYMEMORY_MAX_CHARS_PER_DAY) {
    throw new Error('MyMemory daily text limit reached.')
  }

  const { parts, separators } = splitText(text, MYMEMORY_MAX_BYTES_PER_REQUEST)
  const translations = []
  const guessedSourceLanguage = targetLanguage === 'ta'
    ? 'en'
    : targetLanguage === 'en' ? 'ta' : 'en'
  const sourceCandidates = [...new Set([sourceLanguage, 'autodetect', guessedSourceLanguage])]
  for (const part of parts) {
    let translation = ''
    for (const sourceCandidate of sourceCandidates) {
      translation = await translateMyMemoryPart(part, targetLanguage, sourceCandidate)
      if (translation) break
    }
    if (!translation) throw new Error('MyMemory returned an empty translation.')
    translations.push(translation)
  }

  return {
    translation: translations.map((translation, index) => `${translation}${separators[index] || ''}`).join(''),
    engine: 'MyMemory',
    targetLanguage,
  }
}

export async function translatePostText(text, requestedTargetLanguage, { onStatus } = {}) {
  if (typeof text !== 'string' || !text.trim()) throw new Error('Enter text to translate.')

  const sourceLanguage = detectedSourceLanguage(text)
  let targetLanguage = requestedTargetLanguage
    ? getTranslationLanguage(requestedTargetLanguage)
    : sourceLanguage === 'ta' ? 'en' : 'ta'
  if (sourceLanguage && sourceLanguage === targetLanguage) {
    targetLanguage = targetLanguage === 'ta' ? 'en' : 'ta'
  }

  reportProviderStatus(onStatus, { stage: 1, total: 2, provider: 'Google Translate', message: 'Gear 1/2 · Google Translate' })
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
    total: 2,
    provider: 'MyMemory',
    message: 'Google unavailable. Shifting to gear 2/2 · MyMemory',
  })
  let myMemoryError
  try {
    return await translateWithMyMemory(text, targetLanguage, sourceLanguage || 'autodetect')
  } catch (error) {
    myMemoryError = error
    if (error?.code === 'MYMEMORY_SAME_LANGUAGE') {
      const alternateTarget = targetLanguage === 'ta' ? 'en' : 'ta'
      try {
        return await translateWithMyMemory(text, alternateTarget, sourceLanguage || 'autodetect')
      } catch (retryError) {
        myMemoryError = retryError
      }
    }
  }
  const primaryMessage = primaryError instanceof Error ? primaryError.message : 'Provider unavailable.'
  const myMemoryMessage = myMemoryError instanceof Error ? myMemoryError.message : 'MyMemory unavailable.'
  throw new Error(
    `Primary translation failed: ${primaryMessage} MyMemory fallback failed: ${myMemoryMessage}`,
    { cause: myMemoryError },
  )
}
