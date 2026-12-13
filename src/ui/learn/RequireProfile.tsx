import { useEffect, type ReactNode } from 'react'
import { Navigate } from 'react-router-dom'
import type { ChildProfile } from '@/profiles/types'
import { isKinder } from '@/profiles/stage'
import { useProfileStore } from '@/store/profileStore'
import { LearnLoading } from './LearnShell'

/**
 * The learner area needs an active child profile; otherwise go pick one. A "Grădiniță (3–6 ani)" profile is not a
 * pregătitoare pupil: no evaluation, daily challenge or learning window, so it goes to the "Cei mici" games (/mici),
 * except on pages meant for it too (`allowKinder`: the parent area, where the grade can be changed).
 */
export default function RequireProfile({ children, allowKinder = false }: { children: (profile: ChildProfile) => ReactNode; allowKinder?: boolean }) {
  const activeProfile = useProfileStore((s) => s.activeProfile)
  const loaded = useProfileStore((s) => s.loaded)
  const load = useProfileStore((s) => s.load)

  useEffect(() => {
    if (!loaded) void load().catch(() => {})
  }, [loaded, load])

  if (!loaded) return <LearnLoading />
  if (!activeProfile) return <Navigate to="/profiles" replace />
  if (!allowKinder && isKinder(activeProfile)) return <Navigate to="/mici" replace />
  return <>{children(activeProfile)}</>
}
