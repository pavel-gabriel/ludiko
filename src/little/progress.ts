/**
 * Progress of the little games, on THIS device only: localStorage `ludiko-little-<profileId>` (or
 * `ludiko-little-device` when no profile is active). Never synced, never sent (docs/PRIVACY_DATA_MAP.md D21);
 * removed with the profile (profileService.deleteProfile). Everything read back is checked (storage is untrusted).
 */
import { isKinder, type ProfileStage } from '@/profiles/stage'
import { clampLevel, firstTryScore, nextLevel, startLevel } from './adaptive'
import {
  LITTLE_AGES,
  isLittleGameId,
  type LittleAge,
  type LittleGameDef,
  type LittleGameId,
  type LittleGameProgress,
  type LittleProgress,
  type LittleRoundResult,
} from './types'

export const LITTLE_STORE_PREFIX = 'ludiko-little-'
export const DEVICE_KEY = 'device'
export const MAX_STICKERS = 120

export const storeKey = (profileId: string | null | undefined): string => LITTLE_STORE_PREFIX + (profileId || DEVICE_KEY)

/** Stickers handed out at the end of rounds (own pick of system emoji), in order */
export const STICKERS: readonly string[] = [
  '🦄', '🐞', '🌈', '🍓', '🚀', '🐢', '🌻', '🐬', '🦁', '🍉', '🎈', '🐝',
  '🦋', '🐼', '⭐', '🐙', '🍒', '🦊', '🌙', '🐳', '🍭', '🐸', '🌟', '🦖',
]

export const emptyLittleProgress = (): LittleProgress => ({ v: 1, games: {}, stickers: [] })

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const int = (v: unknown, min: number, max: number, fallback: number): number =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, Math.round(v))) : fallback

/** Clean a stored value (unknown games and keys dropped, numbers bounded) */
export function sanitizeLittleProgress(raw: unknown): LittleProgress {
  const out = emptyLittleProgress()
  if (!isObj(raw)) return out
  if ((LITTLE_AGES as readonly unknown[]).includes(raw.age)) out.age = raw.age as LittleAge
  if (isObj(raw.games)) {
    for (const [id, g] of Object.entries(raw.games)) {
      if (!isLittleGameId(id) || !isObj(g)) continue
      const level = int(g.level, 1, 50, 1)
      out.games[id] = {
        level,
        best: Math.max(level, int(g.best, 1, 50, level)),
        rounds: int(g.rounds, 0, 1e6, 0),
        stars: int(g.stars, 0, 1e7, 0),
        lastPlayed: int(g.lastPlayed, 0, 8.64e15, 0),
      }
    }
  }
  if (Array.isArray(raw.stickers)) {
    out.stickers = [...new Set(raw.stickers.filter((s): s is string => typeof s === 'string' && s.length > 0 && s.length <= 16))].slice(-MAX_STICKERS)
  }
  return out
}

export function loadLittleProgress(profileId: string | null | undefined): LittleProgress {
  try {
    const text = localStorage.getItem(storeKey(profileId))
    return text ? sanitizeLittleProgress(JSON.parse(text)) : emptyLittleProgress()
  } catch {
    return emptyLittleProgress()
  }
}

export function saveLittleProgress(profileId: string | null | undefined, p: LittleProgress): void {
  try {
    localStorage.setItem(storeKey(profileId), JSON.stringify(p))
  } catch {
    /* private mode / full storage: the games still work, progress is just not kept */
  }
}

export function deleteLittleProgress(profileId: string): void {
  try {
    localStorage.removeItem(storeKey(profileId))
  } catch {
    /* storage unavailable */
  }
}

/** The age band: the parent's choice on /mici, else kinder (or no profile) → '3-4', a school grade → '5-6' */
export function ageFor(p: LittleProgress, profile: { stage?: ProfileStage } | null | undefined): LittleAge {
  if (p.age) return p.age
  return !profile || isKinder(profile) ? '3-4' : '5-6'
}

export const withAge = (p: LittleProgress, age: LittleAge): LittleProgress => ({ ...p, age })

/** The level the next round of `def` starts at for this age */
export function levelFor(p: LittleProgress, def: Pick<LittleGameDef, 'id' | 'levels'>, age: LittleAge): number {
  const g = p.games[def.id]
  return g ? clampLevel(def, age, g.level) : startLevel(def, age)
}

/** The sticker the n-th round (0-based, counted over every game) gives */
export const stickerFor = (roundsSoFar: number): string => STICKERS[((roundsSoFar % STICKERS.length) + STICKERS.length) % STICKERS.length]

export const totalRounds = (p: LittleProgress): number =>
  Object.values(p.games).reduce((sum, g) => sum + (g?.rounds ?? 0), 0)

export interface RecordedRound {
  progress: LittleProgress
  nextLevel: number
  sticker: string
  /** The sticker was not in the collection yet */
  newSticker: boolean
}

/** Store a finished round: rounds and stars counted, the next level chosen, a sticker given. Pure. */
export function recordRound(p: LittleProgress, def: Pick<LittleGameDef, 'id' | 'levels'>, r: LittleRoundResult): RecordedRound {
  const id: LittleGameId = def.id
  const prev: LittleGameProgress = p.games[id] ?? { level: r.level, best: r.level, rounds: 0, stars: 0, lastPlayed: 0 }
  const level = nextLevel(def, r.age, r.level, r.results)
  const sticker = stickerFor(totalRounds(p))
  const newSticker = !p.stickers.includes(sticker)
  const game: LittleGameProgress = {
    level,
    best: Math.max(prev.best, level, r.level),
    rounds: prev.rounds + 1,
    stars: prev.stars + firstTryScore(r.results),
    lastPlayed: r.at,
  }
  const stickers = newSticker ? [...p.stickers, sticker].slice(-MAX_STICKERS) : p.stickers
  return { progress: { ...p, games: { ...p.games, [id]: game }, stickers }, nextLevel: level, sticker, newSticker }
}
