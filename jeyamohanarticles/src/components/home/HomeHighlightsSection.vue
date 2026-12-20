<script setup>
import { ref } from 'vue'
import { ChevronRight, ImagePlus } from 'lucide-vue-next'
import { translate } from '../../i18n.js'

const props = defineProps({
  collections: {
    type: Array,
    required: true,
  },
  articles: {
    type: Array,
    required: true,
  },
  language: {
    type: String,
    required: true,
  },
})

const emit = defineEmits(['open-manager', 'preview-collection', 'edit-collection', 'open-article'])
const t = (text) => translate(text, props.language)
const previewVisible = ref(true)

function openHighlight(articleId) {
  const article = props.articles.find((item) => item.id === articleId) || { id: articleId }
  emit('open-article', article)
}
</script>

<template>
  <section class="content-section home-highlights-section">
    <div class="section-title-row">
      <h2>{{ t('Highlights') }}</h2>
      <div class="highlight-preview-switch">
        <span class="highlight-preview-switch-copy">
          <small>{{ t(previewVisible ? 'On' : 'Off') }}</small>
        </span>
        <button
          class="highlight-preview-switch-control"
          type="button"
          role="switch"
          :aria-label="t('Highlight preview')"
          :aria-checked="previewVisible"
          @click="previewVisible = !previewVisible"
        >
          <span aria-hidden="true" />
        </button>
      </div>
    </div>
    <template v-if="previewVisible">
      <article
        v-for="collection in collections"
        :key="collection.id"
        class="surface-card highlight-collection-card"
      >
        <v-btn
          class="highlight-collection-preview"
          type="button"
          :aria-label="`${t('Preview')}: ${collection.title}`"
          @click="emit('preview-collection', collection)"
        >
          <span
            v-if="collection.items.length"
            class="highlight-collection-cover"
          >
            <img
              :src="collection.items[0].src"
              :alt="collection.items[0].name || t('Highlight image')"
            >
          </span>
          <span
            v-else
            class="highlight-collection-cover highlight-collection-cover-empty"
            aria-hidden="true"
          >
            <ImagePlus :size="20" />
          </span>
          <span class="highlight-collection-preview-copy">
            <strong>{{ collection.title }}</strong>
            <small v-if="collection.items.length">{{ collection.items.length }} {{ t('Photos') }}</small>
            <small v-else>{{ (collection.articleHighlights || []).length }} {{ t('Saved quotes') }}</small>
          </span>
          <ChevronRight
            :size="17"
            aria-hidden="true"
          />
        </v-btn>
        <v-btn
          class="text-button highlight-card-edit"
          type="button"
          @click="emit('edit-collection', collection)"
        >
          {{ t('Edit') }}
        </v-btn>
        <v-btn
          v-for="highlight in collection.articleHighlights || []"
          :key="highlight.id"
          class="highlight-quote"
          type="button"
          @click="openHighlight(highlight.articleId)"
        >
          <span>{{ highlight.text }}</span><small>{{ highlight.articleTitle }}</small>
        </v-btn>
      </article>
      <p
        v-if="!collections.length"
        class="empty-state"
      >
        {{ t('Add photos to create your first highlight.') }}
      </p>
    </template>
    <v-btn
      class="button button-secondary highlight-manager-trigger"
      type="button"
      @click="emit('open-manager')"
    >
      {{ t(collections.length ? 'Edit highlights' : 'Create your first highlight') }}
    </v-btn>
  </section>
</template>
