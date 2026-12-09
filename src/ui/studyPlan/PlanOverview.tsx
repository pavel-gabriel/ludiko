import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { getSkill } from '@/engine/content/registry'
import { localize } from '@/engine/types'
import { isPlanDone, lockedSkills, nextSkill, openSkills, planProgress, readyForRetest, skillStage } from '@/studyPlan/build'
import { retestCounts, retestSkillIds } from '@/studyPlan/retest'
import type { PlanSkill, StudyPlan } from '@/studyPlan/types'
import ProgressBar from '@/ui/learn/ProgressBar'
import { sourceText } from './render'

const STAGE_TONE: Record<string, string> = {
  learn: 'bg-ludiko-yellow',
  practise: 'bg-ludiko-blue',
  ready: 'bg-ludiko-purple',
  fixed: 'bg-ludiko-green',
}

function SkillCard({ skill, index, onOpen }: { skill: PlanSkill; index: number; onOpen: () => void }) {
  const { t, i18n } = useTranslation()
  const def = getSkill(skill.skillId)
  const stage = skillStage(skill)
  const tick = (on: boolean) => (on ? '✓' : '○')
  return (
    <li className="rounded-3xl bg-white p-4 shadow-md" data-testid="plan-skill" data-skill={skill.skillId} data-stage={stage}>
      <div className="flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-ludiko-purple text-lg font-extrabold" aria-hidden="true">{index + 1}</span>
        <div className="min-w-0 flex-1">
          <h3 className="text-lg font-extrabold leading-snug text-ludiko-text">{def ? localize(def.title, i18n.language) : skill.skillId}</h3>
          <p className={`mt-1 inline-block rounded-full px-3 py-0.5 text-sm font-extrabold text-ludiko-text ${STAGE_TONE[stage]}`}>{t(`studyPlan.stage.${stage}`)}</p>
          <p className="mt-2 flex flex-wrap gap-x-3 text-sm font-bold text-ludiko-text/80">
            <span>{tick(skill.learned || skill.fixed)} {t('studyPlan.steps.learned')}</span>
            <span>{tick(!!skill.practised || skill.fixed)} {t('studyPlan.steps.practised')}</span>
            <span>{tick(skill.fixed)} {t('studyPlan.steps.checked')}</span>
          </p>
          {skill.fixed && skill.after && (
            <p className="mt-1 text-sm font-bold text-ludiko-text/80">
              {t('studyPlan.retest.before')} {skill.before.correct}/{skill.before.total} → {t('studyPlan.retest.now')} {skill.after.correct}/{skill.after.total}
            </p>
          )}
        </div>
      </div>
      {!skill.fixed && (
        <button
          type="button"
          onClick={onOpen}
          data-testid="open-skill"
          className="mt-3 min-h-[56px] w-full rounded-2xl bg-ludiko-green px-4 text-lg font-extrabold text-ludiko-text shadow-md active:scale-95"
        >
          {stage === 'ready' ? t('studyPlan.skill.again') : t('studyPlan.list.cta')}
        </button>
      )}
    </li>
  )
}

