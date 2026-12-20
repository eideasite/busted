<script setup>
/* eslint-disable vue/no-v-html -- Rich article content is sanitized before rendering. */
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  Archive,
  Braces,
  Bookmark,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Copy,
  Cog,
  ExternalLink,
  FilePlus2,
  Maximize2,
  Minimize2,
  Music2,
  House,
  ImagePlus,
  Languages,
  Link,
  Mic,
  Minus,
  Pin,
  Pencil,
  Pipette,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  Smile,
  Sparkles,
  Trash2,
  Undo2,
  Redo2,
  X,
} from 'lucide-vue-next'
import {
  NAV_ICON_SHAPES,
  NAV_LABEL_MODES,
  NAV_LAYOUT_SIZES,
  useWorkspace,
} from '../stores/workspace.js'
import { articleCanPublish } from '../utils/validation.js'
import { createId } from '../utils/createId.js'
import { createArticleHighlight, createHighlightCollection } from '../services/highlightStorage.js'
import { loadPostDraft, savePostDraft } from '../services/postStorage.js'
import { estimateBrowserStorage } from '../services/browserStorage.js'
import { formatDate } from '../utils/formatDate.js'
import { getArticleExcerpt, getArticleTitle, getWordCount } from '../utils/article.js'
import {
  escapeHtml,
  isSafeRichTextUrl,
  richTextToHtml,
  richTextToPlainText,
  sanitizeRichTextHtml,
} from '../utils/richText.js'
import { publishLocally, scheduleLocally } from '../services/publishingService.js'
import { makeSafeFilename } from '../utils/article.js'
import { translate } from '../i18n.js'
import HomeHighlightsSection from '../components/home/HomeHighlightsSection.vue'
import LoadingDots from '../components/common/LoadingDots.vue'
import AiProviderPicker from '../components/common/AiProviderPicker.vue'
import ReadAloudControls from '../components/common/ReadAloudControls.vue'
import ProfileAvatar from '../components/common/ProfileAvatar.vue'
import { AI_PROVIDERS, openAiProviderTabs } from '../services/aiSearch.js'
import { translatePostText } from '../services/wordTranslation.js'
import { pairTranslationSentences } from '../utils/sentenceTranslation.js'
import { APP_LANGUAGES, getAppLanguage, getTranslationLanguage } from '../utils/languages.js'
import { APP_THEME_OPTIONS } from '../utils/themes.js'
import { sanitizeProfileName, sanitizeProfileText } from '../utils/privacy.js'
import { summarizeLocally } from '../services/localSummarizer.js'
import {
  appendProfileHistoryEntry,
  filterProfileHistory,
  loadProfileHistory,
} from '../services/profileHistoryStorage.js'
import { loadDeviceVisitHistory } from '../services/deviceVisitHistory.js'
import { userFacingError } from '../utils/userFacingError.js'
import {
  isBackgroundMusicPlaying,
  setBackgroundMusicVolume,
  startBackgroundMusic,
  stopBackgroundMusic,
} from '../services/backgroundMusic.js'
import {
  disableDailyRefresh,
  enableDailyRefresh,
  isDailyRefreshEnabled,
} from '../services/dailyRefreshScheduler.js'

const route = useRoute()
const router = useRouter()
const {
  workspace,
  posts,
  highlights,
  highlightsReady,
  bookmarkedIds,
  shortcutIds,
  language,
  theme,
  accentColor,
  navLayoutSize,
  navIconShape,
  navLabelMode,
  backgroundMusicVolume,
  profileColorOptions,
  updateArticle,
  createNewArticle,
  discardArticle,
  createPost,
  updatePost: persistPostChanges,
  toggleBookmark,
  toggleShortcut,
  saveHighlightCollections,
  setSessionStatus,
} = useWorkspace()

const postDraftStorageError = ref(false)
let initialPostDraft = ''
try {
  initialPostDraft = loadPostDraft()
} catch {
  postDraftStorageError.value = true
}
const postText = ref(initialPostDraft)
const postSummary = ref('')
const summarizedPostSource = ref('')
const savingPostSummary = ref(false)
const backgroundMusicBusy = ref(false)
const dailyRefreshBusy = ref(false)
const dailyRefreshEnabled = ref(false)
const dailyRefreshError = ref('')
const postTranslations = ref({})
const translatingPostIds = ref([])
watch(postText, (text) => {
  postDraftStorageError.value = !savePostDraft(text)
  if (postSummary.value && text !== summarizedPostSource.value) {
    postSummary.value = ''
    summarizedPostSource.value = ''
  }
}, { flush: 'sync' })
const postImage = ref(null)
const editingPost = ref(null)
const postEditText = ref('')
const postEditImage = ref(null)
const activePostText = computed(() => editingPost.value ? postEditText.value : postText.value)
const activePostImage = computed(() => editingPost.value ? postEditImage.value : postImage.value)
const postSaving = ref(false)
const POST_LOADING_DURATION_MS = 3000
const postDialogOpen = ref(false)
const postTextArea = ref(null)
const emojiPickerOpen = ref(false)
const imageInput = ref(null)
const recognition = ref(null)
const dictating = ref(false)
const editorElement = ref(null)
const articleImageInput = ref(null)
const formatStyleMenuElement = ref(null)
const articleEditorSelection = ref(null)
const mentionRange = ref(null)
const mentionStartOffset = ref(0)
const mentionQuery = ref('')
const mentionPickerOpen = ref(false)
const mentionActiveIndex = ref(0)
const mentionPickerPosition = ref({})
const linkEditorOpen = ref(false)
const linkUrl = ref('')
const linkText = ref('')
const linkInput = ref(null)
const bodyUndoStack = ref([])
const bodyRedoStack = ref([])
let lastEditorBody = ''
const articleFilter = ref('all')
const dialog = ref(null)
const scheduledAt = ref('')
const showAllPosts = ref(false)
const highlightText = ref('')
const selectedCollectionId = ref('')
const highlightManagerView = ref('closed')
const highlightDraft = ref(null)
const highlightPreview = ref(null)
const highlightPreviewIndex = ref(0)
const highlightPreviewTouchStartX = ref(null)
const highlightImageInput = ref(null)
const highlightPhotosLoading = ref(false)
const profileForm = ref({ ...workspace.value.profile })
const savedProfileSnapshot = ref({ ...workspace.value.profile })
const profileHistory = ref([])
const profileHistoryError = ref('')
const profileHistorySearch = ref('')
const profileHistoryField = ref('all')
const profileHistoryFromDate = ref('')
const profileHistoryToDate = ref('')
const deviceVisitHistory = ref([])
const deviceVisitHistoryError = ref('')
const profileHistoryFieldLabels = {
  name: 'Name',
  bio: 'Introduction',
  avatar: 'Avatar',
}
try {
  profileHistory.value = loadProfileHistory()
} catch {
  profileHistoryError.value = 'Could not load profile change history from this browser.'
}
try {
  deviceVisitHistory.value = loadDeviceVisitHistory()
} catch {
  deviceVisitHistoryError.value = 'Could not load device visit history from this browser.'
}
try {
  dailyRefreshEnabled.value = isDailyRefreshEnabled()
} catch (error) {
  dailyRefreshError.value = userFacingError(error, 'Could not read the refresh setting. Try again.')
}
const externalAiPrompt = ref('')
const externalAiImage = ref(null)
const externalAiImageHelperEnabled = ref(false)
const externalAiImageError = ref('')
const externalAiPromptSearching = ref(false)
const externalAiPromptStorageError = ref(false)
const externalAiProviderPickerOpen = ref(false)
const externalAiPendingPrompt = ref('')
const mobileViewportQuery = window.matchMedia('(max-width: 700px)')
const mobileViewport = ref(mobileViewportQuery.matches)
const oneHandPreferencesStorageKey = 'jeyamohan-one-hand-editor-v1'
const initialOneHandPreferences = loadOneHandPreferences()
const oneHandMode = ref(initialOneHandPreferences.enabled)
const oneHandSide = ref(initialOneHandPreferences.side)
const visualKeyboardInset = ref(0)
const oneHandStyle = computed(() => ({ '--keyboard-inset': `${visualKeyboardInset.value}px` }))
const avatarOptions = [
  { value: String.fromCodePoint(0x270d, 0xfe0f), background: '#e5e9f2' },
  { value: String.fromCodePoint(0x1f98c), background: '#d2f3eb' },
  { value: String.fromCodePoint(0x1f98a), background: '#fff0a8' },
  { value: String.fromCodePoint(0x1f996), background: '#dcebe5' },
  { value: String.fromCodePoint(0x1f418), background: '#ffd0d5' },
  { value: String.fromCodePoint(0x1f99c), background: '#ffe1d8' },
  { value: String.fromCodePoint(0x1f412), background: '#fff0a8' },
  { value: String.fromCodePoint(0x1f43c), background: '#dfb1ee' },
  { value: String.fromCodePoint(0x1f427), background: '#f4c7bc' },
  { value: String.fromCodePoint(0x1f984), background: '#3972ec' },
  { value: String.fromCodePoint(0x1f407), background: '#10bed0' },
  { value: String.fromCodePoint(0x1f999), background: '#e3e3e3' },
  { value: String.fromCodePoint(0x1f3c0), background: '#b7e9ef' },
  { value: String.fromCodePoint(0x1f6b2), background: '#4685ed' },
  { value: String.fromCodePoint(0x1f426), background: '#c9cce7' },
  { value: String.fromCodePoint(0x1f9c0), background: '#a773ec' },
  { value: String.fromCodePoint(0x1f3c8), background: '#dbea82' },
  { value: String.fromCodePoint(0x1f363), background: '#0bc3aa' },
  { value: String.fromCodePoint(0x1f576, 0xfe0f), background: '#f2b8c8' },
  { value: String.fromCodePoint(0x1f3a7), background: '#36c6d5' },
  { value: String.fromCodePoint(0x231a), background: '#ff7138' },
  { value: String.fromCodePoint(0x1f4bf), background: '#12152a' },
  { value: String.fromCodePoint(0x1f951), background: '#b76bc8' },
  { value: String.fromCodePoint(0x1f3b5), background: '#fff' },
  { value: String.fromCodePoint(0x1f366), background: '#f5b3c2' },
  { value: String.fromCodePoint(0x1f48e), background: '#56c3ed' },
  { value: String.fromCodePoint(0x1f349), background: '#04a88e' },
  { value: String.fromCodePoint(0x1f3e0), background: '#ffd400' },
  { value: String.fromCodePoint(0x1f3bc), background: '#a879ed' },
  { value: String.fromCodePoint(0x1f9e9), background: '#4387ec' },
  { value: String.fromCodePoint(0x1f7e6), background: '#dceaff' },
  { value: String.fromCodePoint(0x1f7e9), background: '#d8f4e2' },
  { value: String.fromCodePoint(0x1f7e8), background: '#fff1bf' },
  { value: String.fromCodePoint(0x1f7e5), background: '#ffe0e0' },
  { value: String.fromCodePoint(0x1f9e2), background: '#d9ebff' },
  { value: String.fromCodePoint(0x1f455), background: '#e8e2f6' },
]
const customAccentColor = computed({
  get: () => /^#[\da-f]{6}$/i.test(accentColor.value) ? accentColor.value : '#f5b400',
  set: (value) => { accentColor.value = value },
})
const navigationLayoutOptions = [
  { value: 'normal', label: 'Normal', previewSize: 16 },
  { value: 'medium', label: 'Medium', previewSize: 19 },
  { value: 'large', label: 'Large', previewSize: 22 },
  { value: 'xl', label: 'XL', previewSize: 25 },
]
const navigationShapeLabels = {
  circle: 'Circle',
  rounded: 'Rounded',
  squircle: 'Squircle',
  flower: 'Flower',
}
const navigationLabelOptions = [
  { value: 'show', label: 'Show names' },
  { value: 'icons-only', label: 'Icons only' },
]
const desktopShortcutInstalled = ref(window.matchMedia('(display-mode: standalone)').matches)
let installPromptEvent = null
const fontFamilyOptions = [
  { value: 'inter', label: 'Inter', css: "'Inter', system-ui, sans-serif" },
  { value: 'system-ui', label: 'System UI', css: 'system-ui, sans-serif' },
  { value: 'open-sans', label: 'Open Sans', css: "'Open Sans', system-ui, sans-serif" },
  { value: 'arial', label: 'Arial', css: 'Arial, sans-serif' },
  { value: 'times-new-roman', label: 'Times New Roman', css: "'Times New Roman', serif" },
  { value: 'georgia', label: 'Georgia', css: 'Georgia, serif' },
  { value: 'consolas', label: 'Consolas', css: "Consolas, 'Courier New', monospace" },
  { value: 'system-monospace', label: 'System monospace', css: "ui-monospace, SFMono-Regular, Consolas, monospace" },
]
const serifFontOptions = fontFamilyOptions.filter((option) => ['times-new-roman', 'georgia'].includes(option.value))
const sansSerifFontOptions = fontFamilyOptions.filter((option) => ['inter', 'system-ui', 'open-sans', 'arial'].includes(option.value))
const fixedWidthFontOptions = fontFamilyOptions.filter((option) => ['consolas', 'system-monospace'].includes(option.value))
const displayZoomOptions = [
  { value: 'auto', label: 'Auto (100%)', scale: 1 },
  { value: '54%', label: '54%', scale: 0.54 },
  { value: '87%', label: '87%', scale: 0.87 },
  { value: '124%', label: '124%', scale: 1.24 },
  { value: '146%', label: '146%', scale: 1.46 },
  { value: '187%', label: '187%', scale: 1.87 },
]
function getDisplayZoomOption(value) {
  return displayZoomOptions.find((option) => option.value === value) || displayZoomOptions[0]
}
function getFontFamilyOption(value, options = fontFamilyOptions) {
  return options.find((option) => option.value === value) || options[0]
}
const accessibility = ref({
  displayZoom: 'auto',
  fontScale: 1,
  minimumFontSize: 0,
  standardFont: 'inter',
  serifFont: 'times-new-roman',
  sansSerifFont: 'system-ui',
  fixedWidthFont: 'consolas',
  boldText: false,
  outlineText: false,
  highContrast: false,
  reduceBlur: false,
  reduceMotion: false,
  removeAnimations: false,
  colorFilter: 'none',
})
const message = ref('')
const messageTone = ref('success')
const messageTimer = ref()
const reviewChecksStorageKey = 'jeyamohan-article-review-checks-v1'
const reviewItems = [
  { key: 'title', label: 'The title clearly describes the article.' },
  { key: 'facts', label: 'Names, facts, and links have been checked.' },
  { key: 'proofread', label: 'I have read the article once before publishing.' },
]
const reviewChecksByArticle = ref(loadReviewChecks())
const externalAiPromptStorageKey = 'jeyamohan-external-ai-prompt-v1'
const externalAiProviders = AI_PROVIDERS
const postEmojis = ['🙂', '😊', '❤️', '😂', '🙏', '✨']

try {
  const savedAccessibility = JSON.parse(localStorage.getItem('jeyamohan-accessibility-settings-v1') || 'null')
  if (savedAccessibility && typeof savedAccessibility === 'object') {
    accessibility.value = {
      displayZoom: getDisplayZoomOption(savedAccessibility.displayZoom).value,
      fontScale: Number.isFinite(savedAccessibility.fontScale) ? Math.min(1.3, Math.max(0.9, savedAccessibility.fontScale)) : 1,
      minimumFontSize: Number.isFinite(savedAccessibility.minimumFontSize)
        ? Math.min(22, Math.max(0, savedAccessibility.minimumFontSize))
        : 0,
      standardFont: getFontFamilyOption(savedAccessibility.standardFont || savedAccessibility.fontFamily).value,
      serifFont: getFontFamilyOption(savedAccessibility.serifFont, serifFontOptions).value,
      sansSerifFont: getFontFamilyOption(savedAccessibility.sansSerifFont, sansSerifFontOptions).value,
      fixedWidthFont: getFontFamilyOption(savedAccessibility.fixedWidthFont, fixedWidthFontOptions).value,
      boldText: savedAccessibility.boldText === true,
      outlineText: savedAccessibility.outlineText === true,
      highContrast: savedAccessibility.highContrast === true,
      reduceBlur: savedAccessibility.reduceBlur === true,
      reduceMotion: savedAccessibility.reduceMotion === true,
      removeAnimations: savedAccessibility.removeAnimations === true,
      colorFilter: ['none', 'invert', 'grayscale', 'low-saturation'].includes(savedAccessibility.colorFilter)
        ? savedAccessibility.colorFilter
        : 'none',
    }
  }
} catch {
  accessibility.value = {
    displayZoom: 'auto',
    fontScale: 1,
    minimumFontSize: 0,
    standardFont: 'inter',
    serifFont: 'times-new-roman',
    sansSerifFont: 'system-ui',
    fixedWidthFont: 'consolas',
    boldText: false,
    outlineText: false,
    highContrast: false,
    reduceBlur: false,
    reduceMotion: false,
    removeAnimations: false,
    colorFilter: 'none',
  }
}

const page = computed(() => String(route.name || 'not-found'))
const homeWelcomeCollapsed = ref(false)
let homeWelcomeCollapseTimer

function scheduleHomeWelcomeCollapse() {
  window.clearTimeout(homeWelcomeCollapseTimer)
  homeWelcomeCollapsed.value = false
  homeWelcomeCollapseTimer = window.setTimeout(() => {
    homeWelcomeCollapsed.value = true
  }, 3000)
}

function minimizeHomeWelcome() {
  window.clearTimeout(homeWelcomeCollapseTimer)
  homeWelcomeCollapsed.value = true
}

function maximizeHomeWelcome() {
  window.clearTimeout(homeWelcomeCollapseTimer)
  homeWelcomeCollapsed.value = false
}

watch(page, (value) => {
  window.clearTimeout(homeWelcomeCollapseTimer)
  homeWelcomeCollapsed.value = false
  if (value === 'compose') scheduleHomeWelcomeCollapse()
})

const FOCUS_MODE_STORAGE_KEY = 'jeyamohan-focus-mode-v1'
const focusMode = ref(false)
try {
  focusMode.value = localStorage.getItem(FOCUS_MODE_STORAGE_KEY) === 'enabled'
} catch {
  focusMode.value = false
}
const currentArticle = computed(() => {
  const requestedId = typeof route.query.article === 'string' ? route.query.article : ''
  return workspace.value.articles.find((article) => article.id === requestedId)
    || workspace.value.articles[0]
    || null
})
const completedReviewCount = computed(() => {
  const checks = reviewChecksByArticle.value[currentArticle.value?.id] || {}
  return reviewItems.filter((item) => checks[item.key]).length
})
const writingIntentOpen = ref(false)
const reviewChecklistOpen = ref(false)

