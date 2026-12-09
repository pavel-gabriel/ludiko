import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import Confetti from '@/components/ui/Confetti'
import { getSkill } from '@/engine/content/registry'
import { localize } from '@/engine/types'
import type { StudyPlan, Tally } from '@/studyPlan/types'
import { MascotSvg } from '@/ui/mascot/Mascot'
import { playFinish } from '@/utils/sounds'

const frac = (t: Tally) => `${t.correct}/${t.total}`

/** After the verification test: "Înainte: 2/5 · Acum: 5/5", each tested skill marked fixed or still open */
export default function RetestResult({ plan, testedIds, onContinue }: { plan: StudyPlan; testedIds: string[]; onContinue: () => void }) {
  const { t, i18n } = useTranslation()
  const tested = plan.skills.filter((s) => testedIds.includes(s.skillId) && s.after)
  const fixedNow = tested.filter((s) => s.fixed).length
  const all = plan.completedAt !== undefined
  const tone = all ? 'allFixed' : fixedNow > 0 ? 'someFixed' : 'noneFixed'
  useEffect(() => {
    playFinish()
  }, [])
  return (
    <section className="flex flex-col gap-4" aria-labelledby="retest-done" data-testid="retest-result">
      {fixedNow > 0 && <Confetti />}
      <div className="rounded-3xl bg-white p-6 text-center shadow-md">
        <MascotSvg mood={fixedNow > 0 ? 'cheer' : 'encourage'} size={104} decorative className="mx-auto" />
        <h1 id="retest-done" className="mt-2 text-3xl font-extrabold text-ludiko-text">{t('studyPlan.retest.resultTitle')}</h1>
        <p className="mt-2 text-lg font-bold text-ludiko-text/80">{t(`studyPlan.retest.${tone}`)}</p>
        {plan.retest && (
          <p className="mt-3 rounded-2xl bg-ludiko-yellow px-4 py-3 text-xl font-extrabold text-ludiko-text" data-testid="retest-compare">
            {t('studyPlan.retest.compare', { before: frac(plan.retest.before), after: frac(plan.retest.after) })}
          </p>
        )}
      </div>

      <ul className="flex flex-col gap-2" data-testid="retest-skills">
        {tested.map((s) => {
          const skill = getSkill(s.skillId)
          return (
            <li
              key={s.skillId}
              data-testid="retest-skill"
              data-fixed={s.fixed ? '1' : '0'}
              className={`rounded-2xl p-3 shadow-sm ${s.fixed ? 'bg-ludiko-green/60' : 'bg-white'}`}
            >
              <p className="text-base font-extrabold text-ludiko-text">{skill ? localize(skill.title, i18n.language) : s.skillId}</p>
              <p className="text-sm font-bold text-ludiko-text/80">
                {t('studyPlan.retest.before')} {frac(s.before)} → {t('studyPlan.retest.now')} {frac(s.after!)}
              </p>
              <p className="mt-1 text-base font-extrabold text-ludiko-text">
                {s.fixed ? <span aria-hidden="true">✅ </span> : <span aria-hidden="true">🌱 </span>}
                {s.fixed ? t('studyPlan.retest.fixed') : t('studyPlan.retest.notYet')}
              </p>
            </li>
          )
        })}
      </ul>

      {all ? (
        <Link
          to="/learn"
          data-testid="retest-home"
          className="flex min-h-[60px] items-center justify-center rounded-2xl bg-ludiko-green text-xl font-extrabold text-ludiko-text shadow-md active:scale-95"
        >
          <span aria-hidden="true">🏠 </span>
          {t('learn.toHome')}
        </Link>
      ) : (
        <button
          type="button"
          onClick={onContinue}
          data-testid="retest-continue"
          className="min-h-[60px] w-full rounded-2xl bg-ludiko-green text-xl font-extrabold text-ludiko-text shadow-md active:scale-95"
        >
          {t('studyPlan.retest.continue')}
        </button>
      )}
    </section>
  )
}
