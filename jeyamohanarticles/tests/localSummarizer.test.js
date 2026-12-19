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
  const text = '\u0bae\u0bb4\u0bc8 \u0b87\u0ba9\u0bcd\u0bb1\u0bc1 \u0baa\u0bc6\u0baf\u0bcd\u0ba4\u0ba4\u0bc1. \u0bae\u0b95\u0bcd\u0b95\u0bb3\u0bcd \u0bb5\u0bc0\u0b9f\u0bcd\u0b9f\u0bbf\u0bb2\u0bcd \u0b87\u0bb0\u0bc1\u0ba8\u0bcd\u0ba4\u0bbe\u0bb0\u0bcd\u0b95\u0bb3\u0bcd. \u0b9a\u0bbe\u0bb2\u0bc8 \u0bb5\u0bc6\u0bb3\u0bcd\u0bb3\u0ba4\u0bcd\u0ba4\u0bbf\u0bb2\u0bcd \u0bae\u0bc2\u0bb4\u0bcd\u0b95\u0bbf\u0baf\u0ba4\u0bc1. \u0bae\u0bb4\u0bc8 \u0ba4\u0bca\u0b9f\u0bb0\u0bcd\u0ba8\u0bcd\u0ba4\u0ba4\u0bc1. \u0bae\u0bb4\u0bc8 \u0b95\u0bbe\u0bb0\u0ba3\u0bae\u0bbe\u0b95 \u0baa\u0bcb\u0b95\u0bcd\u0b95\u0bc1\u0bb5\u0bb0\u0ba4\u0bcd\u0ba4\u0bc1 \u0baa\u0bbe\u0ba4\u0bbf\u0b95\u0bcd\u0b95\u0baa\u0bcd\u0baa\u0b9f\u0bcd\u0b9f\u0ba4\u0bc1.'

  assert.equal(
    summarizeLocally(text),
    '\u0bae\u0bb4\u0bc8 \u0b87\u0ba9\u0bcd\u0bb1\u0bc1 \u0baa\u0bc6\u0baf\u0bcd\u0ba4\u0ba4\u0bc1. \u0bae\u0bb4\u0bc8 \u0b95\u0bbe\u0bb0\u0ba3\u0bae\u0bbe\u0b95 \u0baa\u0bcb\u0b95\u0bcd\u0b95\u0bc1\u0bb5\u0bb0\u0ba4\u0bcd\u0ba4\u0bc1 \u0baa\u0bbe\u0ba4\u0bbf\u0b95\u0bcd\u0b95\u0baa\u0bcd\u0baa\u0b9f\u0bcd\u0b9f\u0ba4\u0bc1.',
  )
})