function loadReviewChecks() {
  try {
    const saved = JSON.parse(localStorage.getItem(reviewChecksStorageKey) || '{}')
    if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return {}
    return Object.fromEntries(Object.entries(saved).map(([articleId, checks]) => [
      articleId,
      Object.fromEntries(reviewItems.map((item) => [item.key, checks?.[item.key] === true])),
    ]))
  } catch {
    return {}
  }
}

function loadOneHandPreferences() {
  try {
    const saved = JSON.parse(localStorage.getItem(oneHandPreferencesStorageKey) || 'null')
    return {
      enabled: saved?.enabled === true,
      side: saved?.side === 'left' ? 'left' : 'right',
    }
  } catch {
    return { enabled: false, side: 'right' }
  }
}

watch(reviewChecksByArticle, (checks) => {
  try {
    localStorage.setItem(reviewChecksStorageKey, JSON.stringify(checks))
  } catch {
    // Keep checklist interaction available for this session if storage is unavailable.
  }
}, { deep: true, flush: 'sync' })

watch([oneHandMode, oneHandSide], ([enabled, side]) => {
  try {
    localStorage.setItem(oneHandPreferencesStorageKey, JSON.stringify({ enabled, side }))
  } catch {
    // The editor remains usable if the preference cannot be stored.
  }
}, { flush: 'sync' })

function setReviewCheck(key, checked) {
  if (!currentArticle.value) return
  const articleId = currentArticle.value.id
  reviewChecksByArticle.value = {
    ...reviewChecksByArticle.value,
    [articleId]: {
      ...reviewChecksByArticle.value[articleId],
      [key]: checked,
    },
  }
}
const readAloudText = computed(() => {
  if (!currentArticle.value) return ''
  return `${getArticleTitle(currentArticle.value)}\n\n${richTextToPlainText(currentArticle.value.body || '')}`.trim()
})
const activeArticles = computed(() => workspace.value.articles.filter((article) => !article.archived))
const archivedArticles = computed(() => workspace.value.articles.filter((article) => article.archived))
const sortedPosts = computed(() => [...posts.value].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)))
const numberedPosts = computed(() => {
  const counts = new Map()
  return [...sortedPosts.value].reverse().map((post) => {
    const date = new Date(post.createdAt)
    const day = Number.isNaN(date.getTime()) ? `invalid-${post.id}` : `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`
    const postNumber = (counts.get(day) || 0) + 1
    counts.set(day, postNumber)
    return { post, postNumber }
  }).reverse()
})
const visiblePosts = computed(() => showAllPosts.value ? numberedPosts.value : numberedPosts.value.slice(0, 3))
const shortcutArticles = computed(() => shortcutIds.value
  .map((id) => workspace.value.articles.find((article) => article.id === id))
  .filter((article) => article && !article.archived))
const visibleArticles = computed(() => {
  const source = page.value === 'archive' ? archivedArticles.value : activeArticles.value
  const saved = page.value === 'bookmarks' ? source.filter((article) => bookmarkedIds.value.includes(article.id)) : source
  if (page.value !== 'articles' || articleFilter.value === 'all') return saved
  return saved.filter((article) => article.status === articleFilter.value)
})
const articleBodyText = computed(() => getArticleExcerpt(currentArticle.value?.body || '', 240))
const wordCount = computed(() => getWordCount(currentArticle.value?.body || ''))
const dateLocale = computed(() => getAppLanguage(language.value).locale)
const t = (text) => translate(text, language.value)
const readAloudLabels = computed(() => ({
  readAloud: t('Read aloud'),
  play: t('Play'),
  pause: t('Pause'),
  resume: t('Resume'),
  stop: t('Stop'),
  voice: t('Preferred voice'),
  systemVoice: t('Use system voice'),
  speed: t('Speech rate'),
  progress: t('Reading progress'),
  speaking: t('Speaking...'),
  paused: t('Paused'),
  finished: t('Finished reading.'),
  unsupported: t('Text-to-speech is not supported by this browser.'),
  failed: t('Read aloud could not continue. Try another voice or restart playback.'),
}))
const profileName = computed(() => workspace.value.profile.name || 'Writer')
const filteredProfileHistory = computed(() => filterProfileHistory(profileHistory.value, {
  search: profileHistorySearch.value,
  field: profileHistoryField.value,
  fromDate: profileHistoryFromDate.value,
  toDate: profileHistoryToDate.value,
}))
const mobileDeviceVisits = computed(() => deviceVisitHistory.value
  .filter((visit) => visit.deviceType === 'mobile'))
const webDeviceVisits = computed(() => deviceVisitHistory.value
  .filter((visit) => visit.deviceType === 'web'))
const mentionCandidates = computed(() => {
  const names = new Set([profileName.value])
  const articleBody = currentArticle.value?.body || ''
  for (const match of articleBody.matchAll(/@([^\s<]+)/g)) names.add(match[1])

  const query = mentionQuery.value.toLocaleLowerCase()
  const matches = [...names].filter((name) => name.toLocaleLowerCase().includes(query))
  if (query && !matches.some((name) => name.toLocaleLowerCase() === query)) {
    matches.push(mentionQuery.value)
  }
  return matches.slice(0, 6)
})
const browserStorageEstimate = ref({ status: 'idle', usage: 0, quota: 0 })
const browserStorageUsageRatio = computed(() => browserStorageEstimate.value.quota
  ? Math.min(1, browserStorageEstimate.value.usage / browserStorageEstimate.value.quota)
  : 0)
const composerPlaceholder = computed(() => t("What's on your mind, {name}?").replace('{name}', profileName.value))
const formattedBody = computed(() => richTextToHtml(currentArticle.value?.body || ''))
const selectedArticle = computed(() => workspace.value.articles.find((article) => article.id === dialog.value?.articleId) || currentArticle.value)
const highlightedCollection = computed(() => highlights.value.find((item) => item.id === selectedCollectionId.value))

function formatStorageSize(bytes) {
  const megabytes = bytes / (1024 * 1024)
  return megabytes >= 1024 ? `${(megabytes / 1024).toFixed(2)} GB` : `${megabytes.toFixed(0)} MB`
}

async function refreshBrowserStorageEstimate() {
  browserStorageEstimate.value = { ...browserStorageEstimate.value, status: 'loading' }
  try {
    const estimate = await estimateBrowserStorage()
    browserStorageEstimate.value = { status: 'ready', ...estimate }
  } catch {
    browserStorageEstimate.value = { status: 'unavailable', usage: 0, quota: 0 }
  }
}

watch(accessibility, (settings) => {
  document.documentElement.style.setProperty('--app-font-scale', String(settings.fontScale))
  document.documentElement.style.setProperty('--app-min-font-size', `${settings.minimumFontSize}px`)
  document.documentElement.style.setProperty('--app-display-scale', String(getDisplayZoomOption(settings.displayZoom).scale))
  document.documentElement.style.setProperty('--app-font-family', getFontFamilyOption(settings.standardFont).css)
  document.documentElement.style.setProperty('--app-serif-font-family', getFontFamilyOption(settings.serifFont, serifFontOptions).css)
  document.documentElement.style.setProperty('--app-sans-font-family', getFontFamilyOption(settings.sansSerifFont, sansSerifFontOptions).css)
  document.documentElement.style.setProperty('--app-fixed-font-family', getFontFamilyOption(settings.fixedWidthFont, fixedWidthFontOptions).css)
  document.documentElement.classList.toggle('accessibility-bold', settings.boldText)
  document.documentElement.classList.toggle('accessibility-outline', settings.outlineText)
  document.documentElement.classList.toggle('accessibility-high-contrast', settings.highContrast)
  document.documentElement.classList.toggle('accessibility-reduce-blur', settings.reduceBlur)
  document.documentElement.classList.toggle('accessibility-reduce-motion', settings.reduceMotion)
  document.documentElement.classList.toggle('accessibility-no-animations', settings.removeAnimations)
  document.documentElement.classList.toggle('accessibility-filter-invert', settings.colorFilter === 'invert')
  document.documentElement.classList.toggle('accessibility-filter-grayscale', settings.colorFilter === 'grayscale')
  document.documentElement.classList.toggle('accessibility-filter-low-saturation', settings.colorFilter === 'low-saturation')
  try {
    localStorage.setItem('jeyamohan-accessibility-settings-v1', JSON.stringify(settings))
  } catch {
    showMessage('Accessibility settings could not be saved in this browser.', 'error')
  }
}, { deep: true, immediate: true })

function showMessage(text, tone = 'success') {
  messageTone.value = tone
  const icon = tone === 'error' ? '❌' : tone === 'warning' ? '⚠️' : '✅'
  message.value = `${icon} ${text}`
  window.clearTimeout(messageTimer.value)
  messageTimer.value = window.setTimeout(() => { message.value = '' }, 3500)
}

function updateFocusModePageClass() {
  document.documentElement.classList.toggle(
    'writing-focus-mode',
    page.value === 'editor' && focusMode.value,
  )
}

watch(focusMode, (enabled) => {
  try {
    localStorage.setItem(FOCUS_MODE_STORAGE_KEY, enabled ? 'enabled' : 'disabled')
  } catch {
    showMessage(t('Focus mode preference could not be saved in this browser.'), 'error')
  }
  updateFocusModePageClass()
}, { flush: 'sync' })

watch(page, (currentPage) => {
  if (currentPage === 'profile') refreshBrowserStorageEstimate()
  updateFocusModePageClass()
}, { immediate: true })

function updateMobileViewport() {
  mobileViewport.value = mobileViewportQuery.matches
  if (mobileViewport.value) closeMentionPicker()
  updateVisualKeyboardInset()
}

function updateVisualKeyboardInset() {
  const viewport = window.visualViewport
  if (!oneHandMode.value || !viewport) {
    visualKeyboardInset.value = 0
    return
  }
  // Browsers resize different viewports for the on-screen keyboard. Use the
  // visual viewport when available; don't infer keyboard height from innerHeight.
  const inset = window.innerHeight - viewport.height - viewport.offsetTop
  visualKeyboardInset.value = inset > 120 ? Math.round(inset) : 0
}

watch(oneHandMode, updateVisualKeyboardInset, { flush: 'post' })

try {
  externalAiPrompt.value = localStorage.getItem(externalAiPromptStorageKey) || ''
} catch {
  externalAiPromptStorageError.value = true
}

watch(externalAiPrompt, (prompt) => {
  try {
    localStorage.setItem(externalAiPromptStorageKey, prompt)
    externalAiPromptStorageError.value = false
  } catch {
    externalAiPromptStorageError.value = true
  }
}, { flush: 'sync' })

function handleExternalAiPromptKeydown(event) {
  if (event.key !== 'Enter' || event.shiftKey || event.isComposing || !externalAiPrompt.value.trim()) return
  event.preventDefault()
  openPromptInAllAiTools()
}

async function handleExternalAiImage(event) {
  const file = event.target.files?.[0]
  event.target.value = ''
  externalAiImageError.value = ''
  externalAiImage.value = null
  if (!file) return
  if (!file.type.startsWith('image/')) {
    externalAiImageError.value = 'Choose an image file.'
    return
  }
  if (file.size > 10 * 1024 * 1024) {
    externalAiImageError.value = 'Choose an image that is 10 MB or smaller.'
    return
  }
  try {
    const bitmap = await createImageBitmap(file)
    const scale = Math.min(1, 1280 / Math.max(bitmap.width, bitmap.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(bitmap.width * scale))
    canvas.height = Math.max(1, Math.round(bitmap.height * scale))
    canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    bitmap.close()
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.72))
    if (!blob) throw new Error('Could not prepare this image.')
    if (blob.size > 700 * 1024) {
      externalAiImageError.value = 'This image is too large to hand off safely. Choose a smaller image.'
      return
    }
    externalAiImage.value = {
      name: file.name,
      type: 'image/jpeg',
      dataUrl: await new Promise((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => resolve(reader.result)
        reader.onerror = () => reject(reader.error)
        reader.readAsDataURL(blob)
      }),
    }
  } catch {
    externalAiImageError.value = 'Could not prepare this image. Try another image file.'
  }
}

async function openPromptInAllAiTools() {
  if (externalAiPromptSearching.value) return
  const prompt = externalAiPrompt.value
  if (!prompt.trim()) {
    showMessage(t('Enter a prompt to continue.'), 'warning')
    return
  }

  if (window.matchMedia('(max-width: 700px)').matches) {
    externalAiPendingPrompt.value = prompt
    externalAiProviderPickerOpen.value = true
    return
  }

  openPromptWithProviders(prompt)
}

function openPromptWithProvider(provider) {
  const prompt = externalAiPendingPrompt.value
  externalAiProviderPickerOpen.value = false
  externalAiPendingPrompt.value = ''
  openPromptWithProviders(prompt, [provider])
}

async function openPromptWithProviders(prompt, providers = AI_PROVIDERS) {
  externalAiPromptSearching.value = true
  try {
    const handoffImage = externalAiImageHelperEnabled.value ? externalAiImage.value : null
    const result = await openAiProviderTabs(prompt, providers, handoffImage)
    if (result?.imageIncluded) {
      showMessage('Prompt and image handed to the browser helper. If the provider page cannot attach it, upload it manually. The image stays selected here.')
      return
    }
    if (externalAiImage.value) {
      showMessage('Prompt opened and copied. The image stays in this app; attach it manually in the AI tab.')
      return
    }
    if (!result?.copied) {
      showMessage(t('Opened {opened} of {total} AI tabs, but clipboard copy failed. The helper may still send it; the prompt remains here for manual paste.')
        .replace('{opened}', String(result?.opened || 0))
        .replace('{total}', String(result?.total || providers.length)), 'warning')
    } else if (result.opened < result.total) {
      showMessage(t('Opened {opened} of {total} AI tabs. The browser helper sends the prompt automatically; otherwise paste the copied prompt into each open tab.')
        .replace('{opened}', String(result.opened))
        .replace('{total}', String(result.total)), 'warning')
    } else {
      showMessage(providers.length === 1
        ? t('Opened {provider} and copied your prompt. The browser helper sends it automatically; without the helper, paste it there.')
          .replace('{provider}', providers[0].name)
        : t('Opened all 3 AI tabs and copied your prompt. The browser helper sends it automatically; without the helper, paste it in each tab.'))
    }
  } catch {
    showMessage(providers.length === 1
      ? t('Could not open the AI or copy your prompt. Allow pop-ups and clipboard access, then try again.')
      : t('Could not open all 3 AI tabs or copy your text. Allow pop-ups and clipboard access, then try again.'), 'error')
  } finally {
    externalAiPromptSearching.value = false
  }
}

function copyTextToClipboard(text) {
  try {
    if (!navigator.clipboard?.writeText) return Promise.reject(new Error('Clipboard access is unavailable.'))
    return navigator.clipboard.writeText(text)
  } catch (error) {
    return Promise.reject(error)
  }
}

async function copyPost(post) {
  if (!post.text) {
    showMessage(t('This post has no text to copy.'), 'warning')
    return
  }
  try {
    await copyTextToClipboard(post.text)
    showMessage(t('Post copied. Paste it wherever you need.'))
  } catch {
    showMessage(t('Could not copy the post. Select and copy the text instead.'), 'error')
  }
}

async function translatePost(post) {
  if (!post.text || translatingPostIds.value.includes(post.id)) return
  translatingPostIds.value = [...translatingPostIds.value, post.id]
  postTranslations.value = {
    ...postTranslations.value,
    [post.id]: { translation: '', engine: '', loading: true },
  }
  try {
    const result = await translatePostText(post.text, getTranslationLanguage(language.value), {
      onStatus: (status) => {
        postTranslations.value = {
          ...postTranslations.value,
          [post.id]: {
            ...postTranslations.value[post.id],
            ...status,
            loading: true,
          },
        }
      },
    })
    postTranslations.value = {
      ...postTranslations.value,
      [post.id]: {
        ...result,
        sentences: pairTranslationSentences(post.text, result.translation),
        loading: false,
      },
    }
  } catch (error) {
    const remainingTranslations = { ...postTranslations.value }
    delete remainingTranslations[post.id]
    postTranslations.value = remainingTranslations
    showMessage(t(userFacingError(error, 'Translation is temporarily unavailable. Please try again later.')), 'error')
  } finally {
    translatingPostIds.value = translatingPostIds.value.filter((id) => id !== post.id)
  }
}

function summarizePostDraft() {
  try {
    summarizedPostSource.value = postText.value
    postSummary.value = summarizeLocally(postText.value)
  } catch (error) {
    postSummary.value = ''
    summarizedPostSource.value = ''
    showMessage(t(error.message || 'Could not summarize this text.'), 'error')
  }
}

function discardPostSummary() {
  postSummary.value = ''
  summarizedPostSource.value = ''
}

function savePostSummaryAsDraft() {
  if (!postSummary.value) return
  const summary = postSummary.value
  if (!savePostDraft(summary)) {
    postDraftStorageError.value = true
    showMessage(t('Could not save your post draft in this browser.'), 'error')
    return
  }

  postText.value = summary
  postDraftStorageError.value = false
  discardPostSummary()
  showMessage(t('Summary saved as a local post draft.'))
}

async function savePostSummaryAsPost() {
  if (!postSummary.value || savingPostSummary.value) return
  savingPostSummary.value = true
  try {
    await new Promise((resolve) => window.setTimeout(resolve, POST_LOADING_DURATION_MS))
    if (!await createPost({ text: postSummary.value, image: null, syncStatus: 'local-only' })) {
      showMessage(t('Could not save this summary as a post.'), 'error')
      return
    }

    discardPostSummary()
    showMessage(t('Summary saved as a new local post.'))
  } catch {
    showMessage(t('Could not save this summary as a post.'), 'error')
  } finally {
    savingPostSummary.value = false
  }
}

