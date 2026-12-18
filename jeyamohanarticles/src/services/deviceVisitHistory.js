export const DEVICE_VISIT_HISTORY_KEY = 'jeyamohan-device-visit-history-v1'

let visitSequence = 0

function isRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function isValidVisit(visit) {
  return isRecord(visit)
    && typeof visit.id === 'string'
    && visit.id.trim().length > 0
    && typeof visit.createdAt === 'string'
    && Number.isFinite(Date.parse(visit.createdAt))
    && ['mobile', 'web'].includes(visit.deviceType)
    && visit.topicTitle === (visit.deviceType === 'mobile' ? 'Mobile' : 'Web')
}

export function loadDeviceVisitHistory() {
  let raw
  try {
    raw = localStorage.getItem(DEVICE_VISIT_HISTORY_KEY)
  } catch {
    throw new Error('DEVICE_VISIT_HISTORY_READ_FAILED')
  }
  if (raw === null) return []

  let history
  try {
    history = JSON.parse(raw)
  } catch {
    throw new Error('DEVICE_VISIT_HISTORY_CORRUPT')
  }
  if (!Array.isArray(history) || !history.every(isValidVisit)) {
    throw new Error('DEVICE_VISIT_HISTORY_CORRUPT')
  }
  return history
}

export function recordDeviceVisit(deviceType, createdAt = new Date().toISOString()) {
  if (!['mobile', 'web'].includes(deviceType) || !Number.isFinite(Date.parse(createdAt))) {
    throw new Error('DEVICE_VISIT_INVALID_ENTRY')
  }
  const history = loadDeviceVisitHistory()
  visitSequence += 1
  const visit = {
    id: `device-visit-${Date.now()}-${visitSequence}`,
    createdAt,
    deviceType,
    topicTitle: deviceType === 'mobile' ? 'Mobile' : 'Web',
  }
  const next = [visit, ...history]
  try {
    localStorage.setItem(DEVICE_VISIT_HISTORY_KEY, JSON.stringify(next))
  } catch {
    throw new Error('DEVICE_VISIT_HISTORY_SAVE_FAILED')
  }
  return next
}
