import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { getSkill } from '@/engine/content/registry'
import { localize } from '@/engine/types'
import '@/studyPlan/strings'
import { planProgress } from '@/studyPlan/build'
import { openPlans } from '@/studyPlan/store'
import { sourceText } from './render'

/** On the parents page: one short block per open study plan (skills, progress, the verification test result) */
export default function ParentPlans({ profileId }: { profileId: string }) {
  const { t, i18n } = useTranslation()
  const plans = useMemo(() => openPlans(profileId), [profileId])
  if (plans.length === 0) return null
  return (
    <section className="rounded-2xl bg-white p-4 shadow-sm" aria-labelledby="parent-plans-h" data-testid="parent-plans">
      <h2 id="parent-plans-h" className="text-sm font-extrabold uppercase tracking-wide text-ludiko-text/60">
        <span aria-hidden="true">🧩 </span>
        {t('studyPlan.parent.title')}
      </h2>
      <p className="mt-1 text-sm font-semibold text-ludiko-text/70">{t('studyPlan.parent.intro')}</p>
      <ul className="mt-2 flex flex-col gap-3">
        {plans.map((plan) => {
          const names = plan.skills.filter((s) => !s.fixed).map((s) => {
            const def = getSkill(s.skillId)
            return def ? localize(def.title, i18n.language) : s.skillId
          })
          return (
            <li key={plan.id} className="rounded-2xl bg-ludiko-bg p-3" data-testid="parent-plan">
              <p className="text-base font-extrabold text-ludiko-text">{sourceText(t, plan.source, plan.subject)}</p>
              <p className="text-sm font-semibold text-ludiko-text">{names.join(' · ')}</p>
              <p className="mt-1 text-sm font-bold text-ludiko-text/80">{t('studyPlan.parent.progress', { pct: Math.round(planProgress(plan) * 100) })}</p>
              <p className="text-sm font-bold text-ludiko-text/80" data-testid="parent-plan-retest">
                {plan.retest
                  ? t('studyPlan.parent.retest', { before: `${plan.retest.before.correct}/${plan.retest.before.total}`, after: `${plan.retest.after.correct}/${plan.retest.after.total}` })
                  : t('studyPlan.parent.noRetest')}
              </p>
              <Link
                to={`/learn/plan/${plan.id}`}
                className="mt-2 flex min-h-[48px] items-center justify-center rounded-2xl bg-ludiko-blue text-base font-extrabold text-ludiko-text shadow-sm active:scale-95"
              >
                {t('studyPlan.parent.open')}
              </Link>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
