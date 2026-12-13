/**
 * "Grădiniță (3–6 ani)": a child profile before school. Modelled as an OPTIONAL `stage: 'kinder'` next to the
 * profile's `grade`, which then stays 0 internally (the `Grade` type 0–8 used everywhere is unchanged, and data written
 * by older app versions stays valid). Everything that would treat the child as "clasa pregătitoare" checks
 * `isKinder` first: the learner area, the evaluation, daily challenges and the learning window are not offered (the
 * child goes to the "Cei mici" games at /mici instead). Free play is not limited. docs/LITTLE.md "Profile".
 *
 * Tiny on purpose: it is part of the first-paint bundle (the home page asks `isKinder`).
 */
import type { Grade } from '@/engine/types'

export type ProfileStage = 'kinder'

/** What the profile form and the parent's "Clasa" card offer: Grădiniță, then the school grades */
export type ProfileLevel = 'kinder' | Grade

export const PROFILE_LEVELS: readonly ProfileLevel[] = ['kinder', 0, 1, 2, 3, 4, 5, 6, 7, 8]

export const isProfileStage = (v: unknown): v is ProfileStage => v === 'kinder'

export const isKinder = (p: { stage?: ProfileStage } | null | undefined): boolean => p?.stage === 'kinder'

/** The level a profile is at: 'kinder' or its grade */
export const levelOf = (p: { grade: Grade; stage?: ProfileStage }): ProfileLevel => (isKinder(p) ? 'kinder' : p.grade)

/** The profile fields for a level: kinder keeps grade 0; a school grade removes the stage (`stage: null`) */
export function levelPatch(level: ProfileLevel): { grade: Grade; stage: ProfileStage | null } {
  return level === 'kinder' ? { grade: 0, stage: 'kinder' } : { grade: level, stage: null }
}

/** i18n key of the level's label ("Grădiniță (3–6 ani)", "Clasa pregătitoare", "Clasa I"…) */
export const levelLabelKey = (level: ProfileLevel): string => `profiles.gradeLabels.${level}`

/** Read a level back from a <select> value ("kinder" or "0".."8") */
export function parseLevel(value: string): ProfileLevel {
  if (value === 'kinder') return 'kinder'
  const g = Number(value)
  return (Number.isInteger(g) && g >= 0 && g <= 8 ? g : 0) as Grade
}
