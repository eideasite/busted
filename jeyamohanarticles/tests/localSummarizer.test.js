import assert from 'node:assert/strict'
import test from 'node:test'
import { summarizeLocally } from '../src/services/localSummarizer.js'

test('rejects empty input before summarizing', () => {
  assert.throws(() => summarizeLocally(' \n '), /Enter text to summarize/)
})

test('keeps short text intact', () => {
  const text = 'A short opening. A second sentence.'
  assert.equal(summarizeLocally(text), text)
})

test('selects recurring key-topic sentences and preserves their original order', () => {
  const text = [
    'The day was sunny.',
    'We took a short walk.',
    'The broken engine stopped the bus.',
    'The broken engine caused a long delay.',
    'Passengers waited for help.',
  ].join(' ')

  assert.equal(
    summarizeLocally(text),
    'The broken engine stopped the bus. The broken engine caused a long delay.',
  )
})

test('splits Tamil sentences and returns an extractive summary', () => {
  const text = 'மழை இன்று பெய்தது. மக்கள் வீட்டில் இருந்தார்கள். சாலை வெள்ளத்தில் மூழ்கியது. மழை தொடர்ந்தது. மழை காரணமாக போக்குவரத்து பாதிக்கப்பட்டது.'

  assert.equal(
    summarizeLocally(text),
    'மழை இன்று பெய்தது. மழை காரணமாக போக்குவரத்து பாதிக்கப்பட்டது.',
  )
})
