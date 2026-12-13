/** Web Audio tones of the "Sunetele" shakers (own oscillators, nothing recorded or copied; silent where there is no audio). */
let ctx: AudioContext | null = null

type AudioCtor = typeof AudioContext

/** `pulses` soft taps at `hz`: a shaker's "voice" is its pitch AND how many taps it makes */
export function playShaker(hz: number, pulses: number): void {
  try {
    const w = window as unknown as { AudioContext?: AudioCtor; webkitAudioContext?: AudioCtor }
    const AC = w.AudioContext ?? w.webkitAudioContext
    if (!AC) return
    ctx ??= new AC()
    if (ctx.state === 'suspended') void ctx.resume()
    const t0 = ctx.currentTime
    for (let p = 0; p < pulses; p++) {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = 'triangle'
      osc.frequency.value = hz
      const t = t0 + p * 0.22
      gain.gain.setValueAtTime(0.0001, t)
      gain.gain.exponentialRampToValueAtTime(0.22, t + 0.03)
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.2)
      osc.connect(gain).connect(ctx.destination)
      osc.start(t)
      osc.stop(t + 0.22)
    }
  } catch {
    /* no audio on this device: the game stays quiet */
  }
}
