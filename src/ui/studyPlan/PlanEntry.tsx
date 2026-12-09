import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import type { SubjectId } from '@/engine/types'
import { learnerService } from '@/learner'
import '@/studyPlan/strings'
import { planFromRun } from '@/studyPlan/collect'
import { openSkills } from '@/studyPlan/build'
import type { StudyPlan } from '@/studyPlan/types'

/**
 * "Vezi planul de studiu": the prominent button on a results screen. Renders nothing without a plan (no wrong
 * answers). `gentle`: the calm wording for screens that never show a count of mistakes (exam practice).
 */
export default function PlanEntry({ plan, gentle = false }: { plan: StudyPlan | undefined; gentle?: boolean }) {
  const { t } = useTranslation()
  if (!plan) return null
  const count = openSkills(plan).length || plan.skills.length
  return (
    <section className="rounded-3xl bg-ludiko-yellow p-4 text-center shadow-md ring-4 ring-ludiko-orange" data-testid="study-plan-entry" aria-label={t('studyPlan.title')}>
      <p className="text-4xl" aria-hidden="true">🧩</p>
      <p className="mt-1 text-base font-bold text-ludiko-text">{gentle ? t('studyPlan.entry.gentle') : t('studyPlan.entry.body', { count })}</p>
      <Link
        to={`/learn/plan/${plan.id}`}
        data-testid="study-plan-link"
        className="mt-3 flex min-h-[60px] items-center justify-center rounded-2xl bg-ludiko-green px-4 text-xl font-extrabold text-ludiko-text shadow-md active:scale-95"
      >
        {t('studyPlan.entry.view')}
      </Link>
    </section>
  )
}

/**
 * The plan of a level evaluation, built from the answer log of the finished placement (the wrong answers are in
 * `PlacementRecord.log`). The same evaluation always gives the same plan (id from its completion time).
 */
export function EvaluationPlanEntry({ profileId, subject }: { profileId: string; subject: SubjectId }) {
  const [plan, setPlan] = useState<StudyPlan | undefined>()
  useEffect(() => {
    let alive = true
    learnerService.getPlacement(profileId, subject).then(
      (rec) => {
        if (!alive || !rec?.completedAt) return
        setPlan(
          planFromRun({ profileId, source: 'evaluation', ref: subject, subject, at: rec.completedAt, answers: rec.log ?? [] }),
        )
      },
      () => {},
    )
    return () => {
      alive = false
    }
  }, [profileId, subject])
  return <PlanEntry plan={plan} />
}
