<script setup>
import { useWorkspace } from '../stores/workspace.js'
import { translate } from '../i18n.js'

const { language } = useWorkspace()
const t = (text) => translate(text, language.value)
const formatDate = (value) => new Intl.DateTimeFormat(language.value, {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
}).format(new Date(`${value}T12:00:00Z`))

const updates = [
  {
    date: '2026-12-19',
    title: 'System startup and workspace readiness',
    items: [
      'Startup now waits for saved articles and highlights before opening the workspace.',
      'The four-second launch animation ends with All systems go after workspace data is ready.',
      'Repaired corrupted symbols in the launch animation.',
    ],
  },
  {
    date: '2026-12-18',
    title: 'Navigation and scheduled refresh',
    items: [
      'The Writing & Reading brand link opens Settings and appears active on that page.',
      'Added an accessible shimmer skeleton while switching between pages.',
      'Added opt-in 9:54 AM and PM device-local notifications that reload the app after five seconds while it is open. Save writing first; unsaved editor work may be lost.',
    ],
  },
  {
    date: '2026-12-18',
    title: 'Book Builder and device-aware navigation',
    items: [
      'Added an A5 book builder that preselects non-empty saved articles and posts oldest-first; users can reorder them, add selected PDFs, and preview or download a book with a cover, contents, author, running title, and page numbers.',
      'Article and post pages are rendered to preserve writing and reading clarity with rich text; their text may not be selectable or searchable in the generated PDF.',
      'Navigation now switches between a compact mobile menu and a wide-screen sidebar based on viewport width, and keeps separate local Mobile and Web visit topics without an app-imposed expiry.',
    ],
  },
  {
    date: '2026-12-18',
    title: 'Profile and change history',
    items: [
      'Added the Writer badge and profile motto to the profile and app header.',
      'Profile saves now record before-and-after values locally, with date, field, and text filters.',
      'Profile history stays in this browser and does not sync across devices.',
    ],
  },
  {
    date: '2026-12-18',
    title: 'Writing and translation tools',
    items: [
      'Added local extractive summaries with a choice to save the result as a draft or a new post.',
      'Added full-post translation with Google as the primary provider and MyMemory as a fallback.',
      'Google translation requires a server-side API key; provider limits still apply.',
    ],
  },
  {
    date: '2026-12-18',
    title: 'App-wide ambient music',
    items: [
      'Added opt-in, locally generated background music with a saved volume setting.',
      'Prevented rapid toggles from creating duplicate audio contexts.',
    ],
  },
]
</script>

<template>
  <main class="page-wrap changelog-page">
    <div class="page-heading">
      <span class="eyebrow">{{ t('Changelog') }}</span>
      <h1>{{ t("What's new") }}</h1>
      <p>{{ t('A record of recent development updates in this workspace.') }}</p>
    </div>

    <div class="changelog-list">
      <section
        v-for="update in updates"
        :key="`${update.date}-${update.title}`"
        class="surface-card changelog-entry"
      >
        <div class="changelog-entry-heading">
          <div>
            <time
              class="changelog-date"
              :datetime="update.date"
            >{{ formatDate(update.date) }}</time>
            <h2>{{ t(update.title) }}</h2>
          </div>
          <span class="local-badge">{{ t('Development update') }}</span>
        </div>
        <ul>
          <li
            v-for="item in update.items"
            :key="item"
          >
            {{ t(item) }}
          </li>
        </ul>
      </section>
    </div>

    <p class="changelog-disclaimer">
      {{ t('These notes describe workspace changes and do not confirm a production deployment.') }}
    </p>
  </main>
</template>
