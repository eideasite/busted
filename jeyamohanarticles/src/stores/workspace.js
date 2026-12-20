import { computed, ref, watch } from 'vue'
import {
  getWorkspaceRecoveryState,
  hasWorkspaceWriteConflict,
  loadWorkspace,
  saveWorkspace,
  WORKSPACE_KEY,
} from '../services/articleStorage.js'
import { loadPosts, loadStoredPosts, savePosts, createLocalPost } from '../services/postStorage.js'
import {
  loadBookmarkedArticleIds,
  loadHomeShortcutArticleIds,
  saveBookmarkedArticleIds,
  saveHomeShortcutArticleIds,
} from '../services/articleReferenceStorage.js'
import { loadHighlights, saveHighlights } from '../services/highlightStorage.js'
import { createArticle } from '../utils/article.js'
import { notifyAppError } from '../services/errorNotifications.js'
import { APP_LANGUAGES } from '../utils/languages.js'
import { sanitizeProfileName, sanitizeProfileText } from '../utils/privacy.js'
import { APP_THEME_OPTIONS } from '../utils/themes.js'

const THEME_STORAGE_KEY = 'jeyamohan-articles-theme-v1'
const ACCENT_COLOR_STORAGE_KEY = 'jeyamohan-articles-accent-color-v1'
const LANGUAGE_STORAGE_KEY = 'jeyamohan-articles-language-v1'
const BACKGROUND_MUSIC_VOLUME_STORAGE_KEY = 'jeyamohan-articles-background-music-volume-v1'
const NAV_LAYOUT_SIZE_STORAGE_KEY = 'jeyamohan-navigation-layout-size-v1'
const NAV_ICON_SHAPE_STORAGE_KEY = 'jeyamohan-navigation-icon-shape-v1'
const NAV_LABEL_MODE_STORAGE_KEY = 'jeyamohan-navigation-label-mode-v1'
const SESSION_KEY = 'jeyamohan-articles-local-session-v1'
const WORKSPACE_SAVE_DEBOUNCE_MS = 250
const CUSTOM_ACCENT_COLOR_PATTERN = /^#[\da-f]{6}$/i
export const NAV_LAYOUT_SIZES = ['normal', 'medium', 'large', 'xl']
export const NAV_ICON_SHAPES = ['circle', 'rounded', 'squircle', 'flower']
export const NAV_LABEL_MODES = ['show', 'icons-only']
export const PROFILE_COLOR_OPTIONS = [
  { value: 'blue', label: 'Blue', light: '#1559c4', dark: '#8bb7ff' },
  { value: 'slate', label: 'Slate', light: '#53657d', dark: '#b2c5dd' },
  { value: 'periwinkle', label: 'Periwinkle', light: '#3d62a5', dark: '#9ebcff' },
  { value: 'navy', label: 'Navy', light: '#3a4967', dark: '#b4c1df' },
  { value: 'teal', label: 'Teal', light: '#216a70', dark: '#8edbe0' },
  { value: 'mint', label: 'Mint', light: '#006f68', dark: '#82e8d8' },
  { value: 'green', label: 'Green', light: '#18734c', dark: '#72d49a' },
  { value: 'sage', label: 'Sage', light: '#566e52', dark: '#b4d7ab' },
  { value: 'yellow', label: 'Yellow', light: '#756000', dark: '#ffe276' },
  { value: 'orange', label: 'Orange', light: '#8d4a19', dark: '#ffb07a' },
  { value: 'sand', label: 'Sand', light: '#835944', dark: '#dcbba8' },
  { value: 'coral', label: 'Coral', light: '#9f3f53', dark: '#f3a5b2' },
  { value: 'rose', label: 'Rose', light: '#87465e', dark: '#f3abc4' },
  { value: 'pink', label: 'Pink', light: '#8e3c83', dark: '#edabe3' },
  { value: 'violet', label: 'Violet', light: '#594a91', dark: '#c8b1ff' },
  { value: 'lime', label: 'Lime', light: '#596c00', dark: '#c6e456' },
]
const isSafeLocalImage = (source) => typeof source === 'string'
  && /^data:image\/(?:png|jpeg|gif|webp);base64,/i.test(source)

