const MYMEMORY_URL = 'https://api.mymemory.translated.net/get'
const MYMEMORY_MAX_CHARS_PER_DAY = 5000
const MYMEMORY_MAX_BYTES_PER_REQUEST = 450
const encoder = new TextEncoder()

function preferredTargetLanguage(text) {
  return /[\u0B80-\u0BFF]/u.test(text) ? 'en' : 'ta'
}

function sourceLanguageForMyMemory(text) {
  return /[\u0B80-\u0BFF]/u.test(text) ? 'ta' : 'en'
}

function splitMyMemoryText(text) {
  const characters = Array.from(text)
  const parts = []
  const separators = []
  let start = 0

  while (start < characters.length) {
    let end = start
    let byteCount = 0
    while (end < characters.length) {
      const characterBytes = encoder.encode(characters[end]).byteLength
      if (byteCount + characterBytes > MYMEMORY_MAX_BYTES_PER_REQUEST) break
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

async function translateWithMyMemory(text) {
  if (text.length > MYMEMORY_MAX_CHARS_PER_DAY) {
    throw new Error('MyMemory fallback is limited to 5,000 characters per day.')
  }

  const { parts, separators } = splitMyMemoryText(text)
  const sourceLanguage = sourceLanguageForMyMemory(text)
  const targetLanguage = sourceLanguage === 'ta' ? 'en' : 'ta'
  const translations = []

  for (const part of parts) {
    const url = new URL(MYMEMORY_URL)
    url.searchParams.set('q', part)
    url.searchParams.set('langpair', `${sourceLanguage}|${targetLanguage}`)
    const response = await fetch(url)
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

export async function translatePostText(text) {
  if (typeof text !== 'string' || !text.trim()) throw new Error('Enter text to translate.')

  const targetLanguage = preferredTargetLanguage(text)
  let googleError
  try {
    const response = await fetch('/api/translate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, targetLanguage }),
    })
    const result = await response.json()
    if (!response.ok) throw new Error(result.error || `Google Translate returned ${response.status}.`)
    if (typeof result.translation !== 'string' || !result.translation.trim()) {
      throw new Error('Google Translate returned an invalid response.')
    }
    return { translation: result.translation, engine: 'Google', targetLanguage: result.targetLanguage }
  } catch (error) {
    googleError = error
  }

  try {
    return await translateWithMyMemory(text)
  } catch (myMemoryError) {
    throw new Error(
      `Google Translate failed: ${googleError.message} MyMemory fallback failed: ${myMemoryError.message}`,
      { cause: myMemoryError },
    )
  }
}
