<script setup>
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { RouterLink, RouterView, useRoute, useRouter } from 'vue-router'
import {
  Archive,
  Bookmark,
  BookOpen,
  Check,
  ChevronLeft,
  Clock3,
  Copy,
  Download,
  ExternalLink,
  FileText,
  House,
  Info,
  Mail,
  Menu,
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

const route = useRoute()
const router = useRouter()
const { workspace, posts, saveStatus, theme, language, recoveryState, sessionStatus, setSessionStatus } = useWorkspace()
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
const startupStages = ['Offline', 'Online', 'Physical', 'Virtual', 'Nature', 'Artificial']
const startupStage = ref(0)
let clockTimer
let noticeTimer
let startupTimer
let startupStageTimer
let navigationTimer
let networkAbortController
let bodyOverflowBeforeMobileMenu = null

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
  { name: 'book-builder', label: 'Book Builder', icon: BookOpen },
  { name: 'bookmarks', label: 'Bookmarks', icon: Bookmark },
  { name: 'archive', label: 'Archive', icon: Archive },
  { name: 'backup', label: 'Backup and restore', icon: Download },
  { name: 'changelog', label: 'Changelog', icon: Clock3 },
  { name: 'profile', label: 'Profile', icon: Settings },
]
const pageTitle = computed(() => translate(route.meta.title || 'Jeyamohan Articles', language.value))
const profileName = computed(() => workspace.value.profile.name || 'Jeyamohan')
const t = (text) => translate(text, language.value)
const pendingSyncCount = computed(() => posts.value.filter((post) => post.syncStatus === 'pending').length)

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
  clock.value = new Intl.DateTimeFormat('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(new Date())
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
  errorNotice.value = {
    title: t(detail.title || 'Something went wrong'),
    message: t(detail.message || 'Please try again.'),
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
  theme.value = theme.value === 'dark' ? 'light' : 'dark'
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
  anchor.download = `jeyamohan-workspace-recovery-${new Date().toISOString().slice(0, 10)}.json`
  anchor.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

onMounted(() => {
  startupStageTimer = window.setInterval(() => {
    startupStage.value = (startupStage.value + 1) % startupStages.length
  }, 500)
  startupTimer = window.setTimeout(() => {
    startupLoading.value = false
  }, 3000)
  requestPersistentBrowserStorage().then((status) => {
    browserStorageStatus.value = status
  })
  updateClock()
  clockTimer = window.setInterval(updateClock, 30000)
  window.addEventListener('online', onOnlineChange)
  window.addEventListener('offline', onOnlineChange)
  window.addEventListener('jeyamohan:app-error', onAppError)
  navigationMediaQuery?.addEventListener?.('change', updateNavigationMode)
  navigator.connection?.addEventListener?.('change', onConnectionInfoChange)
  try {
    startDailyRefresh(() => ({
      title: t('Jeyamohan Articles'),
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
})

onUnmounted(() => {
  networkAbortController?.abort()
  stopDailyRefresh()
  window.clearInterval(clockTimer)
  window.clearInterval(startupStageTimer)
  window.clearTimeout(noticeTimer)
  window.clearTimeout(startupTimer)
  window.clearTimeout(navigationTimer)
  window.removeEventListener('keydown', handleMobileNavigationKeydown)
  if (bodyOverflowBeforeMobileMenu !== null) document.body.style.overflow = bodyOverflowBeforeMobileMenu
  window.removeEventListener('online', onOnlineChange)
  window.removeEventListener('offline', onOnlineChange)
  window.removeEventListener('jeyamohan:app-error', onAppError)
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
    <span class="startup-snowflake snowflake-one" aria-hidden="true">❄</span>
    <span class="startup-snowflake snowflake-two" aria-hidden="true">❄</span>
    <span class="startup-snowflake snowflake-three" aria-hidden="true">❄</span>
    <span class="startup-snowflake snowflake-four" aria-hidden="true">❄</span>
    <span class="startup-snowflake snowflake-five" aria-hidden="true">❄</span>
    <span class="startup-snowflake snowflake-six" aria-hidden="true">❄</span>
    <span class="startup-snowflake snowflake-seven" aria-hidden="true">❄</span>
    <span class="startup-snowflake snowflake-eight" aria-hidden="true">❄</span>
    <section class="startup-loading-card" aria-label="Loading Jeyamohan Articles">
      <span class="brand-mark startup-loading-mark">ஜெ</span>
      <strong>Jeyamohan Articles</strong>
      <span class="startup-loading-caption">{{ startupStages[startupStage] }}</span>
      <span class="startup-loading-dots" aria-hidden="true">
        <span />
        <span />
        <span />
      </span>
    </section>
  </main>
  <main
    v-else-if="sessionStatus !== 'active'"
    class="local-session-screen"
  >
    <section class="local-session-card surface-card">
      <ProfileAvatar
        :profile="workspace.profile"
        size="large"
      />
      <p class="eyebrow">
        Jeyamohan Articles
      </p>
      <h1>{{ sessionStatus === 'signed-out' ? 'You are signed out' : 'Writing space locked' }}</h1>
      <p>{{ sessionStatus === 'signed-out' ? 'Your articles and posts remain saved in this browser.' : 'This local lock hides the page only; it does not protect browser data.' }}</p>
      <button
        class="button button-primary"
        type="button"
        @click="setSessionStatus('active')"
      >
        {{ sessionStatus === 'signed-out' ? `Continue as ${profileName}` : 'Unlock writing space' }}
      </button>
      <small>This profile works locally in this browser and is not connected to an online account.</small>
    </section>
  </main>
  <div
    v-else
    class="app-shell"
    :class="{ 'is-dark': theme === 'dark' }"
  >
    <header class="app-header">
      <button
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
      </button>
      <button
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
      </button>
      <RouterLink
        class="brand"
        :class="{ 'is-profile-active': route.name === 'profile' }"
        :to="{ name: 'profile' }"
        :aria-current="route.name === 'profile' ? 'page' : undefined"
        :aria-label="t('Writer profile')"
      >
        <span class="brand-mark">ஜெ</span>
        <span class="brand-copy">        <strong>Jeyamohan</strong><small>{{ t('Personal writing space') }}</small></span>
      </RouterLink>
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
        <span class="header-greeting">{{ profileName }}</span>
        <select
          v-model="language"
          class="language-select"
          :aria-label="t('Choose language')"
        >
          <option value="en">
            English
          </option>
          <option value="ta">
            தமிழ்
          </option>
        </select>
        <button
          class="icon-button"
          type="button"
          :aria-label="theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'"
          @click="toggleTheme"
        >
          <Sun
            v-if="theme === 'dark'"
            :size="19"
          />
          <Moon
            v-else
            :size="19"
          />
        </button>
        <button
          class="profile-button"
          type="button"
          :aria-label="t('Profile')"
          @click="isMobileNavigation ? navigateMobile('profile') : navigateWeb('profile')"
        >
          <ProfileAvatar :profile="workspace.profile" />
          <span class="profile-button-name">{{ profileName }}</span>
          <span class="writer-badge">{{ t('Writer') }}</span>
        </button>
      </div>
    </header>

    <div
      class="status-strip"
      role="status"
      aria-live="polite"
    >
      <span class="status-time">{{ clock }}</span>
      <span class="status-divider">·</span>
      <button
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
      </button>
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
      <button
        v-if="online"
        class="status-test-button"
        type="button"
        :disabled="networkTest?.status === 'running'"
        @click="testConnection"
      >
        {{ networkTest?.status === 'running' ? 'Testing…' : t('Run speed test') }}
      </button>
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
        <button
          class="icon-button"
          type="button"
          :aria-label="t('Close network details')"
          @click="networkDetailsOpen = false"
        >
          <X
            :size="17"
          />
        </button>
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
        <button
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
        </button>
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
              @click="navigateWeb(item.name, navigate, $event)"
            >
              <component
                :is="item.icon"
                :size="18"
              />
              <span>{{ t(item.label) }}</span>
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
              @click="navigateWeb('external-ai-tools', navigate, $event)"
            >
              <Search :size="18" /><span>{{ t('Multi-AI Search') }}</span>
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
          <div class="mobile-navigation-title">
            <strong id="mobile-navigation-heading">{{ t('Navigation') }}</strong><button
              class="icon-button"
              type="button"
              :aria-label="t('Close navigation')"
              @click="mobileMenuOpen = false"
            >
              <X :size="20" />
            </button>
          </div>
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
                @click="navigateMobile(item.name, navigate, $event)"
              >
                <component
                  :is="item.icon"
                  :size="18"
                />
                <span>{{ t(item.label) }}</span>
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
                @click="navigateMobile('external-ai-tools', navigate, $event)"
              >
                <Search :size="18" /><span>{{ t('Multi-AI Search') }}</span>
              </a>
            </RouterLink>
          </nav>
        </div>
      </div>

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
          <span class="brand-mark">ஜெ</span><strong>{{ pageTitle }}</strong>
        </div>
        <section
          v-if="recoveryState"
          class="recovery-notice"
          role="status"
        >
          <div><strong>{{ recoveryState === 'blocked' ? 'Workspace data could not be saved safely.' : 'A recovery copy was preserved.' }}</strong><p>Download the recovery copy before reviewing or clearing browser data.</p></div>
          <button
            class="button button-secondary"
            type="button"
            @click="downloadRecoveryCopy"
          >
            Download recovery data
          </button>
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
                <button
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
                </button>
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
              <a
                class="footer-email-link"
                href="mailto:jeyamohan98@gmail.com"
              >
                <Mail
                  :size="14"
                  aria-hidden="true"
                />
                {{ t('Email') }}: jeyamohan98@gmail.com
              </a>
              <RouterLink
                class="footer-policy-link"
                :to="{ name: 'privacy-policy' }"
              >{{ t('Privacy Policy') }}</RouterLink>
            </nav>
            <span class="footer-copyright">© {{ new Date().getFullYear() }} Jeyamohan Manoharan. {{ t('All rights reserved.') }} Version 1.2.3(1)</span>
          </div>
        </footer>
      </main>
    </div>

    <div
      v-if="errorNotice"
      class="error-toast"
      role="alert"
    >
      <strong>{{ errorNotice.title }}</strong>
      <span>{{ errorNotice.message }}</span>
      <button
        class="icon-button"
        type="button"
        aria-label="Dismiss error"
        @click="errorNotice = null"
      >
        <X :size="16" />
      </button>
    </div>
  </div>
</template>