function isValidImportedPost(post) {
  return post && typeof post.id === 'string' && post.id.trim()
    && typeof post.text === 'string'
    && (post.image == null || (
      isSafeLocalImage(post.image.src) && typeof post.image.name === 'string'
    ))
    && typeof post.createdAt === 'string' && Number.isFinite(Date.parse(post.createdAt))
}

function readAccentColor() {
  try {
    const value = localStorage.getItem(ACCENT_COLOR_STORAGE_KEY)
    return PROFILE_COLOR_OPTIONS.some((option) => option.value === value)
      || CUSTOM_ACCENT_COLOR_PATTERN.test(value || '')
      ? value
      : 'blue'
  } catch {
    return 'blue'
  }
}

function isValidImportedHighlight(collection) {
  return collection && typeof collection.id === 'string' && collection.id.trim()
    && typeof collection.title === 'string' && collection.title.trim()
    && Array.isArray(collection.items) && collection.items.length <= 8
    && collection.items.every((image) => image && isSafeLocalImage(image.src) && typeof image.name === 'string')
    && (collection.articleHighlights === undefined || (
      Array.isArray(collection.articleHighlights)
      && collection.articleHighlights.every((item) => item
        && typeof item.id === 'string' && typeof item.articleId === 'string'
        && typeof item.articleTitle === 'string' && typeof item.text === 'string'
        && typeof item.selectedText === 'boolean'
        && typeof item.createdAt === 'string' && Number.isFinite(Date.parse(item.createdAt)))
    ))
}

function readPreference(key, allowed, fallback) {
  try {
    const value = localStorage.getItem(key)
    return allowed.includes(value) ? value : fallback
  } catch {
    return fallback
  }
}

function readBackgroundMusicVolume() {
  try {
    const storedVolume = localStorage.getItem(BACKGROUND_MUSIC_VOLUME_STORAGE_KEY)
    const volume = Number(storedVolume)
    return storedVolume !== null && Number.isInteger(volume) && volume >= 0 && volume <= 100
      ? volume
      : 30
  } catch {
    return 30
  }
}

function loadSessionStatus() {
  try {
    const status = sessionStorage.getItem(SESSION_KEY)
    return status === 'locked' || status === 'signed-out' ? status : 'active'
  } catch {
    return 'active'
  }
}

const workspace = ref(loadWorkspace())
const posts = ref(loadPosts())
const highlights = ref([])
const highlightsReady = loadHighlights().then((storedHighlights) => {
  highlights.value = storedHighlights
})
const bookmarkedIds = ref(loadBookmarkedArticleIds())
const shortcutIds = ref(loadHomeShortcutArticleIds())
const saveStatus = ref('saving')
const theme = ref(readPreference(THEME_STORAGE_KEY, APP_THEME_OPTIONS.map(({ value }) => value), 'light'))
const accentColor = ref(readAccentColor())
const language = ref(readPreference(LANGUAGE_STORAGE_KEY, APP_LANGUAGES.map(({ code }) => code), 'en'))
const navLayoutSize = ref(readPreference(NAV_LAYOUT_SIZE_STORAGE_KEY, NAV_LAYOUT_SIZES, 'normal'))
const navIconShape = ref(readPreference(NAV_ICON_SHAPE_STORAGE_KEY, NAV_ICON_SHAPES, 'squircle'))
const navLabelMode = ref(readPreference(NAV_LABEL_MODE_STORAGE_KEY, NAV_LABEL_MODES, 'show'))
const backgroundMusicVolume = ref(readBackgroundMusicVolume())
const sessionStatus = ref(loadSessionStatus())
const recoveryState = getWorkspaceRecoveryState()
let workspaceSaveErrorNotified = false
let workspaceSaveTimer = null
const postsReady = loadStoredPosts().then((storedPosts) => {
  posts.value = storedPosts
})
const workspaceReady = Promise.all([postsReady, highlightsReady])

function persistWorkspace() {
  if (workspaceSaveTimer !== null) {
    window.clearTimeout(workspaceSaveTimer)
    workspaceSaveTimer = null
  }

  const saved = saveWorkspace(workspace.value)
  saveStatus.value = saved ? 'saved' : hasWorkspaceWriteConflict() ? 'conflict' : 'error'
  if (!saved && !workspaceSaveErrorNotified) {
    notifyAppError('Could not save this workspace in this browser.')
    workspaceSaveErrorNotified = true
  } else if (saved) {
    workspaceSaveErrorNotified = false
  }
}