async function toggleBackgroundMusic() {
  if (backgroundMusicBusy.value) return
  backgroundMusicBusy.value = true
  try {
    if (isBackgroundMusicPlaying.value) await stopBackgroundMusic()
    else await startBackgroundMusic(backgroundMusicVolume.value)
  } catch (error) {
    showMessage(t(error.message === 'AUDIO_UNSUPPORTED'
      ? 'This browser does not support background music.'
      : 'Could not change the background music setting. Try again.'), 'error')
  } finally {
    backgroundMusicBusy.value = false
  }
}

async function toggleDailyRefresh() {
  if (dailyRefreshBusy.value) return
  dailyRefreshBusy.value = true
  dailyRefreshError.value = ''
  try {
    if (dailyRefreshEnabled.value) {
      disableDailyRefresh()
      dailyRefreshEnabled.value = false
      showMessage(t('Daily refresh disabled.'))
      return
    }

    await enableDailyRefresh(() => ({
      title: t('Writing & Reading'),
      body: t('The scheduled writing-space refresh is starting now.'),
    }))
    dailyRefreshEnabled.value = true
    showMessage(t('Daily refresh enabled for 9:54 AM and PM.'))
  } catch (error) {
    dailyRefreshError.value = userFacingError(error, 'Could not save the refresh setting in this browser.')
    showMessage(t(dailyRefreshError.value), 'error')
  } finally {
    dailyRefreshBusy.value = false
  }
}

function copyExternalAiPrompt() {
  const prompt = externalAiPrompt.value
  if (!prompt.trim()) {
    showMessage('Enter a prompt to continue.', 'warning')
    return
  }
  copyTextToClipboard(prompt)
    .then(() => showMessage(externalAiImage.value
      ? 'Prompt copied. The image is not included in clipboard; keep it here to use with the AI service.'
      : 'Prompt copied. Paste it into an AI service when you are ready.'))
    .catch(() => showMessage('Could not copy the prompt. It remains saved here; select it and copy it manually.', 'error'))
}

function openExternalAiTools(providers) {
  const prompt = externalAiPrompt.value
  if (!prompt.trim()) {
    showMessage('Enter a prompt to continue.', 'warning')
    return
  }
  openPromptWithProviders(prompt, providers)
}

function go(name, articleId) {
  router.push({ name, ...(articleId ? { query: { article: articleId } } : {}) })
}

function openArticle(article) {
  if (article?.id) go('editor', article.id)
}

function addArticle() {
  const article = createNewArticle()
  go('editor', article.id)
}

function openDialog(type, article = currentArticle.value) {
  dialog.value = { type, articleId: article?.id || null }
  if (type === 'schedule') {
    const tomorrow = new Date(Date.now() + 60 * 60 * 1000)
    tomorrow.setMinutes(tomorrow.getMinutes() - tomorrow.getTimezoneOffset())
    scheduledAt.value = tomorrow.toISOString().slice(0, 16)
  }
}

function closeDialog() {
  dialog.value = null
}

async function openPostDialog(post = null) {
  if (postSaving.value || savingPostSummary.value) return
  if (!post || typeof post.id !== 'string') post = null
  postSummary.value = ''
  summarizedPostSource.value = ''
  editingPost.value = post
  postEditText.value = post?.text || ''
  postEditImage.value = post?.image ? { ...post.image } : null
  postDialogOpen.value = true
  emojiPickerOpen.value = false
  await nextTick()
  postTextArea.value?.focus()
}

watch(() => route.query.action, (action) => {
  if (page.value !== 'compose' || action !== 'write-post') return
  void openPostDialog()
  void router.replace({ name: 'compose' })
}, { immediate: true })

function closePostDialog() {
  if (postSaving.value || savingPostSummary.value) return
  if (dictating.value) recognition.value?.stop()
  dictating.value = false
  postDialogOpen.value = false
  emojiPickerOpen.value = false
  editingPost.value = null
  postEditText.value = ''
  postEditImage.value = null
  postSummary.value = ''
  summarizedPostSource.value = ''
}

function setActivePostText(value) {
  if (editingPost.value) postEditText.value = value
  else postText.value = value
}

function updateActivePostText(event) {
  setActivePostText(event.target.value)
}

async function insertPostEmoji(emoji) {
  const textarea = postTextArea.value
  const text = activePostText.value
  const start = textarea?.selectionStart ?? text.length
  const end = textarea?.selectionEnd ?? text.length
  setActivePostText(`${text.slice(0, start)}${emoji}${text.slice(end)}`)
  emojiPickerOpen.value = false
  await nextTick()
  textarea?.focus()
  textarea?.setSelectionRange(start + emoji.length, start + emoji.length)
}

function updateProfile() {
  const enteredName = profileForm.value.name.trim()
  const name = sanitizeProfileName(enteredName)
  const bio = sanitizeProfileText(profileForm.value.bio)
  if (!name) {
    showMessage('Enter a profile name before saving.', 'warning')
    return
  }
  const nextProfile = { ...profileForm.value, name, bio }
  profileForm.value = nextProfile
  const changes = ['name', 'bio', 'avatar']
    .filter((field) => savedProfileSnapshot.value[field] !== nextProfile[field])
    .map((field) => ({
      field,
      before: savedProfileSnapshot.value[field],
      after: nextProfile[field],
    }))
  let historySaved = true

  if (changes.length) {
    try {
      profileHistory.value = appendProfileHistoryEntry({
        id: createId('profile-change'),
        createdAt: new Date().toISOString(),
        changes,
      })
      profileHistoryError.value = ''
    } catch {
      profileHistoryError.value = 'Could not save profile change history in this browser.'
      historySaved = false
    }
  }

  workspace.value.profile = nextProfile
  profileForm.value = { ...nextProfile }
  savedProfileSnapshot.value = { ...nextProfile }
  showMessage(historySaved
    ? t(changes.length ? 'Profile and change history saved in this browser.' : 'Profile saved in this browser.')
    : t('Profile saved in this browser, but its change history could not be saved.'), historySaved ? 'success' : 'warning')
  go('editor')
}

function captureInstallPrompt(event) {
  event.preventDefault()
  installPromptEvent = event
}

async function createDesktopShortcut() {
  if (desktopShortcutInstalled.value) return
  if (!installPromptEvent) {
    showMessage('Chrome does not allow websites to place shortcuts directly on your desktop. Use the Chrome menu > Save and share > Create shortcut.', 'warning')
    return
  }

  const promptEvent = installPromptEvent
  installPromptEvent = null
  try {
    await promptEvent.prompt()
    const choice = await promptEvent.userChoice
    desktopShortcutInstalled.value = choice.outcome === 'accepted'
    if (desktopShortcutInstalled.value) showMessage('The app was added to your device.')
    else showMessage('Shortcut setup was cancelled.', 'warning')
  } catch {
    showMessage('Could not open the browser shortcut setup.', 'error')
  }
}

function handlePostImage(event) {
  const file = event.target.files?.[0]
  event.target.value = ''
  if (!file) return
  if (!['image/png', 'image/jpeg', 'image/gif', 'image/webp'].includes(file.type) || file.size > 4 * 1024 * 1024) {
    showMessage('Choose a PNG, JPEG, GIF, or WebP image up to 4 MB.', 'warning')
    return
  }
  const reader = new FileReader()
  reader.onload = () => {
    const image = { src: String(reader.result), name: file.name }
    if (editingPost.value) postEditImage.value = image
    else postImage.value = image
  }
  reader.onerror = () => showMessage('Could not read that image.', 'error')
  reader.readAsDataURL(file)
}

async function submitPost() {
  if (postSaving.value || savingPostSummary.value || (!activePostText.value.trim() && !activePostImage.value)) return
  if (dictating.value) recognition.value?.stop()
  dictating.value = false

  if (editingPost.value) {
    postSaving.value = true
    try {
      await new Promise((resolve) => window.setTimeout(resolve, POST_LOADING_DURATION_MS))
      const saved = await persistPostChanges(editingPost.value.id, {
        text: postEditText.value,
        image: postEditImage.value,
      })
      if (!saved) {
        showMessage('Could not save this post in this browser.', 'error')
        return
      }
      postDialogOpen.value = false
      editingPost.value = null
      postEditText.value = ''
      postEditImage.value = null
      emojiPickerOpen.value = false
      showMessage('Post updated in this browser.')
    } finally {
      postSaving.value = false
    }
    return
  }

  const submittedText = postText.value
  const submittedImage = postImage.value
  const savedOffline = !navigator.onLine
  postSaving.value = true
  try {
    await new Promise((resolve) => window.setTimeout(resolve, POST_LOADING_DURATION_MS))
    if (!await createPost({
      text: submittedText,
      image: submittedImage,
      syncStatus: savedOffline ? 'pending' : 'local-only',
    })) {
      showMessage('Could not save this post in this browser.', 'error')
      return
    }
    if (postText.value === submittedText) postText.value = ''
    if (postImage.value === submittedImage) postImage.value = null
    discardPostSummary()
    postDialogOpen.value = false
    showMessage(savedOffline ? 'Post saved offline. Sync is pending until an upload service is connected.' : 'Post saved in this browser.')
  } finally {
    postSaving.value = false
  }
}

function editPost(post) {
  openPostDialog(post)
}

function toggleDictation() {
  if (dictating.value) {
    recognition.value?.stop()
    return
  }
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition
  if (!SpeechRecognition) {
    showMessage('Voice dictation is not supported by this browser.', 'warning')
    return
  }
  try {
    const activeRecognition = new SpeechRecognition()
    activeRecognition.lang = getAppLanguage(language.value).locale || navigator.language || 'en-US'
    activeRecognition.continuous = true
    activeRecognition.interimResults = false
    activeRecognition.onresult = (event) => {
      const transcript = Array.from(event.results)
        .slice(event.resultIndex)
        .filter((result) => result.isFinal)
        .map((result) => result[0]?.transcript || '')
        .join(' ')
        .trim()
      if (transcript && dictating.value && !postSaving.value) {
        postText.value = `${postText.value}${postText.value && !/\s$/.test(postText.value) ? ' ' : ''}${transcript}`
      }
    }
    activeRecognition.onerror = (event) => {
      dictating.value = false
      if (event.error !== 'aborted') showMessage(event.error === 'not-allowed' ? 'Allow microphone access in your browser to dictate.' : `Voice dictation stopped: ${event.error || 'unknown error'}`, 'error')
    }
    activeRecognition.onend = () => { dictating.value = false }
    recognition.value = activeRecognition
    dictating.value = true
    activeRecognition.start()
  } catch (error) {
    dictating.value = false
    showMessage(error?.message || 'Could not start voice dictation.', 'error')
  }
}

function changePost(articleId, action) {
  const article = workspace.value.articles.find((item) => item.id === articleId)
  if (!article) return
  if (action === 'archive' || action === 'restore') {
    updateArticle(articleId, { archived: action === 'archive', archivedAt: action === 'archive' ? new Date().toISOString() : null })
    showMessage(action === 'archive' ? 'Article moved to Archive.' : 'Article restored.')
    return
  }
  if (action === 'discard') openDialog('discard', article)
  if (action === 'publish') openDialog('publish', article)
  if (action === 'schedule') openDialog('schedule', article)
}

function togglePin(article) {
  const pinned = workspace.value.articles.filter((item) => item.pinned === true)
  if (article.pinned) {
    updateArticle(article.id, { pinned: false })
    return
  }
  if (pinned.length >= 3) {
    showMessage('Unpin an article before pinning another. You can pin up to three.', 'warning')
    return
  }
  updateArticle(article.id, { pinned: true })
}

function commitBody(event) {
  if (!currentArticle.value) return
  const body = sanitizeRichTextHtml(event.currentTarget.innerHTML)
  if (body === lastEditorBody) return
  bodyUndoStack.value.push(lastEditorBody)
  if (bodyUndoStack.value.length > 100) bodyUndoStack.value.shift()
  bodyRedoStack.value = []
  lastEditorBody = body
  updateArticle(currentArticle.value.id, { body })
}

function restoreEditorBody(body) {
  if (!currentArticle.value || body === currentArticle.value.body) return
  lastEditorBody = body
  updateArticle(currentArticle.value.id, { body })
  nextTick(() => {
    if (!editorElement.value) return
    editorElement.value.innerHTML = richTextToHtml(body)
    editorElement.value.focus()
  })
}

function undoEditorBody() {
  if (!bodyUndoStack.value.length || !currentArticle.value) return
  bodyRedoStack.value.push(currentArticle.value.body)
  restoreEditorBody(bodyUndoStack.value.pop())
}

function redoEditorBody() {
  if (!bodyRedoStack.value.length || !currentArticle.value) return
  bodyUndoStack.value.push(currentArticle.value.body)
  restoreEditorBody(bodyRedoStack.value.pop())
}

function saveEditorSelection() {
  const selection = window.getSelection()
  if (!editorElement.value || !selection?.rangeCount) return
  const range = selection.getRangeAt(0)
  if (editorElement.value.contains(range.commonAncestorContainer)) {
    articleEditorSelection.value = range.cloneRange()
  }
}

function restoreEditorSelection() {
  const selection = window.getSelection()
  const range = articleEditorSelection.value
  if (!selection || !range || !editorElement.value) return false
  editorElement.value.focus()
  selection.removeAllRanges()
  selection.addRange(range)
  return true
}

function closeMentionPicker() {
  mentionPickerOpen.value = false
  mentionRange.value = null
  mentionQuery.value = ''
  mentionActiveIndex.value = 0
  mentionPickerPosition.value = {}
}

function updateMentionPicker() {
  if (mobileViewport.value || !editorElement.value) {
    closeMentionPicker()
    return
  }

  const selection = window.getSelection()
  const range = selection?.rangeCount ? selection.getRangeAt(0) : null
  if (!range || !range.collapsed || range.startContainer.nodeType !== Node.TEXT_NODE
    || !editorElement.value.contains(range.startContainer)) {
    closeMentionPicker()
    return
  }

  const textBeforeCaret = range.startContainer.textContent.slice(0, range.startOffset)
  const atIndex = textBeforeCaret.lastIndexOf('@')
  if (atIndex < 0 || (atIndex > 0 && !/\s/u.test(textBeforeCaret[atIndex - 1]))) {
    closeMentionPicker()
    return
  }

  const query = textBeforeCaret.slice(atIndex + 1)
  if (/\s|@/u.test(query)) {
    closeMentionPicker()
    return
  }

  mentionQuery.value = query
  mentionStartOffset.value = atIndex
  mentionRange.value = range.cloneRange()
  mentionPickerOpen.value = true
  mentionActiveIndex.value = 0
  const caret = range.getBoundingClientRect()
  const editorBounds = editorElement.value.getBoundingClientRect()
  const left = Math.min(
    Math.max(0, caret.left - editorBounds.left),
    Math.max(0, editorBounds.width - 240),
  )
  mentionPickerPosition.value = {
    left: `${left}px`,
    top: `${Math.max(0, caret.bottom - editorBounds.top + 4)}px`,
  }
}

function onArticleBodyInput(event) {
  commitBody(event)
  updateMentionPicker()
}

function onArticleBodyKeydown(event) {
  if (!mentionPickerOpen.value || !mentionCandidates.value.length) return
  if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
    event.preventDefault()
    const direction = event.key === 'ArrowDown' ? 1 : -1
    mentionActiveIndex.value = (mentionActiveIndex.value + direction + mentionCandidates.value.length)
      % mentionCandidates.value.length
  } else if (event.key === 'Enter') {
    event.preventDefault()
    selectMention(mentionCandidates.value[mentionActiveIndex.value])
  } else if (event.key === 'Escape') {
    event.preventDefault()
    closeMentionPicker()
  }
}

function selectMention(name) {
  const range = mentionRange.value
  if (!range || range.startContainer.nodeType !== Node.TEXT_NODE || !editorElement.value) return
  range.setStart(range.startContainer, mentionStartOffset.value)
  range.deleteContents()
  const mention = document.createTextNode(`@${name} `)
  range.insertNode(mention)
  range.setStartAfter(mention)
  range.collapse(true)
  const selection = window.getSelection()
  selection?.removeAllRanges()
  selection?.addRange(range)
  closeMentionPicker()
  commitBody({ currentTarget: editorElement.value })
}

function applyBlockStyle(tagName) {
  restoreEditorSelection()
  applyFormat('formatBlock', tagName)
  if (formatStyleMenuElement.value) formatStyleMenuElement.value.open = false
}

async function openArticleLinkEditor() {
  if (linkEditorOpen.value) {
    linkEditorOpen.value = false
    return
  }
  linkText.value = articleEditorSelection.value?.toString().trim() || ''
  linkUrl.value = ''
  linkEditorOpen.value = true
  await nextTick()
  linkInput.value?.focus()
}

function confirmArticleLink() {
  const url = linkUrl.value.trim()
  if (!url) return
  if (!isSafeRichTextUrl(url)) {
    showMessage(t('Enter a valid HTTP, HTTPS, or email link.'), 'warning')
    return
  }

  restoreEditorSelection()
  if (linkText.value) {
    document.execCommand('createLink', false, url)
  } else {
    const escapedUrl = escapeHtml(url)
    document.execCommand('insertHTML', false, `<a href="${escapedUrl}">${escapedUrl}</a>`)
  }
  if (editorElement.value) commitBody({ currentTarget: editorElement.value })
  linkEditorOpen.value = false
  linkUrl.value = ''
  linkText.value = ''
}

function openArticleImagePicker() {
  saveEditorSelection()
  articleImageInput.value?.click()
}

function handleArticleImage(event) {
  const file = event.target.files?.[0]
  event.target.value = ''
  if (!file) return
  if (!['image/png', 'image/jpeg', 'image/gif', 'image/webp'].includes(file.type)
    || file.size > 4 * 1024 * 1024) {
    showMessage(t('Choose a PNG, JPEG, GIF, or WebP image up to 4 MB.'), 'warning')
    return
  }

  const reader = new FileReader()
  reader.onload = () => {
    restoreEditorSelection()
    document.execCommand('insertImage', false, String(reader.result))
    if (editorElement.value) commitBody({ currentTarget: editorElement.value })
  }
  reader.onerror = () => showMessage(t('Could not read that image.'), 'error')
  reader.readAsDataURL(file)
}

function applyFormat(command, value = null) {
  editorElement.value?.focus()
  document.execCommand(command, false, value)
  if (editorElement.value && currentArticle.value) commitBody({ currentTarget: editorElement.value })
}

