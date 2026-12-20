import assert from 'node:assert/strict'
import test from 'node:test'
import { pairTranslationSentences } from '../src/utils/sentenceTranslation.js'

test('pairs each source sentence with its translated meaning', () => {
  assert.deepEqual(
    pairTranslationSentences('First sentence. Second sentence!', 'Meaning one. Meaning two!'),
    [
      { original: 'First sentence.', meaning: 'Meaning one.' },
      { original: 'Second sentence!', meaning: 'Meaning two!' },
    ],
  )
})

test('does not pair sentences when the translated sentence count differs', () => {
  assert.equal(pairTranslationSentences('First sentence. Second sentence.', 'One combined meaning.'), null)
})

test('does not create pairs for empty or invalid input', () => {
  assert.equal(pairTranslationSentences('', 'Meaning.'), null)
  assert.equal(pairTranslationSentences('Original.', '   '), null)
  assert.equal(pairTranslationSentences(null, 'Meaning.'), null)
})
