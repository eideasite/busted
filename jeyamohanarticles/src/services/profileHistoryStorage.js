import { sanitizeProfileName, sanitizeProfileText } from '../utils/privacy.js'

export const PROFILE_HISTORY_KEY = 'jeyamohan-profile-history-v1'

const PROFILE_FIELDS = new Set(['name', 'bio', 'avatar'])
const isRecord = (value) => value !== null && typeof value === 'object' && !Array.isArray(value)

function isValidChange(change) {
  return isRecord(change)
    && PROFILE_FIELDS.has(change.field)
    && typeof change.before === 'string'
    && typeof change.after === 'string'
    && change.before !== change.after
}

function isValidEntry(entry) {
  if (!isRecord(entry) || typeof entry.id !== 'string' || !entry.id.trim()
    || typeof entry.createdAt !== 'string' || !Number.isFinite(Date.parse(entry.createdAt))
    || !Array.isArray(entry.changes) || entry.changes.length < 1 || entry.changes.length > PROFILE_FIELDS.size
    || !entry.changes.every(isValidChange)) return false

  return new Set(entry.changes.map((change) => change.field)).size === entry.changes.length
}

export function loadProfileHistory() {
  let raw
  try {
    raw = localStorage.getItem(PROFILE_HISTORY_KEY)
  } catch {
    throw new Error('PROFILE_HISTORY_READ_FAILED')
  }
  if (raw === null) return []

  let history
  try {
    history = JSON.parse(raw)
  } catch {
    throw new Error('PROFILE_HISTORY_CORRUPT')
  }
  if (!Array.isArray(history) || !history.every(isValidEntry)) {
    throw new Error('PROFILE_HISTORY_CORRUPT')
  }
  const sanitizedHistory = history.map((entry) => ({
    ...entry,
    changes: entry.changes.map((change) => change.field === 'name'
      ? {
        ...change,
        before: sanitizeProfileName(change.before),
        after: sanitizeProfileName(change.after),
      }
      : change.field === 'bio'
        ? {
          ...change,
          before: sanitizeProfileText(change.before),
          after: sanitizeProfileText(change.after),
        }
      : change).filter((change) => change.before !== change.after),
  })).filter((entry) => entry.changes.length)
  try {
    const sanitizedRaw = JSON.stringify(sanitizedHistory)
    if (sanitizedRaw !== raw) localStorage.setItem(PROFILE_HISTORY_KEY, sanitizedRaw)
  } catch {
    // The sanitized view remains private even if the browser cannot update its stored copy.
  }
  return sanitizedHistory
}

export function appendProfileHistoryEntry(entry) {
  if (!isValidEntry(entry)) throw new Error('PROFILE_HISTORY_INVALID_ENTRY')
  const history = loadProfileHistory()
  const next = [entry, ...history]
  try {
    localStorage.setItem(PROFILE_HISTORY_KEY, JSON.stringify(next))
  } catch {
    throw new Error('PROFILE_HISTORY_SAVE_FAILED')
  }
  return next
}

function localDateKey(value) {
  const date = new Date(value)
  if (!Number.isFinite(date.getTime())) return ''
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function filterProfileHistory(history, filters = {}) {
  const query = typeof filters.search === 'string' ? filters.search.trim().toLocaleLowerCase() : ''
  const field = typeof filters.field === 'string' ? filters.field : 'all'
  const fromDate = typeof filters.fromDate === 'string' ? filters.fromDate : ''
  const toDate = typeof filters.toDate === 'string' ? filters.toDate : ''

  return history
    .filter((entry) => {
      const date = localDateKey(entry.createdAt)
      if (fromDate && date < fromDate) return false
      if (toDate && date > toDate) return false
      if (field !== 'all' && !entry.changes.some((change) => change.field === field)) return false
      return !query || entry.changes.some((change) => (
        `${change.before} ${change.after}`.toLocaleLowerCase().includes(query)
      ))
    })
    .sort((left, right) => Date.parse(right.createdAt) - Date.parse(left.createdAt))
}
