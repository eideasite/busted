<script setup>
import { computed, onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import { ArrowDown, ArrowUp, BookOpen, Download, Eye, FilePlus2, Search, X } from 'lucide-vue-next'
import { useWorkspace } from '../stores/workspace.js'
import { createBookPdf, inspectPdfFile } from '../services/bookPdfExport.js'
import { richTextToPlainText } from '../utils/richText.js'
import { translate } from '../i18n.js'

const { workspace, posts, language } = useWorkspace()
const t = (text) => translate(text, language.value)
const bookTitle = ref('My Book')
const bookAuthor = ref(workspace.value.profile.name || '')
const includeContents = ref(true)
const searchQuery = ref('')
const orderIds = ref([])
const manualOrderChanged = ref(false)
const selectionCustomized = ref(false)
const initialSelectionReady = ref(false)
const pdfItems = shallowRef([])
const fileInput = ref(null)
const busy = ref(false)
const progressMessage = ref('')
const errorMessage = ref('')
const statusMessage = ref('')
const previewOpen = ref(false)
const previewBlob = shallowRef(null)
const previewUrl = ref('')
const previewFilename = ref('book.pdf')
const previewPageCount = ref(0)
let pdfSequence = 0

const availableItems = computed(() => {
  const articleItems = workspace.value.articles.map((article) => {
    const body = article.body || ''
    const searchText = richTextToPlainText(body)
    return {
      id: `article:${article.id}`,
      kind: 'article',
      title: article.title?.trim() || 'Untitled article',
      createdAt: article.createdAt,
      updatedAt: article.updatedAt,
      body,
      status: article.status || 'draft',
      searchText,
      hasContent: Boolean(article.title?.trim() || searchText.trim()),
    }
  })
  const postItems = posts.value.map((post) => {
    const text = post.text || ''
    return {
      id: `post:${post.id}`,
      kind: 'post',
      title: text.trim().slice(0, 76) || post.image?.name || 'Image post',
      createdAt: post.createdAt,
      text,
      image: post.image || null,
      searchText: text || post.image?.name || '',
      hasContent: Boolean(text.trim() || post.image?.src),
    }
  })
  return [...articleItems, ...postItems, ...pdfItems.value].sort((first, second) => {
    const firstTime = Date.parse(first.createdAt || '') || 0
    const secondTime = Date.parse(second.createdAt || '') || 0
    return firstTime - secondTime || first.title.localeCompare(second.title)
  })
})

const itemById = computed(() => new Map(availableItems.value.map((item) => [item.id, item])))
const selectedItems = computed(() => orderIds.value
  .map((id) => itemById.value.get(id))
  .filter(Boolean))
const filteredItems = computed(() => {
  const query = searchQuery.value.trim().toLocaleLowerCase()
  if (!query) return availableItems.value
  return availableItems.value.filter((item) => (
    `${item.title} ${item.kind} ${item.searchText || ''}`.toLocaleLowerCase().includes(query)
  ))
})
const selectedCount = computed(() => selectedItems.value.length)

watch(availableItems, (items) => {
  const availableIds = new Set(items.map((item) => item.id))
  const retainedIds = orderIds.value.filter((id) => availableIds.has(id))
  if (!initialSelectionReady.value) {
    initialSelectionReady.value = true
    orderIds.value = items
      .filter((item) => item.kind !== 'pdf' && item.hasContent)
      .map((item) => item.id)
    return
  }
  if (!selectionCustomized.value) {
    const retainedPdfIds = retainedIds.filter((id) => items.find((item) => item.id === id)?.kind === 'pdf')
    orderIds.value = [
      ...items.filter((item) => item.kind !== 'pdf' && item.hasContent).map((item) => item.id),
      ...retainedPdfIds,
    ]
    return
  }
  orderIds.value = retainedIds
}, { immediate: true })

watch([bookTitle, bookAuthor, includeContents, orderIds, pdfItems], clearPreview, { deep: true })

function clearPreview() {
  previewBlob.value = null
  previewFilename.value = 'book.pdf'
  previewPageCount.value = 0
  previewOpen.value = false
  if (previewUrl.value) URL.revokeObjectURL(previewUrl.value)
  previewUrl.value = ''
  statusMessage.value = ''
}

function formatDate(value) {
  const date = new Date(value || '')
  if (!Number.isFinite(date.getTime())) return t('Date unavailable')
  return new Intl.DateTimeFormat(language.value === 'ta' ? 'ta-IN' : 'en-GB', {
    dateStyle: 'medium',
  }).format(date)
}

function formatFileSize(bytes) {
  if (!Number.isFinite(bytes) || bytes < 0) return ''
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

function toggleItem(itemId) {
  selectionCustomized.value = true
  if (orderIds.value.includes(itemId)) {
    orderIds.value = orderIds.value.filter((id) => id !== itemId)
    return
  }
  if (manualOrderChanged.value) {
    orderIds.value = [...orderIds.value, itemId]
    return
  }
  const selectedIds = new Set([...orderIds.value, itemId])
  orderIds.value = availableItems.value.filter((item) => selectedIds.has(item.id)).map((item) => item.id)
}

function selectAllVisible() {
  selectionCustomized.value = true
  const selected = new Set([...orderIds.value, ...filteredItems.value.map((item) => item.id)])
  const sortedSelection = availableItems.value.filter((item) => selected.has(item.id)).map((item) => item.id)
  if (manualOrderChanged.value) {
    const newIds = sortedSelection.filter((id) => !orderIds.value.includes(id))
    orderIds.value = [...orderIds.value, ...newIds]
    return
  }
  orderIds.value = sortedSelection
}

function clearSelection() {
  selectionCustomized.value = true
  orderIds.value = []
  manualOrderChanged.value = false
}

function moveItem(index, direction) {
  const targetIndex = index + direction
  if (targetIndex < 0 || targetIndex >= orderIds.value.length) return
  const next = [...orderIds.value]
  ;[next[index], next[targetIndex]] = [next[targetIndex], next[index]]
  orderIds.value = next
  selectionCustomized.value = true
  manualOrderChanged.value = true
}

function createPdfItemId() {
  pdfSequence += 1
  const uniquePart = globalThis.crypto?.randomUUID?.() || `${Date.now()}-${pdfSequence}`
  return `pdf:${uniquePart}`
}

async function addPdfFiles(event) {
  const files = [...(event.target.files || [])]
  event.target.value = ''
  errorMessage.value = ''
  statusMessage.value = ''
  for (const [index, file] of files.entries()) {
    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      errorMessage.value = `${file.name}: ${t('Choose a PDF file.')}`
      continue
    }
    progressMessage.value = `${t('Reading PDF')} ${index + 1}/${files.length}: ${file.name}`
    try {
      const pageCount = await inspectPdfFile(file)
      const item = {
        id: createPdfItemId(),
        kind: 'pdf',
        title: file.name,
        createdAt: new Date().toISOString(),
        pageCount,
        file,
        searchText: file.name,
      }
      pdfItems.value = [...pdfItems.value, item]
      orderIds.value = [...orderIds.value, item.id]
    } catch (error) {
      const message = error instanceof Error ? error.message : t('Could not read the selected PDF.')
      errorMessage.value = message
    }
  }
  progressMessage.value = ''
}

function removeItem(item) {
  selectionCustomized.value = true
  if (item.kind === 'pdf') {
    pdfItems.value = pdfItems.value.filter((pdf) => pdf.id !== item.id)
  }
  orderIds.value = orderIds.value.filter((id) => id !== item.id)
}

function getProgressText(progress) {
  if (progress.stage === 'cover') return t('Preparing the cover...')
  if (progress.stage === 'content') {
    return `${t('Preparing')} ${progress.current}/${progress.total}: ${progress.title}`
  }
  if (progress.stage === 'contents') return t('Preparing the contents page...')
  if (progress.stage === 'saving') return t('Saving the book PDF...')
  return t('Preparing the book PDF...')
}

async function buildBookPdf() {
  if (!bookTitle.value.trim()) {
    errorMessage.value = t('Enter a title for this book.')
    return null
  }
  if (!selectedItems.value.length) {
    errorMessage.value = t('Select at least one item for this book.')
    return null
  }
  busy.value = true
  errorMessage.value = ''
  statusMessage.value = ''
  try {
    const result = await createBookPdf({
      title: bookTitle.value,
      author: bookAuthor.value,
      items: selectedItems.value,
      includeContents: includeContents.value,
      onProgress: (progress) => { progressMessage.value = getProgressText(progress) },
    })
    previewBlob.value = new Blob([result.bytes], { type: 'application/pdf' })
    previewUrl.value = URL.createObjectURL(previewBlob.value)
    previewFilename.value = result.filename
    previewPageCount.value = result.pageCount
    statusMessage.value = `${t('PDF ready')} · ${result.pageCount} ${t('pages')}`
    return result.filename
  } catch (error) {
    errorMessage.value = error instanceof Error ? error.message : t('The book PDF could not be created.')
    return null
  } finally {
    busy.value = false
    progressMessage.value = ''
  }
}

async function togglePreview() {
  if (busy.value) return
  if (previewOpen.value) {
    previewOpen.value = false
    return
  }
  if (!previewBlob.value) {
    const filename = await buildBookPdf()
    if (!filename) return
  }
  previewOpen.value = true
}

function downloadPreview() {
  if (!previewBlob.value) return
  const link = document.createElement('a')
  const url = URL.createObjectURL(previewBlob.value)
  link.href = url
  link.download = previewFilename.value
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000)
}

