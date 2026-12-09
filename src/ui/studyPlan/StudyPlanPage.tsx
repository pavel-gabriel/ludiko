import { useCallback, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { getSkill } from '@/engine/content/registry'
import { packsForSkills } from '@/engine/content/packs'
import { localize, type Item } from '@/engine/types'
import '@/studyPlan/strings'
import { updateSkill, isSkillLocked } from '@/studyPlan/build'
import { useAnswerCollector } from '@/studyPlan/collect'
import { applyRetest, retestCounts, retestSkillIds } from '@/studyPlan/retest'
import { getPlan, savePlan } from '@/studyPlan/store'
import { PRACTICE_ITEMS, type StudyPlan } from '@/studyPlan/types'
import type { ChildProfile } from '@/profiles/types'
import ContentGate from '@/ui/content/ContentGate'
import LearnShell from '@/ui/learn/LearnShell'
import RequireProfile from '@/ui/learn/RequireProfile'
import { explanationFor } from '@/ui/learn/explanations'
import { getSessionItems } from '@/ui/session/itemSource'
import SessionResults from '@/ui/session/SessionResults'
import SessionRunner from '@/ui/session/SessionRunner'
import type { SessionSummary } from '@/ui/session/types'
import { useSessionProgress } from '@/ui/session/useSessionProgress'
import PlanOverview from './PlanOverview'
import RetestResult from './RetestResult'
import SkillView from './SkillView'

type Mode =
  | { name: 'browse' }
  | { name: 'practice'; skillId: string; items: Item[]; runId: number; summary?: SessionSummary }
  | { name: 'retest'; items: Item[]; runId: number }
  | { name: 'retest-result'; testedIds: string[] }

/** Round-robin over the skills so the verification test is mixed, not one skill after the other */
function interleave(lists: Item[][]): Item[] {
  const out: Item[] = []
  for (let round = 0; lists.some((l) => l[round]); round++) for (const l of lists) if (l[round]) out.push(l[round])
  return out
}

function PlanFlow({ profile, initial }: { profile: ChildProfile; initial: StudyPlan }) {
  const { t, i18n } = useTranslation()
  const [params, setParams] = useSearchParams()
  const [plan, setPlan] = useState(initial)
  const [mode, setMode] = useState<Mode>({ name: 'browse' })
  const collector = useAnswerCollector()
  const progress = useSessionProgress({ mode: mode.name === 'retest' ? 'check' : 'practice' })
  const skillId = params.get('skill')
  const skill = skillId ? plan.skills.find((s) => s.skillId === skillId && !s.fixed && !isSkillLocked(plan, s.skillId)) : undefined

  const persist = useCallback(
    (next: StudyPlan) => {
      setPlan(next)
      savePlan(profile.id, next)
    },
    [profile.id],
  )
  const openSkill = (id: string | null) => {
    const p = new URLSearchParams(params)
    if (id) p.set('skill', id)
    else p.delete('skill')
    setParams(p)
  }

  const startPractice = (id: string) => {
    const def = getSkill(id)
    const items = def ? getSessionItems(def, PRACTICE_ITEMS) : []
    progress.reset()
    if (items.length === 0) return
    setMode({ name: 'practice', skillId: id, items, runId: Date.now() })
  }

  const startRetest = () => {
    const counts = retestCounts(retestSkillIds(plan))
    const lists = counts.map((c) => {
      const def = getSkill(c.skillId)
      return def ? getSessionItems(def, c.count) : []
    })
    const items = interleave(lists)
    if (items.length === 0) return
    collector.reset()
    progress.reset()
    setMode({ name: 'retest', items, runId: Date.now() })
  }

  /* ---------- practice ---------- */
  if (mode.name === 'practice') {
    const def = getSkill(mode.skillId)
    if (mode.summary) {
      return (
        <SessionResults
          summary={mode.summary}
          reward={progress.reward}
          isGuest={progress.isGuest}
          profile={progress.profile}
          onAgain={() => startPractice(mode.skillId)}
          onDone={() => setMode({ name: 'browse' })}
        />
      )
    }
    return (
      <SessionRunner
        key={mode.runId}
        items={mode.items}
        mode="practice"
        title={t('studyPlan.skill.practise') + (def ? `: ${localize(def.title, i18n.language)}` : '')}
        getExplanation={explanationFor}
        onAttempt={progress.onAttempt}
        reportContext="practice"
        onFinish={(summary) => {
          if (!summary.completed) return setMode({ name: 'browse' })
          progress.onFinish(summary)
          persist(updateSkill(plan, mode.skillId, { practised: { correct: summary.correct, total: summary.total } }, Date.now()))
          setMode({ ...mode, summary })
        }}
        onExit={() => setMode({ name: 'browse' })}
      />
    )
  }

  /* ---------- the verification test ---------- */
  if (mode.name === 'retest') {
    return (
      <SessionRunner
        key={mode.runId}
        items={mode.items}
        mode="check"
        title={t('studyPlan.retest.sessionTitle')}
        onAttempt={(result, item, meta) => {
          collector.onAttempt(result, item, meta)
          progress.onAttempt(result, item, meta)
        }}
        onFinish={(summary) => {
          if (!summary.completed) return setMode({ name: 'browse' })
          progress.onFinish(summary)
          const answers = collector.answers()
          persist(applyRetest(plan, answers, Date.now()))
          setMode({ name: 'retest-result', testedIds: [...new Set(answers.map((a) => a.skillId))] })
        }}
        onExit={() => setMode({ name: 'browse' })}
      />
    )
  }

  if (mode.name === 'retest-result') {
    return (
      <LearnShell>
        <RetestResult
          plan={plan}
          testedIds={mode.testedIds}
          onContinue={() => {
            openSkill(null)
            setMode({ name: 'browse' })
          }}
        />
      </LearnShell>
    )
  }

  /* ---------- browse: one skill, or the overview ---------- */
  return (
    <LearnShell backTo="/learn" backLabel={t('learn.toHome')}>
      {skill ? (
        <SkillView
          skill={skill}
          seedKey={`${plan.id}:${skill.rounds}`}
          onLearned={() => persist(updateSkill(plan, skill.skillId, { learned: true }, Date.now()))}
          onPractise={() => startPractice(skill.skillId)}
          onBack={() => openSkill(null)}
        />
      ) : (
        <PlanOverview plan={plan} onOpenSkill={(id) => openSkill(id)} onRetest={startRetest} />
      )}
    </LearnShell>
  )
}

function PlanLoader({ profile }: { profile: ChildProfile }) {
  const { t } = useTranslation()
  const { planId = '' } = useParams()
  const [plan] = useState(() => getPlan(profile.id, planId))
  if (!plan) {
    return (
      <LearnShell backTo="/learn" backLabel={t('learn.toHome')}>
        <section className="rounded-3xl bg-white p-6 text-center shadow-md" data-testid="plan-missing">
          <p className="text-5xl" aria-hidden="true">🧩</p>
          <p className="mt-2 text-lg font-bold text-ludiko-text">{t('studyPlan.list.empty')}</p>
          <Link
            to="/learn/plans"
            className="mt-4 flex min-h-[56px] items-center justify-center rounded-2xl bg-ludiko-blue text-lg font-extrabold text-ludiko-text shadow-md"
          >
            {t('studyPlan.listTitle')}
          </Link>
        </section>
      </LearnShell>
    )
  }
  return (
    <ContentGate packs={packsForSkills(plan.skills.map((s) => s.skillId))} backTo="/learn">
      <PlanFlow profile={profile} initial={plan} />
    </ContentGate>
  )
}

/** /learn/plan/:planId — "Planul meu de studiu": skills to fix, each with where/why/lesson/practice, then the test */
export default function StudyPlanPage() {
  return <RequireProfile>{(profile) => <PlanLoader profile={profile} />}</RequireProfile>
}
