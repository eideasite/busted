<script setup>
import { computed, onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import { ArrowDown, ArrowUp, BookOpen, Download, Eye, FilePlus2, Search, X } from 'lucide-vue-next'
import { useWorkspace } from '../stores/workspace.js'
import { createBookPdf, inspectPdfFile } from '../services/bookPdfExport.js'
import { richTextToPlainText } from '../utils/richText.js'
import { getAppLanguage } from '../utils/languages.js'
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
  return new Intl.DateTimeFormat(getAppLanguage(language.value).locale, {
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

    <v-card
      class="book-details-card book-wave-in book-wave-step-1"
      variant="outlined"
    >
      <h2>{{ t('Book details') }}</h2>
      <div class="book-details-grid">
        <v-text-field
          v-model="bookTitle"
          :label="t('Book title')"
          :placeholder="t('My Book')"
          maxlength="160"
          hide-details="auto"
        />
        <v-text-field
          v-model="bookAuthor"
          :label="t('Author')"
          :placeholder="t('Author name')"
          maxlength="120"
          hide-details="auto"
        />
      </div>
      <v-checkbox
        v-model="includeContents"
        :label="t('Add a table of contents')"
        density="compact"
        hide-details
      />
      <p class="book-local-note">
        {{ t('A5 portrait · files are read only after you select them · nothing is uploaded or saved to the app automatically.') }}
      </p>
    </v-card>

    <v-card
      class="book-selection-card book-wave-in book-wave-step-2"
      variant="outlined"
    >
      <div class="book-section-heading">
        <div>
          <h2>{{ t('Choose your content') }} <span class="count-badge">{{ selectedCount }}</span></h2>
          <p>{{ t('All non-empty saved articles and posts are selected oldest-first. Uncheck items to customize; added PDF files are included automatically.') }}</p>
        </div>
        <div class="book-selection-actions">
          <v-btn
            color="primary"
            variant="outlined"
            @click="fileInput?.click()"
          >
            <FilePlus2 :size="17" />{{ t('Add PDF files') }}
          </v-btn>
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
        <v-text-field
          v-model="searchQuery"
          :label="t('Search articles, posts, and files')"
          variant="outlined"
          density="compact"
          clearable
          hide-details
          class="book-search-field"
        >
          <template #prepend-inner>
            <Search
              :size="17"
              aria-hidden="true"
            />
          </template>
        </v-text-field>
        <div class="book-inline-actions">
          <v-btn
            variant="text"
            :disabled="!filteredItems.length"
            @click="selectAllVisible"
          >
            {{ t('Select visible') }}
          </v-btn>
          <v-btn
            variant="text"
            :disabled="!selectedCount"
            @click="clearSelection"
          >
            {{ t('Clear selection') }}
          </v-btn>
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
    </v-card>

    <v-card
      class="book-order-card book-wave-in book-wave-step-3"
      variant="outlined"
    >
      <div class="book-section-heading">
        <div>
          <h2>{{ t('Book order') }}</h2>
          <p>{{ t('Selected items appear here in their final order.') }}</p>
        </div>
      </div>
      <div
        v-if="selectedItems.length"
        class="book-outline-v-table-wrap"
      >
        <v-table
          class="book-outline-v-table"
          density="comfortable"
        >
          <thead>
            <tr>
              <th scope="col">
                {{ t('Order') }}
              </th>
              <th scope="col">
                {{ t('Title') }}
              </th>
              <th scope="col">
                {{ t('Type') }}
              </th>
              <th scope="col">
                {{ t('Actions') }}
              </th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="(item, index) in selectedItems"
              :key="item.id"
            >
              <td :data-label="t('Order')">
                <span class="book-order-number">{{ index + 1 }}</span>
              </td>
              <td
                class="book-outline-title-cell"
                :data-label="t('Title')"
              >
                <strong>{{ item.title }}</strong>
              </td>
              <td :data-label="t('Type')">
                <span class="book-type-badge">{{ t(item.kind === 'pdf' ? 'PDF file' : item.kind === 'article' ? 'Article' : 'Post item') }}</span>
              </td>
              <td
                class="book-outline-actions-cell"
                :data-label="t('Actions')"
              >
                <div class="book-order-actions">
                  <v-btn
                    icon
                    size="small"
                    variant="text"
                    :aria-label="t('Move up')"
                    :disabled="index === 0"
                    @click="moveItem(index, -1)"
                  >
                    <ArrowUp :size="17" />
                  </v-btn>
                  <v-btn
                    icon
                    size="small"
                    variant="text"
                    :aria-label="t('Move down')"
                    :disabled="index === selectedItems.length - 1"
                    @click="moveItem(index, 1)"
                  >
                    <ArrowDown :size="17" />
                  </v-btn>
                  <v-btn
                    icon
                    size="small"
                    color="error"
                    variant="text"
                    :aria-label="t('Remove from book')"
                    @click="removeItem(item)"
                  >
                    <X :size="17" />
                  </v-btn>
                </div>
              </td>
            </tr>
          </tbody>
        </v-table>
      </div>
      <p
        v-else
        class="book-empty-list"
      >
        {{ t('Select at least one article, post, or PDF to begin.') }}
      </p>
    </v-card>

    <aside
      class="book-fidelity-note book-wave-in book-wave-step-4"
      role="note"
    >
      <strong>{{ t('PDF appearance note') }}</strong>
      <span>{{ t('Article and post pages are rendered to preserve writing and reading clarity with rich text; their text may not be selectable or searchable. Selected PDF pages are embedded locally. Large selections can take time and use browser memory; split a very large book if needed.') }}</span>
    </aside>

    <div class="book-export-actions book-wave-in book-wave-step-5">
      <v-btn
        color="primary"
        variant="outlined"
        :disabled="busy || !selectedCount"
        @click="togglePreview"
      >
        <Eye :size="17" />{{ previewOpen ? t('Hide preview') : t('Preview book PDF') }}
      </v-btn>
      <v-btn
        color="primary"
        variant="flat"
        :disabled="busy || !selectedCount"
        @click="exportBook"
      >
        <Download :size="17" />{{ t('Download book PDF') }}
      </v-btn>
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

    <v-card
      v-if="previewOpen && previewUrl"
      class="book-preview-panel book-wave-in"
      variant="outlined"
    >
      <div class="book-preview-heading">
        <div>
          <h2>{{ t('Book PDF preview') }}</h2>
          <p>{{ previewPageCount }} {{ t('pages') }} · {{ bookTitle }}</p>
        </div>
        <v-btn
          variant="text"
          @click="previewOpen = false"
        >
          {{ t('Close preview') }}
        </v-btn>
      </div>
      <iframe
        :src="previewUrl"
        :title="t('Book PDF preview')"
        class="book-pdf-frame"
      />
    </v-card>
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

.book-search-field {
  min-width: min(100%, 20rem);
  flex: 1 1 20rem;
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

.book-content-option-copy {
  display: grid;
  gap: 0.2rem;
  min-width: 0;
  flex: 1;
}

.book-content-option-copy strong,
.book-outline-title-cell strong {
  overflow-wrap: anywhere;
}

.book-content-option-copy small {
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

.book-outline-v-table-wrap {
  margin-top: 0.85rem;
  overflow: hidden;
  border: 1px solid var(--line);
  border-radius: 0.75rem;
}

.book-outline-v-table {
  overflow: hidden;
  border: 1px solid var(--line);
  border-radius: 0.75rem;
  background: var(--surface);
}

.book-outline-v-table :deep(table) {
  width: 100%;
  border-collapse: collapse;
  text-align: left;
}

.book-outline-v-table :deep(th),
.book-outline-v-table :deep(td) {
  padding: 0.7rem 0.85rem;
  border-bottom: 1px solid var(--line);
}

.book-outline-v-table :deep(th) {
  background: var(--surface-muted);
  color: var(--muted);
  font-size: 0.76rem;
  font-weight: 650;
  letter-spacing: 0.03em;
}

.book-outline-v-table :deep(tbody tr:last-child td) {
  border-bottom: 0;
}

.book-outline-title-cell {
  min-width: 12rem;
  overflow-wrap: anywhere;
}

.book-outline-actions-cell {
  width: 1%;
  white-space: nowrap;
}

.book-order-actions {
  display: flex;
  align-items: center;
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

  .book-search-field {
    min-width: 0;
    width: 100%;
  }

  .book-inline-actions {
    display: grid;
    width: 100%;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    justify-content: start;
  }

  .book-inline-actions > :nth-child(n + 3) {
    grid-column: 1 / -1;
    width: 100%;
  }

  .book-selection-actions .v-btn {
    width: 100%;
    justify-content: center;
  }

  .book-selection-actions {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .book-selection-actions > :nth-child(n + 3) {
    grid-column: 1 / -1;
  }

  .book-outline-v-table-wrap {
    overflow: visible;
    border: 0;
  }

  .book-outline-v-table {
    overflow: visible;
    border: 0;
    background: transparent;
  }

  .book-outline-v-table :deep(.v-table__wrapper) {
    overflow: visible;
  }

  .book-outline-v-table :deep(table),
  .book-outline-v-table :deep(tbody) {
    display: block;
  }

  .book-outline-v-table :deep(thead) {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip: rect(0, 0, 0, 0);
    clip-path: inset(50%);
    white-space: nowrap;
  }

  .book-outline-v-table :deep(tbody) {
    display: grid;
    gap: 0.55rem;
  }

  .book-outline-v-table :deep(tr) {
    display: grid;
    gap: 0.45rem;
    padding: 0.7rem;
    border: 1px solid var(--line);
    border-radius: 0.75rem;
    background: var(--surface);
  }

  .book-outline-v-table :deep(td) {
    display: grid;
    width: auto;
    min-width: 0;
    grid-template-columns: 4.5rem minmax(0, 1fr);
    align-items: center;
    gap: 0.65rem;
    padding: 0;
    border: 0;
    white-space: normal;
  }

  .book-outline-v-table :deep(td::before) {
    color: var(--muted);
    content: attr(data-label);
    font-size: 0.75rem;
    font-weight: 600;
  }

  .book-outline-v-table .book-outline-actions-cell .book-order-actions {
    display: grid;
    grid-template-columns: repeat(2, 40px);
  }

  .book-order-actions > :nth-child(n + 3) {
    grid-column: 1 / -1;
    justify-self: start;
  }

  .book-order-actions {
    align-items: start;
  }

  .book-export-actions {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .book-export-actions > :nth-child(n + 3) {
    grid-column: 1 / -1;
  }

  .book-export-actions .v-btn {
    justify-content: center;
  }

  .book-pdf-frame {
    min-height: 68vh;
  }
}
</style>
