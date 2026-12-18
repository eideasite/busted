import assert from 'node:assert/strict'
import test from 'node:test'
import {
  isBackgroundMusicPlaying,
  setBackgroundMusicVolume,
  startBackgroundMusic,
  stopBackgroundMusic,
} from '../src/services/backgroundMusic.js'

const originalAudioContext = globalThis.AudioContext

class FakeAudioParam {
  value = 0

  setTargetAtTime(value) {
    this.value = value
  }
}

class FakeAudioNode {
  constructor() {
    this.gain = new FakeAudioParam()
    this.frequency = new FakeAudioParam()
    this.stopped = false
    this.started = false
  }

  connect() {}

  start() {
    this.started = true
  }

  stop() {
    this.stopped = true
  }
}

class FakeAudioContext {
  static instances = []

  constructor() {
    this.currentTime = 0
    this.destination = {}
    this.state = 'suspended'
    this.oscillators = []
    this.output = null
    FakeAudioContext.latest = this
    FakeAudioContext.instances.push(this)
  }

  createGain() {
    const node = new FakeAudioNode()
    if (!this.output) this.output = node
    return node
  }

  createBiquadFilter() {
    return new FakeAudioNode()
  }

  createOscillator() {
    const oscillator = new FakeAudioNode()
    this.oscillators.push(oscillator)
    return oscillator
  }

  async resume() {
    this.state = 'running'
  }

  async close() {
    this.state = 'closed'
  }
}

function restoreAudioContext() {
  if (originalAudioContext === undefined) delete globalThis.AudioContext
  else globalThis.AudioContext = originalAudioContext
}

test('plays a locally generated ambient theme and stops all audio voices', async (t) => {
  t.after(restoreAudioContext)
  globalThis.AudioContext = FakeAudioContext

  await startBackgroundMusic(50)

  const context = FakeAudioContext.latest
  assert.equal(isBackgroundMusicPlaying.value, true)
  assert.equal(context.oscillators.length, 4)
  assert.ok(context.oscillators.every((oscillator) => oscillator.started))
  assert.equal(context.output.gain.value, 0.06)

  setBackgroundMusicVolume(10)
  assert.equal(context.output.gain.value, 0.012)

  await stopBackgroundMusic()
  assert.equal(isBackgroundMusicPlaying.value, false)
  assert.equal(context.state, 'closed')
  assert.ok(context.oscillators.every((oscillator) => oscillator.stopped))
})

test('reports unsupported browser audio instead of silently failing', async (t) => {
  t.after(restoreAudioContext)
  delete globalThis.AudioContext

  await assert.rejects(startBackgroundMusic(30), /AUDIO_UNSUPPORTED/)
  assert.equal(isBackgroundMusicPlaying.value, false)
})

test('shares a pending start so rapid toggles never leak audio contexts', async (t) => {
  t.after(restoreAudioContext)
  globalThis.AudioContext = FakeAudioContext
  const previousContextCount = FakeAudioContext.instances.length

  await Promise.all([
    startBackgroundMusic(30),
    startBackgroundMusic(50),
  ])

  const createdContexts = FakeAudioContext.instances.slice(previousContextCount)
  assert.equal(createdContexts.length, 1)
  assert.equal(isBackgroundMusicPlaying.value, true)

  await stopBackgroundMusic()
  assert.equal(createdContexts[0].state, 'closed')
  assert.equal(isBackgroundMusicPlaying.value, false)
})
