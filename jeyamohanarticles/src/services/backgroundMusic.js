import { ref } from 'vue'

const CHORDS = [
  [130.81, 164.81, 196, 261.63],
  [110, 164.81, 220, 261.63],
  [87.31, 130.81, 174.61, 220],
  [98, 146.83, 196, 246.94],
]

export const isBackgroundMusicPlaying = ref(false)

let audioContext = null
let masterGain = null
let voices = []
let progressionTimer
let startingPromise = null

export function setBackgroundMusicVolume(volume) {
  if (!audioContext || !masterGain) return
  const normalizedVolume = Math.min(100, Math.max(0, Number(volume) || 0)) / 100
  masterGain.gain.setTargetAtTime(normalizedVolume * 0.12, audioContext.currentTime, 0.3)
}

async function createBackgroundMusic(volume) {
  if (typeof globalThis.AudioContext !== 'function') throw new Error('AUDIO_UNSUPPORTED')

  const context = new globalThis.AudioContext()
  const output = context.createGain()
  const filter = context.createBiquadFilter()
  filter.type = 'lowpass'
  filter.frequency.value = 900
  output.gain.value = 0
  filter.connect(output)
  output.connect(context.destination)

  const oscillators = CHORDS[0].map((frequency) => {
    const oscillator = context.createOscillator()
    const voiceGain = context.createGain()
    oscillator.type = 'sine'
    oscillator.frequency.value = frequency
    voiceGain.gain.value = 0.11
    oscillator.connect(voiceGain)
    voiceGain.connect(filter)
    oscillator.start()
    return oscillator
  })

  try {
    await context.resume()
  } catch (error) {
    oscillators.forEach((oscillator) => oscillator.stop())
    await context.close()
    throw new Error('Could not start background music.', { cause: error })
  }

  audioContext = context
  masterGain = output
  voices = oscillators
  isBackgroundMusicPlaying.value = true
  setBackgroundMusicVolume(volume)

  let chordIndex = 0
  progressionTimer = globalThis.setInterval(() => {
    chordIndex = (chordIndex + 1) % CHORDS.length
    voices.forEach((oscillator, index) => {
      oscillator.frequency.setTargetAtTime(CHORDS[chordIndex][index], context.currentTime, 2)
    })
  }, 9000)
}

export async function startBackgroundMusic(volume) {
  if (startingPromise) {
    await startingPromise
    setBackgroundMusicVolume(volume)
    return
  }
  if (audioContext) {
    await audioContext.resume()
    setBackgroundMusicVolume(volume)
    isBackgroundMusicPlaying.value = true
    return
  }

  startingPromise = createBackgroundMusic(volume)
  try {
    await startingPromise
  } finally {
    startingPromise = null
  }
}

export async function stopBackgroundMusic() {
  if (startingPromise) await startingPromise
  if (!audioContext) {
    isBackgroundMusicPlaying.value = false
    return
  }

  globalThis.clearInterval(progressionTimer)
  progressionTimer = undefined
  const context = audioContext
  const activeVoices = voices
  audioContext = null
  masterGain = null
  voices = []
  isBackgroundMusicPlaying.value = false
  activeVoices.forEach((oscillator) => oscillator.stop())
  await context.close()
}
