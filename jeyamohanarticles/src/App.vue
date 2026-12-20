<script setup>
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { RouterLink, RouterView, useRoute, useRouter } from 'vue-router'
import {
  Archive,
  Bookmark,
  Check,
  ChevronLeft,
  Copy,
  Download,
  ExternalLink,
  FileText,
  House,
  Info,
  Menu,
  MessageSquare,
  Moon,
  PenLine,
  Search,
  Settings,
  Sun,
  UserRound,
  X,
  Wifi,
} from 'lucide-vue-next'
import { useWorkspace } from './stores/workspace.js'
import { getWorkspaceRecoveryData } from './services/articleStorage.js'
import { requestPersistentBrowserStorage } from './services/browserStorage.js'
import { runNetworkSpeedTest } from './services/networkSpeedTest.js'
import { recordDeviceVisit } from './services/deviceVisitHistory.js'
import { startDailyRefresh, stopDailyRefresh } from './services/dailyRefreshScheduler.js'
import { translate } from './i18n.js'
import GoogleAiSearch from './components/common/GoogleAiSearch.vue'
import ProfileAvatar from './components/common/ProfileAvatar.vue'
import ButterflyIcon from './components/common/ButterflyIcon.vue'
import ButterflyFlight from './components/common/ButterflyFlight.vue'
import DailyBriefing from './components/common/DailyBriefing.vue'
import LockDoorIllustration from './components/common/LockDoorIllustration.vue'
import { APP_LANGUAGES } from './utils/languages.js'
import { userFacingError } from './utils/userFacingError.js'

const route = useRoute()
const router = useRouter()
const {
  workspace,
  posts,
  saveStatus,
  theme,
  language,
  navLayoutSize,
  navIconShape,
  navLabelMode,
  recoveryState,
  sessionStatus,
  setSessionStatus,
  workspaceReady,
} = useWorkspace()
const WRITING_SPACE_PIN = '1234'
const IDLE_LOCK_DURATION_MS = 90_000
const autoLocked = ref(false)
const unlockPin = ref('')
const unlockError = ref('')
const isUnlocking = ref(false)
const securityCodeLabels = [
  { name: 'PIN', emoji: '🔑' },
  { name: 'PIN NUMBER', emoji: '🔐' },
  { name: 'CVC', emoji: '💳' },
  { name: 'OTP', emoji: '📲' },
]
const currentTime = ref(new Date())
const securityCodeLabelIndex = computed(() => currentTime.value.getSeconds() % securityCodeLabels.length)
const securityCodeLabel = computed(() => securityCodeLabels[securityCodeLabelIndex.value].name)
const securityCodeEmoji = computed(() => securityCodeLabels[securityCodeLabelIndex.value].emoji)
const mobileMenuOpen = ref(false)
const navigationMediaQuery = typeof window.matchMedia === 'function'
  ? window.matchMedia('(max-width: 1199px)')
  : null
const isMobileNavigation = ref(navigationMediaQuery ? navigationMediaQuery.matches : window.innerWidth < 1200)
const contactUrl = 'https://jmsitenew.vercel.app/'
const contactUrlCopied = ref(false)
const contactUrlCopyFailed = ref(false)
const mobileMenuButton = ref(null)
const mobileNavigationElement = ref(null)
const networkDetailsOpen = ref(false)
const errorNotice = ref(null)
const clock = ref('')
const online = ref(navigator.onLine)
const networkTest = ref(null)
const browserStorageStatus = ref('checking')
const connectionInfo = ref(readConnectionInfo())
const startupLoading = ref(true)
const navigationLoading = ref(false)
const startupStages = ['Starting workspace', 'Loading articles', 'Loading highlights', 'Preparing your writing space', 'All systems go']
const STARTUP_DURATION_MS = 4000
const startupProgress = ref(0)
const startupSymbols = [
  '❄️', '✅', '✌🏼', '🕊️', '🛶', '🚤', '⚡', '🔥', '🐾', '🐿️', '🎄', '🏃🏽‍♂️', '😌', '💥', '🌙', '🌏',
  '🍃', '🌬️', '⛈️', '🌦️', '🌨️', '🌩️', '☀️', '💫', '🟥', '🟨', '🟩', '🟦', '🕛', '🏁', '❇️', '✒️',
  '✏️', '🔍', '🔒', '🔓', '✂️', '📚', '📁', '📈', '📉', '🎁', '🧽', '🧪', '💉', '💊', '🩻', '🔭',
  '🔬', '🛡️', '🧲', '🔧', '💳', '💡', '🛟', '🪝', '✈️', '🎼', '🎤', '🛰️', '🦋', '✍️', '📖', '✨',
]
const startupStage = ref(0)
let clockTimer
let noticeTimer
let startupTimer
let startupProgressTimer
let idleLockTimer
let unlockTimer
let lastIdleActivityAt = Date.now()
let startupStageTimer
let navigationTimer
let networkAbortController
let bodyOverflowBeforeMobileMenu = null
let lastErrorNoticeKey = ''
let lastErrorNoticeAt = 0
let startupWorkspaceResult = null

try {
  recordDeviceVisit(isMobileNavigation.value ? 'mobile' : 'web')
} catch {
  errorNotice.value = {
    title: 'Device history unavailable',
    message: 'Could not save the mobile/web visit topic in this browser.',
  }
}