async function exportBook() {
  if (busy.value) return
  if (!previewBlob.value) {
    const filename = await buildBookPdf()
    if (!filename) return
  }
  downloadPreview()
  statusMessage.value = t('Book PDF downloaded.')
}

onBeforeUnmount(() => {
  if (previewUrl.value) URL.revokeObjectURL(previewUrl.value)
})
</script>

<template>
  <main class="page-wrap book-builder-page">
    <header class="book-builder-heading book-wave-in">
      <div>
        <p class="eyebrow">
          {{ t('A book from your writing') }}
        </p>
        <h1>{{ t('Book Builder') }}</h1>
        <p>{{ t('Choose articles, posts, and PDFs, arrange them, preview the finished book, and download one A5 PDF.') }}</p>
      </div>
      <BookOpen
        :size="34"
        aria-hidden="true"
      />
    </header>

    <section class="surface-card book-details-card book-wave-in book-wave-step-1">
      <h2>{{ t('Book details') }}</h2>
      <div class="book-details-grid">
        <label class="book-field">
          <span>{{ t('Book title') }}</span>
          <input
            v-model="bookTitle"
            type="text"
            maxlength="160"
            :placeholder="t('My Book')"
          >
        </label>
        <label class="book-field">
          <span>{{ t('Author') }}</span>
          <input
            v-model="bookAuthor"
            type="text"
            maxlength="120"
            :placeholder="t('Author name')"
          >
        </label>
      </div>
      <label class="book-option">
        <input
          v-model="includeContents"
          type="checkbox"
        >
        <span>{{ t('Add a table of contents') }}</span>
      </label>
      <p class="book-local-note">
        {{ t('A5 portrait · files are read only after you select them · nothing is uploaded or saved to the app automatically.') }}
      </p>
    </section>

    <section class="surface-card book-selection-card book-wave-in book-wave-step-2">
      <div class="book-section-heading">
        <div>
          <h2>{{ t('Choose your content') }} <span class="count-badge">{{ selectedCount }}</span></h2>
          <p>{{ t('All non-empty saved articles and posts are selected oldest-first. Uncheck items to customize; added PDF files are included automatically.') }}</p>
        </div>
        <div class="book-selection-actions">
          <button
            class="button button-secondary"
            type="button"
            @click="fileInput?.click()"
          >
            <FilePlus2 :size="17" />{{ t('Add PDF files') }}
          </button>
          <input
            ref="fileInput"
            class="visually-hidden"
            type="file"
            accept="application/pdf,.pdf"
            multiple
            @change="addPdfFiles"
          >
        </div>
      </div>

      <div class="book-content-tools">
        <label class="book-search">
          <Search
            :size="17"
            aria-hidden="true"
          />
          <input
            v-model="searchQuery"
            type="search"
            :placeholder="t('Search articles, posts, and files')"
          >
        </label>
        <div class="book-inline-actions">
          <button
            class="text-button"
            type="button"
            :disabled="!filteredItems.length"
            @click="selectAllVisible"
          >
            {{ t('Select visible') }}
          </button>
          <button
            class="text-button"
            type="button"
            :disabled="!selectedCount"
            @click="clearSelection"
          >
            {{ t('Clear selection') }}
          </button>
        </div>
      </div>

      <p
        v-if="!filteredItems.length"
        class="book-empty-list"
      >
        {{ t('No matching content. Create an article or post, or add a PDF file.') }}
      </p>
      <div
        v-else
        class="book-content-list"
      >
        <label
          v-for="item in filteredItems"
          :key="item.id"
          class="book-content-option"
        >
          <input
            type="checkbox"
            :checked="orderIds.includes(item.id)"
            @change="toggleItem(item.id)"
          >
          <span class="book-content-option-copy">
            <strong>{{ item.title }}</strong>
            <small>{{ item.kind === 'pdf' ? `${item.pageCount} ${t('pages')} · ${formatFileSize(item.file.size)}` : formatDate(item.createdAt) }}</small>
          </span>
          <span class="book-type-badge">{{ t(item.kind === 'pdf' ? 'PDF file' : item.kind === 'article' ? 'Article' : 'Post item') }}</span>
        </label>
      </div>
    </section>

    <section class="surface-card book-order-card book-wave-in book-wave-step-3">
      <div class="book-section-heading">
        <div>
          <h2>{{ t('Book order') }}</h2>
          <p>{{ t('Selected items appear here in their final order.') }}</p>
        </div>
      </div>
      <ol
        v-if="selectedItems.length"
        class="book-order-list"
      >
        <li
          v-for="(item, index) in selectedItems"
          :key="item.id"
        >
          <span class="book-order-number">{{ index + 1 }}</span>
          <span class="book-order-title">
            <strong>{{ item.title }}</strong>
            <small>{{ t(item.kind === 'pdf' ? 'PDF file' : item.kind === 'article' ? 'Article' : 'Post item') }}</small>
          </span>
          <div class="book-order-actions">
            <button
              class="icon-button"
              type="button"
              :aria-label="t('Move up')"
              :disabled="index === 0"
              @click="moveItem(index, -1)"
            >
              <ArrowUp :size="17" />
            </button>
            <button
              class="icon-button"
              type="button"
              :aria-label="t('Move down')"
              :disabled="index === selectedItems.length - 1"
              @click="moveItem(index, 1)"
            >
              <ArrowDown :size="17" />
            </button>
            <button
              class="icon-button"
              type="button"
              :aria-label="t('Remove from book')"
              @click="removeItem(item)"
            >
              <X :size="17" />
            </button>
          </div>
        </li>
      </ol>
      <p
        v-else
        class="book-empty-list"
      >
        {{ t('Select at least one article, post, or PDF to begin.') }}
      </p>
    </section>

    <aside
      class="book-fidelity-note book-wave-in book-wave-step-4"
      role="note"
    >
      <strong>{{ t('PDF appearance note') }}</strong>
      <span>{{ t('Article and post pages are rendered to preserve Tamil and rich-text appearance; their text may not be selectable or searchable. Selected PDF pages are embedded locally. Large selections can take time and use browser memory; split a very large book if needed.') }}</span>
    </aside>

    <div class="book-export-actions book-wave-in book-wave-step-5">
      <button
        class="button button-secondary"
        type="button"
        :disabled="busy || !selectedCount"
        @click="togglePreview"
      >
        <Eye :size="17" />{{ previewOpen ? t('Hide preview') : t('Preview book PDF') }}
      </button>
      <button
        class="button button-primary"
        type="button"
        :disabled="busy || !selectedCount"
        @click="exportBook"
      >
        <Download :size="17" />{{ t('Download book PDF') }}
      </button>
    </div>

    <p
      v-if="errorMessage"
      class="book-message book-error"
      role="alert"
    >
      {{ errorMessage }}
    </p>
    <p
      v-else-if="busy"
      class="book-message"
      role="status"
    >
      {{ progressMessage }}
    </p>
    <p
      v-else-if="statusMessage"
      class="book-message"
      role="status"
    >
      {{ statusMessage }}
    </p>

    <section
      v-if="previewOpen && previewUrl"
      class="surface-card book-preview-panel book-wave-in"
    >
      <div class="book-preview-heading">
        <div>
          <h2>{{ t('Book PDF preview') }}</h2>
          <p>{{ previewPageCount }} {{ t('pages') }} · {{ bookTitle }}</p>
        </div>
        <button
          class="text-button"
          type="button"
          @click="previewOpen = false"
        >
          {{ t('Close preview') }}
        </button>
      </div>
      <iframe
        :src="previewUrl"
        :title="t('Book PDF preview')"
        class="book-pdf-frame"
      />
    </section>
  </main>