async function saveHighlight() {
  await highlightsReady
  const text = highlightText.value.trim()
  if (!text || !currentArticle.value) return
  const collection = highlightedCollection.value
  if (!collection) {
    showMessage('Choose a Highlight Collection.', 'warning')
    return
  }
  if ((collection.articleHighlights || []).some((item) => item.articleId === currentArticle.value.id && item.text === text)) {
    showMessage('This text is already saved in that collection.', 'warning')
    return
  }
  const entry = createArticleHighlight({
    articleId: currentArticle.value.id,
    articleTitle: getArticleTitle(currentArticle.value),
    text,
    selectedText: false,
  })
  const next = highlights.value.map((item) => item.id === collection.id
    ? { ...item, articleHighlights: [...(item.articleHighlights || []), entry], updatedAt: new Date().toISOString() }
    : item)
  if (await saveHighlightCollections(next)) {
    highlightText.value = ''
    showMessage('Highlight saved.')
  }
}

function openHighlightManager() {
  highlightDraft.value = null
  highlightPreview.value = null
  highlightPreviewIndex.value = 0
  if (!highlights.value.length) {
    startHighlightCollection()
    return
  }
  highlightManagerView.value = 'list'
}

function previewHighlightCollection(collection) {
  highlightPreview.value = collection
  highlightPreviewIndex.value = 0
  highlightManagerView.value = 'preview'
}

function selectHighlightPreviewPhoto(index) {
  const photoCount = highlightPreview.value?.items.length || 0
  if (!Number.isInteger(index) || index < 0 || index >= photoCount) return
  highlightPreviewIndex.value = index
}

function moveHighlightPreviewPhoto(direction) {
  selectHighlightPreviewPhoto(highlightPreviewIndex.value + direction)
}

function handleHighlightPreviewTouchStart(event) {
  highlightPreviewTouchStartX.value = event.changedTouches?.[0]?.clientX ?? null
}

function handleHighlightPreviewTouchEnd(event) {
  const startX = highlightPreviewTouchStartX.value
  const endX = event.changedTouches?.[0]?.clientX
  highlightPreviewTouchStartX.value = null
  if (typeof startX !== 'number' || typeof endX !== 'number' || Math.abs(endX - startX) < 40) return
  moveHighlightPreviewPhoto(endX < startX ? 1 : -1)
}

function closeHighlightManager() {
  if (highlightPhotosLoading.value) return
  highlightDraft.value = null
  highlightPreview.value = null
  highlightPreviewIndex.value = 0
  highlightManagerView.value = 'closed'
}

function startHighlightCollection() {
  highlightPreview.value = null
  highlightPreviewIndex.value = 0
  const collection = createHighlightCollection()
  highlightDraft.value = { ...collection, title: '', articleHighlights: [] }
  highlightManagerView.value = 'editor'
}

function editHighlightCollection(collection) {
  highlightPreview.value = null
  highlightPreviewIndex.value = 0
  highlightDraft.value = {
    ...collection,
    items: collection.items.map((item) => ({ ...item })),
    articleHighlights: [...(collection.articleHighlights || [])],
  }
  highlightManagerView.value = 'editor'
}

function returnToHighlightList() {
  if (highlightPhotosLoading.value) return
  highlightDraft.value = null
  highlightManagerView.value = 'list'
}

function readHighlightImage(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result !== 'string') {
        reject(new Error('Could not read that image.'))
        return
      }
      resolve({ id: createId('highlight-image'), src: reader.result, name: file.name })
    }
    reader.onerror = () => reject(new Error('Could not read that image.'))
    reader.readAsDataURL(file)
  })
}

async function handleHighlightPhotos(event) {
  const files = Array.from(event.target.files || [])
  event.target.value = ''
  if (!files.length || !highlightDraft.value || highlightPhotosLoading.value) return

  const supportedTypes = ['image/png', 'image/jpeg', 'image/gif', 'image/webp']
  const validFiles = files.filter((file) => supportedTypes.includes(file.type) && file.size <= 4 * 1024 * 1024)
  const remainingSlots = 8 - highlightDraft.value.items.length
  const chosenFiles = validFiles.slice(0, remainingSlots)
  if (validFiles.length !== files.length) {
    showMessage(t('Choose PNG, JPEG, GIF, or WebP images up to 4 MB each.'), 'warning')
  } else if (validFiles.length > remainingSlots) {
    showMessage(t('A highlight collection can include up to 8 photos.'), 'warning')
  }
  if (!chosenFiles.length) return

  highlightPhotosLoading.value = true
  try {
    const images = await Promise.all(chosenFiles.map(readHighlightImage))
    if (highlightDraft.value) {
      highlightDraft.value = {
        ...highlightDraft.value,
        items: [...highlightDraft.value.items, ...images],
      }
    }
  } catch (error) {
    showMessage(t(error?.message || 'Could not read that image.'), 'error')
  } finally {
    highlightPhotosLoading.value = false
  }
}

function removeHighlightPhoto(imageId) {
  if (!highlightDraft.value || highlightPhotosLoading.value) return
  highlightDraft.value = {
    ...highlightDraft.value,
    items: highlightDraft.value.items.filter((item) => item.id !== imageId),
  }
}

async function saveHighlightCollection() {
  await highlightsReady
  const draft = highlightDraft.value
  if (!draft) return
  const title = draft.title.trim()
  if (!title) {
    showMessage(t('Add a title for this highlight.'), 'warning')
    return
  }
  if (!draft.items.length && !draft.articleHighlights.length) {
    showMessage(t('Add at least one photo or saved quote.'), 'warning')
    return
  }

  const collection = { ...draft, title, updatedAt: new Date().toISOString() }
  const exists = highlights.value.some((item) => item.id === collection.id)
  const next = exists
    ? highlights.value.map((item) => item.id === collection.id ? collection : item)
    : [collection, ...highlights.value]
  if (await saveHighlightCollections(next)) {
    selectedCollectionId.value = collection.id
    highlightDraft.value = null
    highlightManagerView.value = 'closed'
    showMessage(t('Highlight collection saved.'))
  }
}

function resolveDialog() {
  const target = selectedArticle.value
  if (!target || !dialog.value) return
  if (dialog.value.type === 'discard') {
    discardArticle(target.id)
    closeDialog()
    go('articles')
    showMessage('Draft discarded.')
    return
  }
  if (dialog.value.type === 'publish') {
    if (!articleCanPublish(target)) {
      showMessage('A title and body are required to publish.', 'warning')
      return
    }
    updateArticle(target.id, publishLocally())
    closeDialog()
    go('published', target.id)
    showMessage('Post saved as published in this browser.')
    return
  }
  if (dialog.value.type === 'schedule') {
    const selectedTime = new Date(scheduledAt.value)
    if (!articleCanPublish(target) || !Number.isFinite(selectedTime.getTime()) || selectedTime <= new Date()) {
      showMessage('Choose a title, body, and a future date and time.', 'warning')
      return
    }
    updateArticle(target.id, scheduleLocally(selectedTime.toISOString()))
    closeDialog()
    showMessage('The schedule was saved in this browser only.')
  }
}

async function copyArticle(article) {
  const text = `${getArticleTitle(article)}\n\n${richTextToPlainText(article.body || '')}`
  try {
    await navigator.clipboard.writeText(text)
    showMessage('Article text copied.')
  } catch {
    showMessage('Could not copy the article. Select and copy the text instead.', 'error')
  }
}

