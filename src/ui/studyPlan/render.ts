import type { TFunction } from 'i18next'
import '@/studyPlan/strings'
import type { Diagnosis } from '@/studyPlan/diagnose'
import type { WorkedStep } from '@/studyPlan/worked'

const OP_NAME: Record<string, string> = { '+': 'add', '−': 'sub', '×': 'mul', ':': 'div' }

/** Kinds that have a "more" and a "less" wording */
const DIRECTIONAL = new Set(['off-by-place', 'zeros', 'off-by-one'])

/** The "De ce?" sentence of a diagnosis in the current language */
export function whyText(t: TFunction, d: Diagnosis): string {
  const p = d.params
  const suffix = DIRECTIONAL.has(d.kind) ? (p.more ? '_more' : '_less') : ''
  const values: Record<string, string | number> = { ...p }
  if (typeof p.did === 'string') values.did = t(`studyPlan.op.did.${OP_NAME[p.did] ?? 'add'}`)
  if (typeof p.should === 'string') values.should = t(`studyPlan.op.should.${OP_NAME[p.should] ?? 'add'}`)
  return t(`studyPlan.why.${d.kind}${suffix}`, values)
}

const capital = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s)

/** One step of a worked example in the current language */
export function stepText(t: TFunction, step: WorkedStep): string {
  const values: Record<string, string | number> = { ...step.params }
  if (typeof step.params.place === 'number') values.place = capital(t(`studyPlan.place.${step.params.place}`))
  return t(`studyPlan.step.${step.key}`, values)
}

/** Where a plan came from, for its subtitle */
export function sourceText(t: TFunction, source: string, subject?: string): string {
  return t(`studyPlan.subtitle.${source}`, { subject: subject ? t(`learn.subject.${subject}`) : '' })
}
