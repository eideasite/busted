import assert from 'node:assert/strict'
import test from 'node:test'
import {
  DEVICE_VISIT_HISTORY_KEY,
  loadDeviceVisitHistory,
  recordDeviceVisit,
} from '../src/services/deviceVisitHistory.js'

const values = new Map()
globalThis.localStorage = {
  getItem(key) { return values.has(key) ? values.get(key) : null },
  setItem(key, value) { values.set(key, String(value)) },
}

test('stores Mobile and Web startup visits as separate local topics', () => {
  values.clear()
  const mobile = recordDeviceVisit('mobile', '2026-12-18T10:00:00.000Z')
  const web = recordDeviceVisit('web', '2026-12-18T11:00:00.000Z')

  assert.deepEqual(web.map((visit) => visit.topicTitle), ['Web', 'Mobile'])
  assert.deepEqual(loadDeviceVisitHistory(), web)
  assert.equal(values.has(DEVICE_VISIT_HISTORY_KEY), true)
  assert.notEqual(DEVICE_VISIT_HISTORY_KEY, 'jeyamohan-profile-history-v1')
  assert.deepEqual(mobile[0], web[1])
})

test('does not overwrite a corrupted device visit log', () => {
  values.clear()
  values.set(DEVICE_VISIT_HISTORY_KEY, '{invalid')

  assert.throws(() => loadDeviceVisitHistory(), /DEVICE_VISIT_HISTORY_CORRUPT/)
  assert.throws(() => recordDeviceVisit('mobile'), /DEVICE_VISIT_HISTORY_CORRUPT/)
  assert.equal(values.get(DEVICE_VISIT_HISTORY_KEY), '{invalid')
})

test('retains older device visits without an application expiry cap', () => {
  values.clear()
  for (let index = 0; index < 205; index += 1) {
    recordDeviceVisit(index % 2 ? 'web' : 'mobile', '2026-12-18T10:00:00.000Z')
  }

  assert.equal(loadDeviceVisitHistory().length, 205)
})