watch(workspace, () => {
  saveStatus.value = 'saving'
  if (workspaceSaveTimer !== null) window.clearTimeout(workspaceSaveTimer)
  workspaceSaveTimer = window.setTimeout(persistWorkspace, WORKSPACE_SAVE_DEBOUNCE_MS)
}, { deep: true, immediate: true, flush: 'sync' })

window.addEventListener('pagehide', persistWorkspace)
window.addEventListener('storage', (event) => {
  if (event.key === WORKSPACE_KEY && event.newValue !== event.oldValue) saveStatus.value = 'conflict'
})

watch(theme, (value) => {
  document.documentElement.dataset.theme = value
  try {
    localStorage.setItem(THEME_STORAGE_KEY, value)
  } catch {
    notifyAppError('The theme could not be saved in this browser.')
  }
}, { immediate: true })

watch(accentColor, (value) => {
  const option = PROFILE_COLOR_OPTIONS.find((item) => item.value === value)
  document.documentElement.style.setProperty('--app-accent-color-light', option?.light || value)
  document.documentElement.style.setProperty('--app-accent-color-dark', option?.dark || value)
  try {
    localStorage.setItem(ACCENT_COLOR_STORAGE_KEY, value)
  } catch {
    notifyAppError('The profile color could not be saved in this browser.')
  }
}, { immediate: true })

watch(language, (value) => {
  document.documentElement.lang = value
  try {
    localStorage.setItem(LANGUAGE_STORAGE_KEY, value)
  } catch {
    notifyAppError('The language preference could not be saved in this browser.')
  }
}, { immediate: true })

watch(navLayoutSize, (value) => {
  try {
    localStorage.setItem(NAV_LAYOUT_SIZE_STORAGE_KEY, value)
  } catch {
    notifyAppError('The navigation layout size could not be saved in this browser.')
  }
}, { immediate: true })

watch(navIconShape, (value) => {
  try {
    localStorage.setItem(NAV_ICON_SHAPE_STORAGE_KEY, value)
  } catch {
    notifyAppError('The navigation icon shape could not be saved in this browser.')
  }
}, { immediate: true })

watch(navLabelMode, (value) => {
  try {
    localStorage.setItem(NAV_LABEL_MODE_STORAGE_KEY, value)
  } catch {
    notifyAppError('The navigation label preference could not be saved in this browser.')
  }
}, { immediate: true })

watch(backgroundMusicVolume, (value) => {
  try {
    localStorage.setItem(BACKGROUND_MUSIC_VOLUME_STORAGE_KEY, String(value))
  } catch {
    notifyAppError('The background music volume could not be saved in this browser.')
  }
}, { immediate: true })

function replaceWorkspace(next) {
  workspace.value = next
}

function updateArticle(id, patch) {
  if (!id || !workspace.value.articles.some((item) => item.id === id)) return false
  const updatedAt = new Date().toISOString()
  replaceWorkspace({
    ...workspace.value,
    articles: workspace.value.articles.map((item) => item.id === id ? { ...item, ...patch, updatedAt } : item),
  })
  return true
}

function createNewArticle() {
  const article = createArticle()
  replaceWorkspace({ ...workspace.value, articles: [article, ...workspace.value.articles] })
  return article
}

function discardArticle(id) {
  if (!workspace.value.articles.some((item) => item.id === id)) return false
  const nextBookmarks = bookmarkedIds.value.filter((articleId) => articleId !== id)
  const nextShortcuts = shortcutIds.value.filter((articleId) => articleId !== id)
  const bookmarksSaved = nextBookmarks.length === bookmarkedIds.value.length
    || saveBookmarkedArticleIds(nextBookmarks)
  const shortcutsSaved = nextShortcuts.length === shortcutIds.value.length
    || saveHomeShortcutArticleIds(nextShortcuts)
  bookmarkedIds.value = nextBookmarks
  shortcutIds.value = nextShortcuts
  replaceWorkspace({ ...workspace.value, articles: workspace.value.articles.filter((item) => item.id !== id) })
  if (!bookmarksSaved || !shortcutsSaved) notifyAppError('The article was removed, but a saved bookmark or shortcut could not be updated.')
  return true
}

