import assert from 'node:assert/strict'
import test from 'node:test'
import { sanitizeProfileName, sanitizeProfileText } from '../src/utils/privacy.js'

test('uses a generic profile name for the private legacy name and non-display script', () => {
  assert.equal(sanitizeProfileName('Jeyamohan'), 'Writer')
  assert.equal(sanitizeProfileName('\u0b8e\u0bb4\u0bc1'), 'Writer')
  assert.equal(sanitizeProfileName('A Writer'), 'A Writer')
})

test('removes the private name and non-display script from profile text', () => {
  assert.equal(sanitizeProfileText('Writing by Jeyamohan'), 'Writing by Writer')
  assert.equal(sanitizeProfileText('Writing\u0b8e\u0bb4\u0bc1Reading'), 'WritingReading')
})
