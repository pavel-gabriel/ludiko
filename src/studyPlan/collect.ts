/**
 * Collecting the answers of a test run and turning them into a stored plan. A result screen calls `useAnswerCollector`
 * for the runner's onAttempt, and `planFromRun` when the run ends.
 */
import { useCallback, useRef } from 'react'
import type { Item, ItemResult, SubjectId } from '@/engine/types'
import { buildLogEntry } from '@/learner/evaluationLog'
import { buildPlan, planIdFor } from './build'
import { ensurePlan } from './store'
import type { PlanSource, StudyAnswer, StudyPlan } from './types'

/** The compact, bounded text form of one answer (the evaluation log entry); undefined for an unknown skill */
export const answerFromAttempt = (item: Item, result: ItemResult, now: number = Date.now()): StudyAnswer | undefined => buildLogEntry(item, result, now)

/** Collects the FIRST try of every item (a retry after an explanation is not a first answer) */
export function useAnswerCollector() {
  const list = useRef<StudyAnswer[]>([])
  const seen = useRef(new Set<string>())
  const onAttempt = useCallback((result: ItemResult, item: Item, meta?: { retry: boolean }) => {
    if (meta?.retry || seen.current.has(item.id)) return
    seen.current.add(item.id)
    const entry = answerFromAttempt(item, result)
    if (entry) list.current.push(entry)
  }, [])
  const answers = useCallback(() => [...list.current], [])
  const reset = useCallback(() => {
    list.current = []
    seen.current = new Set()
  }, [])
  return { onAttempt, answers, reset }
}

export interface RunInfo {
  profileId: string
  source: PlanSource
  ref?: string
  subject?: SubjectId
  /** When the run started or ended: the same run always gives the same plan id */
  at: number
  answers: readonly StudyAnswer[]
}

/** The plan of a finished run: stored (once per run) and returned; undefined when every answer was right */
export function planFromRun(run: RunInfo): StudyPlan | undefined {
  const plan = buildPlan({
    id: planIdFor(run.source, run.ref, run.at),
    source: run.source,
    ref: run.ref,
    subject: run.subject,
    now: Date.now(),
    answers: run.answers,
  })
  return plan ? ensurePlan(run.profileId, plan) : undefined
}
