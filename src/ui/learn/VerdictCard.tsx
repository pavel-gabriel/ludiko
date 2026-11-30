import type { TFunction } from 'i18next'
import { useTranslation } from 'react-i18next'
import { gradeName, gradeShortName } from '@/engine/diagnostic'
import type { Grade } from '@/engine/types'
import type { EvaluationVerdict, EvaluationVerdictKind } from '@/learner'

export type VerdictTone = 'child' | 'parent'

const GRADES: Grade[] = [0, 1, 2, 3, 4, 5, 6, 7, 8]
const ROMAN = ['P', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII']

const ICON: Record<EvaluationVerdictKind, string> = { above: '🚀', at: '✅', near: '🌱', below: '🧗' }
const BG: Record<EvaluationVerdictKind, string> = {
  above: 'bg-ludiko-green',
  at: 'bg-ludiko-green',
  near: 'bg-ludiko-yellow',
  below: 'bg-ludiko-blue',
}

/** "3 lucruri", "1 lucru", "25 de lucruri" (ro), "3 things" (en) */
export function thingsText(t: TFunction, lang: string, n: number): string {
  if (n <= 0) return t('evaluation.verdict.things.zero')
  if (n === 1) return t('evaluation.verdict.things.one')
  const r = n % 100
  const de = !lang.startsWith('en') && n >= 20 && (r === 0 || r >= 20)
  return t(de ? 'evaluation.verdict.things.otherDe' : 'evaluation.verdict.things.other', { n })
}

/** "a II-a" in Romanian (after "clasei"), "grade II" in English */
const sentenceGrade = (grade: Grade, lang: string) => (lang.startsWith('en') ? gradeName(grade, lang) : gradeShortName(grade, lang))

/** The headline of the verdict, gentle for the child and factual for the parent */
export function verdictHeadline(t: TFunction, lang: string, v: EvaluationVerdict, tone: VerdictTone): string {
  return t(`evaluation.verdict.${tone}.${v.kind}`, {
    grade: sentenceGrade(v.grade, lang),
    reached: gradeName((v.reached?.grade ?? 0) as Grade, lang),
    things: thingsText(t, lang, v.missingCount),
  })
}

/**
 * A scale of classes 0 (P) to VIII: a ▼ above the child's class and a ★ below the level reached; the cells up
 * to the level reached are filled. The whole scale is one image for assistive tech, with the sentence.
 */
export function GradeScale({ verdict }: { verdict: EvaluationVerdict }) {
  const { t, i18n } = useTranslation()
  const lang = i18n.language
  const reachedGrade = verdict.reached?.grade ?? 0
  const aria = t('evaluation.verdict.scale.aria', {
    grade: gradeName(verdict.grade, lang),
    reached: gradeName(reachedGrade as Grade, lang),
    gap:
      verdict.missingCount === 0
        ? t('evaluation.verdict.scale.gapNone')
        : t('evaluation.verdict.scale.gapSome', { things: thingsText(t, lang, verdict.missingCount) }),
  })
  return (
    <div className="mt-2" data-testid="grade-scale">
      <div role="img" aria-label={aria}>
        <ol className="grid grid-cols-9 gap-1" aria-hidden="true">
          {GRADES.map((g) => (
            <li key={g} className="flex flex-col items-center" data-class={g === verdict.grade} data-reached={g === reachedGrade}>
              <span className="h-4 text-xs font-extrabold leading-4 text-ludiko-text">{g === verdict.grade ? '▼' : ''}</span>
              <span
                className={`flex h-8 w-full items-center justify-center rounded-md text-xs font-extrabold text-ludiko-text ${
                  g <= reachedGrade ? 'bg-white' : 'bg-white/40'
                } ${g === verdict.grade ? 'ring-2 ring-ludiko-text' : ''}`}
              >
                {ROMAN[g]}
              </span>
              <span className="h-4 text-xs font-extrabold leading-4 text-ludiko-text">{g === reachedGrade ? '★' : ''}</span>
            </li>
          ))}
        </ol>
      </div>
      <p className="mt-0.5 flex flex-wrap gap-x-3 text-xs font-bold text-ludiko-text/80">
        <span>▼ {t('evaluation.verdict.scale.class')}</span>
        <span>★ {t('evaluation.verdict.scale.reached')}</span>
        {verdict.missingCount > 0 && <span data-testid="verdict-gaps">{t('evaluation.verdict.gaps', { n: verdict.missingCount })}</span>}
      </p>
    </div>
  )
}

/** Where the child stands relative to their class: headline verdict + the class scale */
export default function VerdictCard({ verdict, tone = 'child', className = '' }: { verdict: EvaluationVerdict; tone?: VerdictTone; className?: string }) {
  const { t, i18n } = useTranslation()
  return (
    <div className={`rounded-2xl p-3 ${BG[verdict.kind]} ${className}`} data-testid="verdict" data-kind={verdict.kind}>
      <p className="text-lg font-extrabold leading-snug text-ludiko-text" data-testid="verdict-headline">
        <span aria-hidden="true">{ICON[verdict.kind]} </span>
        {verdictHeadline(t, i18n.language, verdict, tone)}
      </p>
      <GradeScale verdict={verdict} />
    </div>
  )
}