async function createPost(post) {
  await postsReady
  const next = [createLocalPost(post), ...posts.value]
  if (!await savePosts(next)) return false
  posts.value = next
  return true
}

async function updatePost(postId, patch) {
  await postsReady
  const current = posts.value.find((post) => post.id === postId)
  if (!current) return false

  const next = posts.value.map((post) => post.id === postId
    ? {
      ...post,
      text: typeof patch.text === 'string' ? patch.text.trim() : post.text,
      image: patch.image === undefined ? post.image : patch.image,
    }
    : post)
  if (!await savePosts(next)) return false
  posts.value = next
  return true
}

async function mergeBackupSnapshot(snapshot) {
  if (!snapshot || !Array.isArray(snapshot.articles) || !Array.isArray(snapshot.posts)
    || !Array.isArray(snapshot.highlights)) {
    throw new Error('The selected ZIP does not contain valid writing data.')
  }
  if (snapshot.articles.some((article) => !article || typeof article.id !== 'string'
    || !article.id.trim() || typeof article.title !== 'string' || typeof article.body !== 'string')) {
    throw new Error('The selected ZIP contains an invalid article.')
  }
  if (snapshot.posts.some((post) => !isValidImportedPost(post))) {
    throw new Error('The selected ZIP contains an invalid post or unsupported image.')
  }
  if (snapshot.highlights.some((item) => !isValidImportedHighlight(item))) {
    throw new Error('The selected ZIP contains an invalid highlight collection.')
  }
  await postsReady

  const articleIds = new Set(workspace.value.articles.map((article) => article.id))
  const newArticles = snapshot.articles.filter((article) => (
    article && typeof article.id === 'string' && article.id.trim()
    && typeof article.title === 'string' && typeof article.body === 'string'
    && !articleIds.has(article.id) && articleIds.add(article.id)
  ))
  const importedProfile = snapshot.state?.profile
  const hasValidProfile = importedProfile && typeof importedProfile.name === 'string'
    && typeof importedProfile.bio === 'string' && typeof importedProfile.avatar === 'string'
  const safeImportedProfile = hasValidProfile
    ? {
      ...importedProfile,
      name: sanitizeProfileName(importedProfile.name),
      bio: sanitizeProfileText(importedProfile.bio),
    }
    : null
  const currentProfileIsDefault = workspace.value.profile.name === 'Writer'
    && !workspace.value.profile.bio && workspace.value.profile.avatar === '✍️'
  const nextWorkspace = {
    ...workspace.value,
    profile: currentProfileIsDefault && safeImportedProfile ? safeImportedProfile : workspace.value.profile,
    articles: [...workspace.value.articles, ...newArticles],
  }
  const profileChanged = nextWorkspace.profile !== workspace.value.profile
  if ((newArticles.length || profileChanged) && !saveWorkspace(nextWorkspace)) {
    throw new Error('Could not merge articles into browser storage. Download a backup or free storage, then retry.')
  }

  const postIds = new Set(posts.value.map((post) => post.id))
  const newPosts = snapshot.posts.filter((post) => (
    isValidImportedPost(post)
    && !postIds.has(post.id) && postIds.add(post.id)
  )).map((post) => ({ ...post, syncStatus: post.syncStatus === 'pending' ? 'pending' : 'local-only' }))
  const nextPosts = [...newPosts, ...posts.value]
  if (newPosts.length && !await savePosts(nextPosts)) {
    throw new Error('Could not save imported posts in browser storage. Articles may already be merged; retrying this ZIP will skip duplicates.')
  }

  await highlightsReady
  const highlightIds = new Set(highlights.value.map((item) => item.id))
  const newHighlights = snapshot.highlights.filter((item) => (
    isValidImportedHighlight(item)
    && !highlightIds.has(item.id) && highlightIds.add(item.id)
  ))
  const nextHighlights = [...newHighlights, ...highlights.value]
  if (newHighlights.length && !await saveHighlights(nextHighlights)) {
    throw new Error('Could not save imported highlights. Articles or posts may already be merged; retrying this ZIP will skip duplicates.')
  }

  workspace.value = nextWorkspace
  posts.value = nextPosts
  highlights.value = nextHighlights

  const state = snapshot.state
  if (state && typeof state === 'object') {
    const bookmarkIds = Array.isArray(state.bookmarks)
      ? state.bookmarks.filter((id) => typeof id === 'string' && id.trim())
      : []
    const importedShortcutIds = Array.isArray(state.shortcuts)
      ? state.shortcuts.filter((id) => typeof id === 'string' && id.trim())
      : []
    const mergedBookmarks = [...new Set([...bookmarkedIds.value, ...bookmarkIds])]
    const mergedShortcuts = [...new Set([...shortcutIds.value, ...importedShortcutIds])]
    if (!saveBookmarkedArticleIds(mergedBookmarks) || !saveHomeShortcutArticleIds(mergedShortcuts)) {
      throw new Error('Writing data was imported, but some saved article lists could not be merged.')
    }
    bookmarkedIds.value = mergedBookmarks
    shortcutIds.value = mergedShortcuts

    if (state.localStorage && typeof state.localStorage === 'object' && !Array.isArray(state.localStorage)) {
      try {
        for (const [key, value] of Object.entries(state.localStorage)) {
          if ((key.startsWith('jeyamohan-') || key === 'ezhuthu-draft-v1')
            && key !== 'jeyamohan-local-posts-v1'
            && key !== WORKSPACE_KEY
            && typeof value === 'string'
            && (localStorage.getItem(key) === null || localStorage.getItem(key) === '')) {
            localStorage.setItem(key, value)
          }
        }
      } catch {
        throw new Error('Writing data was imported, but some saved preferences could not be merged.')
      }
    }
  }

  return {
    articles: newArticles.length,
    posts: newPosts.length,
    highlights: newHighlights.length,
  }
}

