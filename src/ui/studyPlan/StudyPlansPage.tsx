import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import '@/studyPlan/strings'
import { planProgress } from '@/studyPlan/build'
import { listPlans } from '@/studyPlan/store'
import type { ChildProfile } from '@/profiles/types'
import LearnShell from '@/ui/learn/LearnShell'
import ProgressBar from '@/ui/learn/ProgressBar'
import RequireProfile from '@/ui/learn/RequireProfile'
import { sourceText } from './render'

function Plans({ profile }: { profile: ChildProfile }) {
  const { t, i18n } = useTranslation()
  const plans = listPlans(profile.id)
  const open = plans.filter((p) => !p.completedAt)
  const done = plans.filter((p) => p.completedAt)
  const date = (at: number) => new Date(at).toLocaleDateString(i18n.language.startsWith('en') ? 'en-GB' : 'ro-RO')

  const card = (plan: (typeof plans)[number]) => {
    const fixed = plan.skills.filter((s) => s.fixed).length
    return (
      <li key={plan.id} className="rounded-3xl bg-white p-4 shadow-md" data-testid="plan-row" data-plan={plan.id}>
        <p className="text-lg font-extrabold text-ludiko-text">{sourceText(t, plan.source, plan.subject)}</p>
        <p className="text-sm font-semibold text-ludiko-text/70">
          {date(plan.createdAt)} · {t('studyPlan.list.skills', { count: plan.skills.length })} · {t('studyPlan.list.fixedOf', { fixed, total: plan.skills.length })}
        </p>
        <ProgressBar className="mt-2" thin value={planProgress(plan)} label={t('studyPlan.progress', { done: fixed, total: plan.skills.length })} />
        <Link
          to={`/learn/plan/${plan.id}`}
          className="mt-3 flex min-h-[56px] items-center justify-center rounded-2xl bg-ludiko-green text-lg font-extrabold text-ludiko-text shadow-md active:scale-95"
        >
          {t('studyPlan.list.cta')}
        </Link>
      </li>
    )
  }

  return (
    <LearnShell backTo="/learn" backLabel={t('learn.toHome')} title={t('studyPlan.listTitle')}>
      {plans.length === 0 ? (
        <p className="rounded-3xl bg-white p-6 text-center text-lg font-bold text-ludiko-text shadow-md" data-testid="plans-empty">
          <span className="block text-5xl" aria-hidden="true">🧩</span>
          {t('studyPlan.list.empty')}
        </p>
      ) : (
        <div className="flex flex-col gap-4">
          {open.length > 0 && (
            <section aria-label={t('studyPlan.list.open')}>
              <h2 className="mb-2 text-sm font-extrabold uppercase tracking-wide text-ludiko-text/60">{t('studyPlan.list.open')}</h2>
              <ul className="flex flex-col gap-3">{open.map(card)}</ul>
            </section>
          )}
          {done.length > 0 && (
            <section aria-label={t('studyPlan.list.done')}>
              <h2 className="mb-2 text-sm font-extrabold uppercase tracking-wide text-ludiko-text/60">{t('studyPlan.list.done')}</h2>
              <ul className="flex flex-col gap-3">{done.map(card)}</ul>
            </section>
          )}
        </div>
      )}
    </LearnShell>
  )
}

/** /learn/plans — "Planurile mele de studiu" */
export default function StudyPlansPage() {
  return <RequireProfile>{(profile) => <Plans profile={profile} />}</RequireProfile>
}