</template>

<style scoped>
.book-builder-page {
  display: grid;
  gap: 1.25rem;
  padding-bottom: 3rem;
}

.book-wave-in {
  animation: book-wave-in 520ms cubic-bezier(.2, .75, .25, 1) both;
}

.book-wave-step-1 { animation-delay: 70ms; }
.book-wave-step-2 { animation-delay: 140ms; }
.book-wave-step-3 { animation-delay: 210ms; }
.book-wave-step-4 { animation-delay: 280ms; }
.book-wave-step-5 { animation-delay: 350ms; }

@keyframes book-wave-in {
  0% { opacity: 0; transform: translateY(14px) scale(.99); }
  68% { opacity: 1; transform: translateY(-2px) scale(1); }
  100% { opacity: 1; transform: translateY(0); }
}

.book-builder-heading,
.book-section-heading,
.book-preview-heading {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 1rem;
}

.book-builder-heading > svg {
  flex: 0 0 auto;
  color: var(--accent-color, #536b78);
}

.book-builder-heading h1,
.book-section-heading h2,
.book-preview-heading h2,
.book-details-card h2 {
  margin: 0;
}

.book-builder-heading p,
.book-section-heading p,
.book-preview-heading p,
.book-local-note {
  margin: 0.45rem 0 0;
  color: var(--text-muted, #68727d);
  line-height: 1.55;
}

.book-details-card,
.book-selection-card,
.book-order-card,
.book-preview-panel {
  padding: clamp(1rem, 3vw, 1.5rem);
}

.book-details-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 1rem;
  margin-top: 1rem;
}

.book-field {
  display: grid;
  gap: 0.4rem;
  font-weight: 650;
}

.book-field input,
.book-search input {
  min-width: 0;
  width: 100%;
  border: 1px solid var(--border-color, #d6dde1);
  border-radius: 0.7rem;
  padding: 0.75rem 0.85rem;
  color: var(--text-color, #20252b);
  background: var(--surface-color, #fff);
  font: inherit;
}

.book-option {
  display: inline-flex;
  align-items: center;
  gap: 0.6rem;
  margin-top: 1rem;
}

.book-option input,
.book-content-option > input {
  width: 1.1rem;
  height: 1.1rem;
  accent-color: var(--accent-color, #536b78);
}

.book-local-note {
  font-size: 0.9rem;
}

.book-selection-actions,
.book-inline-actions,
.book-export-actions {
  display: flex;
  align-items: center;
  gap: 0.65rem;
  flex-wrap: wrap;
}

.book-content-tools {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  margin: 1.1rem 0 0.75rem;
}

.book-search {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  min-width: min(100%, 20rem);
  color: var(--text-muted, #68727d);
}

.book-search input {
  padding: 0.65rem 0.75rem;
}

.book-inline-actions {
  justify-content: flex-end;
}

.book-content-list {
  display: grid;
  gap: 0.5rem;
  max-height: 26rem;
  overflow: auto;
  padding: 0.15rem;
}

.book-content-option {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  min-width: 0;
  padding: 0.75rem;
  border: 1px solid var(--border-color, #e0e5e8);
  border-radius: 0.75rem;
  cursor: pointer;
}

.book-content-option-copy,
.book-order-title {
  display: grid;
  gap: 0.2rem;
  min-width: 0;
  flex: 1;
}

.book-content-option-copy strong,
.book-order-title strong {
  overflow-wrap: anywhere;
}

.book-content-option-copy small,
.book-order-title small {
  color: var(--text-muted, #68727d);
  font-size: 0.82rem;
}

.book-type-badge,
.book-order-number {
  flex: 0 0 auto;
  border-radius: 999px;
  padding: 0.25rem 0.55rem;
  color: var(--text-muted, #68727d);
  background: var(--subtle-surface, #f1f4f5);
  font-size: 0.78rem;
}

.book-order-list {
  display: grid;
  gap: 0.5rem;
  margin: 0.85rem 0 0;
  padding: 0;
  list-style: none;
}

.book-order-list li {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  min-width: 0;
  padding: 0.7rem;
  border: 1px solid var(--border-color, #e0e5e8);
  border-radius: 0.75rem;
}

.book-order-actions {
  display: flex;
  gap: 0.25rem;
}

.book-order-actions .icon-button {
  width: 2.15rem;
  height: 2.15rem;
}

.book-empty-list {
  margin: 1rem 0 0;
  padding: 1rem;
  border-radius: 0.75rem;
  color: var(--text-muted, #68727d);
  background: var(--subtle-surface, #f7f8f8);
}

.book-fidelity-note {
  display: grid;
  gap: 0.35rem;
  padding: 0.9rem 1rem;
  border-left: 3px solid var(--accent-color, #536b78);
  border-radius: 0.5rem;
  color: var(--text-color, #20252b);
  background: var(--subtle-surface, #f1f4f5);
  line-height: 1.5;
}

.book-fidelity-note span {
  color: var(--text-muted, #68727d);
  font-size: 0.9rem;
}

.book-export-actions {
  justify-content: flex-end;
}

.book-message {
  margin: 0;
  color: var(--text-muted, #68727d);
}

.book-error {
  color: var(--danger-color, #a43131);
}

.book-preview-panel {
  display: grid;
  gap: 1rem;
}

.book-pdf-frame {
  display: block;
  width: 100%;
  min-height: min(78vh, 60rem);
  border: 1px solid var(--border-color, #d6dde1);
  border-radius: 0.75rem;
  background: #e9edef;
}

@media (max-width: 680px) {
  .book-details-grid {
    grid-template-columns: 1fr;
  }

  .book-content-tools,
  .book-section-heading,
  .book-preview-heading {
    align-items: stretch;
    flex-direction: column;
  }

  .book-search {
    min-width: 0;
  }

  .book-inline-actions {
    justify-content: flex-start;
  }

  .book-selection-actions .button {
    width: 100%;
    justify-content: center;
  }

  .book-order-list li {
    align-items: flex-start;
    flex-wrap: wrap;
  }

  .book-order-title {
    flex-basis: calc(100% - 4.5rem);
  }

  .book-order-actions {
    width: 100%;
    justify-content: flex-end;
  }

  .book-export-actions {
    display: grid;
    grid-template-columns: 1fr;
  }

  .book-export-actions .button {
    justify-content: center;
  }

  .book-pdf-frame {
    min-height: 68vh;
  }
}
</style>
