<script setup>
import { computed, ref, watch } from 'vue'
import { fetchOnThisDayEntries } from '../../utils/onThisDay.js'

const props = defineProps({
  now: {
    type: Date,
    required: true,
  },
})

const timeLabel = computed(() => new Intl.DateTimeFormat(undefined, {
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
}).format(props.now))

const dateLabel = computed(() => new Intl.DateTimeFormat(undefined, {
  weekday: 'long',
  year: 'numeric',
  month: 'long',
  day: 'numeric',
}).format(props.now))
const dayKey = computed(() => `${props.now.getMonth() + 1}/${props.now.getDate()}`)
const entries = ref([])
const loading = ref(false)
const loadError = ref('')
const retryCount = ref(0)
const entryIcons = {
  holidays: '🌿',
  events: '💡',
  births: '🚀',
}

watch([dayKey, retryCount], ([key], _, onCleanup) => {
  const controller = new AbortController()
  let active = true
  let timedOut = false
  const timeoutId = setTimeout(() => {
    timedOut = true
    controller.abort()
  }, 12000)

  onCleanup(() => {
    active = false
    clearTimeout(timeoutId)
    controller.abort()
  })

  loading.value = true
  loadError.value = ''
  entries.value = []

  fetchOnThisDayEntries(props.now, { signal: controller.signal })
    .then((results) => {
      if (active && key === dayKey.value) {
        entries.value = results.map((entry, index) => ({
          ...entry,
          icon: entryIcons[entry.category] || (index === 0 ? '🌙' : '✨'),
        }))
      }
    })
    .catch(() => {
      if (active && key === dayKey.value) {
        loadError.value = timedOut
          ? 'Today’s links took too long to load. Try again.'
          : 'Today’s links could not be loaded. Check your connection and try again.'
      }
    })
    .finally(() => {
      if (active && key === dayKey.value) {
        loading.value = false
        clearTimeout(timeoutId)
      }
    })
}, { immediate: true })
</script>

<template>
  <section
    class="daily-briefing"
    aria-labelledby="daily-briefing-title"
  >
    <header class="daily-briefing-heading">
      <h2 id="daily-briefing-title">
        See the time
      </h2>
      <time :datetime="props.now.toISOString()">{{ timeLabel }}</time>
      <p>{{ dateLabel }}</p>
    </header>

    <h3 class="daily-briefing-explore">
      Explore
    </h3>
    <nav
      class="daily-briefing-links"
      aria-label="Related links"
      aria-live="polite"
    >
      <p
        v-if="loading"
        class="daily-briefing-status"
        role="status"
      >
        Loading today’s links…
      </p>
      <div
        v-else-if="loadError"
        class="daily-briefing-status daily-briefing-error"
        role="status"
      >
        <span>{{ loadError }}</span>
        <button
          class="daily-briefing-retry"
          type="button"
          @click="retryCount += 1"
        >
          Retry
        </button>
      </div>
      <p
        v-else-if="entries.length === 0"
        class="daily-briefing-status"
        role="status"
      >
        No related links are available for today.
      </p>
      <a
        v-for="entry in entries"
        v-else
        :key="entry.href"
        :href="entry.href"
        :title="entry.summary"
        target="_blank"
        rel="noopener noreferrer"
      >
        <span
          class="daily-briefing-icon"
          aria-hidden="true"
        >{{ entry.icon }}</span>
        <span class="daily-briefing-link-copy">
          <strong>{{ entry.title }}</strong>
          <span>{{ entry.summary }}</span>
        </span>
      </a>
    </nav>
    <p class="daily-briefing-attribution">
      Daily highlights from
      <a
        href="https://api.wikimedia.org/wiki/Feed_API/Reference/On_this_day"
        target="_blank"
        rel="noopener noreferrer"
      >Wikimedia</a>
    </p>
  </section>
</template>
