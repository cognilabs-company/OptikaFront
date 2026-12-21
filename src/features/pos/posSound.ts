const SOUND_KEY = 'optika-pos-sound'

let audioCtx: AudioContext | null = null

function getContext(): AudioContext | null {
  if (typeof window === 'undefined') return null
  const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!Ctor) return null
  try {
    if (!audioCtx) audioCtx = new Ctor()
    if (audioCtx.state === 'suspended') void audioCtx.resume().catch(() => undefined)
    return audioCtx
  } catch {
    return null
  }
}

export function isPosSoundEnabled(): boolean {
  try {
    return window.localStorage.getItem(SOUND_KEY) !== 'off'
  } catch {
    return true
  }
}

export function setPosSoundEnabled(on: boolean): void {
  try {
    window.localStorage.setItem(SOUND_KEY, on ? 'on' : 'off')
  } catch {
    // ignore storage errors
  }
}

function beep(freq: number, durationMs: number, volume: number, type: OscillatorType, delayMs = 0): void {
  if (!isPosSoundEnabled()) return
  const ctx = getContext()
  if (!ctx) return
  try {
    const start = ctx.currentTime + delayMs / 1000
    const end = start + durationMs / 1000
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = type
    osc.frequency.setValueAtTime(freq, start)
    gain.gain.setValueAtTime(0.0001, start)
    gain.gain.exponentialRampToValueAtTime(volume, start + 0.008)
    gain.gain.exponentialRampToValueAtTime(0.0001, end)
    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.start(start)
    osc.stop(end + 0.01)
  } catch {
    // audio policy / muted hardware: fail silently
  }
}

/** Soft high chime when a product is scanned/added to the cart. */
export function playScanOk(): void {
  beep(920, 75, 0.09, 'sine')
}

/** Gentle low double tone when a scanned barcode is not found or fails. */
export function playScanError(): void {
  beep(240, 110, 0.11, 'triangle', 0)
  beep(190, 130, 0.11, 'triangle', 120)
}
