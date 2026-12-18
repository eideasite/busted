import assert from 'node:assert/strict'
import test from 'node:test'
import {
  appendProfileHistoryEntry,
  filterProfileHistory,
  loadProfileHistory,
  PROFILE_HISTORY_KEY,
} from '../src/services/profileHistoryStorage.js'

const values = new Map()
globalThis.localStorage = {
  getItem(key) { return values.has(key) ? values.get(key) : null },
  setItem(key, value) { values.set(key, String(value)) },
}

test('stores profile before/after values and filters by date, field, and search', () => {
  values.clear()
  const older = {
    id: 'change-1',
    createdAt: '2026-12-17T10:00:00.000Z',
    changes: [{ field: 'name', before: 'Writer', after: 'Author' }],
  }
  const newer = {
    id: 'change-2',
    createdAt: '2026-12-18T10:00:00.000Z',
    changes: [{ field: 'bio', before: 'Old introduction', after: 'New introduction' }],
  }

  assert.deepEqual(appendProfileHistoryEntry(older), [older])
  assert.deepEqual(appendProfileHistoryEntry(newer), [newer, older])
  assert.deepEqual(loadProfileHistory(), [newer, older])
  assert.deepEqual(filterProfileHistory(loadProfileHistory(), {
    fromDate: '2026-12-18',
    toDate: '2026-12-18',
    field: 'bio',
    search: 'old introduction',
  }), [newer])
  assert.deepEqual(filterProfileHistory(loadProfileHistory(), { search: 'missing' }), [])
})

test('rejects invalid entries without overwriting existing history', () => {
  values.clear()
  const validEntry = {
    id: 'change-1',
    createdAt: '2026-12-18T10:00:00.000Z',
    changes: [{ field: 'name', before: 'Writer', after: 'Author' }],
  }
  appendProfileHistoryEntry(validEntry)
  const existing = values.get(PROFILE_HISTORY_KEY)

  assert.throws(() => appendProfileHistoryEntry({
    ...validEntry,
    changes: [{ field: 'unknown', before: 'a', after: 'b' }],
  }), /PROFILE_HISTORY_INVALID_ENTRY/)
  assert.equal(values.get(PROFILE_HISTORY_KEY), existing)
})

test('does not replace corrupted history when loading or appending', () => {
  values.clear()
  const corrupted = '{not valid json'
  values.set(PROFILE_HISTORY_KEY, corrupted)

  assert.throws(() => loadProfileHistory(), /PROFILE_HISTORY_CORRUPT/)
  assert.throws(() => appendProfileHistoryEntry({
    id: 'change-2',
    createdAt: '2026-12-18T10:00:00.000Z',
    changes: [{ field: 'bio', before: 'Old', after: 'New' }],
  }), /PROFILE_HISTORY_CORRUPT/)
  assert.equal(values.get(PROFILE_HISTORY_KEY), corrupted)
})
