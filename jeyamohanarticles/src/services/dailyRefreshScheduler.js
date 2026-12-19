export const DAILY_REFRESH_SETTING_KEY = 'jeyamohan-daily-refresh-v1'

const REFRESH_TIMES = [[9, 54], [21, 54]]
const RELOAD_DELAY_MS = 5_000
let scheduledRefreshTimer = null
let reloadTimer = null

function isRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

export function isDailyRefreshEnabled() {
  let raw
  try {
    raw = localStorage.getItem(DAILY_REFRESH_SETTING_KEY)
  } catch {
    throw new Error('DAILY_REFRESH_SETTINGS_READ_FAILED')
  }
  if (raw === null) return false

  let setting
  try {
    setting = JSON.parse(raw)
  } catch {
    throw new Error('DAILY_REFRESH_SETTINGS_CORRUPT')
  }
  if (!isRecord(setting) || typeof setting.enabled !== 'boolean') {
    throw new Error('DAILY_REFRESH_SETTINGS_CORRUPT')
  }
  return setting.enabled
}

function saveDailyRefreshSetting(enabled) {
  try {
    localStorage.setItem(DAILY_REFRESH_SETTING_KEY, JSON.stringify({ enabled }))
  } catch {
    throw new Error('DAILY_REFRESH_SETTINGS_SAVE_FAILED')
  }
}

export function getNextDailyRefreshAt(now = new Date()) {
  if (!(now instanceof Date) || !Number.isFinite(now.getTime())) {
    throw new Error('DAILY_REFRESH_INVALID_DATE')
  }

  for (const [hour, minute] of REFRESH_TIMES) {
    const candidate = new Date(now)
    candidate.setHours(hour, minute, 0, 0)
    if (candidate > now) return candidate
  }

  const nextDay = new Date(now)
  nextDay.setDate(nextDay.getDate() + 1)
  nextDay.setHours(REFRESH_TIMES[0][0], REFRESH_TIMES[0][1], 0, 0)
  return nextDay
}

export function stopDailyRefresh() {
  if (scheduledRefreshTimer !== null) window.clearTimeout(scheduledRefreshTimer)
  if (reloadTimer !== null) window.clearTimeout(reloadTimer)
  scheduledRefreshTimer = null
  reloadTimer = null
}

export function startDailyRefresh(notificationCopy = {}) {
  stopDailyRefresh()
  if (!isDailyRefreshEnabled()) return false

  const NotificationApi = globalThis.Notification
  if (typeof NotificationApi !== 'function') {
    throw new Error('DAILY_REFRESH_NOTIFICATIONS_UNSUPPORTED')
  }
  if (NotificationApi.permission !== 'granted') {
    throw new Error('DAILY_REFRESH_PERMISSION_DENIED')
  }

  const nextRefreshAt = getNextDailyRefreshAt()
  scheduledRefreshTimer = window.setTimeout(() => {
    scheduledRefreshTimer = null
    try {
      const copy = typeof notificationCopy === 'function' ? notificationCopy() : notificationCopy
      const notification = new NotificationApi(
        copy.title || 'Writing & Reading',
        { body: copy.body || 'Refreshing your writing space now.' },
      )
      notification.onclick = () => window.focus()
      reloadTimer = window.setTimeout(() => window.location.reload(), RELOAD_DELAY_MS)
    } catch {
      window.dispatchEvent(new CustomEvent('writing-reading:app-error', {
        detail: {
          title: 'Daily refresh unavailable',
          message: 'The scheduled refresh could not start. Reopen the app and try again.',
        },
      }))
    }
  }, Math.max(0, nextRefreshAt.getTime() - Date.now()))
  return true
}

export async function enableDailyRefresh(notificationCopy = {}) {
  const NotificationApi = globalThis.Notification
  if (typeof NotificationApi !== 'function') {
    throw new Error('DAILY_REFRESH_NOTIFICATIONS_UNSUPPORTED')
  }

  let permission = NotificationApi.permission
  if (permission !== 'granted') {
    if (typeof NotificationApi.requestPermission !== 'function') {
      throw new Error('DAILY_REFRESH_NOTIFICATIONS_UNSUPPORTED')
    }
    permission = await NotificationApi.requestPermission()
  }
  if (permission !== 'granted') {
    throw new Error(permission === 'denied'
      ? 'DAILY_REFRESH_PERMISSION_DENIED'
      : 'DAILY_REFRESH_PERMISSION_NOT_GRANTED')
  }

  saveDailyRefreshSetting(true)
  try {
    startDailyRefresh(notificationCopy)
  } catch (error) {
    saveDailyRefreshSetting(false)
    throw error
  }
}

export function disableDailyRefresh() {
  saveDailyRefreshSetting(false)
  stopDailyRefresh()
}
