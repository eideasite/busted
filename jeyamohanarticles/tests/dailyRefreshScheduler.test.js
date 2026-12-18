import assert from 'node:assert/strict'
import test from 'node:test'
import {
  DAILY_REFRESH_SETTING_KEY,
  disableDailyRefresh,
  enableDailyRefresh,
  getNextDailyRefreshAt,
  isDailyRefreshEnabled,
} from '../src/services/dailyRefreshScheduler.js'

const values = new Map()
globalThis.localStorage = {
  getItem(key) { return values.has(key) ? values.get(key) : null },
  setItem(key, value) { values.set(key, String(value)) },
}

test('schedules the next local 9:54 AM or PM refresh', () => {
  const morning = new Date(2026, 11, 18, 9, 53, 59)
  const evening = new Date(2026, 11, 18, 9, 54, 0)
  const nextMorning = new Date(2026, 11, 18, 21, 54, 1)

  assert.equal(getNextDailyRefreshAt(morning).getTime(), new Date(2026, 11, 18, 9, 54).getTime())
  assert.equal(getNextDailyRefreshAt(evening).getTime(), new Date(2026, 11, 18, 21, 54).getTime())
  assert.equal(getNextDailyRefreshAt(nextMorning).getTime(), new Date(2026, 11, 19, 9, 54).getTime())
})

test('requires a valid local refresh setting', () => {
  values.clear()
  assert.equal(isDailyRefreshEnabled(), false)

  values.set(DAILY_REFRESH_SETTING_KEY, '{invalid')
  assert.throws(() => isDailyRefreshEnabled(), /DAILY_REFRESH_SETTINGS_CORRUPT/)
  assert.equal(values.get(DAILY_REFRESH_SETTING_KEY), '{invalid')
})

test('does not enable scheduled refresh when notification permission is denied', async () => {
  values.clear()
  const previousNotification = globalThis.Notification
  globalThis.Notification = class MockNotification {
    static permission = 'default'
    static async requestPermission() { return 'denied' }
  }

  try {
    await assert.rejects(enableDailyRefresh(), /DAILY_REFRESH_PERMISSION_DENIED/)
    assert.equal(isDailyRefreshEnabled(), false)
  } finally {
    if (previousNotification === undefined) delete globalThis.Notification
    else globalThis.Notification = previousNotification
  }
})

test('enables and disables scheduled refresh with granted notification permission', async () => {
  values.clear()
  const scheduledCallbacks = new Map()
  const clearedTimers = []
  const notifications = []
  let timerId = 0
  let reloadCount = 0
  const previousWindow = globalThis.window
  const previousNotification = globalThis.Notification
  globalThis.window = {
    setTimeout(callback, delay) {
      timerId += 1
      scheduledCallbacks.set(timerId, { callback, delay })
      return timerId
    },
    clearTimeout(id) { clearedTimers.push(id) },
    focus() {},
    location: { reload() { reloadCount += 1 } },
  }
  globalThis.Notification = class MockNotification {
    static permission = 'granted'
    constructor(title, options) { notifications.push({ title, ...options }) }
  }

  try {
    await enableDailyRefresh({ title: 'Writing app', body: 'Refreshing now.' })
    assert.equal(isDailyRefreshEnabled(), true)
    assert.equal(scheduledCallbacks.size, 1)
    const [scheduledRefreshId, scheduledRefresh] = [...scheduledCallbacks.entries()][0]
    scheduledRefresh.callback()
    assert.deepEqual(notifications, [{ title: 'Writing app', body: 'Refreshing now.' }])
    const reloadEntry = [...scheduledCallbacks.entries()].find(([id]) => id !== scheduledRefreshId)
    const scheduledReload = reloadEntry?.[1]
    assert.ok(scheduledReload)
    assert.equal(scheduledReload.delay, 5_000)
    scheduledReload.callback()
    assert.equal(reloadCount, 1)

    disableDailyRefresh()
    assert.equal(isDailyRefreshEnabled(), false)
    assert.equal(clearedTimers.length, 1)
  } finally {
    if (previousWindow === undefined) delete globalThis.window
    else globalThis.window = previousWindow
    if (previousNotification === undefined) delete globalThis.Notification
    else globalThis.Notification = previousNotification
  }
})