const navItems = [
  { name: 'compose', label: 'Write a Post', icon: House },
  { name: 'editor', label: 'Article Editor', icon: PenLine },
  { name: 'articles', label: 'Articles Management', icon: FileText },
  { name: 'book-builder', label: 'Book Builder', icon: ButterflyIcon },
  { name: 'bookmarks', label: 'Bookmarks', icon: Bookmark },
  { name: 'archive', label: 'Archive', icon: Archive },
  { name: 'backup', label: 'Backup and restore', icon: Download },
  { name: 'profile', label: 'Settings', icon: Settings },
]
const mobileBottomNavItems = [
  { key: 'posts', to: { name: 'compose', hash: '#recent-posts-section' }, label: 'Posts', icon: MessageSquare },
  { key: 'write', to: { name: 'compose', query: { action: 'write-post' } }, label: 'Write', icon: PenLine },
  { key: 'highlights', to: { name: 'compose', hash: '#mobile-highlights' }, label: 'Highlights', icon: Bookmark },
  { key: 'articles', to: { name: 'articles' }, label: 'Articles', icon: FileText },
  { key: 'settings', to: { name: 'profile' }, label: 'Settings', icon: Settings },
]
const pageTitle = computed(() => translate(route.meta.title || 'Writing & Reading', language.value))
const profileName = computed(() => workspace.value.profile.name || 'Writer')
const t = (text) => translate(text, language.value)
const pendingSyncCount = computed(() => posts.value.filter((post) => post.syncStatus === 'pending').length)

function isBottomNavActive(item) {
  if (item.key === 'posts') {
    return route.name === 'compose'
      && (route.hash === '#recent-posts-section' || (!route.hash && !route.query.action))
  }
  if (item.key === 'highlights') return route.name === 'compose' && route.hash === '#mobile-highlights'
  if (item.key === 'articles') return route.name === 'articles'
  if (item.key === 'settings') return route.name === 'profile'
  return false
}

function startupSymbolStyle(index) {
  return {
    '--symbol-index': index,
    '--symbol-left': `${(index * 31) % 92}%`,
    '--symbol-top': `${(index * 47) % 92}%`,
    '--symbol-duration': `${2.35 + (index % 7) * 0.19}s`,
    '--symbol-delay': `${(index % 13) * 0.035}s`,
  }
}

function finishStartup(workspaceResult) {
  window.clearInterval(startupStageTimer)
  startupStageTimer = null
  window.clearInterval(startupProgressTimer)
  startupProgressTimer = null
  startupProgress.value = 100
  startupStage.value = startupStages.length - 1
  if (workspaceResult?.status === 'rejected') {
    onAppError({ detail: { title: 'Workspace could not finish loading', message: 'Some saved writing may be unavailable in this browser.' } })
  }
  window.clearTimeout(startupTimer)
  startupTimer = window.setTimeout(() => {
    startupLoading.value = false
  }, 240)
}

function lockWritingSpace() {
  window.clearTimeout(unlockTimer)
  isUnlocking.value = false
  autoLocked.value = false
  setSessionStatus('locked')
}

function lockWritingSpaceAfterIdle() {
  if (sessionStatus.value !== 'active' || startupLoading.value) return
  autoLocked.value = true
  setSessionStatus('locked')
}

function scheduleIdleLock() {
  window.clearTimeout(idleLockTimer)
  if (sessionStatus.value !== 'active' || startupLoading.value) return
  const idleFor = Date.now() - lastIdleActivityAt
  idleLockTimer = window.setTimeout(
    lockWritingSpaceAfterIdle,
    Math.max(0, IDLE_LOCK_DURATION_MS - idleFor),
  )
}

function recordUserActivity() {
  if (sessionStatus.value !== 'active' || startupLoading.value) return
  lastIdleActivityAt = Date.now()
  scheduleIdleLock()
}

function handleVisibilityChange() {
  const isVisible = document.visibilityState === 'visible'
  document.documentElement.classList.toggle('app-hibernating', !isVisible)
  if (!isVisible) {
    stopDailyRefresh()
    window.clearInterval(clockTimer)
    clockTimer = null
    window.clearInterval(startupStageTimer)
    startupStageTimer = null
    return
  }

  updateClock()
  window.clearInterval(clockTimer)
  clockTimer = window.setInterval(updateClock, 1000)
  if (startupLoading.value && startupStageTimer === null) {
    startupStageTimer = window.setInterval(() => {
      startupStage.value = Math.min(startupStage.value + 1, startupStages.length - 2)
    }, 500)
  }
  if (sessionStatus.value === 'active' && !startupLoading.value) {
    if (Date.now() - lastIdleActivityAt >= IDLE_LOCK_DURATION_MS) lockWritingSpaceAfterIdle()
    else scheduleIdleLock()
  }
  syncDailyRefresh()
}

function syncDailyRefresh() {
  if (document.visibilityState !== 'visible') return
  try {
    startDailyRefresh(() => ({
      title: t('Writing & Reading'),
      body: t('The scheduled writing-space refresh is starting now.'),
    }))
  } catch (error) {
    onAppError({
      detail: {
        title: 'Daily refresh unavailable',
        message: error instanceof Error ? error.message : 'Could not start the scheduled refresh.',
      },
    })
  }
}

watch([sessionStatus, startupLoading], ([status, isLoading], [previousStatus, wasLoading]) => {
  if (status !== 'active' || isLoading) {
    window.clearTimeout(idleLockTimer)
    return
  }
  if (previousStatus !== 'active' || wasLoading) lastIdleActivityAt = Date.now()
  scheduleIdleLock()
})

