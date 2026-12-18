const SENTENCE_PATTERN = /[^.!?。！？।\n]+(?:[.!?。！？।]+|(?=\n|$))/gu
const WORD_PATTERN = /[\p{L}\p{M}\d]+/gu
const STOP_WORDS = new Set([
  'a', 'an', 'and', 'are', 'as', 'at', 'be', 'but', 'by', 'for', 'from', 'has', 'have',
  'in', 'is', 'it', 'of', 'on', 'or', 'that', 'the', 'this', 'to', 'was', 'were', 'with',
])

function getSentenceWords(sentence) {
  return (sentence.toLocaleLowerCase().match(WORD_PATTERN) || [])
    .filter((word) => word.length > 1 && !STOP_WORDS.has(word))
}

export function summarizeLocally(text) {
  if (typeof text !== 'string' || !text.trim()) {
    throw new Error('Enter text to summarize.')
  }

  const source = text.trim()
  const sentences = source.match(SENTENCE_PATTERN)?.map((sentence) => sentence.trim()).filter(Boolean) || []
  if (sentences.length <= 2) return source

  const sentenceWords = sentences.map(getSentenceWords)
  const wordFrequencies = new Map()
  for (const words of sentenceWords) {
    for (const word of new Set(words)) {
      wordFrequencies.set(word, (wordFrequencies.get(word) || 0) + 1)
    }
  }

  const summarySentenceCount = Math.min(5, Math.max(2, Math.ceil(sentences.length * 0.3)))
  const rankedSentences = sentences.map((sentence, index) => {
    const words = new Set(sentenceWords[index])
    const frequencyScore = [...words]
      .reduce((score, word) => score + Math.log1p(wordFrequencies.get(word)), 0)
    const lengthAdjustedScore = frequencyScore / Math.sqrt(Math.max(words.size, 1))
    const openingSentenceBoost = index === 0 ? 1.15 : 1
    return { sentence, index, score: lengthAdjustedScore * openingSentenceBoost }
  })

  return rankedSentences
    .sort((left, right) => right.score - left.score || left.index - right.index)
    .slice(0, summarySentenceCount)
    .sort((left, right) => left.index - right.index)
    .map(({ sentence }) => sentence)
    .join(' ')
}
