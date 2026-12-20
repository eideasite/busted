function splitSentences(text) {
  const normalizedText = text.trim()
  if (!normalizedText) return []

  if (typeof Intl.Segmenter === 'function') {
    return [...new Intl.Segmenter(undefined, { granularity: 'sentence' }).segment(normalizedText)]
      .map(({ segment }) => segment.trim())
      .filter(Boolean)
  }

  return normalizedText.match(/[^.!?。！？]+[.!?。！？]*/gu)?.map((sentence) => sentence.trim()).filter(Boolean) || []
}

export function pairTranslationSentences(originalText, translatedText) {
  if (typeof originalText !== 'string' || typeof translatedText !== 'string') return null

  const originals = splitSentences(originalText)
  const meanings = splitSentences(translatedText)
  if (!originals.length || originals.length !== meanings.length) return null

  return originals.map((original, index) => ({
    original,
    meaning: meanings[index],
  }))
}