function downloadArticle(article) {
  const blob = new Blob([`${getArticleTitle(article)}\n\n${richTextToPlainText(article.body || '')}`], { type: 'text/plain;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = `${makeSafeFilename(article.title)}.txt`
  anchor.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function printArticle(article) {
  const originalTitle = document.title
  document.title = makeSafeFilename(article.title || getArticleTitle(article))
  const restoreTitle = () => {
    document.title = originalTitle
    window.clearTimeout(restoreTimer)
  }
  const restoreTimer = window.setTimeout(restoreTitle, 120000)
  window.addEventListener('afterprint', restoreTitle, { once: true })
  window.print()
}

function speakSample() {
  if (!window.speechSynthesis || typeof SpeechSynthesisUtterance === 'undefined') {
    showMessage('Text-to-speech is not supported by this browser.', 'warning')
    return
  }
  window.speechSynthesis.cancel()
  const utterance = new SpeechSynthesisUtterance('This is a sample of text to speech.')
  utterance.lang = getAppLanguage(language.value).locale
  window.speechSynthesis.speak(utterance)
}

function articleDate(article, date = article.updatedAt) {
  return formatDate(date, { dateStyle: 'medium', timeStyle: 'short', hourCycle: 'h23' }, dateLocale.value)
}

watch(() => currentArticle.value?.id, async () => {
  bodyUndoStack.value = []
  bodyRedoStack.value = []
  lastEditorBody = currentArticle.value?.body || ''
  await nextTick()
  if (editorElement.value) editorElement.value.innerHTML = richTextToHtml(currentArticle.value?.body || '')
}, { immediate: true })

watch(() => workspace.value.profile, (value) => {
  profileForm.value = { ...value }
}, { deep: true })

onMounted(() => {
  window.addEventListener('beforeinstallprompt', captureInstallPrompt)
  if (page.value === 'compose') scheduleHomeWelcomeCollapse()
  if (!selectedCollectionId.value && highlights.value.length) selectedCollectionId.value = highlights.value[0].id
  mobileViewportQuery.addEventListener('change', updateMobileViewport)
  updateVisualKeyboardInset()
  window.visualViewport?.addEventListener('resize', updateVisualKeyboardInset)
  window.visualViewport?.addEventListener('scroll', updateVisualKeyboardInset)
})

onBeforeUnmount(() => {
  window.removeEventListener('beforeinstallprompt', captureInstallPrompt)
  window.clearTimeout(homeWelcomeCollapseTimer)
  window.clearTimeout(messageTimer.value)
  recognition.value?.stop()
  mobileViewportQuery.removeEventListener('change', updateMobileViewport)
  window.visualViewport?.removeEventListener('resize', updateVisualKeyboardInset)
  window.visualViewport?.removeEventListener('scroll', updateVisualKeyboardInset)
  document.documentElement.classList.remove('writing-focus-mode')
})
</script>

<template>
  <div
    v-if="page === 'compose'"
    class="page-wrap home-page"
  >
    <section
      v-show="!homeWelcomeCollapsed"
      id="home-welcome-panel"
      class="home-welcome"
      aria-labelledby="home-welcome-title"
    >
      <span class="eyebrow">
        {{ t('Writing workspace') }} ·
        <span class="frameworks-on-typewriter">FRAMEWORKS ON</span>
      </span>
      <div class="home-welcome-content">
        <div>
          <h1 id="home-welcome-title">
            {{ t('Welcome back') }}, {{ profileName }}.
          </h1>
          <p>{{ t('Capture a quick thought or continue shaping your next article.') }}</p>
        </div>
        <v-btn
          class="home-welcome-minimize"
          type="button"
          :aria-label="t('Minimize welcome message')"
          :title="t('Minimize welcome message')"
          aria-controls="home-welcome-panel"
          aria-expanded="true"
          @click="minimizeHomeWelcome"
        >
          <Minimize2
            :size="19"
            aria-hidden="true"
          />
        </v-btn>
      </div>
    </section>
    <v-btn
      v-if="homeWelcomeCollapsed"
      class="home-welcome-toggle"
      type="button"
      :aria-label="t('Maximize welcome message')"
      :title="t('Maximize welcome message')"
      aria-controls="home-welcome-panel"
      aria-expanded="false"
      @click="maximizeHomeWelcome"
    >
      <Sparkles
        :size="19"
        aria-hidden="true"
      />
    </v-btn>
    <section class="home-profile-card surface-card">
      <v-btn
        class="home-profile-trigger"
        type="button"
        @click="go('profile')"
      >
        <ProfileAvatar :profile="workspace.profile" />
        <span class="home-profile-copy"><strong>{{ profileName }}</strong><small>Profile account</small></span>
        <ChevronRight :size="18" />
      </v-btn>
    </section>
    <section
      class="composer-card surface-card"
      :aria-label="t('Create post')"
    >
      <div class="composer-trigger-row">
        <ProfileAvatar
          :profile="workspace.profile"
          size="small"
        />
        <v-btn
          class="composer-open-button"
          type="button"
          :aria-label="t('Write a post')"
          @click="openPostDialog()"
        >
          {{ composerPlaceholder }}
        </v-btn>
      </div>
      <div class="composer-actions">
        <v-btn
          class="text-button"
          type="button"
          @click="openPostDialog()"
        >
          <ImagePlus :size="17" /> {{ t('Photo') }}
        </v-btn>
        <v-btn
          class="text-button"
          type="button"
          @click="addArticle"
        >
          <FilePlus2 :size="17" /> {{ t('Write article') }}
        </v-btn>
      </div>
    </section>

    <HomeHighlightsSection
      id="mobile-highlights"
      class="mobile-priority-highlights"
      :collections="highlights"
      :articles="workspace.articles"
      :language="language"
      @open-manager="openHighlightManager"
      @preview-collection="previewHighlightCollection"
      @edit-collection="editHighlightCollection"
      @open-article="openArticle"
    />

    <section
      id="recent-posts-section"
      class="content-section home-posts-section"
    >
      <div class="section-title-row">
        <h2>{{ t('Recent Posts') }} <span class="count-badge">{{ sortedPosts.length }}</span></h2>
        <v-btn
          v-if="numberedPosts.length > 3"
          class="text-button"
          type="button"
          @click="showAllPosts = !showAllPosts"
        >
          {{ t(showAllPosts ? 'Show Less' : 'See More') }}
        </v-btn>
      </div>
      <div
        v-if="!sortedPosts.length"
        class="home-empty-state"
      >
        <p class="empty-state">
          {{ t('No posts yet. Write something to get started.') }}
        </p>
        <v-btn
          class="text-button home-empty-action"
          type="button"
          @click="openPostDialog()"
        >
          {{ t('Start writing a post') }} <ChevronRight :size="16" />
        </v-btn>
      </div>
      <article
        v-for="{ post, postNumber } in visiblePosts"
        :key="post.id"
        class="post-card surface-card"
      >
        <div class="post-card-header">
          <div class="post-author">
            <ProfileAvatar
              :profile="workspace.profile"
              size="small"
            />
            <div><strong>{{ profileName }}</strong><small>{{ formatDate(post.createdAt, { dateStyle: 'medium', timeStyle: 'short', hourCycle: 'h23' }, dateLocale) }} · {{ t(post.syncStatus === 'pending' ? 'Sync pending' : 'Local post') }} <span class="home-post-number-chip">{{ postNumber }}</span></small></div>
          </div>
          <div class="post-card-actions">
            <v-btn
              class="icon-button post-copy-button"
              type="button"
              :aria-label="t('Copy post')"
              :title="t('Copy post')"
              @click="copyPost(post)"
            >
              <Copy :size="17" />
            </v-btn>
            <v-btn
              class="icon-button post-translate-button"
              type="button"
              :disabled="!post.text || translatingPostIds.includes(post.id)"
              :aria-label="t('Translate post')"
              :title="t('Translate post')"
              @click="translatePost(post)"
            >
              <Languages :size="18" />
            </v-btn>
            <v-btn
              class="icon-button post-edit-button"
              type="button"
              :aria-label="t('Edit post')"
              :title="t('Edit post')"
              @click="editPost(post)"
            >
              <Pencil
                :size="18"
                aria-hidden="true"
              />
            </v-btn>
          </div>
        </div>
        <p
          v-if="post.text"
          class="post-copy"
        >
          {{ post.text }}
        </p>
        <p
          v-if="postTranslations[post.id]?.loading"
          class="post-translation"
          role="status"
          aria-live="polite"
        >
          <Cog
            class="translation-provider-gear"
            :class="{ 'is-fallback-gear': postTranslations[post.id]?.stage > 1 }"
            :size="16"
            aria-hidden="true"
          />
          {{ t(postTranslations[post.id]?.message || 'Translating...') }}
        </p>
        <div
          v-else-if="postTranslations[post.id]?.translation"
          class="post-translation"
          :class="{ 'post-translation-sentence-list': postTranslations[post.id]?.sentences }"
          role="status"
          aria-live="polite"
        >
          <div
            v-if="postTranslations[post.id]?.sentences"
            class="post-translation-pairs"
          >
            <div
              v-for="(sentence, index) in postTranslations[post.id].sentences"
              :key="`${post.id}-translation-${index}`"
              class="post-translation-pair"
            >
              <p class="post-translation-original">
                <span class="post-translation-label">Original</span>
                {{ sentence.original }}
              </p>
              <p class="post-translation-meaning">
                <span class="post-translation-label">Meaning</span>
                {{ sentence.meaning }}
              </p>
            </div>
          </div>
          <span v-else>{{ postTranslations[post.id].translation }}</span>
        </div>
        <img
          v-if="post.image?.src"
          class="post-image"
          :src="post.image.src"
          :alt="post.image.name || 'Post image'"
        >
      </article>
    </section>

    <section class="content-section home-articles-section">
      <div class="section-title-row">
        <h2>{{ t('Articles') }}</h2><v-btn
          class="text-button"
          type="button"
          @click="go('articles')"
        >
          {{ t('See More') }} <ChevronRight :size="16" />
        </v-btn>
      </div>
      <article
        v-for="(article, articleIndex) in activeArticles.slice(0, 4)"
        :key="article.id"
        class="article-row surface-card"
      >
        <v-btn
          class="article-row-main"
          type="button"
          height="auto"
          @click="openArticle(article)"
        >
          <span class="article-card-title-row">
            <span class="article-card-number">{{ String(articleIndex + 1).padStart(2, '0') }}</span>
            <strong class="article-card-title">{{ getArticleTitle(article) }}</strong>
          </span>
          <small>{{ article.status }} · {{ getArticleExcerpt(article.body) || 'No article text yet.' }}</small>
          <span class="article-row-date">
            <CalendarDays
              :size="14"
              aria-hidden="true"
            />
            <time :datetime="article.scheduledAt || article.updatedAt">
              {{ articleDate(article, article.scheduledAt || article.updatedAt) }}
            </time>
          </span>
        </v-btn>
        <div class="article-row-actions">
          <v-btn
            class="icon-button"
            type="button"
            :aria-label="t(bookmarkedIds.includes(article.id) ? 'Remove bookmark' : 'Bookmark article')"
            :title="t(bookmarkedIds.includes(article.id) ? 'Remove bookmark' : 'Bookmark article')"
            @click="toggleBookmark(article.id)"
          >
            <Bookmark
              :size="17"
              :fill="bookmarkedIds.includes(article.id) ? 'currentColor' : 'none'"
            />
          </v-btn>
          <v-btn
            class="icon-button"
            type="button"
            :aria-label="t(shortcutIds.includes(article.id) ? 'Remove from Home Shortcuts' : 'Add to Home Shortcuts')"
            :title="t(shortcutIds.includes(article.id) ? 'Remove from Home Shortcuts' : 'Add to Home Shortcuts')"
            @click="toggleShortcut(article.id)"
          >
            <House
              :size="17"
              :fill="shortcutIds.includes(article.id) ? 'currentColor' : 'none'"
            />
          </v-btn>
          <v-btn
            class="icon-button"
            type="button"
            :aria-label="t(article.pinned ? 'Unpin article' : 'Pin article')"
            :title="t(article.pinned ? 'Unpin article' : 'Pin article')"
            @click="togglePin(article)"
          >
            <Pin
              :size="17"
              :fill="article.pinned ? 'currentColor' : 'none'"
            />
          </v-btn>
          <v-btn
            class="icon-button"
            type="button"
            :aria-label="t('Archive article')"
            :title="t('Archive article')"
            @click="changePost(article.id, 'archive')"
          >
            <Archive :size="17" />
          </v-btn>
        </div>
      </article>
      <p
        v-if="!activeArticles.length"
        class="empty-state"
      >
        {{ t('No articles yet') }}
      </p>
      <v-btn
        v-if="!activeArticles.length"
        class="text-button home-empty-action"
        type="button"
        @click="addArticle"
      >
        {{ t('Start writing an article') }} <ChevronRight :size="16" />
      </v-btn>
    </section>

    <section class="content-section home-shortcuts-section">
      <div class="section-title-row">
        <h2>{{ t('Home Shortcuts') }}</h2>
      </div>
      <article
        v-for="article in shortcutArticles"
        :key="article.id"
        class="article-row surface-card"
      >
        <v-btn
          class="article-row-main"
          type="button"
          @click="openArticle(article)"
        >
          <strong>{{ getArticleTitle(article) }}</strong><small>{{ getArticleExcerpt(article.body) || 'No article text yet.' }}</small>
        </v-btn>
        <v-btn
          class="icon-button"
          type="button"
          aria-label="Remove from Home Shortcuts"
          @click="toggleShortcut(article.id)"
        >
          <X :size="17" />
        </v-btn>
      </article>
      <p
        v-if="!shortcutArticles.length"
        class="empty-state"
      >
        {{ t('Add an article to Home Shortcuts from the Articles page.') }}
      </p>
      <v-btn
        v-if="!shortcutArticles.length"
        class="text-button home-empty-action"
        type="button"
        @click="go('articles')"
      >
        {{ t('Browse articles') }} <ChevronRight :size="16" />
      </v-btn>
    </section>

    <HomeHighlightsSection
      class="desktop-priority-highlights"
      :collections="highlights"
      :articles="workspace.articles"
      :language="language"
      @open-manager="openHighlightManager"
      @preview-collection="previewHighlightCollection"
      @edit-collection="editHighlightCollection"
      @open-article="openArticle"
    />
  </div>

  <div
    v-else-if="page === 'profile'"
    class="page-wrap narrow-page"
  >
    <div class="page-heading">
      <span class="eyebrow">{{ t('Settings') }}</span><h1>{{ t('Writing and reading settings') }}</h1><p>{{ t('Manage how this workspace looks and works.') }}</p>
    </div>
    <section class="surface-card settings-card">
      <div class="settings-section-head">
        <ProfileAvatar
          :profile="profileForm"
          size="large"
        />
        <div>
          <h2>{{ profileForm.name || t('Writer') }}</h2>
          <p>Profile account <span class="writer-badge">{{ t('Writer') }}</span></p>
          <p class="profile-motto">
            <span>{{ t('Always focus on development') }}</span>
            <span aria-hidden="true">·</span>
            <span>{{ t('God book always bad') }}</span>
          </p>
        </div>
      </div>
      <label class="field-label">{{ t('Name your profile') }}<input
        v-model="profileForm.name"
        autocomplete="name"
        maxlength="80"
      ></label>
      <label class="field-label">{{ t('Short introduction') }}<textarea
        v-model="profileForm.bio"
        rows="3"
        maxlength="500"
        :placeholder="t('A few lines about you')"
      /></label>
      <div class="profile-color-picker">
        <div class="setting-subsection-heading">
          <strong>{{ t('Pick a theme color') }}</strong>
          <small>{{ t('Choose an accent color for this app.') }}</small>
        </div>
        <div
          class="profile-color-grid"
          role="group"
          :aria-label="t('Profile color palette')"
        >
          <v-btn
            v-for="color in profileColorOptions"
            :key="color.value"
            class="profile-color-option"
            type="button"
            :style="{ '--swatch-light': color.light, '--swatch-dark': color.dark }"
            :aria-label="`${t('Use profile color')} ${t(color.label)}`"
            :aria-pressed="accentColor === color.value"
            :title="t(color.label)"
            @click="accentColor = color.value"
          >
            <span class="profile-color-swatch">
              <Check
                v-if="accentColor === color.value"
                :size="18"
                aria-hidden="true"
              />
            </span>
          </v-btn>
        </div>
        <label
          class="profile-color-option profile-custom-color-option"
          :class="{ 'is-selected': /^#[\da-f]{6}$/i.test(accentColor) }"
          :style="{ '--custom-accent-color': customAccentColor }"
          :aria-label="t('Choose a custom profile color')"
          :title="t('Choose a custom profile color')"
        >
          <input
            v-model="customAccentColor"
            class="profile-color-input"
            type="color"
            :aria-label="t('Choose a custom profile color')"
          >
          <span class="profile-color-swatch profile-custom-color-swatch">
            <Pipette
              :size="18"
              aria-hidden="true"
            />
          </span>
          <span class="profile-custom-color-label">{{ t('Custom color') }}</span>
          <Check
            v-if="/^#[\da-f]{6}$/i.test(accentColor)"
            class="profile-custom-color-check"
            :size="15"
            aria-hidden="true"
          />
        </label>
      </div>
      <section
        class="navigation-appearance-settings"
        aria-labelledby="navigation-appearance-title"
      >
        <div class="setting-subsection-heading">
          <strong id="navigation-appearance-title">{{ t('Navigation appearance') }}</strong>
          <small>{{ t('Choose how navigation looks on mobile and web.') }}</small>
        </div>
        <div class="navigation-appearance-control">
          <div class="setting-subsection-heading">
            <strong>{{ t('Layout size') }}</strong>
            <small>{{ t('Adjust navigation icon and tap-target size.') }}</small>
          </div>
          <div
            class="navigation-layout-options"
            role="group"
            :aria-label="t('Navigation layout size')"
          >
            <button
              v-for="option in navigationLayoutOptions.filter(({ value }) => NAV_LAYOUT_SIZES.includes(value))"
              :key="option.value"
              class="navigation-layout-option"
              :class="{ 'is-selected': navLayoutSize === option.value }"
              type="button"
              :aria-pressed="navLayoutSize === option.value"
              @click="navLayoutSize = option.value"
            >
              <span class="navigation-layout-preview">
                <House
                  :size="option.previewSize"
                  aria-hidden="true"
                />
              </span>
              <span>{{ t(option.label) }}</span>
            </button>
          </div>
        </div>
        <div class="navigation-appearance-control">
          <div class="setting-subsection-heading">
            <strong>{{ t('Icon shape') }}</strong>
            <small>{{ t('Choose the shape behind navigation icons.') }}</small>
          </div>
          <div
            class="navigation-shape-options"
            role="group"
            :aria-label="t('Navigation icon shape')"
          >
            <button
              v-for="shape in NAV_ICON_SHAPES"
              :key="shape"
              class="navigation-shape-option"
              :class="{ 'is-selected': navIconShape === shape }"
              type="button"
              :aria-label="`${t('Icon shape')} ${t(navigationShapeLabels[shape])}`"
              :aria-pressed="navIconShape === shape"
              :title="t(navigationShapeLabels[shape])"
              @click="navIconShape = shape"
            >
              <span
                class="navigation-shape-preview"
                :class="`shape-${shape}`"
              >
                <House
                  :size="18"
                  aria-hidden="true"
                />
              </span>
              <span>{{ t(navigationShapeLabels[shape]) }}</span>
            </button>
          </div>
        </div>
        <div class="navigation-appearance-control">
          <div class="setting-subsection-heading">
            <strong>{{ t('Navigation names') }}</strong>
            <small>{{ t('Show text labels or use icons only.') }}</small>
          </div>
          <div
            class="navigation-label-options"
            role="group"
            :aria-label="t('Navigation names')"
          >
            <button
              v-for="option in navigationLabelOptions.filter(({ value }) => NAV_LABEL_MODES.includes(value))"
              :key="option.value"
              class="navigation-label-option"
              :class="{ 'is-selected': navLabelMode === option.value }"
              type="button"
              :aria-pressed="navLabelMode === option.value"
              @click="navLabelMode = option.value"
            >
              {{ t(option.label) }}
            </button>
          </div>
        </div>
      </section>
      <div class="profile-background-music">
        <div class="setting-subsection-heading profile-background-music-heading">
          <strong>
            <Music2
              :size="18"
              aria-hidden="true"
            />
            {{ t('App-wide background music') }}
          </strong>
          <small>{{ t('An original cinematic ambient theme plays across this app after you turn it on. Audio is generated on this device.') }}</small>
        </div>
        <div class="profile-shortcut-row">
          <div>
            <strong>{{ t(isBackgroundMusicPlaying ? 'Background music is on' : 'Background music is off') }}</strong>
            <small>{{ t('It continues while you move between pages, but will not autoplay after a refresh.') }}</small>
          </div>
          <button
            class="profile-shortcut-toggle"
            :class="{ 'is-on': isBackgroundMusicPlaying }"
            type="button"
            role="switch"
            :aria-checked="isBackgroundMusicPlaying"
            :aria-busy="backgroundMusicBusy"
            :disabled="backgroundMusicBusy"
            :aria-label="t(isBackgroundMusicPlaying ? 'Turn background music off' : 'Turn background music on')"
            @click="toggleBackgroundMusic"
          >
            <span aria-hidden="true" />
          </button>
        </div>
        <label class="setting-row">
          <span>
            <strong>{{ t('Background music volume') }}</strong>
            <small>{{ t('Volume is saved in this browser.') }}</small>
          </span>
          <div class="font-range-control profile-background-music-volume">
            <input
              v-model.number="backgroundMusicVolume"
              type="range"
              min="0"
              max="100"
              step="5"
              :aria-label="t('Background music volume')"
              @input="setBackgroundMusicVolume(backgroundMusicVolume)"
            >
            <output>{{ backgroundMusicVolume }}%</output>
          </div>
        </label>
      </div>
      <div
        id="daily-refresh-settings"
        class="profile-background-music profile-daily-refresh"
      >
        <div class="setting-subsection-heading profile-background-music-heading">
          <strong>
            <RefreshCw
              :size="18"
              aria-hidden="true"
            />
            {{ t('Daily system refresh') }}
          </strong>
          <small>{{ t('At 9:54 AM and 9:54 PM in this device local time, show a browser notification, then reload the whole app after 5 seconds. This works only while the app is open. Save your writing first; unsaved editor work may be lost.') }}</small>
        </div>
        <div class="profile-shortcut-row">
          <div>
            <strong>{{ t(dailyRefreshEnabled ? 'Daily refresh is on' : 'Daily refresh is off') }}</strong>
            <small>{{ t('The refresh time follows this device local clock.') }}</small>
          </div>
          <button
            class="profile-shortcut-toggle"
            :class="{ 'is-on': dailyRefreshEnabled }"
            type="button"
            role="switch"
            :aria-checked="dailyRefreshEnabled"
            :aria-busy="dailyRefreshBusy"
            :disabled="dailyRefreshBusy"
            :aria-label="t(dailyRefreshEnabled ? 'Turn daily refresh off' : 'Turn daily refresh on')"
            @click="toggleDailyRefresh"
          >
            <span aria-hidden="true" />
          </button>
        </div>
        <p
          v-if="dailyRefreshError"
          class="profile-history-error"
          role="alert"
        >
          {{ t(dailyRefreshError) }}
        </p>
      </div>
      <div class="profile-avatar-picker">
        <div class="setting-subsection-heading">
          <strong>{{ t('Pick an avatar') }}</strong>
          <small>{{ t('Choose a color or emoji') }}</small>
        </div>
        <div
          class="profile-avatar-grid"
          role="group"
          :aria-label="t('Pick an avatar')"
        >
          <v-btn
            v-for="avatar in avatarOptions"
            :key="avatar.value"
            class="profile-avatar-option"
            :class="{ 'is-selected': profileForm.avatar === avatar.value }"
            type="button"
            :style="{ '--avatar-background': avatar.background }"
            :aria-label="`${t('Choose avatar')} ${avatar.value}`"
            :aria-pressed="profileForm.avatar === avatar.value"
            @click="profileForm.avatar = avatar.value"
          >
            <span>{{ avatar.value }}</span>
            <Check
              v-if="profileForm.avatar === avatar.value"
              class="profile-avatar-check"
              :size="16"
              aria-hidden="true"
            />
          </v-btn>
        </div>
      </div>
      <div class="profile-shortcut-row">
        <div>
          <strong>{{ t('Create desktop shortcut') }}</strong>
          <small>{{ t('Create a desktop shortcut on your device to access directly to this profile') }}</small>
        </div>
        <button
          class="profile-shortcut-toggle"
          :class="{ 'is-on': desktopShortcutInstalled }"
          type="button"
          :aria-pressed="desktopShortcutInstalled"
          :disabled="desktopShortcutInstalled"
          :aria-label="t('Create desktop shortcut')"
          @click="createDesktopShortcut"
        >
          <span aria-hidden="true" />
        </button>
      </div>
      <v-btn
        class="button button-primary"
        type="button"
        @click="updateProfile"
      >
        {{ t('Save profile and continue to editor') }}
      </v-btn>
    </section>
    <section class="surface-card settings-card profile-history-card">
      <div class="profile-history-heading">
        <div>
          <h2>{{ t('Profile change history') }}</h2>
          <p>{{ t('Profile edits and old/new values are stored in this browser only.') }}</p>
        </div>
        <span class="local-badge">{{ t('This browser only') }}</span>
      </div>
      <p
        v-if="profileHistoryError"
        class="profile-history-error"
        role="alert"
      >
        {{ t(profileHistoryError) }}
      </p>
      <div class="profile-history-filters">
        <label>
          <span>{{ t('Search values') }}</span>
          <input
            v-model="profileHistorySearch"
            type="search"
            :placeholder="t('Search before and after values')"
          >
        </label>
        <label>
          <span>{{ t('Changed field') }}</span>
          <select v-model="profileHistoryField">
            <option value="all">{{ t('All fields') }}</option>
            <option
              v-for="(label, field) in profileHistoryFieldLabels"
              :key="field"
              :value="field"
            >
              {{ t(label) }}
            </option>
          </select>
        </label>
        <label>
          <span>{{ t('From date') }}</span>
          <input
            v-model="profileHistoryFromDate"
            type="date"
          >
        </label>
        <label>
          <span>{{ t('To date') }}</span>
          <input
            v-model="profileHistoryToDate"
            type="date"
          >
        </label>
      </div>
      <p
        v-if="!profileHistoryError && !profileHistory.length"
        class="profile-history-empty"
      >
        {{ t('No profile changes have been saved yet.') }}
      </p>
      <p
        v-else-if="profileHistory.length && !filteredProfileHistory.length"
        class="profile-history-empty"
      >
        {{ t('No matching profile changes.') }}
      </p>
      <ol
        v-if="filteredProfileHistory.length"
        class="profile-history-list"
      >
        <li
          v-for="entry in filteredProfileHistory"
          :key="entry.id"
          class="profile-history-entry"
        >
          <h3>{{ formatDate(entry.createdAt, { dateStyle: 'medium', timeStyle: 'short', hourCycle: 'h23' }, dateLocale) }}</h3>
          <div
            v-for="change in entry.changes"
            :key="change.field"
            class="profile-history-change"
          >
            <strong>{{ t(profileHistoryFieldLabels[change.field]) }}</strong>
            <p><small>{{ t('Before') }}</small><span>{{ change.before || t('Empty') }}</span></p>
            <p><small>{{ t('After') }}</small><span>{{ change.after || t('Empty') }}</span></p>
          </div>
        </li>
      </ol>
    </section>
    <section class="surface-card settings-card device-visit-history-card">
      <div class="profile-history-heading">
        <div>
          <h2>{{ t('Device visit history') }}</h2>
          <p>{{ t('The app records the opening viewport as Mobile or Web. This separate history has no app-imposed expiry and stays in this browser until its site data is cleared.') }}</p>
        </div>
        <span class="local-badge">{{ t('This browser only') }}</span>
      </div>
      <p
        v-if="deviceVisitHistoryError"
        class="profile-history-error"
        role="alert"
      >
        {{ t(deviceVisitHistoryError) }}
      </p>
      <div class="device-visit-groups">
        <section
          class="device-visit-group"
          aria-labelledby="mobile-visit-heading"
        >
          <h3 id="mobile-visit-heading">
            {{ t('Mobile') }} <span class="count-badge">{{ mobileDeviceVisits.length }}</span>
          </h3>
          <ol v-if="mobileDeviceVisits.length">
            <li
              v-for="visit in mobileDeviceVisits"
              :key="visit.id"
            >
              <strong>{{ t(visit.topicTitle) }}</strong>
              <time :datetime="visit.createdAt">{{ formatDate(visit.createdAt, { dateStyle: 'medium', timeStyle: 'short', hourCycle: 'h23' }, dateLocale) }}</time>
            </li>
          </ol>
          <p
            v-else
            class="profile-history-empty"
          >
            {{ t('No mobile visits recorded yet.') }}
          </p>
        </section>
        <section
          class="device-visit-group"
          aria-labelledby="web-visit-heading"
        >
          <h3 id="web-visit-heading">
            {{ t('Web') }} <span class="count-badge">{{ webDeviceVisits.length }}</span>
          </h3>
          <ol v-if="webDeviceVisits.length">
            <li
              v-for="visit in webDeviceVisits"
              :key="visit.id"
            >
              <strong>{{ t(visit.topicTitle) }}</strong>
              <time :datetime="visit.createdAt">{{ formatDate(visit.createdAt, { dateStyle: 'medium', timeStyle: 'short', hourCycle: 'h23' }, dateLocale) }}</time>
            </li>
          </ol>
          <p
            v-else
            class="profile-history-empty"
          >
            {{ t('No web visits recorded yet.') }}
          </p>
        </section>
      </div>
    </section>
    <section class="surface-card settings-card">
      <h2>{{ t('Display') }} Settings</h2>
      <div class="setting-row">
        <div><strong>{{ t('Visibility') }}</strong><small>Private — articles stay in this browser.</small></div><span class="local-badge">Private</span>
      </div>
      <label class="setting-row"><span><strong>{{ t('Language') }}</strong><small>Choose the target language for post translations.</small></span><select
        v-model="language"
        :aria-label="t('Choose language')"
      ><option
        v-for="option in APP_LANGUAGES"
        :key="option.code"
        :value="option.code"
      >{{ option.label }}</option></select></label>
      <div class="setting-row appearance-setting-row">
        <div><strong>Appearance</strong><small>Choose a classic light or dark color theme.</small></div>
        <v-select
          v-model="theme"
          :items="APP_THEME_OPTIONS"
          item-title="title"
          item-value="value"
          density="compact"
          hide-details
          aria-label="Appearance theme"
        />
      </div>
      <details class="additional-settings">
        <summary>{{ t('App preferences and accessibility') }}</summary>
        <p class="settings-capability-note">
          {{ t('These preferences affect this app only. Browser settings such as graphics acceleration and operating-system proxy settings must be changed in Chrome or your device settings.') }}
        </p>
        <label class="setting-row">
          <span>
            <strong>{{ t('Display zoom') }}</strong>
            <small>{{ t('Scale the whole app for visibility.') }}</small>
          </span>
          <select
            v-model="accessibility.displayZoom"
            :aria-label="t('Display zoom')"
          >
            <option
              v-for="zoom in displayZoomOptions"
              :key="zoom.value"
              :value="zoom.value"
            >{{ t(zoom.label) }}</option>
          </select>
        </label>
        <div class="setting-subsection-heading">
          <strong>{{ t('Customize fonts') }}</strong>
          <small>{{ t('These font choices change this app, not your browser settings.') }}</small>
        </div>
        <label class="setting-row">
          <span>
            <strong>{{ t('Standard font') }}</strong>
            <small>{{ t('Default font for app content.') }}</small>
          </span>
          <select
            v-model="accessibility.standardFont"
            :aria-label="t('Standard font')"
          >
            <option
              v-for="font in fontFamilyOptions"
              :key="font.value"
              :value="font.value"
            >{{ font.label }}</option>
          </select>
        </label>
        <p
          class="font-setting-preview"
          :style="{ fontFamily: getFontFamilyOption(accessibility.standardFont).css }"
        >
          Aa Bb 123 — Standard
        </p>
        <label class="setting-row">
          <span>
            <strong>{{ t('Serif font') }}</strong>
            <small>{{ t('Used for quoted text.') }}</small>
          </span>
          <select
            v-model="accessibility.serifFont"
            :aria-label="t('Serif font')"
          >
            <option
              v-for="font in serifFontOptions"
              :key="font.value"
              :value="font.value"
            >{{ font.label }}</option>
          </select>
        </label>
        <p
          class="font-setting-preview"
          :style="{ fontFamily: getFontFamilyOption(accessibility.serifFont, serifFontOptions).css }"
        >
          Aa Bb 123 — Serif
        </p>
        <label class="setting-row">
          <span>
            <strong>{{ t('Sans-serif font') }}</strong>
            <small>{{ t('Used for buttons and form controls.') }}</small>
          </span>
          <select
            v-model="accessibility.sansSerifFont"
            :aria-label="t('Sans-serif font')"
          >
            <option
              v-for="font in sansSerifFontOptions"
              :key="font.value"
              :value="font.value"
            >{{ font.label }}</option>
          </select>
        </label>
        <p
          class="font-setting-preview"
          :style="{ fontFamily: getFontFamilyOption(accessibility.sansSerifFont, sansSerifFontOptions).css }"
        >
          Aa Bb 123 — Sans-serif
        </p>
        <label class="setting-row">
          <span>
            <strong>{{ t('Fixed-width font') }}</strong>
            <small>{{ t('Used for code and fixed-width text.') }}</small>
          </span>
          <select
            v-model="accessibility.fixedWidthFont"
            :aria-label="t('Fixed-width font')"
          >
            <option
              v-for="font in fixedWidthFontOptions"
              :key="font.value"
              :value="font.value"
            >{{ font.label }}</option>
          </select>
        </label>
        <p
          class="font-setting-preview"
          :style="{ fontFamily: getFontFamilyOption(accessibility.fixedWidthFont, fixedWidthFontOptions).css }"
        >
          Aa Bb 123 — Fixed width
        </p>
        <label class="setting-row">
          <span>
            <strong>{{ t('Font size') }}</strong>
            <small>{{ t('Scale app text.') }}</small>
          </span>
          <div class="font-range-control">
            <input
              v-model.number="accessibility.fontScale"
              type="range"
              min="0.9"
              max="1.3"
              step="0.1"
              :aria-label="t('Font size')"
            >
            <output>{{ Math.round(accessibility.fontScale * 100) }}%</output>
          </div>
        </label>
        <label class="setting-row">
          <span>
            <strong>{{ t('Minimum font size') }}</strong>
            <small>{{ t('Set the smallest base text size in this app.') }}</small>
          </span>
          <div class="font-range-control">
            <input
              v-model.number="accessibility.minimumFontSize"
              type="range"
              min="0"
              max="22"
              step="1"
              :aria-label="t('Minimum font size')"
            >
            <output>{{ accessibility.minimumFontSize }} px</output>
          </div>
        </label>
        <label class="setting-checkbox"><input
          v-model="accessibility.boldText"
          type="checkbox"
        > Bold text</label>
        <label class="setting-checkbox"><input
          v-model="accessibility.outlineText"
          type="checkbox"
        > Outline text for contrast</label>
        <div class="setting-subsection-heading">
          <strong>{{ t('Colour and motion') }}</strong>
          <small>{{ t('Adjust colour, blur, and movement in this app.') }}</small>
        </div>
        <label class="setting-checkbox"><input
          v-model="accessibility.highContrast"
          type="checkbox"
        > {{ t('Make backgrounds and panels easier to see') }}</label>
        <label class="setting-row"><span><strong>{{ t('Colour filter') }}</strong><small>{{ t('Applies a colour filter to this website only.') }}</small></span><select
          v-model="accessibility.colorFilter"
          :aria-label="t('Colour filter')"
        ><option value="none">{{ t('Use original colours') }}</option><option value="invert">{{ t('Colour inversion') }}</option><option value="grayscale">{{ t('Grayscale') }}</option><option value="low-saturation">{{ t('Reduced saturation') }}</option></select></label>
        <label class="setting-checkbox"><input
          v-model="accessibility.reduceBlur"
          type="checkbox"
        > {{ t('Reduce blur effects') }}</label>
        <label class="setting-checkbox"><input
          v-model="accessibility.removeAnimations"
          type="checkbox"
        > {{ t('Remove animations') }}</label>
        <label class="setting-checkbox"><input
          v-model="accessibility.reduceMotion"
          type="checkbox"
        > {{ t('Reduce movement on the screen') }}</label>
        <div class="setting-row">
          <span><strong>Text-to-speech</strong><small>Use a voice available in this browser.</small></span><v-btn
            class="button button-secondary"
            type="button"
            @click="speakSample"
          >
            {{ t('Test text-to-speech') }}
          </v-btn>
        </div>
        <p>Article drafts, posts, bookmarks, and profile settings are saved locally in this browser. Publishing and scheduling only update local status.</p>
      </details>
      <div class="session-actions">
        <v-btn
          class="button button-secondary"
          type="button"
          @click="setSessionStatus('locked')"
        >
          Lock writing space
        </v-btn>
        <v-btn
          class="button button-secondary"
          type="button"
          @click="setSessionStatus('signed-out')"
        >
          Sign out locally
        </v-btn>
      </div>
    </section>
    <section class="surface-card settings-card browser-storage-card">
      <div class="browser-storage-heading">
        <div>
          <h2>{{ t('Browser storage') }}</h2>
          <p>{{ t('Estimated storage for this site on this device. The browser controls the quota.') }}</p>
        </div>
        <v-btn
          class="button button-secondary"
          type="button"
          :disabled="browserStorageEstimate.status === 'loading'"
          @click="refreshBrowserStorageEstimate"
        >
          {{ t(browserStorageEstimate.status === 'loading' ? 'Checking...' : 'Refresh estimate') }}
        </v-btn>
      </div>
      <div
        v-if="browserStorageEstimate.status === 'ready'"
        class="browser-storage-metrics"
      >
        <div><small>{{ t('Used') }}</small><strong>{{ formatStorageSize(browserStorageEstimate.usage) }}</strong></div>
        <div><small>{{ t('Estimated available') }}</small><strong>{{ formatStorageSize(Math.max(0, browserStorageEstimate.quota - browserStorageEstimate.usage)) }}</strong></div>
        <div><small>{{ t('Estimated quota') }}</small><strong>{{ formatStorageSize(browserStorageEstimate.quota) }}</strong></div>
        <progress
          class="browser-storage-progress"
          max="1"
          :value="browserStorageUsageRatio"
          :aria-label="t('Estimated browser storage used')"
        />
      </div>
      <p
        v-else-if="browserStorageEstimate.status === 'unavailable'"
        class="browser-storage-unavailable"
        role="status"
      >
        {{ t('This browser does not provide a storage estimate.') }}
      </p>
    </section>
    <section class="surface-card settings-card">
      <div class="browser-storage-heading">
        <div>
          <h2>{{ t('Changelog') }}</h2>
          <p>{{ t('See recent updates to this writing and reading workspace.') }}</p>
        </div>
        <v-btn
          class="button button-secondary"
          type="button"
          @click="go('changelog')"
        >
          {{ t('View updates') }}
        </v-btn>
      </div>
    </section>
  </div>

  <div
    v-else-if="page === 'editor'"
    class="page-wrap editor-page"
    :class="{ 'is-focused': focusMode, 'is-one-handed': mobileViewport && oneHandMode, 'is-one-handed-left': oneHandSide === 'left' }"
    :style="oneHandStyle"
  >
    <div class="page-heading page-heading-row">
      <div class="editor-heading-copy">
        <span class="eyebrow">{{ t('Writing workspace') }}</span>
        <h1>{{ t('Article Editor') }}</h1>
        <p>{{ t('Write and edit your article. Your draft is saved in this browser.') }}</p>
      </div>
      <div class="editor-heading-actions">
        <v-btn
          v-if="mobileViewport"
          class="button button-secondary one-hand-toggle"
          type="button"
          :aria-pressed="oneHandMode"
          @click="oneHandMode = !oneHandMode"
        >
          {{ t(oneHandMode ? 'One-hand mode on' : 'One-hand typing') }}
        </v-btn>
        <div
          v-if="mobileViewport && oneHandMode"
          class="one-hand-side-controls"
          role="group"
          :aria-label="t('Toolbar side')"
        >
          <v-btn
            type="button"
            :class="{ selected: oneHandSide === 'left' }"
            :aria-pressed="oneHandSide === 'left'"
            @click="oneHandSide = 'left'"
          >
            {{ t('Left') }}
          </v-btn>
          <v-btn
            type="button"
            :class="{ selected: oneHandSide === 'right' }"
            :aria-pressed="oneHandSide === 'right'"
            @click="oneHandSide = 'right'"
          >
            {{ t('Right') }}
          </v-btn>
        </div>
        <v-btn
          class="button button-secondary editor-manage-button"
          type="button"
          @click="go('articles')"
        >
          {{ t('Manage') }} {{ t('Articles') }}
        </v-btn>
        <v-btn
          class="button button-secondary focus-mode-toggle"
          :class="{ 'is-active': focusMode }"
          type="button"
          :aria-pressed="focusMode"
          :aria-label="t(focusMode ? 'Exit focus mode' : 'Focus mode')"
          @click="focusMode = !focusMode"
        >
          <Minimize2
            v-if="focusMode"
            :size="17"
          />
          <Maximize2
            v-else
            :size="17"
          />
          <span>{{ t(focusMode ? 'Exit focus mode' : 'Focus mode') }}</span>
          <span
            v-if="focusMode"
            class="focus-mode-indicator"
            aria-hidden="true"
          />
        </v-btn>
      </div>
    </div>
    <template v-if="currentArticle">
      <section class="writing-intention-prompt">
        <div class="editor-info-heading">
          <strong>{{ t('Write with good intent') }}</strong>
          <v-btn
            class="editor-info-button"
            type="button"
            :aria-label="t(writingIntentOpen ? 'Hide writing guidance' : 'Show writing guidance')"
            :aria-expanded="writingIntentOpen"
            aria-controls="writing-intention-content"
            :title="t(writingIntentOpen ? 'Hide writing guidance' : 'Show writing guidance')"
            @click="writingIntentOpen = !writingIntentOpen"
          >
            <span aria-hidden="true">i</span>
          </v-btn>
        </div>
        <div
          v-if="writingIntentOpen"
          id="writing-intention-content"
          class="editor-info-content"
        >
          <strong>{{ t('Choose to do good') }}</strong>
          <p>{{ t('Before you begin, consider how this writing could help someone.') }}</p>
        </div>
      </section>
      <section class="editor-review-checklist">
        <div class="editor-info-heading">
          <strong>{{ t('Review before publishing') }} · {{ completedReviewCount }}/{{ reviewItems.length }}</strong>
          <v-btn
            class="editor-info-button"
            type="button"
            :aria-label="t(reviewChecklistOpen ? 'Hide review checklist' : 'Show review checklist')"
            :aria-expanded="reviewChecklistOpen"
            aria-controls="review-checklist-content"
            :title="t(reviewChecklistOpen ? 'Hide review checklist' : 'Show review checklist')"
            @click="reviewChecklistOpen = !reviewChecklistOpen"
          >
            <span aria-hidden="true">i</span>
          </v-btn>
        </div>
        <div
          v-if="reviewChecklistOpen"
          id="review-checklist-content"
          class="editor-info-content"
        >
          <p>{{ t('A quick quality check before you publish locally.') }}</p>
          <label
            v-for="item in reviewItems"
            :key="item.key"
          >
            <input
              type="checkbox"
              :checked="Boolean(reviewChecksByArticle[currentArticle.id]?.[item.key])"
              @change="setReviewCheck(item.key, $event.target.checked)"
            >
            <span>{{ t(item.label) }}</span>
          </label>
        </div>
      </section>
      <section class="surface-card editor-card">
        <div class="editor-status">
          <span class="local-badge">{{ t(currentArticle.status) }}</span><span>{{ wordCount }} {{ t('words') }} · {{ t('Updated:') }} {{ articleDate(currentArticle) }}</span>
        </div>
        <label
          class="visually-hidden"
          for="article-title"
        >{{ t('Article title') }}</label>
        <input
          id="article-title"
          class="article-title-input"
          :value="currentArticle.title"
          :placeholder="t(mobileViewport ? 'Write an article title...' : 'Title')"
          maxlength="200"
          @input="updateArticle(currentArticle.id, { title: $event.target.value })"
        >
        <div
          class="format-toolbar"
          role="toolbar"
          :aria-label="t('Text formatting options')"
        >
          <details
            ref="formatStyleMenuElement"
            class="format-style-menu desktop-format-control"
          >
            <summary
              :aria-label="t('Text style')"
              @mousedown.prevent="saveEditorSelection"
            >
              {{ t('Style') }}
              <ChevronDown
                :size="14"
                aria-hidden="true"
              />
            </summary>
            <div class="format-style-menu-panel">
              <v-btn
                type="button"
                @click="applyBlockStyle('p')"
              >
                {{ t('Normal') }}
              </v-btn>
              <v-btn
                type="button"
                @click="applyBlockStyle('h2')"
              >
                {{ t('Heading') }}
              </v-btn>
              <v-btn
                type="button"
                @click="applyBlockStyle('h3')"
              >
                {{ t('Subheading') }}
              </v-btn>
            </div>
          </details>
          <v-btn
            type="button"
            :aria-label="t('Undo')"
            :title="t('Undo')"
            :disabled="!bodyUndoStack.length"
            @click="undoEditorBody"
          >
            <Undo2 :size="17" />
          </v-btn>
          <v-btn
            type="button"
            :aria-label="t('Redo')"
            :title="t('Redo')"
            :disabled="!bodyRedoStack.length"
            @click="redoEditorBody"
          >
            <Redo2 :size="17" />
          </v-btn>
          <v-btn
            type="button"
            aria-label="Bold"
            @click="applyFormat('bold')"
          >
            <strong>B</strong>
          </v-btn>
          <v-btn
            type="button"
            aria-label="Italic"
            @click="applyFormat('italic')"
          >
            <em>I</em>
          </v-btn>
          <v-btn
            type="button"
            aria-label="Bulleted list"
            @click="applyFormat('insertUnorderedList')"
          >
            • List
          </v-btn>
          <v-btn
            type="button"
            aria-label="Numbered list"
            @click="applyFormat('insertOrderedList')"
          >
            1. List
          </v-btn>
          <v-btn
            type="button"
            aria-label="Quote"
            @click="applyFormat('formatBlock', 'blockquote')"
          >
            Quote
          </v-btn>
          <v-btn
            class="desktop-format-control"
            type="button"
            :aria-label="t('Code block')"
            :title="t('Code block')"
            @mousedown.prevent="saveEditorSelection"
            @click="applyFormat('formatBlock', 'pre')"
          >
            <Braces
              :size="17"
              aria-hidden="true"
            />
          </v-btn>
          <v-btn
            class="desktop-format-control"
            type="button"
            :aria-label="t('Horizontal line')"
            :title="t('Horizontal line')"
            @mousedown.prevent="saveEditorSelection"
            @click="applyFormat('insertHorizontalRule')"
          >
            <Minus
              :size="17"
              aria-hidden="true"
            />
          </v-btn>
          <v-btn
            class="desktop-format-control"
            type="button"
            :aria-label="t('Insert link')"
            :title="t('Insert link')"
            @mousedown.prevent="saveEditorSelection"
            @click="openArticleLinkEditor"
          >
            <Link
              :size="17"
              aria-hidden="true"
            />
          </v-btn>
          <v-btn
            class="desktop-format-control"
            type="button"
            :aria-label="t('Insert image')"
            :title="t('Insert image')"
            @mousedown.prevent="saveEditorSelection"
            @click="openArticleImagePicker"
          >
            <ImagePlus
              :size="17"
              aria-hidden="true"
            />
          </v-btn>
          <form
            v-if="linkEditorOpen"
            class="article-link-editor"
            :aria-label="t('Insert link')"
            @submit.prevent="confirmArticleLink"
          >
            <label for="article-link-url">{{ t('Enter a link URL') }}</label>
            <input
              id="article-link-url"
              ref="linkInput"
              v-model="linkUrl"
              type="text"
              inputmode="url"
              autocomplete="url"
              placeholder="https://example.com"
              required
              @keydown.esc="linkEditorOpen = false"
            >
            <div class="article-link-editor-actions">
              <v-btn
                type="button"
                @click="linkEditorOpen = false"
              >
                {{ t('Cancel') }}
              </v-btn>
              <v-btn
                class="button-primary"
                type="submit"
              >
                {{ t('Insert') }}
              </v-btn>
            </div>
          </form>
        </div>
        <div class="article-body-editing-area">
          <div
            id="article-body-editor"
            ref="editorElement"
            class="article-body-editor"
            contenteditable="true"
            role="textbox"
            :aria-label="t('Article body')"
            :aria-autocomplete="mobileViewport ? null : 'list'"
            :aria-expanded="!mobileViewport && mentionPickerOpen"
            :aria-controls="mentionPickerOpen ? 'article-mention-options' : null"
            :aria-activedescendant="mentionPickerOpen ? `article-mention-option-${mentionActiveIndex}` : null"
            aria-multiline="true"
            :data-placeholder="t(mobileViewport ? 'Start writing your article here...' : 'Write here. You can also include @mentions.')"
            @input="onArticleBodyInput"
            @keydown="onArticleBodyKeydown"
          />
          <div
            v-if="mentionPickerOpen && mentionCandidates.length"
            id="article-mention-options"
            class="article-mention-picker"
            role="listbox"
            :aria-label="t('Mention suggestions')"
            :style="mentionPickerPosition"
          >
            <v-btn
              v-for="(candidate, index) in mentionCandidates"
              :id="`article-mention-option-${index}`"
              :key="candidate"
              type="button"
              role="option"
              :aria-selected="index === mentionActiveIndex"
              @mousedown.prevent
              @click="selectMention(candidate)"
            >
              @{{ candidate }}
            </v-btn>
          </div>
          <input
            ref="articleImageInput"
            type="file"
            accept="image/png,image/jpeg,image/gif,image/webp"
            hidden
            @change="handleArticleImage"
          >
        </div>
        <ReadAloudControls
          :text="readAloudText"
          :language="language"
          :labels="readAloudLabels"
        />
        <div class="editor-actions">
          <div class="editor-action-group editor-action-secondary">
            <v-btn
              class="button button-secondary"
              type="button"
              @click="openDialog('preview')"
            >
              Preview
            </v-btn>
            <v-btn
              class="button button-secondary"
              type="button"
              @click="go('seo', currentArticle.id)"
            >
              SEO settings
            </v-btn>
            <v-btn
              class="button button-secondary"
              type="button"
              @click="copyArticle(currentArticle)"
            >
              <Copy :size="16" /> Copy
            </v-btn>
            <v-btn
              class="button button-secondary"
              type="button"
              @click="downloadArticle(currentArticle)"
            >
              Download .txt
            </v-btn>
          </div>
          <div class="editor-action-group editor-action-primary">
            <v-btn
              class="button button-secondary"
              type="button"
              @click="changePost(currentArticle.id, 'schedule')"
            >
              <Clock3 :size="16" /> Schedule
            </v-btn>
            <v-btn
              class="button button-primary"
              type="button"
              @click="changePost(currentArticle.id, 'publish')"
            >
              <Send :size="16" /> Publish locally
            </v-btn>
          </div>
        </div>
        <div class="highlight-tools">
          <h2>Save a highlight</h2>
          <div
            v-if="!highlights.length"
            class="highlight-new-row"
          >
            <v-btn
              class="text-button"
              type="button"
              @click="startHighlightCollection"
            >
              <Plus :size="16" /> Create a collection
            </v-btn>
          </div>
          <div
            v-else
            class="highlight-new-row"
          >
            <select
              v-model="selectedCollectionId"
              aria-label="Highlight collection"
            >
              <option
                v-for="collection in highlights"
                :key="collection.id"
                :value="collection.id"
              >
                {{ collection.title }}
              </option>
            </select>
            <input
              v-model="highlightText"
              placeholder="Paste text to save"
            >
            <v-btn
              class="button button-secondary"
              type="button"
              :disabled="!highlightText.trim()"
              @click="saveHighlight"
            >
              Save
            </v-btn>
            <v-btn
              class="text-button"
              type="button"
              @click="startHighlightCollection"
            >
              <Plus :size="16" /> New collection
            </v-btn>
          </div>
        </div>
      </section>
    </template>
    <section
      v-else
      class="surface-card empty-state"
    >
      <h2>No article is open</h2><v-btn
        class="button button-primary"
        type="button"
        @click="addArticle"
      >
        Create new article
      </v-btn>
    </section>
  </div>

  <div
    v-else-if="page === 'articles' || page === 'bookmarks' || page === 'archive'"
    class="page-wrap"
  >
    <div class="page-heading page-heading-row">
      <div><span class="eyebrow">Your writing</span><h1>{{ page === 'archive' ? 'Archive' : page === 'bookmarks' ? 'Bookmarks' : 'Articles' }}</h1><p>{{ page === 'archive' ? 'Restore articles or permanently discard a draft.' : page === 'bookmarks' ? 'Your saved articles.' : 'Manage drafts and locally published articles.' }}</p></div>
      <v-btn
        v-if="page === 'articles'"
        class="button button-primary"
        type="button"
        @click="addArticle"
      >
        <FilePlus2 :size="16" /> New article
      </v-btn>
    </div>
    <div
      v-if="page === 'articles'"
      class="filter-tabs"
      role="group"
      aria-label="Filter articles"
    >
      <v-btn
        v-for="filter in ['all', 'draft', 'scheduled', 'published']"
        :key="filter"
        type="button"
        :class="{ selected: articleFilter === filter }"
        @click="articleFilter = filter"
      >
        {{ filter === 'all' ? 'All' : filter }}
      </v-btn>
    </div>
    <div class="article-list">
      <article
        v-for="(article, articleIndex) in visibleArticles"
        :key="article.id"
        class="article-list-card surface-card"
      >
        <v-btn
          class="article-list-main"
          type="button"
          height="auto"
          @click="openArticle(article)"
        >
          <span class="article-card-title-row">
            <span class="article-card-number">{{ String(articleIndex + 1).padStart(2, '0') }}</span>
            <span class="article-list-title">{{ getArticleTitle(article) }}</span>
          </span>
          <span class="article-list-excerpt">{{ getArticleExcerpt(article.body) || 'Article body has not been added yet.' }}</span>
          <span class="article-list-meta">{{ t(article.status) }}</span>
          <span class="article-list-date">
            <CalendarDays
              :size="14"
              aria-hidden="true"
            />
            <time :datetime="article.scheduledAt || article.updatedAt">
              {{ articleDate(article, article.scheduledAt || article.updatedAt) }}
            </time>
          </span>
        </v-btn>
        <div class="article-list-actions">
          <v-btn
            class="icon-button"
            type="button"
            :aria-label="bookmarkedIds.includes(article.id) ? 'Remove bookmark' : 'Bookmark article'"
            @click="toggleBookmark(article.id)"
          >
            <Bookmark
              :size="17"
              :fill="bookmarkedIds.includes(article.id) ? 'currentColor' : 'none'"
            />
          </v-btn>
          <v-btn
            class="icon-button"
            type="button"
            :aria-label="shortcutIds.includes(article.id) ? 'Remove from Home Shortcuts' : 'Add to Home Shortcuts'"
            @click="toggleShortcut(article.id)"
          >
            <House
              :size="17"
              :fill="shortcutIds.includes(article.id) ? 'currentColor' : 'none'"
            />
          </v-btn>
          <v-btn
            v-if="page !== 'archive'"
            class="icon-button"
            type="button"
            :aria-label="article.pinned ? 'Unpin article' : 'Pin article'"
            @click="togglePin(article)"
          >
            <Pin
              :size="17"
              :fill="article.pinned ? 'currentColor' : 'none'"
            />
          </v-btn>
          <v-btn
            v-if="page === 'archive'"
            class="icon-button"
            type="button"
            aria-label="Restore article"
            @click="changePost(article.id, 'restore')"
          >
            <RotateCcw :size="17" />
          </v-btn>
          <v-btn
            v-else
            class="icon-button"
            type="button"
            aria-label="Archive article"
            @click="changePost(article.id, 'archive')"
          >
            <Archive :size="17" />
          </v-btn>
          <v-btn
            v-if="article.status === 'draft'"
            class="icon-button danger-icon"
            type="button"
            aria-label="Discard draft"
            @click="changePost(article.id, 'discard')"
          >
            <Trash2 :size="17" />
          </v-btn>
        </div>
      </article>
      <p
        v-if="!visibleArticles.length"
        class="empty-state"
      >
        No articles in this category.
      </p>
    </div>
  </div>

  <div
    v-else-if="page === 'seo'"
    class="page-wrap narrow-page"
  >
    <div class="page-heading">
      <span class="eyebrow">Article settings</span><h1>SEO Settings</h1><p>This local preview is not sent to search engines.</p>
    </div>
    <section
      v-if="currentArticle"
      class="surface-card settings-card"
    >
      <label class="field-label">SEO title<input
        :value="currentArticle.seoTitle"
        maxlength="70"
        placeholder="Search title for this article"
        @input="updateArticle(currentArticle.id, { seoTitle: $event.target.value })"
      ></label>
      <label class="field-label">SEO description<textarea
        :value="currentArticle.seoDescription"
        maxlength="180"
        rows="3"
        placeholder="Short search description"
        @input="updateArticle(currentArticle.id, { seoDescription: $event.target.value })"
      /></label>
      <label class="field-label">URL slug<input
        :value="currentArticle.slug"
        maxlength="100"
        placeholder="article-url"
        @input="updateArticle(currentArticle.id, { slug: $event.target.value })"
      ></label>
      <div class="seo-preview">
        <small>Local search preview</small><strong>{{ currentArticle.seoTitle || getArticleTitle(currentArticle) }}</strong><span>{{ currentArticle.seoDescription || articleBodyText }}</span>
      </div>
      <v-btn
        class="button button-primary"
        type="button"
        @click="go('editor', currentArticle.id)"
      >
        Back to editor
      </v-btn>
    </section>
    <p
      v-else
      class="empty-state"
    >
      Create an article before editing SEO settings.
    </p>
  </div>

  <div
    v-else-if="page === 'published'"
    class="page-wrap narrow-page"
  >
    <div class="page-heading">
      <span class="eyebrow">Local status</span><h1>Published Post</h1><p>Publishing in this app only updates the status stored in this browser.</p>
    </div>
    <article
      v-if="currentArticle"
      class="surface-card published-card"
    >
      <span class="local-badge">{{ currentArticle.status }}</span>
      <h2>{{ getArticleTitle(currentArticle) }}</h2>
      <div
        class="rich-content"
        v-html="formattedBody"
      />
      <div class="editor-actions">
        <v-btn
          class="button button-secondary"
          type="button"
          @click="openArticle(currentArticle)"
        >
          Edit
        </v-btn><v-btn
          class="button button-secondary"
          type="button"
          @click="copyArticle(currentArticle)"
        >
          Copy text
        </v-btn><v-btn
          class="button button-primary"
          type="button"
          @click="printArticle(currentArticle)"
        >
          Save as PDF
        </v-btn>
      </div>
    </article>
    <p
      v-else
      class="empty-state"
    >
      No article is available.
    </p>
  </div>

  <div
    v-else-if="page === 'external-ai-tools'"
    class="page-wrap narrow-page external-ai-page"
  >
    <div class="page-heading">
      <span class="eyebrow">{{ t('One prompt, three AI apps') }}</span>
      <h1>{{ t('Multi-AI Search') }}</h1>
    </div>
    <section
      class="surface-card external-ai-prompt-card"
      aria-labelledby="external-ai-prompt-heading"
    >
      <div class="external-ai-prompt-heading">
        <h2 id="external-ai-prompt-heading">
          {{ t('Your prompt') }}
        </h2>
        <span
          class="external-ai-saved-state"
          :class="{ 'has-error': externalAiPromptStorageError }"
          aria-live="polite"
        >
          {{ externalAiPromptStorageError ? t('Could not save') : t('Saved in this browser') }}
        </span>
      </div>
      <p class="external-ai-intro">
        {{ t('Send a prompt and optional image to Gemini, ChatGPT and Meta AI. With the browser helper enabled, the image is handed off automatically; otherwise the prompt is copied and you can attach the image manually.') }}
      </p>
      <label
        class="visually-hidden"
        for="external-ai-prompt"
      >
        {{ t('Write your prompt') }}
      </label>
      <textarea
        id="external-ai-prompt"
        v-model="externalAiPrompt"
        class="external-ai-prompt-input"
        :placeholder="t('What would you like to ask?')"
        rows="4"
        @keydown="handleExternalAiPromptKeydown"
      />
      <div class="external-ai-image-actions">
        <label class="button button-secondary external-ai-image-label">
          <ImagePlus :size="16" />
          {{ t('Attach image') }}
          <input
            type="file"
            accept="image/*"
            @change="handleExternalAiImage"
          >
        </label>
        <span class="external-ai-image-note">{{ t('The image stays on this device until you submit the handoff.') }}</span>
      </div>
      <div
        v-if="externalAiImage"
        class="external-ai-image-preview"
      >
        <img
          :src="externalAiImage.dataUrl"
          alt=""
        >
        <span>{{ externalAiImage.name }}</span>
        <v-btn
          class="icon-button"
          type="button"
          :aria-label="t('Remove image')"
          @click="externalAiImage = null"
        >
          <X :size="16" />
        </v-btn>
      </div>
      <label
        v-if="externalAiImage"
        class="external-ai-image-helper-option"
      >
        <input
          v-model="externalAiImageHelperEnabled"
          type="checkbox"
        >
        {{ t('I have the browser helper installed; include the image in the handoff.') }}
      </label>
      <p
        v-if="externalAiImageError"
        class="external-ai-image-error"
        role="alert"
      >
        {{ t(externalAiImageError) }}
      </p>
      <div class="external-ai-prompt-footer">
        <span class="external-ai-prompt-hint">{{ t('Enter opens AI tools and copies your prompt. Shift+Enter adds a line.') }}</span>
        <span class="external-ai-character-count">{{ externalAiPrompt.length.toLocaleString() }}</span>
      </div>
      <div class="external-ai-main-actions">
        <div class="external-ai-secondary-actions">
          <v-btn
            class="button button-secondary ai-hover-button"
            type="button"
            @click="copyExternalAiPrompt"
          >
            <Copy :size="16" />
            {{ t('Copy prompt') }}
          </v-btn>
          <v-btn
            class="text-button"
            type="button"
            :disabled="!externalAiPrompt"
            @click="externalAiPrompt = ''"
          >
            {{ t('Clear prompt') }}
          </v-btn>
        </div>
        <v-btn
          class="button button-primary external-ai-search-button ai-hover-button"
          type="button"
          :disabled="externalAiPromptSearching || !externalAiPrompt.trim()"
          :aria-label="t(externalAiPromptSearching ? (mobileViewport ? 'Opening AI...' : 'Opening 3 AIs...') : (mobileViewport ? 'Choose an AI' : 'Send to all 3 AIs'))"
          :aria-busy="externalAiPromptSearching"
          @click="openPromptInAllAiTools"
        >
          <template v-if="externalAiPromptSearching">
            {{ t(mobileViewport ? 'Opening AI...' : 'Opening 3 AIs...') }}
            <LoadingDots />
          </template>
          <template v-else>
            <Search :size="16" />
            {{ t(mobileViewport ? 'Choose an AI' : 'Send to all 3 AIs') }}
          </template>
        </v-btn>
      </div>
    </section>
    <AiProviderPicker
      v-if="externalAiProviderPickerOpen"
      :providers="externalAiProviders"
      :title="t('Which AI would you like to use?')"
      :description="t('Choose one AI to open. Your prompt will be copied for you.')"
      :cancel-label="t('Cancel')"
      @select="openPromptWithProvider"
      @cancel="externalAiProviderPickerOpen = false"
    />
    <section
      class="external-ai-provider-grid"
      :aria-label="t('Choose an AI service')"
    >
      <article
        v-for="provider in externalAiProviders"
        :key="provider.name"
        class="surface-card external-ai-provider-card"
      >
        <span
          class="external-ai-provider-icon"
          aria-hidden="true"
        >
          <Sparkles :size="19" />
        </span>
        <h2>{{ provider.name }}</h2>
        <p>{{ t('Open in a new tab.') }}</p>
        <v-btn
          class="button button-secondary ai-hover-button"
          type="button"
          @click="openExternalAiTools([provider])"
        >
          <ExternalLink :size="16" />
          {{ t('Open') }}
        </v-btn>
      </article>
    </section>
  </div>

  <div
    v-else
    class="page-wrap narrow-page"
  >
    <section class="surface-card empty-state">
      <h1>Page not found</h1><v-btn
        class="button button-primary"
        type="button"
        @click="go('compose')"
      >
        Back to home
      </v-btn>
    </section>
  </div>

  <div
    v-if="postDialogOpen"
    class="dialog-backdrop"
    @click.self="closePostDialog"
  >
    <section
      class="app-dialog surface-card post-create-dialog"
      :class="{ 'is-post-saving': postSaving }"
      role="dialog"
      aria-modal="true"
      aria-labelledby="post-dialog-title"
      :aria-busy="postSaving"
      tabindex="-1"
    >
      <div class="post-modal-heading">
        <h2 id="post-dialog-title">
          {{ t(editingPost ? 'Edit post' : 'Create post') }}
        </h2>
        <v-btn
          class="icon-button"
          type="button"
          :aria-label="t('Close dialog')"
          :disabled="postSaving || savingPostSummary"
          @click="closePostDialog"
        >
          <X :size="18" />
        </v-btn>
      </div>
      <div class="post-modal-author">
        <ProfileAvatar
          :profile="workspace.profile"
          size="small"
        />
        <strong>{{ profileName }}</strong>
      </div>
      <textarea
        ref="postTextArea"
        :value="activePostText"
        class="post-modal-textarea"
        rows="5"
        :placeholder="composerPlaceholder"
        :aria-label="t('Write your post')"
        :disabled="postSaving"
        @input="updateActivePostText"
      />
      <v-btn
        v-if="!editingPost"
        class="button button-secondary post-summary-trigger"
        type="button"
        :disabled="postSaving || savingPostSummary || !postText.trim()"
        @click="summarizePostDraft"
      >
        <Sparkles
          :size="17"
          aria-hidden="true"
        />
        {{ t('Summarize locally') }}
      </v-btn>
      <section
        v-if="postSummary"
        class="post-summary-preview"
        aria-labelledby="post-summary-title"
        :aria-busy="savingPostSummary"
      >
        <h3 id="post-summary-title">
          {{ t('Local summary preview') }}
        </h3>
        <p>{{ postSummary }}</p>
        <small>{{ t('This extractive summary selects key sentences on this device. It is not AI and does not send your writing online.') }}</small>
        <div
          v-if="savingPostSummary"
          class="post-progress"
          role="status"
          aria-live="polite"
        >
          <LoadingDots />
          <span>{{ t('Posting...') }}</span>
        </div>
        <div class="post-summary-actions">
          <v-btn
            class="button button-secondary"
            type="button"
            :disabled="savingPostSummary"
            @click="savePostSummaryAsDraft"
          >
            {{ t('Save as draft') }}
          </v-btn>
          <v-btn
            class="button button-primary"
            type="button"
            :disabled="savingPostSummary"
            @click="savePostSummaryAsPost"
          >
            {{ t(savingPostSummary ? 'Saving summary...' : 'Save as new post') }}
          </v-btn>
          <v-btn
            class="text-button"
            type="button"
            :disabled="savingPostSummary"
            @click="discardPostSummary"
          >
            {{ t('Cancel') }}
          </v-btn>
        </div>
      </section>
      <p
        v-if="postDraftStorageError"
        class="post-local-note"
        role="alert"
      >
        {{ t('Could not save your post draft in this browser.') }}
      </p>
      <p
        v-else
        class="post-local-note"
        aria-live="polite"
      >
        {{ t(editingPost ? 'Post changes will be saved when you choose Save changes.' : 'Your post draft is saved as you type.') }}
      </p>
      <div
        v-if="activePostImage"
        class="selected-image post-modal-image"
      >
        <img
          :src="activePostImage.src"
          :alt="activePostImage.name || t('Post image')"
        >
        <v-btn
          class="icon-button"
          type="button"
          :aria-label="t('Remove image')"
          :disabled="postSaving"
          @click="editingPost ? postEditImage = null : postImage = null"
        >
          <X :size="16" />
        </v-btn>
      </div>
      <div
        v-if="postSaving"
        class="post-progress"
        role="status"
        aria-live="polite"
      >
        <LoadingDots />
        <span>{{ t('Posting...') }}</span>
      </div>
      <div class="post-add-toolbar">
        <strong>{{ t('Add to your post') }}</strong>
        <div class="post-add-actions">
          <v-btn
            class="icon-button post-add-photo"
            type="button"
            :aria-label="t('Add an image')"
            :disabled="postSaving"
            @click="imageInput?.click()"
          >
            <ImagePlus :size="20" />
          </v-btn>
          <v-btn
            class="icon-button post-add-mic"
            type="button"
            :aria-label="t(dictating ? 'Stop dictation' : 'Voice dictation')"
            :aria-pressed="dictating"
            :disabled="postSaving"
            @click="toggleDictation"
          >
            <Mic :size="20" />
          </v-btn>
          <v-btn
            class="icon-button post-add-emoji"
            type="button"
            :aria-label="t('Add an emoji')"
            :aria-expanded="emojiPickerOpen"
            :disabled="postSaving"
            @click="emojiPickerOpen = !emojiPickerOpen"
          >
            <Smile :size="20" />
          </v-btn>
        </div>
      </div>
      <div
        v-if="emojiPickerOpen"
        class="post-emoji-picker"
        role="group"
        :aria-label="t('Choose an emoji')"
      >
        <v-btn
          v-for="emoji in postEmojis"
          :key="emoji"
          class="post-emoji-option"
          type="button"
          :aria-label="emoji"
          @click="insertPostEmoji(emoji)"
        >
          {{ emoji }}
        </v-btn>
      </div>
      <v-btn
        class="button button-primary post-submit-button"
        type="button"
        :disabled="postSaving || savingPostSummary || (!postText.trim() && !postImage)"
        @click="submitPost"
      >
        {{ t(editingPost ? 'Save changes' : 'Post') }}
      </v-btn>
      <p class="post-local-note">
        {{ t('This creates a local post in this browser only.') }}
      </p>
      <input
        ref="imageInput"
        class="visually-hidden"
        type="file"
        accept="image/png,image/jpeg,image/gif,image/webp"
        @change="handlePostImage"
      >
    </section>
  </div>

  <div
    v-if="highlightManagerView === 'list'"
    class="dialog-backdrop"
    @click.self="closeHighlightManager"
  >
    <section
      class="app-dialog surface-card highlight-manager-dialog"
      role="dialog"
      aria-modal="true"
      aria-labelledby="highlight-manager-title"
    >
      <div class="dialog-title-row">
        <h2 id="highlight-manager-title">
          {{ t('Edit highlights') }}
        </h2>
        <v-btn
          class="icon-button"
          type="button"
          :aria-label="t('Close dialog')"
          @click="closeHighlightManager"
        >
          <X :size="18" />
        </v-btn>
      </div>
      <v-btn
        class="button button-primary highlight-add-button"
        type="button"
        @click="startHighlightCollection"
      >
        <Plus :size="17" /> {{ t('Add new') }}
      </v-btn>
      <div
        v-if="highlights.length"
        class="highlight-manager-list"
      >
        <div
          v-for="collection in highlights"
          :key="collection.id"
          class="highlight-manager-item"
        >
          <v-btn
            class="highlight-manager-item-preview"
            type="button"
            @click="previewHighlightCollection(collection)"
          >
            <img
              v-if="collection.items[0]?.src"
              :src="collection.items[0].src"
              :alt="collection.items[0].name || t('Highlight image')"
            >
            <span
              v-else
              class="highlight-manager-placeholder"
              aria-hidden="true"
            >
              <ImagePlus :size="20" />
            </span>
            <span class="highlight-manager-item-copy">
              <strong>{{ collection.title }}</strong>
              <small>{{ collection.items.length }} {{ t('Photos') }} · {{ (collection.articleHighlights || []).length }} {{ t('Saved quotes') }}</small>
            </span>
            <ChevronRight
              :size="18"
              aria-hidden="true"
            />
          </v-btn>
          <v-btn
            class="button button-secondary highlight-manager-edit"
            type="button"
            @click="editHighlightCollection(collection)"
          >
            {{ t('Edit') }}
          </v-btn>
        </div>
      </div>
      <p
        v-else
        class="empty-state highlight-manager-empty"
      >
        {{ t('No highlights yet') }}
      </p>
    </section>
  </div>

  <div
    v-if="highlightManagerView === 'preview' && highlightPreview"
    class="dialog-backdrop"
    @click.self="closeHighlightManager"
  >
    <section
      class="app-dialog surface-card highlight-preview-dialog"
      role="dialog"
      aria-modal="true"
      aria-labelledby="highlight-preview-title"
    >
      <div class="dialog-title-row">
        <h2 id="highlight-preview-title">
          {{ highlightPreview.title }}
        </h2>
        <v-btn
          class="icon-button"
          type="button"
          :aria-label="t('Close dialog')"
          @click="closeHighlightManager"
        >
          <X :size="18" />
        </v-btn>
      </div>
      <p class="highlight-preview-hint">
        {{ t('Preview') }}
      </p>
      <div
        v-if="highlightPreview.items.length"
        class="highlight-carousel"
        role="group"
        :aria-label="t('Highlight photos')"
        tabindex="0"
        @keydown.left.prevent="moveHighlightPreviewPhoto(-1)"
        @keydown.right.prevent="moveHighlightPreviewPhoto(1)"
        @touchstart.passive="handleHighlightPreviewTouchStart"
        @touchend.passive="handleHighlightPreviewTouchEnd"
      >
        <figure
          class="highlight-carousel-slide"
          role="group"
          :aria-label="`${highlightPreviewIndex + 1} / ${highlightPreview.items.length}`"
        >
          <img
            :src="highlightPreview.items[highlightPreviewIndex].src"
            :alt="highlightPreview.items[highlightPreviewIndex].name || t('Highlight image')"
          >
          <figcaption v-if="highlightPreview.items[highlightPreviewIndex].name">
            {{ highlightPreview.items[highlightPreviewIndex].name }}
          </figcaption>
        </figure>
        <div class="highlight-carousel-controls">
          <v-btn
            v-if="highlightPreview.items.length > 1"
            class="highlight-carousel-button highlight-carousel-previous"
            type="button"
            :aria-label="t('Previous photo')"
            :disabled="highlightPreviewIndex === 0"
            @click="moveHighlightPreviewPhoto(-1)"
          >
            <ChevronLeft
              :size="20"
              aria-hidden="true"
            />
          </v-btn>
          <div class="highlight-carousel-control-center">
            <div
              v-if="highlightPreview.items.length > 1"
              class="highlight-carousel-indicators"
              role="group"
              :aria-label="t('Choose photo')"
            >
              <v-btn
                v-for="(image, index) in highlightPreview.items"
                :key="image.id"
                class="highlight-carousel-indicator"
                :class="{ 'is-active': index === highlightPreviewIndex }"
                type="button"
                :aria-label="`${t('Show photo')} ${index + 1}`"
                :aria-pressed="index === highlightPreviewIndex"
                @click="selectHighlightPreviewPhoto(index)"
              />
            </div>
            <span
              class="highlight-carousel-count"
              aria-live="polite"
            >
              {{ highlightPreviewIndex + 1 }} / {{ highlightPreview.items.length }}
            </span>
          </div>
          <v-btn
            v-if="highlightPreview.items.length > 1"
            class="highlight-carousel-button highlight-carousel-next"
            type="button"
            :aria-label="t('Next photo')"
            :disabled="highlightPreviewIndex === highlightPreview.items.length - 1"
            @click="moveHighlightPreviewPhoto(1)"
          >
            <ChevronRight
              :size="20"
              aria-hidden="true"
            />
          </v-btn>
        </div>
      </div>
      <blockquote
        v-for="quote in highlightPreview.articleHighlights || []"
        :key="quote.id"
        class="highlight-preview-quote"
      >
        <p>{{ quote.text }}</p><cite>{{ quote.articleTitle }}</cite>
      </blockquote>
      <div class="dialog-actions">
        <v-btn
          class="button button-secondary"
          type="button"
          @click="openHighlightManager"
        >
          {{ t('Back') }}
        </v-btn>
        <v-btn
          class="button button-primary"
          type="button"
          @click="editHighlightCollection(highlightPreview)"
        >
          {{ t('Edit') }}
        </v-btn>
      </div>
    </section>
  </div>

  <div
    v-if="highlightManagerView === 'editor' && highlightDraft"
    class="dialog-backdrop"
    @click.self="closeHighlightManager"
  >
    <section
      class="app-dialog surface-card highlight-editor-dialog"
      role="dialog"
      aria-modal="true"
      aria-labelledby="highlight-editor-title"
    >
      <div class="highlight-editor-heading">
        <v-btn
          class="icon-button"
          type="button"
          :aria-label="t('Back to highlights')"
          :disabled="highlightPhotosLoading"
          @click="returnToHighlightList"
        >
          <ChevronLeft :size="19" />
        </v-btn>
        <h2 id="highlight-editor-title">
          {{ t(highlights.some((item) => item.id === highlightDraft.id) ? 'Edit highlight collection' : 'Create a highlight') }}
        </h2>
        <v-btn
          class="icon-button"
          type="button"
          :aria-label="t('Close dialog')"
          :disabled="highlightPhotosLoading"
          @click="closeHighlightManager"
        >
          <X :size="18" />
        </v-btn>
      </div>
      <div class="highlight-cover-field">
        <strong>{{ t('Cover') }}</strong>
        <img
          v-if="highlightDraft.items[0]?.src"
          class="highlight-editor-cover"
          :src="highlightDraft.items[0].src"
          :alt="highlightDraft.items[0].name || t('Highlight image')"
        >
        <v-btn
          v-else
          class="highlight-editor-cover highlight-editor-cover-empty"
          type="button"
          :disabled="highlightPhotosLoading"
          @click="highlightImageInput?.click()"
        >
          <ImagePlus :size="20" />
          {{ t('Add photos') }}
        </v-btn>
      </div>
      <label class="highlight-title-field">
        <span>{{ t('Title') }}</span>
        <input
          v-model="highlightDraft.title"
          type="text"
          maxlength="80"
          :placeholder="t('Highlight title')"
          :disabled="highlightPhotosLoading"
        >
      </label>
      <div class="highlight-photo-heading">
        <strong>{{ t('Photos') }} ({{ highlightDraft.items.length }}/8)</strong>
        <v-btn
          class="button button-secondary"
          type="button"
          :disabled="highlightPhotosLoading || highlightDraft.items.length >= 8"
          @click="highlightImageInput?.click()"
        >
          <Plus :size="16" /> {{ t('Add more') }}
        </v-btn>
      </div>
      <div
        v-if="highlightDraft.items.length"
        class="highlight-editor-photos"
      >
        <div
          v-for="image in highlightDraft.items"
          :key="image.id"
          class="highlight-editor-photo"
        >
          <img
            :src="image.src"
            :alt="image.name || t('Highlight image')"
          >
          <v-btn
            class="icon-button"
            type="button"
            :aria-label="`${t('Remove image')}: ${image.name || t('Highlight image')}`"
            :disabled="highlightPhotosLoading"
            @click="removeHighlightPhoto(image.id)"
          >
            <X :size="16" />
          </v-btn>
        </div>
      </div>
      <p
        v-if="highlightPhotosLoading"
        class="highlight-photo-loading"
        role="status"
      >
        <LoadingDots /> {{ t('Reading photos...') }}
      </p>
      <input
        ref="highlightImageInput"
        class="visually-hidden"
        type="file"
        accept="image/png,image/jpeg,image/gif,image/webp"
        multiple
        @change="handleHighlightPhotos"
      >
      <div class="dialog-actions">
        <v-btn
          class="button button-secondary"
          type="button"
          :disabled="highlightPhotosLoading"
          @click="returnToHighlightList"
        >
          {{ t('Cancel') }}
        </v-btn>
        <v-btn
          class="button button-primary"
          type="button"
          :disabled="highlightPhotosLoading || !highlightDraft.title.trim() || (!highlightDraft.items.length && !highlightDraft.articleHighlights.length)"
          @click="saveHighlightCollection"
        >
          {{ t('Save') }}
        </v-btn>
      </div>
    </section>
  </div>

  <div
    v-if="dialog"
    class="dialog-backdrop"
    @click.self="closeDialog"
  >
    <section
      class="app-dialog surface-card"
      role="dialog"
      aria-modal="true"
      :aria-labelledby="`dialog-${dialog.type}-title`"
    >
      <div class="dialog-title-row">
        <h2 :id="`dialog-${dialog.type}-title`">
          {{ dialog.type === 'preview' ? 'Article preview' : dialog.type === 'discard' ? 'Discard draft?' : dialog.type === 'schedule' ? 'Schedule article' : 'Publish locally?' }}
        </h2><v-btn
          class="icon-button"
          type="button"
          aria-label="Close dialog"
          @click="closeDialog"
        >
          <X :size="18" />
        </v-btn>
      </div>
      <template v-if="selectedArticle">
        <template v-if="dialog.type === 'preview'">
          <h3>{{ getArticleTitle(selectedArticle) }}</h3><div
            class="rich-content"
            v-html="richTextToHtml(selectedArticle.body)"
          /><p class="dialog-note">
            Preview only. Your article remains saved in this browser.
          </p>
          <div class="dialog-actions">
            <v-btn
              class="button button-secondary"
              type="button"
              @click="closeDialog"
            >
              Close
            </v-btn><v-btn
              class="button button-primary"
              type="button"
              @click="closeDialog(); openArticle(selectedArticle)"
            >
              Edit article
            </v-btn>
          </div>
        </template>
        <template v-else-if="dialog.type === 'discard'">
          <p>Discard “{{ getArticleTitle(selectedArticle) }}”? This removes the draft from this browser.</p>
          <div class="dialog-actions">
            <v-btn
              class="button button-secondary"
              type="button"
              @click="closeDialog"
            >
              Cancel
            </v-btn><v-btn
              class="button button-danger"
              type="button"
              @click="resolveDialog"
            >
              Discard draft
            </v-btn>
          </div>
        </template>
        <template v-else-if="dialog.type === 'schedule'">
          <p>Choose a future time. Scheduling is stored locally and will not publish automatically.</p>
          <label class="field-label">Date and time<input
            v-model="scheduledAt"
            type="datetime-local"
          ></label>
          <div class="dialog-actions">
            <v-btn
              class="button button-secondary"
              type="button"
              @click="closeDialog"
            >
              Cancel
            </v-btn><v-btn
              class="button button-primary"
              type="button"
              @click="resolveDialog"
            >
              Save schedule
            </v-btn>
          </div>
        </template>
        <template v-else>
          <p>Save “{{ getArticleTitle(selectedArticle) }}” as published in this browser? This does not publish to a website or social network.</p>
          <div class="dialog-actions">
            <v-btn
              class="button button-secondary"
              type="button"
              @click="closeDialog"
            >
              Cancel
            </v-btn><v-btn
              class="button button-primary"
              type="button"
              @click="resolveDialog"
            >
              <Check :size="16" /> Publish locally
            </v-btn>
          </div>
        </template>
      </template>
    </section>
  </div>

  <div
    v-if="message"
    class="inline-toast"
    :class="`is-${messageTone}`"
    role="status"
  >
    {{ message }}
  </div>
</template>
