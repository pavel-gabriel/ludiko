/** Seeded randomness for the little-game generators (pure: same seed, same round). */
export { mulberry32, type Rng } from '@/engine/items/generators/util'
import type { Rng } from '@/engine/items/generators/util'

export const randInt = (rng: Rng, min: number, max: number): number => min + Math.floor(rng() * (max - min + 1))

export const pick = <T>(rng: Rng, arr: readonly T[]): T => arr[Math.floor(rng() * arr.length)]

export function shuffle<T>(rng: Rng, arr: readonly T[]): T[] {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

/** `k` different elements of `arr` (k ≤ arr.length) */
export const sample = <T>(rng: Rng, arr: readonly T[], k: number): T[] => shuffle(rng, arr).slice(0, k)

/** Pick from `arr`, avoiding `avoid` when another choice exists (no same picture twice in a row) */
export function pickOther<T>(rng: Rng, arr: readonly T[], avoid: T | undefined): T {
  const rest = arr.filter((x) => x !== avoid)
  return pick(rng, rest.length > 0 ? rest : arr)
}

/** A fresh seed for a new round */
export const newSeed = (): number => (Date.now() ^ Math.floor(Math.random() * 0x7fffffff)) >>> 0
