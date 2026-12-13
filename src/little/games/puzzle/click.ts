import { useSettingsStore } from '@/store/settingsStore'

let ctx: AudioContext | null = null

/**
 * The little "click" of a piece falling into place: a very short tick made with Web Audio (no recording, nothing
 * third-party). Silent when sound is off in Settings, or when the device cannot play it.
 */
export function playClick(): void {
  try {
    if (!useSettingsStore.getState().soundEnabled) return
    if (typeof window === 'undefined' || typeof AudioContext === 'undefined') return
    ctx ??= new AudioContext()
    if (ctx.state === 'suspended') void ctx.resume()
    const t = ctx.currentTime
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = 'square'
    osc.frequency.setValueAtTime(900, t)
    osc.frequency.exponentialRampToValueAtTime(380, t + 0.05)
    gain.gain.setValueAtTime(0.16, t)
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.07)
    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.start(t)
    osc.stop(t + 0.08)
  } catch {
    /* no audio: the piece still snaps */
  }
}
