<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { ArrowDown, ArrowUp, Copy, Layers, Lock, LockOpen, Plus, RectangleHorizontal, TextCursorInput, Trash2 } from 'lucide-vue-next'
import { translate } from '../i18n.js'
import { useWorkspace } from '../stores/workspace.js'

const STORAGE_KEY = 'writing-reading-wireframe-studio-v1'
const { language } = useWorkspace()
const t = (text) => translate(text, language.value)
const activeBoardId = ref('')
const selectedLayerId = ref('')
const selectedLayerIds = ref([])
const canvas = ref(null)
const temporaryUnlockedId = ref('')
const templateName = ref('')
const status = ref('')
let dragState = null
let saveTimer
let skipTemporaryUnlockClick = false

function newId(prefix = 'layer') {
  return `${prefix}-${globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`}`
}

function createBoard(name = 'Untitled board') {
  return {
    id: newId('board'),
    name,
    backgroundColor: '#ffffff',
    layers: [{ id: newId('background'), name: 'Background', type: 'background', x: 0, y: 0, width: 100, height: 100, color: '#ffffff', locked: true, z: 0 }],
  }
}

function loadState() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null')
    if (saved && Array.isArray(saved.boards) && saved.boards.length) {
      return {
        boards: saved.boards.filter((board) => Array.isArray(board.layers)),
        templates: Array.isArray(saved.templates) ? saved.templates : [],
      }
    }
  } catch {
    // Invalid local data starts a clean local wireframe project.
  }
  return { boards: [createBoard('Home')], templates: [] }
}

const state = ref(loadState())
if (!state.value.boards.length) state.value.boards = [createBoard('Home')]
activeBoardId.value = state.value.boards[0].id
selectedLayerId.value = state.value.boards[0].layers[0]?.id || ''
selectedLayerIds.value = [selectedLayerId.value]
const activeBoard = computed(() => state.value.boards.find((board) => board.id === activeBoardId.value) || state.value.boards[0])
const orderedLayers = computed(() => [...(activeBoard.value?.layers || [])].sort((a, b) => b.z - a.z))
const selectedLayer = computed(() => activeBoard.value?.layers.find((layer) => layer.id === selectedLayerId.value) || null)
const backgroundLayer = computed(() => activeBoard.value?.layers.find((layer) => layer.type === 'background'))
const canEditSelectedLayer = computed(() => Boolean(selectedLayer.value && (!selectedLayer.value.locked || temporaryUnlockedId.value === selectedLayer.value.id)))
const canEditBackground = computed(() => Boolean(backgroundLayer.value && (!backgroundLayer.value.locked || temporaryUnlockedId.value === backgroundLayer.value.id)))
const canSaveSymbol = computed(() => selectedLayerIds.value.some((id) => activeBoard.value.layers.some((layer) => layer.id === id && layer.type !== 'background')))

function persistState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state.value))
    status.value = t('Saved in this browser')
  } catch {
    status.value = t('Could not save the wireframe in this browser.')
  }
}

watch(state, () => {
  window.clearTimeout(saveTimer)
  saveTimer = window.setTimeout(persistState, 220)
}, { deep: true })

function handleBuilderKeydown(event) {
  const targetTag = event.target?.tagName?.toLowerCase()
  if (targetTag === 'input' || targetTag === 'textarea' || targetTag === 'select' || event.target?.isContentEditable) return
  if (event.ctrlKey && event.key === '2' && selectedLayer.value) {
    event.preventDefault()
    toggleLayerLock(selectedLayer.value)
  }
  if (event.ctrlKey && event.key.toLowerCase() === 'g') {
    event.preventDefault()
    groupSelectedLayers()
  }
  if (!event.ctrlKey && !event.altKey && event.key.toLowerCase() === 'r') addLayer('rectangle')
}

onMounted(() => window.addEventListener('keydown', handleBuilderKeydown))
onBeforeUnmount(() => {
  window.removeEventListener('keydown', handleBuilderKeydown)
  window.clearTimeout(saveTimer)
  persistState()
})

function switchBoard(id) {
  activeBoardId.value = id
  selectedLayerId.value = activeBoard.value.layers[0]?.id || ''
  selectedLayerIds.value = [selectedLayerId.value]
  temporaryUnlockedId.value = ''
}

function addBoard() {
  const board = createBoard(`Board ${state.value.boards.length + 1}`)
  state.value.boards.push(board)
  switchBoard(board.id)
}

function addLayer(type) {
  const layerNames = { rectangle: 'Rectangle', text: 'Text', button: 'Button' }
  const highestZ = Math.max(0, ...activeBoard.value.layers.map((layer) => layer.z))
  const layer = {
    id: newId(),
    name: `${layerNames[type]} ${activeBoard.value.layers.filter((item) => item.type === type).length + 1}`,
    type,
    x: 35,
    y: 38,
    width: type === 'text' ? 30 : 24,
    height: type === 'text' ? 10 : 14,
    text: type === 'text' ? 'Add your text' : type === 'button' ? 'Button' : '',
    color: type === 'rectangle' ? '#dce5f1' : '#345da8',
    locked: false,
    z: highestZ + 1,
  }
  activeBoard.value.layers.push(layer)
  selectedLayerId.value = layer.id
  selectedLayerIds.value = [layer.id]
}

function selectLayer(layer, event) {
  if (temporaryUnlockedId.value && temporaryUnlockedId.value !== layer.id) {
    const previousLayer = activeBoard.value.layers.find((item) => item.id === temporaryUnlockedId.value)
    if (previousLayer) previousLayer.locked = true
    temporaryUnlockedId.value = ''
  }
  const temporaryUnlock = Boolean(layer.locked && event?.shiftKey && event?.ctrlKey)
  selectedLayerId.value = layer.id
  if (event?.ctrlKey && !temporaryUnlock && layer.type !== 'background') {
    selectedLayerIds.value = selectedLayerIds.value.includes(layer.id)
      ? selectedLayerIds.value.filter((id) => id !== layer.id)
      : [...selectedLayerIds.value, layer.id]
    if (!selectedLayerIds.value.includes(selectedLayerId.value)) {
      selectedLayerId.value = selectedLayerIds.value.at(-1) || activeBoard.value.layers[0]?.id || ''
    }
  } else {
    selectedLayerIds.value = [layer.id]
  }
  if (temporaryUnlock) {
    temporaryUnlockedId.value = layer.id
    skipTemporaryUnlockClick = true
  }
}

function handleCanvasLayerClick(layer) {
  if (temporaryUnlockedId.value !== layer.id) return
  if (skipTemporaryUnlockClick) {
    skipTemporaryUnlockClick = false
    return
  }
  layer.locked = true
  temporaryUnlockedId.value = ''
}

function groupSelectedLayers() {
  const group = activeBoard.value.layers.filter((layer) => selectedLayerIds.value.includes(layer.id) && layer.type !== 'background')
  if (group.length < 2) {
    status.value = t('Select at least two layers with Ctrl + click before grouping.')
    return
  }
  const groupId = newId('group')
  group.forEach((layer) => { layer.groupId = groupId })
  status.value = t('Layers grouped. Drag either layer to move the group.')
}

function ungroupSelectedLayers() {
  const groupIds = new Set(activeBoard.value.layers
    .filter((layer) => selectedLayerIds.value.includes(layer.id) && layer.groupId)
    .map((layer) => layer.groupId))
  if (!groupIds.size) return
  activeBoard.value.layers.forEach((layer) => {
    if (groupIds.has(layer.groupId)) delete layer.groupId
  })
  status.value = t('Layers ungrouped.')
}

function toggleLayerLock(layer) {
  layer.locked = !layer.locked
  if (!layer.locked) selectedLayerId.value = layer.id
  if (temporaryUnlockedId.value === layer.id) temporaryUnlockedId.value = ''
}

function moveLayer(layer, direction) {
  if (!layer || layer.type === 'background') return
  const ascending = [...activeBoard.value.layers].sort((a, b) => a.z - b.z)
  const index = ascending.findIndex((item) => item.id === layer.id)
  const target = Math.max(1, Math.min(ascending.length - 1, index + direction))
  if (index === target) return
  const neighbor = ascending[target]
  const z = layer.z
  layer.z = neighbor.z
  neighbor.z = z
}

function removeLayer(layer) {
  if (!layer || layer.type === 'background' || layer.locked) return
  activeBoard.value.layers = activeBoard.value.layers.filter((item) => item.id !== layer.id)
  selectedLayerIds.value = selectedLayerIds.value.filter((id) => id !== layer.id)
  selectedLayerId.value = activeBoard.value.layers[0]?.id || ''
  if (!selectedLayerIds.value.length) selectedLayerIds.value = [selectedLayerId.value]
}

function canvasPointerDown(event, layer) {
  if (event.button !== 0) return
  if (!layer) {
    if (temporaryUnlockedId.value) {
      const temporaryLayer = activeBoard.value.layers.find((item) => item.id === temporaryUnlockedId.value)
      if (temporaryLayer) temporaryLayer.locked = true
      temporaryUnlockedId.value = ''
    }
    return
  }
  if (layer.locked && layer.id !== temporaryUnlockedId.value) {
    if (event.shiftKey && event.ctrlKey) {
      selectLayer(layer, event)
      event.preventDefault()
    }
    return
  }
  selectLayer(layer, event)
  if (layer.type === 'background') return
  const bounds = canvas.value.getBoundingClientRect()
  const groupIds = layer.groupId
    ? activeBoard.value.layers.filter((item) => item.groupId === layer.groupId).map((item) => item.id)
    : selectedLayerIds.value.includes(layer.id) ? selectedLayerIds.value : [layer.id]
  dragState = {
    layers: groupIds.map((id) => {
      const item = activeBoard.value.layers.find((candidate) => candidate.id === id)
      return { id, x: item.x, y: item.y, width: item.width, height: item.height }
    }),
    pointerX: event.clientX,
    pointerY: event.clientY,
    canvasWidth: bounds.width,
    canvasHeight: bounds.height,
  }
  event.currentTarget.setPointerCapture?.(event.pointerId)
}

function canvasPointerMove(event) {
  if (!dragState) return
  dragState.layers.forEach((origin) => {
    const layer = activeBoard.value.layers.find((item) => item.id === origin.id)
    if (!layer || layer.locked) return
    layer.x = Math.max(0, Math.min(100 - layer.width, origin.x + (event.clientX - dragState.pointerX) / dragState.canvasWidth * 100))
    layer.y = Math.max(0, Math.min(100 - layer.height, origin.y + (event.clientY - dragState.pointerY) / dragState.canvasHeight * 100))
  })
}

function canvasPointerUp() {
  dragState = null
}

function backgroundColorChanged() {
  const background = activeBoard.value.layers.find((layer) => layer.type === 'background')
  if (background) background.color = activeBoard.value.backgroundColor
}

function saveTemplate() {
  const templateLayers = activeBoard.value.layers.filter((layer) => selectedLayerIds.value.includes(layer.id) && layer.type !== 'background')
  if (!templateLayers.length) return
  const name = templateName.value.trim() || `${selectedLayer.value?.name || 'Wireframe'} symbol`
  state.value.templates.push({ id: newId('template'), name, layers: templateLayers.map((layer) => ({ ...layer })) })
  templateName.value = ''
  status.value = t('Reusable template saved.')
}

function applyTemplate(template) {
  const maxZ = Math.max(0, ...activeBoard.value.layers.map((layer) => layer.z))
  const templateLayers = template.layers.filter((layer) => layer.type !== 'background')
  const groupIds = new Map()
  const copies = templateLayers.map((layer, index) => ({
    ...layer,
    id: newId(),
    groupId: layer.groupId ? (groupIds.get(layer.groupId) || (() => { const id = newId('group'); groupIds.set(layer.groupId, id); return id })()) : undefined,
    name: `${layer.name} copy`,
    x: Math.min(100 - layer.width, layer.x + 4),
    y: Math.min(100 - layer.height, layer.y + 4),
    z: maxZ + index + 1,
    locked: false,
  }))
  activeBoard.value.layers.push(...copies)
  if (copies.length) {
    selectedLayerId.value = copies.at(-1).id
    selectedLayerIds.value = copies.map((layer) => layer.id)
  }
  status.value = t('Reusable template added to this board.')
}
</script>

<template>
  <main class="page-wrap wireframe-page">
    <header class="wireframe-heading">
      <div>
        <p class="eyebrow">
          {{ t('Clean workflow') }}
        </p>
        <h1>{{ t('Wireframe Builder') }}</h1>
        <p>{{ t('Build a screen with a fixed background, ordered layers, and reusable board templates.') }}</p>
      </div>
      <Layers
        :size="30"
        aria-hidden="true"
      />
    </header>

    <section
      class="wireframe-topbar surface-card"
      aria-label="Board and canvas tools"
    >
      <label class="wireframe-board-select">
        <span>{{ t('Board') }}</span>
        <select
          :value="activeBoardId"
          @change="switchBoard($event.target.value)"
        >
          <option
            v-for="board in state.boards"
            :key="board.id"
            :value="board.id"
          >{{ board.name }}</option>
        </select>
      </label>
      <v-btn
        variant="outlined"
        @click="addBoard"
      >
        <Plus :size="17" />{{ t('New board') }}
      </v-btn>
      <span class="wireframe-tool-divider" />
      <v-btn
        variant="text"
        @click="addLayer('rectangle')"
      >
        <RectangleHorizontal :size="17" />{{ t('Rectangle') }}
      </v-btn>
      <v-btn
        variant="text"
        @click="addLayer('text')"
      >
        <TextCursorInput :size="17" />{{ t('Text') }}
      </v-btn>
      <v-btn
        variant="text"
        @click="addLayer('button')"
      >
        <Plus :size="17" />{{ t('Button') }}
      </v-btn>
    </section>

    <div class="wireframe-workspace">
      <section
        class="wireframe-canvas-panel surface-card"
        aria-label="Wireframe canvas"
      >
        <div class="wireframe-canvas-header">
          <strong>{{ activeBoard.name }}</strong>
          <small>{{ t('Select and drag unlocked layers. Canvas updates save locally.') }}</small>
        </div>
        <div
          ref="canvas"
          class="wireframe-canvas"
          @pointermove="canvasPointerMove"
          @pointerup="canvasPointerUp"
          @pointercancel="canvasPointerUp"
        >
          <div
            v-if="backgroundLayer"
            class="wireframe-background-layer"
            :style="{ backgroundColor: backgroundLayer.color, zIndex: backgroundLayer.z }"
            @pointerdown.stop="canvasPointerDown($event, backgroundLayer)"
            @click.stop="handleCanvasLayerClick(backgroundLayer)"
          />
          <div
            v-for="layer in activeBoard.layers.filter((item) => item.type !== 'background')"
            :key="layer.id"
            class="wireframe-object"
            :class="[`wireframe-object-${layer.type}`, { 'is-selected': selectedLayerId === layer.id, 'is-locked': layer.locked }]"
            :style="{ left: `${layer.x}%`, top: `${layer.y}%`, width: `${layer.width}%`, height: `${layer.height}%`, zIndex: layer.z, '--layer-color': layer.color }"
            @pointerdown.stop="canvasPointerDown($event, layer)"
            @click.stop
          >
            <span
              v-if="layer.type === 'rectangle'"
              class="wireframe-rectangle-label"
            >{{ layer.name }}</span>
            <span v-else>{{ layer.text }}</span>
            <Lock
              v-if="layer.locked"
              class="wireframe-object-lock"
              :size="13"
              aria-label="Locked layer"
            />
          </div>
          <span class="wireframe-canvas-hint">{{ t('16:10 screen canvas') }}</span>
        </div>
        <small
          class="wireframe-save-state"
          role="status"
        >{{ status || t('Saved in this browser') }}</small>
      </section>

      <aside class="wireframe-inspector">
        <section class="surface-card wireframe-panel">
          <div class="wireframe-panel-heading">
            <h2>{{ t('Background') }}</h2><Lock
              :size="17"
              aria-hidden="true"
            />
          </div>
          <p>{{ t('The base layer stays behind your screen elements.') }}</p>
          <label class="wireframe-color-control">
            <span>{{ t('Canvas color') }}</span>
            <input
              v-model="activeBoard.backgroundColor"
              type="color"
              aria-label="Canvas background color"
              :disabled="!canEditBackground"
              @input="backgroundColorChanged"
            >
            <code>{{ activeBoard.backgroundColor }}</code>
          </label>
          <label class="wireframe-check-control"><input
            type="checkbox"
            :checked="activeBoard.layers.find((layer) => layer.type === 'background')?.locked"
            @change="toggleLayerLock(activeBoard.layers.find((layer) => layer.type === 'background'))"
          >{{ t('Lock background') }}</label>
        </section>

        <section class="surface-card wireframe-panel wireframe-layers-panel">
          <div class="wireframe-panel-heading">
            <h2>{{ t('Layers') }}</h2><span class="wireframe-layer-count">{{ activeBoard.layers.length }}</span>
          </div>
          <p>{{ t('Top layers appear first. Reorder with the arrows.') }}</p>
          <div class="wireframe-group-actions">
            <v-btn
              size="small"
              variant="text"
              :disabled="selectedLayerIds.length < 2"
              @click="groupSelectedLayers"
            >
              {{ t('Group · Ctrl+G') }}
            </v-btn>
            <v-btn
              size="small"
              variant="text"
              :disabled="!selectedLayer?.groupId"
              @click="ungroupSelectedLayers"
            >
              {{ t('Ungroup') }}
            </v-btn>
          </div>
          <ul class="wireframe-layer-list">
            <li
              v-for="(layer, index) in orderedLayers"
              :key="layer.id"
              :class="{ 'is-current': selectedLayerId === layer.id }"
            >
              <button
                class="wireframe-layer-select"
                type="button"
                @click="selectLayer(layer, $event)"
              >
                <Lock
                  v-if="layer.locked"
                  :size="14"
                /><span>{{ layer.name }}</span>
              </button>
              <div class="wireframe-layer-actions">
                <button
                  type="button"
                  :aria-label="t('Bring forward')"
                  :disabled="index === 0 || layer.type === 'background'"
                  @click="moveLayer(layer, 1)"
                >
                  <ArrowUp :size="15" />
                </button>
                <button
                  type="button"
                  :aria-label="t('Send backward')"
                  :disabled="layer.type === 'background' || index === orderedLayers.length - 1"
                  @click="moveLayer(layer, -1)"
                >
                  <ArrowDown :size="15" />
                </button>
                <button
                  type="button"
                  :aria-label="layer.locked ? t('Unlock layer') : t('Lock layer')"
                  :disabled="layer.type === 'background'"
                  @click="toggleLayerLock(layer)"
                >
                  <LockOpen
                    v-if="layer.locked"
                    :size="15"
                  /><Lock
                    v-else
                    :size="15"
                  />
                </button>
              </div>
            </li>
          </ul>
          <small>{{ t('Ctrl + click layers to multi-select. Ctrl + G groups them. Ctrl + 2 toggles the selected layer lock. Shift + Ctrl + click temporarily unlocks a locked layer; click elsewhere to lock it again.') }}</small>
        </section>

        <section
          v-if="selectedLayer && selectedLayer.type !== 'background'"
          class="surface-card wireframe-panel"
        >
          <div class="wireframe-panel-heading">
            <h2>{{ t('Selected layer') }}</h2><button
              class="wireframe-delete-button"
              type="button"
              :disabled="selectedLayer.locked"
              :aria-label="t('Delete layer')"
              @click="removeLayer(selectedLayer)"
            >
              <Trash2 :size="16" />
            </button>
          </div>
          <label class="wireframe-field"><span>{{ t('Layer name') }}</span><input
            v-model="selectedLayer.name"
            maxlength="60"
            :disabled="!canEditSelectedLayer"
          ></label>
          <label class="wireframe-field"><span>{{ t('Text or label') }}</span><input
            v-model="selectedLayer.text"
            maxlength="80"
            :disabled="!canEditSelectedLayer"
          ></label>
          <label class="wireframe-color-control"><span>{{ t('Layer color') }}</span><input
            v-model="selectedLayer.color"
            type="color"
            :disabled="!canEditSelectedLayer"
          ><code>{{ selectedLayer.color }}</code></label>
        </section>

        <section class="surface-card wireframe-panel">
          <div class="wireframe-panel-heading">
            <h2>{{ t('Reusable templates') }}</h2><Copy
              :size="17"
              aria-hidden="true"
            />
          </div>
          <div class="wireframe-template-create">
            <input
              v-model="templateName"
              maxlength="60"
              :placeholder="t('Template name')"
              :aria-label="t('Template name')"
            >
            <v-btn
              variant="outlined"
              :disabled="!canSaveSymbol"
              @click="saveTemplate"
            >
              {{ t('Save as symbol') }}
            </v-btn>
          </div>
          <div
            v-if="state.templates.length"
            class="wireframe-template-list"
          >
            <div
              v-for="template in state.templates"
              :key="template.id"
            >
              <span>{{ template.name }}</span><v-btn
                size="small"
                variant="text"
                @click="applyTemplate(template)"
              >
                {{ t('Add') }}
              </v-btn>
            </div>
          </div>
          <small v-else>{{ t('Save a board to reuse its layers on another board.') }}</small>
        </section>
      </aside>
    </div>
  </main>
</template>

<style scoped>
.wireframe-page { display: grid; gap: 1rem; padding-bottom: 3rem; }
.wireframe-heading, .wireframe-topbar, .wireframe-panel-heading, .wireframe-canvas-header { display: flex; align-items: center; justify-content: space-between; gap: .75rem; }
.wireframe-heading h1, .wireframe-panel h2 { margin: 0; }
.wireframe-heading p:not(.eyebrow), .wireframe-panel p { margin: .4rem 0 0; color: var(--muted); line-height: 1.5; }
.wireframe-heading > svg { flex: 0 0 auto; color: var(--brand); }
.wireframe-topbar { justify-content: flex-start; flex-wrap: wrap; padding: .65rem; }
.wireframe-topbar :deep(.v-btn) { min-height: 40px; }
.wireframe-board-select { display: flex; align-items: center; gap: .5rem; font-weight: 650; }
.wireframe-board-select select, .wireframe-field input, .wireframe-template-create input { min-height: 40px; padding: .5rem .7rem; border: 1px solid var(--line); border-radius: 10px; background: var(--surface); color: var(--ink); }
.wireframe-tool-divider { width: 1px; height: 30px; background: var(--line); }
.wireframe-workspace { display: grid; grid-template-columns: minmax(0, 1fr) minmax(280px, 340px); align-items: start; gap: 1rem; }
.wireframe-canvas-panel, .wireframe-panel { min-width: 0; padding: 1rem; }
.wireframe-canvas-header { align-items: flex-start; margin-bottom: .75rem; }
.wireframe-canvas-header small, .wireframe-panel small { color: var(--muted); line-height: 1.45; }
.wireframe-canvas { position: relative; width: 100%; aspect-ratio: 16 / 10; overflow: hidden; border: 1px solid var(--line); border-radius: 12px; background: var(--surface); touch-action: none; }
.wireframe-background-layer { position: absolute; inset: 0; border: 0; background-image: linear-gradient(to right, color-mix(in srgb, var(--line) 28%, transparent) 1px, transparent 1px), linear-gradient(to bottom, color-mix(in srgb, var(--line) 28%, transparent) 1px, transparent 1px); background-size: 5% 8%; }
.wireframe-object { position: absolute; display: flex; align-items: center; justify-content: center; overflow: hidden; padding: .3rem; border: 1px solid color-mix(in srgb, var(--layer-color) 55%, #1b2533); border-radius: 7px; background: var(--layer-color); color: #fff; font-size: clamp(.65rem, 1.1vw, .9rem); font-weight: 650; text-align: center; cursor: grab; user-select: none; touch-action: none; }
.wireframe-object-rectangle { background: color-mix(in srgb, var(--layer-color) 18%, white); color: var(--ink); border-style: dashed; }
.wireframe-object-text { border-color: transparent; background: transparent; color: var(--ink); font-size: clamp(.75rem, 1.4vw, 1.05rem); }
.wireframe-object-button { border-radius: 999px; box-shadow: 0 2px 5px rgba(0, 0, 0, .12); }
.wireframe-object.is-selected { outline: 2px solid var(--brand); outline-offset: 2px; }
.wireframe-object.is-locked { cursor: not-allowed; }
.wireframe-object-lock { position: absolute; top: 3px; right: 3px; color: currentColor; }
.wireframe-rectangle-label { opacity: .7; }
.wireframe-canvas-hint { position: absolute; right: .5rem; bottom: .35rem; color: var(--muted); font-size: .65rem; pointer-events: none; }
.wireframe-save-state { display: block; min-height: 1.25rem; margin-top: .5rem; color: var(--muted); }
.wireframe-inspector { display: grid; gap: .8rem; }
.wireframe-panel { display: grid; gap: .65rem; }
.wireframe-panel-heading h2 { font-size: 1rem; }
.wireframe-layer-count { display: grid; width: 24px; height: 24px; place-items: center; border-radius: 50%; background: var(--surface-muted); color: var(--muted); font-size: .75rem; }
.wireframe-color-control, .wireframe-field { display: grid; grid-template-columns: minmax(0, 1fr) auto auto; align-items: center; gap: .5rem; font-size: .82rem; }
.wireframe-color-control input[type='color'] { width: 40px; height: 34px; padding: 2px; border: 1px solid var(--line); border-radius: 8px; background: var(--surface); }
.wireframe-color-control code { color: var(--muted); font-size: .75rem; }
.wireframe-check-control { display: flex; align-items: center; gap: .5rem; font-size: .84rem; }
.wireframe-layer-list, .wireframe-template-list { display: grid; gap: .35rem; margin: 0; padding: 0; list-style: none; }
.wireframe-layer-list li, .wireframe-template-list > div { display: flex; min-width: 0; align-items: center; justify-content: space-between; gap: .35rem; padding: .25rem; border: 1px solid transparent; border-radius: 9px; }
.wireframe-layer-list li.is-current { border-color: var(--focus-ring); background: var(--surface-selected); }
.wireframe-layer-select, .wireframe-layer-actions button, .wireframe-delete-button { display: inline-flex; min-width: 30px; min-height: 32px; align-items: center; justify-content: center; gap: .4rem; border: 0; border-radius: 7px; background: transparent; color: var(--ink); cursor: pointer; }
.wireframe-layer-select { flex: 1; justify-content: flex-start; overflow: hidden; text-align: left; }
.wireframe-layer-select span, .wireframe-template-list span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.wireframe-layer-actions { display: flex; flex: 0 0 auto; gap: 1px; }
.wireframe-group-actions { display: flex; flex-wrap: wrap; gap: .25rem; }
.wireframe-layer-actions button:hover, .wireframe-layer-select:hover, .wireframe-delete-button:hover { background: var(--surface-muted); color: var(--brand); }
.wireframe-layer-actions button:disabled, .wireframe-delete-button:disabled { opacity: .35; cursor: not-allowed; }
.wireframe-delete-button { color: #a33; }
.wireframe-field { grid-template-columns: 1fr; align-items: stretch; }
.wireframe-template-create { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: .5rem; }
.wireframe-template-list > div { border: 1px solid var(--line); }
@media (max-width: 900px) { .wireframe-workspace { grid-template-columns: minmax(0, 1fr); } .wireframe-inspector { grid-template-columns: repeat(2, minmax(0, 1fr)); } .wireframe-layers-panel { grid-row: span 2; } }
@media (max-width: 600px) { .wireframe-topbar { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); } .wireframe-board-select { grid-column: 1 / -1; } .wireframe-tool-divider { display: none; } .wireframe-topbar :deep(.v-btn) { min-width: 0; padding-inline: .4rem; } .wireframe-inspector { grid-template-columns: 1fr; } .wireframe-layers-panel { grid-row: auto; } .wireframe-canvas-panel, .wireframe-panel { padding: .75rem; } .wireframe-heading > svg { width: 24px; } .wireframe-layer-actions { display: grid; grid-template-columns: repeat(2, 32px); } .wireframe-layer-actions > :nth-child(n + 3) { grid-column: 1 / -1; justify-self: end; } }
</style>
