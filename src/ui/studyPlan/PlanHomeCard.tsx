import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import '@/studyPlan/strings'
import { openSkills } from '@/studyPlan/build'
import { openPlans } from '@/studyPlan/store'

/** On the learner home: "Ai un plan de studiu: 3 lucruri de reparat" while an unfinished plan exists */
export default function PlanHomeCard({ profileId }: { profileId: string }) {
  const { t } = useTranslation()
  const plans = useMemo(() => openPlans(profileId), [profileId])
  if (plans.length === 0) return null
  const latest = plans[0]
  const count = openSkills(latest).length
  return (
    <section className="rounded-3xl bg-ludiko-yellow p-4 shadow-md ring-2 ring-ludiko-orange" data-testid="plan-home-card" aria-label={t('studyPlan.title')}>
      <p className="flex items-center gap-2 text-lg font-extrabold leading-snug text-ludiko-text">
        <span className="text-3xl" aria-hidden="true">🧩</span>
        {t('studyPlan.home.title', { count })}
      </p>
      <Link
        to={`/learn/plan/${latest.id}`}
        data-testid="plan-home-continue"
        className="mt-3 flex min-h-[56px] items-center justify-center rounded-2xl bg-ludiko-green px-4 text-lg font-extrabold text-ludiko-text shadow-md active:scale-95"
      >
        {t('studyPlan.home.cta')}
      </Link>
      {plans.length > 1 && (
        <Link to="/learn/plans" className="mt-1 inline-flex min-h-[48px] items-center text-sm font-bold text-ludiko-text underline" data-testid="plan-home-all">
          {t('studyPlan.home.all')} ({plans.length})
        </Link>
      )}
    </section>
  )
}