function updateArticleIds(current, saver, nextIds) {
  if (!saver(nextIds)) {
    notifyAppError('Could not save this article list in this browser.')
    return false
  }
  current.value = nextIds
  return true
}

function toggleBookmark(articleId) {
  if (!workspace.value.articles.some((item) => item.id === articleId)) return false
  const next = bookmarkedIds.value.includes(articleId)
    ? bookmarkedIds.value.filter((id) => id !== articleId)
    : [articleId, ...bookmarkedIds.value]
  return updateArticleIds(bookmarkedIds, saveBookmarkedArticleIds, next)
}

function toggleShortcut(articleId) {
  if (!workspace.value.articles.some((item) => item.id === articleId)) return false
  const next = shortcutIds.value.includes(articleId)
    ? shortcutIds.value.filter((id) => id !== articleId)
    : [articleId, ...shortcutIds.value]
  return updateArticleIds(shortcutIds, saveHomeShortcutArticleIds, next)
}

async function saveHighlightCollections(next) {
  await highlightsReady
  if (!await saveHighlights(next)) {
    notifyAppError('Could not save highlights in this browser.')
    return false
  }
  highlights.value = next
  return true
}

function setSessionStatus(nextStatus) {
  try {
    if (nextStatus === 'active') sessionStorage.removeItem(SESSION_KEY)
    else sessionStorage.setItem(SESSION_KEY, nextStatus)
  } catch {
    if (nextStatus !== 'active') notifyAppError('The browser could not remember this session state.')
  }
  sessionStatus.value = nextStatus
}

const activeArticles = computed(() => workspace.value.articles.filter((article) => !article.archived))

export function useWorkspace() {
  return {
    workspace,
    posts,
    highlights,
    highlightsReady,
    workspaceReady,
    bookmarkedIds,
    shortcutIds,
    saveStatus,
    theme,
    accentColor,
    navLayoutSize,
    navIconShape,
    navLabelMode,
    backgroundMusicVolume,
    profileColorOptions: PROFILE_COLOR_OPTIONS,
    language,
    sessionStatus,
    recoveryState,
    activeArticles,
    updateArticle,
    createNewArticle,
    discardArticle,
    createPost,
    updatePost,
    mergeBackupSnapshot,
    toggleBookmark,
    toggleShortcut,
    saveHighlightCollections,
    setSessionStatus,
  }
}