/** The plan: where it came from, progress, one card per skill (route order) and the verification test at the end */
export default function PlanOverview({ plan, onOpenSkill, onRetest }: { plan: StudyPlan; onOpenSkill: (id: string) => void; onRetest: () => void }) {
  const { t, i18n } = useTranslation()
  const done = plan.skills.filter((s) => s.fixed).length
  const ready = readyForRetest(plan)
  const next = nextSkill(plan)
  const nextDef = next && getSkill(next.skillId)
  const questions = retestCounts(retestSkillIds(plan)).reduce((n, c) => n + c.count, 0)
  const locked = new Set(lockedSkills(plan).map((s) => s.skillId))
  const titleOf = (id: string) => {
    const def = getSkill(id)
    return def ? localize(def.title, i18n.language) : id
  }
  return (
    <div className="flex flex-col gap-4" data-testid="plan-overview">
      <header className="rounded-3xl bg-white p-4 text-center shadow-md">
        <p className="text-4xl" aria-hidden="true">🧩</p>
        <h1 className="text-2xl font-extrabold leading-tight text-ludiko-text">{t('studyPlan.title')}</h1>
        <p className="mt-1 text-sm font-bold text-ludiko-text/70">{sourceText(t, plan.source, plan.subject)}</p>
        <ProgressBar className="mt-3" value={planProgress(plan)} label={t('studyPlan.progress', { done, total: plan.skills.length })} />
        <p className="mt-1 text-sm font-extrabold text-ludiko-text" data-testid="plan-progress">{t('studyPlan.progress', { done, total: plan.skills.length })}</p>
      </header>

      {isPlanDone(plan) && (
        <p className="rounded-3xl bg-ludiko-green p-4 text-center text-xl font-extrabold text-ludiko-text shadow-md" data-testid="plan-done">
          <span aria-hidden="true">🎉 </span>
          {t('studyPlan.retest.done')}
        </p>
      )}

      {!isPlanDone(plan) && nextDef && (
        <p className="rounded-2xl bg-ludiko-yellow px-4 py-3 text-center text-base font-extrabold text-ludiko-text" data-testid="plan-next">
          {t('studyPlan.next.learn', { skill: localize(nextDef.title, i18n.language) })}
        </p>
      )}

      <ol className="flex flex-col gap-3" data-testid="plan-skills">
        {plan.skills.map((s, i) =>
          locked.has(s.skillId) ? null : <SkillCard key={s.skillId} skill={s} index={i} onOpen={() => onOpenSkill(s.skillId)} />,
        )}
      </ol>

      {openSkills(plan).length > 0 && (
        <section className="rounded-3xl bg-white p-4 text-center shadow-md" aria-labelledby="plan-test-h" data-testid="plan-test">
          <h2 id="plan-test-h" className="text-xl font-extrabold text-ludiko-text">
            <span aria-hidden="true">🏁 </span>
            {t('studyPlan.retest.title')}
          </h2>
          {ready ? (
            <>
              <p className="mt-1 text-base font-semibold text-ludiko-text/80">{t('studyPlan.retest.body')}</p>
              <p className="mt-1 text-sm font-bold text-ludiko-text/70">{t('studyPlan.retest.count', { count: questions })}</p>
              <button
                type="button"
                onClick={onRetest}
                data-testid="start-retest"
                className="mt-3 min-h-[60px] w-full rounded-2xl bg-ludiko-green text-xl font-extrabold text-ludiko-text shadow-md ring-2 ring-ludiko-orange active:scale-95"
              >
                {t('studyPlan.retest.go')}
              </button>
            </>
          ) : (
            <p className="mt-1 text-base font-semibold text-ludiko-text/80" data-testid="retest-locked">{t('studyPlan.next.locked')}</p>
          )}
        </section>
      )}

      {locked.size > 0 && (
        <section className="rounded-3xl bg-white/70 p-4 shadow-sm" aria-labelledby="plan-later-h" data-testid="plan-later">
          <h2 id="plan-later-h" className="text-lg font-extrabold text-ludiko-text">
            <span aria-hidden="true">🔒 </span>
            {t('studyPlan.next.later')} ({locked.size})
          </h2>
          <p className="text-sm font-semibold text-ludiko-text/70">{t('studyPlan.next.laterHint')}</p>
          <ul className="mt-2 flex flex-col gap-1">
            {plan.skills.map((s, i) =>
              locked.has(s.skillId) ? (
                <li key={s.skillId} className="text-base font-bold text-ludiko-text/70" data-testid="plan-later-skill">
                  {i + 1}. {titleOf(s.skillId)}
                </li>
              ) : null,
            )}
          </ul>
        </section>
      )}

      <div className="flex flex-col items-center gap-1">
        <Link to="/learn/plans" className="inline-flex min-h-[48px] items-center text-sm font-bold text-ludiko-text underline">{t('studyPlan.home.all')}</Link>
        <Link to="/learn" className="inline-flex min-h-[48px] items-center text-sm font-bold text-ludiko-text underline" data-testid="plan-home">{t('learn.toHome')}</Link>
      </div>
    </div>
  )
}