function unlockWritingSpace() {
  if (isUnlocking.value) return
  if (unlockPin.value !== WRITING_SPACE_PIN) {
    unlockError.value = 'That PIN is incorrect. Try again.'
    unlockPin.value = ''
    return
  }
  unlockError.value = ''
  unlockPin.value = ''
  isUnlocking.value = true
  unlockTimer = window.setTimeout(() => {
    autoLocked.value = false
    isUnlocking.value = false
    setSessionStatus('active')
  }, 520)
}

async function copyContactUrl() {
  contactUrlCopied.value = false
  contactUrlCopyFailed.value = false
  try {
    await navigator.clipboard?.writeText(contactUrl)
    if (!navigator.clipboard?.writeText) throw new Error('Clipboard API unavailable')
    contactUrlCopied.value = true
  } catch {
    const textarea = document.createElement('textarea')
    textarea.value = contactUrl
    textarea.setAttribute('readonly', '')
    textarea.style.position = 'fixed'
    textarea.style.opacity = '0'
    document.body.append(textarea)
    textarea.select()
    try {
      contactUrlCopied.value = document.execCommand('copy')
      contactUrlCopyFailed.value = !contactUrlCopied.value
    } catch {
      contactUrlCopyFailed.value = true
    } finally {
      textarea.remove()
    }
  }
}
const browserStorageStatusLabel = computed(() => ({
  checking: 'Checking storage protection',
  persistent: 'Protected from automatic cleanup',
  'best-effort': 'May be cleared by browser',
  unsupported: 'Browser cleanup protection unavailable',
  unavailable: 'Could not check storage protection',
}[browserStorageStatus.value]))
const browserStorageStatusDescription = computed(() => browserStorageStatus.value === 'persistent'
  ? 'Persistent storage is enabled. Clearing site data, uninstalling the browser, or losing this device can still remove these files.'
  : 'Data is saved on this browser and device. Browser cleanup, clearing site data, uninstalling the browser, or losing this device can remove it.')
const networkQuality = computed(() => {
  if (!online.value) return 'offline'
  const speed = networkTest.value?.status === 'success'
    ? networkTest.value.downloadMbps
    : connectionInfo.value.downlink
  if (typeof speed === 'number' && Number.isFinite(speed)) {
    if (speed < 1) return 'weak'
    if (speed < 5) return 'okay'
    if (speed < 25) return 'good'
    return 'fast'
  }
  if (connectionInfo.value.effectiveType === 'slow-2g' || connectionInfo.value.effectiveType === '2g') return 'weak'
  if (connectionInfo.value.effectiveType === '3g') return 'okay'
  if (connectionInfo.value.effectiveType === '4g') return 'good'
  return 'unknown'
})
const networkQualityLabel = computed(() => ({
  weak: 'Weak connection',
  okay: 'Okay connection',
  good: 'Good connection',
  fast: 'Fast connection',
  offline: 'Offline',
  unknown: 'Connection quality unavailable',
}[networkQuality.value]))
const connectionLabel = computed(() => {
  if (!online.value) return 'Offline'
  if (networkQuality.value !== 'unknown') return networkQualityLabel.value
  return 'Connected'
})

function readConnectionInfo() {
  const connection = navigator.connection
  return {
    effectiveType: typeof connection?.effectiveType === 'string' ? connection.effectiveType : '',
    downlink: Number.isFinite(connection?.downlink) ? connection.downlink : null,
  }
}

