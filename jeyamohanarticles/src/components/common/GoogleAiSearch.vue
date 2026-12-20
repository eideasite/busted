<script setup>
import { nextTick, onBeforeUnmount, ref } from 'vue'
import { Mic, Plus, ScanLine, Search, Sparkles, X } from 'lucide-vue-next'
import LoadingDots from './LoadingDots.vue'
import {
  aiSearchQuery,
  lastSubmittedGoogleSearchQuery,
  openGoogleAiModeSearch,
} from '../../services/aiSearch.js'

defineOptions({ inheritAttrs: false })

const props = defineProps({
  label: {
    type: String,
    required: true,
  },
  clearLabel: {
    type: String,
    required: true,
  },
  editLabel: {
    type: String,
    required: true,
  },
  errorLabel: {
    type: String,
    required: true,
  },
  submitLabel: {
    type: String,
    required: true,
  },
  successLabel: {
    type: String,
    required: true,
  },
  loadingLabel: {
    type: String,
    required: true,
  },
})

const query = aiSearchQuery
const searching = ref(false)
const searchError = ref('')
const searchStatus = ref('')
const searchInput = ref(null)
const dictation = ref(null)

function startVoiceSearch() {
  if (searching.value) return
  const SpeechRecognitionApi = window.SpeechRecognition || window.webkitSpeechRecognition
  if (!SpeechRecognitionApi) {
    searchError.value = 'Voice search is not supported in this browser.'
    return
  }
  if (dictation.value) {
    dictation.value.stop()
    dictation.value = null
    return
  }
  const recognition = new SpeechRecognitionApi()
  dictation.value = recognition
  recognition.continuous = false
  recognition.interimResults = true
  recognition.lang = document.documentElement.lang || 'en-US'
  recognition.onresult = (event) => {
    const transcript = Array.from(event.results)
      .map((result) => result[0]?.transcript || '')
      .join(' ')
      .trim()
    if (transcript) query.value = transcript
  }
  recognition.onerror = () => {
    dictation.value = null
  }
  recognition.onend = () => {
    dictation.value = null
  }
  recognition.start()
}

function openGoogleLens() {
  const lensUrl = 'https://lens.google.com/'
  window.open(lensUrl, '_blank', 'noopener,noreferrer')
}

onBeforeUnmount(() => {
  dictation.value?.stop()
  dictation.value = null
})

function focusSearchInput() {
  nextTick(() => searchInput.value?.focus())
}

function clearSearchQuery() {
  if (searching.value) return
  query.value = ''
  searchError.value = ''
  searchStatus.value = ''
  focusSearchInput()
}

function editSearchQuery() {
  if (searching.value) return
  if (!query.value.trim() && lastSubmittedGoogleSearchQuery.value) {
    query.value = lastSubmittedGoogleSearchQuery.value
  }
  searchError.value = ''
  searchStatus.value = ''
  focusSearchInput()
}

function openGoogleSearch() {
  if (searching.value) return
  const searchQuery = query.value
  if (!searchQuery.trim()) return

  searching.value = true
  searchError.value = ''
  searchStatus.value = ''
  try {
    const opened = openGoogleAiModeSearch(searchQuery)
    if (opened) {
      lastSubmittedGoogleSearchQuery.value = searchQuery
      query.value = ''
      searchStatus.value = props.successLabel
    } else {
      searchError.value = props.errorLabel
    }
  } catch {
    searchError.value = props.errorLabel
  } finally {
    searching.value = false
  }
}

function submitSearch() {
  if (!query.value.trim() || searching.value) return
  openGoogleSearch()
}
</script>

<template>
  <form
    v-bind="$attrs"
    class="header-search"
    role="search"
    :aria-busy="searching"
    @submit.prevent="submitSearch"
  >
    <button
      class="mobile-search-plus"
      type="button"
      aria-label="Start a new search"
      title="Start a new search"
      @click="editSearchQuery"
    >
      <Plus
        :size="20"
        aria-hidden="true"
      />
    </button>
    <Search
      class="desktop-search-icon"
      :size="18"
      aria-hidden="true"
    />
    <input
      ref="searchInput"
      v-model="query"
      :aria-label="props.label"
      placeholder="Ask Google"
      :disabled="searching"
    >
    <button
      class="mobile-search-action mobile-search-mic"
      :class="{ 'is-listening': dictation }"
      type="button"
      :aria-label="dictation ? 'Stop voice search' : 'Start voice search'"
      :title="dictation ? 'Stop voice search' : 'Start voice search'"
      :disabled="searching"
      @click="startVoiceSearch"
    >
      <Mic
        :size="19"
        aria-hidden="true"
      />
    </button>
    <button
      class="mobile-search-action"
      type="button"
      aria-label="Search with Google Lens"
      title="Search with Google Lens"
      :disabled="searching"
      @click="openGoogleLens"
    >
      <ScanLine
        :size="19"
        aria-hidden="true"
      />
    </button>
    <v-btn
      v-if="query"
      class="search-query-action"
      type="button"
      :aria-label="props.clearLabel"
      :title="props.clearLabel"
      :disabled="searching || !query"
      @click="clearSearchQuery"
    >
      <X
        :size="17"
        aria-hidden="true"
      />
    </v-btn>
    <button
      class="search-submit ai-hover-button"
      type="submit"
      :disabled="searching || !query.trim()"
    >
      <template v-if="searching">
        {{ props.loadingLabel }}
        <LoadingDots />
      </template>
      <template v-else>
        <span class="desktop-submit-label">{{ props.submitLabel }}</span>
        <span class="mobile-submit-label">
          <Sparkles
            :size="16"
            aria-hidden="true"
          />
          AI Mode
        </span>
      </template>
    </button>
    <span
      v-if="searchError || searchStatus"
      class="header-search-message"
      :class="{ 'has-error': searchError }"
      :role="searchError ? 'alert' : 'status'"
    >
      {{ searchError || searchStatus }}
    </span>
  </form>
</template>
