import { createId } from '../utils/createId.js'

const HIGHLIGHTS_KEY = 'jeyamohan-highlights-v1'
const HIGHLIGHTS_DATABASE = 'jeyamohan-highlights-v1'
const HIGHLIGHTS_DATABASE_VERSION = 1
const HIGHLIGHTS_STORE = 'collections'
const HIGHLIGHTS_SNAPSHOT_ID = 'all-highlights'
let databasePromise

export function createHighlightCollection() {
  return { id: createId('highlight'), title: '', items: [], updatedAt: new Date().toISOString() }
}

export function createArticleHighlight({ articleId, articleTitle, text, selectedText = false }) {
  return {
    id: createId('highlight'),
    articleId,
    articleTitle,
    text,
    selectedText,
    createdAt: new Date().toISOString(),
  }
}

function isValidArticleHighlight(highlight) {
  return highlight && typeof highlight === 'object'
    && typeof highlight.id === 'string' && highlight.id.trim()
    && typeof highlight.articleId === 'string' && highlight.articleId.trim()
    && typeof highlight.articleTitle === 'string'
    && typeof highlight.text === 'string' && highlight.text.trim()
    && typeof highlight.selectedText === 'boolean'
    && typeof highlight.createdAt === 'string' && Number.isFinite(Date.parse(highlight.createdAt))
}

function normalizeHighlights(value) {
  if (!Array.isArray(value)) return []
  return value.filter((item) => item && typeof item === 'object').map((item) => ({
    id: typeof item.id === 'string' && item.id.trim() ? item.id : createId('highlight'),
    title: typeof item.title === 'string' ? item.title : '',
    items: Array.isArray(item.items) ? item.items.filter((image) => image && typeof image.src === 'string').map((image) => ({
      id: typeof image.id === 'string' && image.id.trim() ? image.id : createId('highlight-image'),
      src: image.src,
      name: typeof image.name === 'string' ? image.name : '',
    })) : [],
    articleHighlights: Array.isArray(item.articleHighlights) ? item.articleHighlights.filter(isValidArticleHighlight).map((highlight) => ({
      id: highlight.id,
      articleId: highlight.articleId,
      articleTitle: highlight.articleTitle,
      text: highlight.text,
      selectedText: highlight.selectedText === true,
      createdAt: highlight.createdAt,
    })) : [],
    updatedAt: typeof item.updatedAt === 'string' && Number.isFinite(Date.parse(item.updatedAt)) ? item.updatedAt : new Date().toISOString(),
  })).filter((item) => item.title || item.items.length || item.articleHighlights.length)
}

function isValidHighlights(highlights) {
  return Array.isArray(highlights) && !highlights.some((item) => (
    !item || typeof item.id !== 'string' || !item.id.trim()
    || typeof item.title !== 'string' || !item.title.trim()
    || !Array.isArray(item.items) || item.items.length > 8
    || item.items.some((image) => !image || typeof image.src !== 'string' || !image.src.startsWith('data:image/'))
    || (item.articleHighlights !== undefined && (!Array.isArray(item.articleHighlights) || item.articleHighlights.some((highlight) => !isValidArticleHighlight(highlight))))
  ))
}

function openHighlightsDatabase() {
  if (!globalThis.indexedDB) return Promise.reject(new Error('IndexedDB is unavailable.'))
  if (!databasePromise) {
    const opening = new Promise((resolve, reject) => {
      const request = indexedDB.open(HIGHLIGHTS_DATABASE, HIGHLIGHTS_DATABASE_VERSION)
      request.onupgradeneeded = () => {
        if (!request.result.objectStoreNames.contains(HIGHLIGHTS_STORE)) {
          request.result.createObjectStore(HIGHLIGHTS_STORE, { keyPath: 'id' })
        }
      }
      request.onsuccess = () => {
        const database = request.result
        database.onversionchange = () => {
          database.close()
          databasePromise = null
        }
        resolve(database)
      }
      request.onerror = () => reject(request.error || new Error('Could not open local highlight storage.'))
      request.onblocked = () => reject(new Error('Local highlight storage is blocked by another tab.'))
    })
    databasePromise = opening.catch((error) => {
      // A transient block or browser storage error must not poison every later save.
      databasePromise = null
      throw error
    })
  }
  return databasePromise
}

function readHighlightsSnapshot(database) {
  return new Promise((resolve, reject) => {
    const request = database.transaction(HIGHLIGHTS_STORE, 'readonly').objectStore(HIGHLIGHTS_STORE).get(HIGHLIGHTS_SNAPSHOT_ID)
    request.onsuccess = () => resolve(Array.isArray(request.result?.collections) ? request.result.collections : null)
    request.onerror = () => reject(request.error || new Error('Could not read local highlights.'))
  })
}

function writeHighlightsSnapshot(database, collections) {
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(HIGHLIGHTS_STORE, 'readwrite')
    transaction.objectStore(HIGHLIGHTS_STORE).put({ id: HIGHLIGHTS_SNAPSHOT_ID, collections, savedAt: Date.now() })
    transaction.oncomplete = resolve
    transaction.onerror = () => reject(transaction.error || new Error('Could not save local highlights.'))
    transaction.onabort = () => reject(transaction.error || new Error('Could not save local highlights.'))
  })
}

function readLegacyHighlights() {
  try {
    return normalizeHighlights(JSON.parse(localStorage.getItem(HIGHLIGHTS_KEY) || '[]'))
  } catch {
    return []
  }
}

export async function loadHighlights() {
  const legacy = readLegacyHighlights()
  try {
    const database = await openHighlightsDatabase()
    const stored = await readHighlightsSnapshot(database)
    if (stored !== null) return normalizeHighlights(stored)
    if (legacy.length) {
      await writeHighlightsSnapshot(database, legacy)
      try { localStorage.removeItem(HIGHLIGHTS_KEY) } catch { /* IndexedDB has the migrated copy. */ }
    }
    return legacy
  } catch {
    return legacy
  }
}

export async function saveHighlights(highlights) {
  if (!isValidHighlights(highlights)) return false
  const normalized = normalizeHighlights(highlights)
  try {
    const database = await openHighlightsDatabase()
    await writeHighlightsSnapshot(database, normalized)
    try { localStorage.removeItem(HIGHLIGHTS_KEY) } catch { /* The IndexedDB save succeeded. */ }
    return true
  } catch {
    try {
      localStorage.setItem(HIGHLIGHTS_KEY, JSON.stringify(normalized))
      return true
    } catch {
      return false
    }
  }
}