function updateClock() {
  const now = new Date()
  currentTime.value = now
  clock.value = new Intl.DateTimeFormat('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).format(now)
}

function onOnlineChange() {
  online.value = navigator.onLine
  connectionInfo.value = readConnectionInfo()
}

function onConnectionInfoChange() {
  connectionInfo.value = readConnectionInfo()
}

function onAppError(event) {
  const detail = event.detail || { title: 'Something went wrong', message: 'Please try again.' }
  const message = userFacingError(detail.message)
  const noticeKey = `${detail.title || 'Something went wrong'}:${message}`
  if (noticeKey === lastErrorNoticeKey && Date.now() - lastErrorNoticeAt < 6000) return
  lastErrorNoticeKey = noticeKey
  lastErrorNoticeAt = Date.now()
  errorNotice.value = {
    title: t(detail.title || 'Something went wrong'),
    message: t(message),
  }
  window.clearTimeout(noticeTimer)
  noticeTimer = window.setTimeout(() => { errorNotice.value = null }, 6000)
}

function navigateMobile(name, navigate, event) {
  mobileMenuOpen.value = false
  if (typeof navigate === 'function') {
    navigate(event)
    return
  }
  router.push({ name })
}

function navigateWeb(name, navigate, event) {
  if (typeof navigate === 'function') {
    navigate(event)
    return
  }
  router.push({ name })
}

function updateNavigationMode(event) {
  isMobileNavigation.value = typeof event?.matches === 'boolean'
    ? event.matches
    : window.innerWidth < 1200
  if (!isMobileNavigation.value) mobileMenuOpen.value = false
}

function handleMobileNavigationKeydown(event) {
  if (event.key === 'Escape') {
    mobileMenuOpen.value = false
    return
  }
  if (event.key !== 'Tab') return

  const focusableElements = [...(mobileNavigationElement.value?.querySelectorAll('a[href], button:not([disabled])') || [])]
  if (!focusableElements.length) return

  const firstElement = focusableElements[0]
  const lastElement = focusableElements[focusableElements.length - 1]
  if (event.shiftKey && document.activeElement === firstElement) {
    event.preventDefault()
    lastElement.focus()
  } else if (!event.shiftKey && document.activeElement === lastElement) {
    event.preventDefault()
    firstElement.focus()
  }
}

watch(mobileMenuOpen, async (isOpen) => {
  if (isOpen) {
    bodyOverflowBeforeMobileMenu = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    window.addEventListener('keydown', handleMobileNavigationKeydown)
    await nextTick()
    mobileNavigationElement.value?.querySelector('button')?.focus()
    return
  }

  window.removeEventListener('keydown', handleMobileNavigationKeydown)
  if (bodyOverflowBeforeMobileMenu !== null) {
    document.body.style.overflow = bodyOverflowBeforeMobileMenu
    bodyOverflowBeforeMobileMenu = null
  }
  await nextTick()
  mobileMenuButton.value?.focus()
})

watch(() => route.fullPath, () => {
  navigationLoading.value = true
  window.clearTimeout(navigationTimer)
  navigationTimer = window.setTimeout(() => {
    navigationLoading.value = false
  }, 360)
})

function navigateBack() {
  mobileMenuOpen.value = false
  if (typeof window.history.state?.back === 'string' && window.history.state.back) {
    router.back()
    return
  }
  router.replace({ name: 'compose' })
}

function toggleTheme() {
  theme.value = theme.value === 'light' ? 'dark' : 'light'
}

async function testConnection() {
  if (networkTest.value?.status === 'running') return
  networkAbortController?.abort()
  networkAbortController = new AbortController()
  networkTest.value = { status: 'running' }
  try {
    const result = await runNetworkSpeedTest(networkAbortController.signal)
    networkTest.value = { status: 'success', ...result }
  } catch (error) {
    if (error?.name === 'AbortError') return
    networkTest.value = { status: 'error', message: error?.message || 'Live speed test unavailable.' }
  }
}

function downloadRecoveryCopy() {
  const data = getWorkspaceRecoveryData()
  if (typeof data !== 'string') {
    onAppError({ detail: { title: 'Recovery copy unavailable', message: 'Could not read the workspace recovery data.' } })
    return
  }
  const url = URL.createObjectURL(new Blob([data], { type: 'application/json' }))
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = `writing-reading-recovery-${new Date().toISOString().slice(0, 10)}.json`
  anchor.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

onMounted(() => {
  document.documentElement.classList.toggle('app-hibernating', document.visibilityState !== 'visible')
  if (document.visibilityState === 'visible') {
    startupStageTimer = window.setInterval(() => {
      startupStage.value = Math.min(startupStage.value + 1, startupStages.length - 2)
    }, 500)
  }
  const startupStartedAt = performance.now()
  startupProgressTimer = window.setInterval(() => {
    const elapsed = performance.now() - startupStartedAt
    startupProgress.value = Math.min(100, Math.round((elapsed / STARTUP_DURATION_MS) * 100))
    startupStage.value = Math.min(
      Math.floor(startupProgress.value / 25),
      startupStages.length - 2,
    )
  }, 100)
  Promise.allSettled([workspaceReady]).then(([workspaceResult]) => {
    startupWorkspaceResult = workspaceResult
  })
  startupTimer = window.setTimeout(() => finishStartup(startupWorkspaceResult), STARTUP_DURATION_MS)
  requestPersistentBrowserStorage().then((status) => {
    browserStorageStatus.value = status
  })
  updateClock()
  if (document.visibilityState === 'visible') clockTimer = window.setInterval(updateClock, 1000)
  window.addEventListener('online', onOnlineChange)
  window.addEventListener('offline', onOnlineChange)
  window.addEventListener('writing-reading:app-error', onAppError)
  for (const eventName of ['pointerdown', 'pointermove', 'keydown', 'touchstart', 'wheel', 'scroll']) {
    window.addEventListener(eventName, recordUserActivity, { passive: true })
  }
  document.addEventListener('visibilitychange', handleVisibilityChange)
  navigationMediaQuery?.addEventListener?.('change', updateNavigationMode)
  navigator.connection?.addEventListener?.('change', onConnectionInfoChange)
  syncDailyRefresh()
})

onUnmounted(() => {
  networkAbortController?.abort()
  stopDailyRefresh()
  document.documentElement.classList.remove('app-hibernating')
  window.clearInterval(clockTimer)
  window.clearInterval(startupStageTimer)
  window.clearTimeout(noticeTimer)
  window.clearTimeout(startupTimer)
  window.clearInterval(startupProgressTimer)
  window.clearTimeout(idleLockTimer)
  window.clearTimeout(unlockTimer)
  window.clearTimeout(navigationTimer)
  window.removeEventListener('keydown', handleMobileNavigationKeydown)
  if (bodyOverflowBeforeMobileMenu !== null) document.body.style.overflow = bodyOverflowBeforeMobileMenu
  window.removeEventListener('online', onOnlineChange)
  window.removeEventListener('offline', onOnlineChange)
  window.removeEventListener('writing-reading:app-error', onAppError)
  for (const eventName of ['pointerdown', 'pointermove', 'keydown', 'touchstart', 'wheel', 'scroll']) {
    window.removeEventListener(eventName, recordUserActivity)
  }
  document.removeEventListener('visibilitychange', handleVisibilityChange)
  navigationMediaQuery?.removeEventListener?.('change', updateNavigationMode)
  navigator.connection?.removeEventListener?.('change', onConnectionInfoChange)
})
</script>

<template>
  <main
    v-if="startupLoading"
    class="startup-loading-screen"
    role="status"
    aria-live="polite"
  >
    <div
      class="startup-butterfly-scene"
      aria-hidden="true"
    >
      <ButterflyFlight class="startup-butterfly flight-one" />
      <ButterflyFlight class="startup-butterfly flight-two" />
      <ButterflyFlight class="startup-butterfly flight-three" />
      <ButterflyFlight class="startup-butterfly flight-four" />
      <div class="startup-floating-symbols">
        <span
          v-for="(symbol, index) in startupSymbols.slice(0, 16)"
          :key="symbol"
          :style="startupSymbolStyle(index)"
        >{{ symbol }}</span>
        <span
          v-for="(symbol, index) in startupSymbols.slice(16)"
          :key="`extra-${symbol}`"
          :style="startupSymbolStyle(index + 16)"
        >{{ symbol }}</span>
      </div>
    </div>
    <section
      class="startup-loading-card"
      aria-label="Loading Writing and Reading"
    >
      <span
        class="startup-comic-burst"
        aria-hidden="true"
      />
      <span
        class="brand-mark startup-loading-mark"
        aria-hidden="true"
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
        >
          <rect
            x="5"
            y="10"
            width="14"
            height="11"
            rx="2"
            stroke="currentColor"
            stroke-width="2"
          />
          <path
            d="M8 10V7a4 4 0 1 1 8 0v3"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
          />
          <path
            d="M12 14v3"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
          />
        </svg>
      </span>
      <strong>Writing &amp; Reading</strong>
      <span class="startup-loading-caption">{{ startupStages[startupStage] }}</span>
      <span
        class="startup-loading-dots"
        aria-hidden="true"
      >
        <span />
        <span />
        <span />
      </span>
      <span
        class="startup-loading-track"
        role="progressbar"
        :aria-valuemin="0"
        :aria-valuemax="100"
        :aria-valuenow="startupProgress"
        :aria-label="`Loading progress ${startupProgress}%`"
      ><span :style="{ width: `${startupProgress}%` }" /></span>
      <span class="startup-loading-percent">{{ startupProgress }}%</span>
    </section>
  </main>
  <main
    v-else-if="sessionStatus !== 'active'"
    class="local-session-screen"
    :class="{ 'is-unlocking': isUnlocking, 'has-daily-briefing': sessionStatus === 'locked' }"
  >
    <section
      class="local-session-card surface-card"
      :class="{
        'has-daily-briefing': sessionStatus === 'locked',
        'has-unlock-error': Boolean(unlockError),
      }"
    >
      <div
        v-if="sessionStatus === 'locked'"
        class="lock-screen-brand"
      >
        <span class="lock-screen-brand-mark">Write</span>
      </div>
      <span
        v-if="sessionStatus === 'locked'"
        class="session-lock-icon"
        aria-hidden="true"
      >
        <LockDoorIllustration :opening="isUnlocking" />
      </span>
      <h1>{{ sessionStatus === 'signed-out' ? 'You are signed out' : 'Writing space locked' }}</h1>
      <p v-if="sessionStatus === 'signed-out'">
        Your articles and posts remain saved in this browser.
      </p>
      <p
        v-else-if="autoLocked"
        class="local-session-subtitle"
      >
        Your workspace is currently locked.
      </p>
      <p
        v-if="sessionStatus === 'locked' && !autoLocked"
        class="local-session-subtitle"
      >
        Your workspace is currently locked.
      </p>
      <DailyBriefing
        v-if="sessionStatus === 'locked'"
        :now="currentTime"
      />
      <v-btn
        v-if="sessionStatus === 'signed-out'"
        class="button button-primary"
        type="button"
        @click="setSessionStatus('active')"
      >
        Continue as {{ profileName }}
      </v-btn>
      <form
        v-else
        class="session-pin-form"
        @submit.prevent="unlockWritingSpace"
      >
        <label
          for="writing-space-pin"
          class="security-code-label"
        >
          <Transition
            name="security-code"
            mode="out-in"
          >
            <strong
              :key="securityCodeLabelIndex"
              class="security-code-value"
            ><span aria-hidden="true">{{ securityCodeEmoji }}</span> {{ securityCodeLabel }}</strong>
          </Transition>
        </label>
        <input
          id="writing-space-pin"
          v-model="unlockPin"
          type="password"
          inputmode="numeric"
          autocomplete="off"
          pattern="[0-9]{4}"
          maxlength="4"
          required
          :aria-label="`Four-digit ${securityCodeLabel}`"
          :placeholder="`Enter ${securityCodeLabel}`"
          aria-describedby="writing-space-pin-error"
          :disabled="isUnlocking"
          @input="unlockError = ''"
        >
        <p
          id="writing-space-pin-error"
          class="session-pin-error"
          aria-live="polite"
        >
          {{ unlockError }}
        </p>
        <v-btn
          class="button button-primary"
          type="submit"
          :disabled="isUnlocking"
        >
          {{ isUnlocking ? 'Unlocking…' : 'Unlock writing space' }}
        </v-btn>
      </form>
      <small
        v-if="sessionStatus === 'locked'"
        class="session-local-note"
      >
        Writing stays in this browser.
      </small>
    </section>
  </main>
  <div
    v-else
    class="app-shell"
    :class="{ 'is-dark': theme !== 'light' }"
    :data-nav-layout-size="navLayoutSize"
    :data-nav-icon-shape="navIconShape"
    :data-nav-label-mode="navLabelMode"
  >
    <header class="app-header">
      <v-btn
        v-if="route.name !== 'compose'"
        class="icon-button mobile-back-button"
        type="button"
        :aria-label="t('Back')"
        @click="navigateBack"
      >
        <ChevronLeft
          :size="20"
          aria-hidden="true"
        />
      </v-btn>
      <v-btn
        v-if="isMobileNavigation"
        ref="mobileMenuButton"
        class="icon-button mobile-menu-button"
        type="button"
        :aria-label="t(mobileMenuOpen ? 'Close navigation' : 'Open navigation')"
        aria-controls="mobile-navigation"
        :aria-expanded="mobileMenuOpen"
        @click="mobileMenuOpen = !mobileMenuOpen"
      >
        <Menu
          v-if="!mobileMenuOpen"
          :size="20"
        />
        <X
          v-else
          :size="20"
        />
      </v-btn>
      <v-btn
        class="brand"
        type="button"
        :aria-label="t('Lock writing space')"
        :title="t('Lock writing space')"
        @click="lockWritingSpace"
      >
        <span
          class="brand-mark"
          aria-hidden="true"
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
          >
            <rect
              x="5"
              y="10"
              width="14"
              height="11"
              rx="2"
              stroke="currentColor"
              stroke-width="2"
            />
            <path
              d="M8 10V7a4 4 0 1 1 8 0v3"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
            />
            <path
              d="M12 14v3"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
            />
          </svg>
        </span>
        <span class="brand-copy"><strong>Write</strong></span>
      </v-btn>
      <GoogleAiSearch
        class="desktop-google-search"
        :label="t('Search Google')"
        :clear-label="t('Clear search query')"
        :edit-label="t('Edit search query')"
        :error-label="t('Could not open Google Search. Allow pop-ups, then try again.')"
        :loading-label="t('Searching Google...')"
        :success-label="t('Opened Google AI Mode with your query.')"
        :submit-label="t('Search AI')"
      />
      <div class="header-tools">
        <select
          v-model="language"
          class="language-select"
          :aria-label="t('Translation language')"
          :title="t('Translation language')"
        >
          <option
            v-for="option in APP_LANGUAGES"
            :key="option.code"
            :value="option.code"
          >
            {{ option.label }}
          </option>
        </select>
        <v-btn
          class="icon-button"
          type="button"
          :aria-label="theme !== 'light' ? 'Switch to light mode' : 'Switch to dark mode'"
          @click="toggleTheme"
        >
          <Sun
            v-if="theme !== 'light'"
            :size="19"
          />
          <Moon
            v-else
            :size="19"
          />
        </v-btn>
        <v-btn
          class="profile-button"
          type="button"
          :aria-label="t('Profile')"
          @click="isMobileNavigation ? navigateMobile('profile') : navigateWeb('profile')"
        >
          <ProfileAvatar :profile="workspace.profile" />
          <span class="profile-button-name">{{ profileName }}</span>
          <span class="writer-badge">{{ t('Writer') }}</span>
        </v-btn>
      </div>
    </header>

    <div
      class="status-strip"
      role="status"
      aria-live="polite"
    >
      <span class="status-time">{{ clock }}</span>
      <span class="status-divider">·</span>
      <v-btn
        class="status-connection"
        :class="[`quality-${networkQuality}`, { 'is-animated': networkDetailsOpen || networkTest?.status === 'running' }]"
        type="button"
        :aria-expanded="networkDetailsOpen"
        aria-controls="network-details"
        @click="networkDetailsOpen = !networkDetailsOpen"
      >
        <span class="status-dot" />
        <Wifi
          v-if="online"
          :size="14"
          aria-hidden="true"
        />
        <span>{{ t(connectionLabel) }}</span>
        <Info
          :size="14"
          aria-hidden="true"
        />
      </v-btn>
      <span
        v-if="networkTest?.status === 'success'"
        class="status-detail status-detail-speed"
      >{{ networkTest.downloadMbps }} Mbps · {{ networkTest.latencyMs }} ms</span>
      <span
        v-else-if="networkTest?.status === 'error'"
        class="status-detail status-detail-error"
      >{{ networkTest.message }}</span>
      <span
        v-else
        class="status-detail"
      >{{ online ? 'Network status' : 'Local edits are still available' }}</span>
      <span class="header-motto">
        <strong>{{ t('Always focus on development') }}</strong>
        <span aria-hidden="true">·</span>
        <span>{{ t('God book always bad') }}</span>
      </span>
      <v-btn
        v-if="online"
        class="status-test-button"
        type="button"
        :disabled="networkTest?.status === 'running'"
        @click="testConnection"
      >
        {{ networkTest?.status === 'running' ? 'Testing…' : t('Run speed test') }}
      </v-btn>
      <span
        class="status-save"
        :title="t(browserStorageStatusDescription)"
      >
        <span>{{ t(saveStatus === 'saving' ? 'Saving draft...' : saveStatus === 'saved' ? 'Saved in this browser' : saveStatus === 'conflict' ? 'Another tab changed this workspace.' : 'Could not save') }}</span>
        <span aria-live="polite">· {{ t(browserStorageStatusLabel) }}</span>
      </span>
    </div>

    <section
      v-if="networkDetailsOpen"
      id="network-details"
      class="network-details surface-card"
      :aria-label="t('Network status details')"
    >
      <div class="network-details-header">
        <div>
          <strong>{{ t('Network status') }}</strong>
          <small>{{ t(networkQualityLabel) }}</small>
        </div>
        <v-btn
          class="icon-button"
          type="button"
          :aria-label="t('Close network details')"
          @click="networkDetailsOpen = false"
        >
          <X
            :size="17"
          />
        </v-btn>
      </div>
      <div class="network-metrics">
        <div>
          <small>{{ t('Download speed') }}</small>
          <strong>{{ networkTest?.status === 'success' ? `${networkTest.downloadMbps} Mbps` : t('Not measured') }}</strong>
        </div>
        <div v-if="networkTest?.status === 'success'">
          <small>{{ t('Latency') }}</small>
          <strong>{{ networkTest.latencyMs }} ms</strong>
        </div>
      </div>
      <p class="network-disclaimer">
        {{ t("Speed tests use a temporary sample. Websites cannot read your device's cellular signal bars.") }}
      </p>
      <p
        v-if="pendingSyncCount"
        class="network-sync-note"
      >
        {{ pendingSyncCount }}
        {{ t(pendingSyncCount === 1 ? 'post is saved locally and waiting to sync.' : 'posts are saved locally and waiting to sync.') }}
        {{ t('No upload server is connected yet; your local copy stays safe.') }}
      </p>
      <p
        v-else
        class="network-sync-note"
      >
        {{ t('Posts are saved in this browser. Cloud upload is not configured.') }}
      </p>
      <p
        v-if="networkTest?.status === 'error'"
        class="network-error"
      >
        {{ networkTest.message }}
      </p>
    </section>

    <div class="app-body">
      <aside
        v-if="!isMobileNavigation"
        class="desktop-navigation"
        aria-label="Main navigation"
      >
        <v-btn
          class="sidebar-profile"
          type="button"
          @click="navigateWeb('profile')"
        >
          <ProfileAvatar
            :profile="workspace.profile"
            size="large"
          />
          <span><strong>{{ profileName }}</strong><small>Profile account</small></span>
          <UserRound :size="17" />
        </v-btn>
        <nav>
          <RouterLink
            v-for="item in navItems"
            :key="item.name"
            v-slot="{ href, navigate, isActive }"
            :to="{ name: item.name }"
            custom
          >
            <a
              :href="href"
              class="nav-link"
              :class="{ active: isActive }"
              :aria-label="t(item.label)"
              @click="navigateWeb(item.name, navigate, $event)"
            >
              <span class="navigation-icon-frame">
                <component
                  :is="item.icon"
                  :size="18"
                />
              </span>
              <span class="nav-label">{{ t(item.label) }}</span>
            </a>
          </RouterLink>
          <RouterLink
            v-slot="{ href, navigate, isActive }"
            :to="{ name: 'external-ai-tools' }"
            custom
          >
            <a
              :href="href"
              class="nav-link"
              :class="{ active: isActive }"
              :aria-label="t('Multi-AI Search')"
              @click="navigateWeb('external-ai-tools', navigate, $event)"
            >
              <span class="navigation-icon-frame"><Search :size="18" /></span><span class="nav-label">{{ t('Multi-AI Search') }}</span>
            </a>
          </RouterLink>
        </nav>
        <div class="sidebar-save-state">
          <span
            class="status-dot"
            :class="{ offline: saveStatus === 'error' }"
          />
          {{ saveStatus === 'saving' ? 'Saving draft…' : saveStatus === 'saved' ? 'Saved in this browser' : 'Check save status' }}
        </div>
      </aside>

      <Transition name="nav-drawer">
        <div
          v-if="isMobileNavigation && mobileMenuOpen"
          class="mobile-navigation-backdrop"
          @click.self="mobileMenuOpen = false"
        >
          <div
            id="mobile-navigation"
            ref="mobileNavigationElement"
            class="mobile-navigation"
            role="dialog"
            aria-modal="true"
            aria-labelledby="mobile-navigation-heading"
            tabindex="-1"
          >
            <v-btn
              id="mobile-navigation-heading"
              class="sidebar-profile mobile-sidebar-profile"
              type="button"
              @click="navigateMobile('profile')"
            >
              <ProfileAvatar
                :profile="workspace.profile"
                size="large"
              />
              <span><strong>{{ profileName }}</strong><small>Profile account</small></span>
              <UserRound :size="17" />
            </v-btn>
            <nav aria-label="Mobile navigation">
              <RouterLink
                v-for="item in navItems"
                :key="item.name"
                v-slot="{ href, navigate, isActive }"
                :to="{ name: item.name }"
                custom
              >
                <a
                  :href="href"
                  class="nav-link"
                  :class="{ active: isActive }"
                  :aria-label="t(item.label)"
                  @click="navigateMobile(item.name, navigate, $event)"
                >
                  <span class="navigation-icon-frame">
                    <component
                      :is="item.icon"
                      :size="18"
                    />
                  </span>
                  <span class="nav-label">{{ t(item.label) }}</span>
                </a>
              </RouterLink>
              <RouterLink
                v-slot="{ href, navigate, isActive }"
                :to="{ name: 'external-ai-tools' }"
                custom
              >
                <a
                  :href="href"
                  class="nav-link"
                  :class="{ active: isActive }"
                  :aria-label="t('Multi-AI Search')"
                  @click="navigateMobile('external-ai-tools', navigate, $event)"
                >
                  <span class="navigation-icon-frame"><Search :size="18" /></span><span class="nav-label">{{ t('Multi-AI Search') }}</span>
                </a>
              </RouterLink>
            </nav>
            <div class="sidebar-save-state">
              <span
                class="status-dot"
                :class="{ offline: saveStatus === 'error' }"
              />
              {{ saveStatus === 'saving' ? 'Saving draft…' : saveStatus === 'saved' ? 'Saved in this browser' : 'Check save status' }}
            </div>
          </div>
        </div>
      </Transition>

      <main class="app-main">
        <GoogleAiSearch
          v-if="route.name === 'compose'"
          class="mobile-home-search"
          :label="t('Search Google')"
          :clear-label="t('Clear search query')"
          :edit-label="t('Edit search query')"
          :error-label="t('Could not open Google Search. Allow pop-ups, then try again.')"
          :loading-label="t('Searching Google...')"
          :success-label="t('Opened Google AI Mode with your query.')"
          :submit-label="t('Search AI')"
        />
        <div
          v-if="route.name !== 'compose' && route.name !== 'privacy-policy'"
          class="mobile-page-title"
        >
          <span
            class="brand-mark"
            aria-hidden="true"
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
            >
              <rect
                x="5"
                y="10"
                width="14"
                height="11"
                rx="2"
                stroke="currentColor"
                stroke-width="2"
              />
              <path
                d="M8 10V7a4 4 0 1 1 8 0v3"
                stroke="currentColor"
                stroke-width="2"
                stroke-linecap="round"
              />
              <path
                d="M12 14v3"
                stroke="currentColor"
                stroke-width="2"
                stroke-linecap="round"
              />
            </svg>
          </span><strong>{{ pageTitle }}</strong>
        </div>
        <section
          v-if="recoveryState"
          class="recovery-notice"
          role="status"
        >
          <div><strong>{{ recoveryState === 'blocked' ? 'Workspace data could not be saved safely.' : 'A recovery copy was preserved.' }}</strong><p>Download the recovery copy before reviewing or clearing browser data.</p></div>
          <v-btn
            class="button button-secondary"
            type="button"
            @click="downloadRecoveryCopy"
          >
            Download recovery data
          </v-btn>
        </section>
        <div
          v-if="navigationLoading"
          class="page-wrap route-navigation-skeleton"
          role="status"
          aria-live="polite"
          :aria-label="t('Loading page')"
        >
          <div
            class="route-skeleton-heading"
            aria-hidden="true"
          >
            <span class="route-skeleton-shape is-eyebrow" />
            <span class="route-skeleton-shape is-title" />
            <span class="route-skeleton-shape is-text" />
            <span class="route-skeleton-shape is-text is-short" />
          </div>
          <div
            class="route-skeleton-grid"
            aria-hidden="true"
          >
            <div
              v-for="card in 4"
              :key="card"
              class="route-skeleton-card"
            >
              <span class="route-skeleton-shape is-card-title" />
              <span class="route-skeleton-shape is-card-line" />
              <span class="route-skeleton-shape is-card-line is-short" />
              <span class="route-skeleton-shape is-card-footer" />
            </div>
          </div>
        </div>
        <RouterView v-else />
        <footer class="app-footer">
          <div class="footer-inner">
            <div class="footer-contact-group">
              <div class="footer-contact-row">
                <span class="footer-contact-label">{{ t('Contact us:') }}</span>
                <a
                  :href="contactUrl"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {{ contactUrl }} <ExternalLink
                    :size="14"
                    aria-hidden="true"
                  />
                </a>
                <v-btn
                  class="footer-copy-button"
                  type="button"
                  :aria-label="t(contactUrlCopied ? 'Contact URL copied' : 'Copy contact URL')"
                  :title="t(contactUrlCopied ? 'Copied' : 'Copy contact URL')"
                  @click="copyContactUrl"
                >
                  <Check
                    v-if="contactUrlCopied"
                    :size="16"
                    aria-hidden="true"
                  />
                  <Copy
                    v-else
                    :size="16"
                    aria-hidden="true"
                  />
                </v-btn>
              </div>
              <span
                v-if="contactUrlCopyFailed"
                class="footer-copy-status"
                role="status"
              >{{ t('Copy failed. Select the contact URL to copy it.') }}</span>
              <span
                v-else-if="contactUrlCopied"
                class="footer-copy-status"
                role="status"
              >{{ t('Contact URL copied') }}</span>
            </div>
            <nav
              class="footer-links-row"
              :aria-label="t('Footer links')"
            >
              <RouterLink
                class="footer-policy-link"
                :to="{ name: 'privacy-policy' }"
              >{{ t('Privacy Policy') }}</RouterLink>
            </nav>
            <span class="footer-copyright">© {{ new Date().getFullYear() }} Writing &amp; Reading. {{ t('All rights reserved.') }} Version 1.2.3(1)</span>
          </div>
        </footer>
      </main>
    </div>

    <nav
      v-if="sessionStatus === 'active'"
      class="mobile-bottom-nav"
      aria-label="Mobile navigation"
    >
      <RouterLink
        v-for="item in mobileBottomNavItems"
        :key="item.key"
        v-slot="{ href, navigate }"
        :to="item.to"
        custom
      >
        <a
          :href="href"
          class="mobile-bottom-nav-link"
          :class="{ active: isBottomNavActive(item), 'is-primary': item.key === 'write' }"
          :aria-current="item.key !== 'write' && isBottomNavActive(item) ? 'page' : undefined"
          :aria-label="t(item.key === 'write' ? 'Write a post' : item.label)"
          @click="navigateWeb(item.name, navigate, $event)"
        >
          <span class="navigation-icon-frame">
            <component
              :is="item.icon"
              :size="18"
              aria-hidden="true"
            />
          </span>
          <span class="nav-label">{{ t(item.label) }}</span>
        </a>
      </RouterLink>
    </nav>

    <div
      v-if="errorNotice"
      class="error-toast"
      role="alert"
    >
      <strong>{{ errorNotice.title }}</strong>
      <span>{{ errorNotice.message }}</span>
      <v-btn
        class="icon-button"
        type="button"
        aria-label="Dismiss error"
        @click="errorNotice = null"
      >
        <X :size="16" />
      </v-btn>
    </div>
  </div>
</template>
