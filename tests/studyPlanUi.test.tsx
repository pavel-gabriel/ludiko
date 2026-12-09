import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import i18n from '@/i18n/config'
import type { ChoiceItem, Item, Skill } from '@/engine/types'
import { ensureContentForSkills } from '@/engine/content/packs'
import type { ChildProfile } from '@/profiles/types'
import { useProfileStore } from '@/store/profileStore'
import { buildPlan } from '@/studyPlan/build'
import { getPlan, listPlans, savePlan } from '@/studyPlan/store'
import { PRACTICE_ITEMS, type StudyAnswer, type StudyPlan } from '@/studyPlan/types'
import EvaluationReportPage from '@/ui/learn/EvaluationReportPage'
import ChallengePage from '@/ui/older/ChallengePage'
import PlanHomeCard from '@/ui/studyPlan/PlanHomeCard'
import ParentPlans from '@/ui/studyPlan/ParentPlans'
import StudyPlanPage from '@/ui/studyPlan/StudyPlanPage'
import StudyPlansPage from '@/ui/studyPlan/StudyPlansPage'
import { resetFake, state } from './helpers/fakeLearner'

vi.mock('@/learner', async () => ({
  learnerService: (await import('./helpers/fakeLearner')).fakeLearner,
}))

/* Two-option choice items: answerable without knowing the generators ("Bun" is right, "Rău" is wrong) */
vi.mock('@/ui/session/itemSource', () => ({
  getSessionItems: (skill: Skill, count: number): Item[] =>
    Array.from({ length: count }, (_, i): ChoiceItem => ({
      id: `${skill.id}#${i + 1}`,
      skillId: skill.id,
      type: 'choice',
      difficulty: 1,
      reviewStatus: 'beta',
      provenance: { id: 'p', kind: 'item', title: 't', author: 'Ludiko', source: 'own', licence: 'OWN' },
      prompt: { ro: `Întrebarea ${i + 1}` },
      options: [
        { id: 'ok', text: { ro: 'Bun' } },
        { id: 'no', text: { ro: 'Rău' } },
      ],
      correctId: 'ok',
    })),
  skillHasItems: () => true,
}))

const profile: ChildProfile = { id: 'p1', nickname: 'Matei', avatar: '🦊', grade: 2, language: 'ro', createdAt: 1, updatedAt: 1, recoveryCode: 'AAAA-BBBB' }
const NOW = Date.now()

const wrongAnswer = (skillId: string, over: Partial<StudyAnswer> = {}): StudyAnswer => ({
  at: NOW,
  skillId,
  type: 'number-input',
  prompt: 'Cât face 8 + 9?',
  correctText: '17',
  answerText: '7',
  correct: false,
  ...over,
})
const rightAnswer = (skillId: string): StudyAnswer => wrongAnswer(skillId, { answerText: '17', correct: true })

const SKILLS = ['mat.add.10', 'mat.add.carry.20']
const seedPlan = (): StudyPlan => {
  const plan = buildPlan({
    id: 'test-plan',
    source: 'challenge',
    now: NOW,
    answers: [wrongAnswer(SKILLS[0], { prompt: 'Cât face 5 + 4?', correctText: '9', answerText: '8' }), wrongAnswer(SKILLS[1]), rightAnswer(SKILLS[1])],
  })!
  savePlan(profile.id, plan)
  return plan
}

function Where() {
  const loc = useLocation()
  return <div data-testid="where">{loc.pathname + loc.search}</div>
}

const settle = (ms = 0) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)))

/** Tap an answer; after a wrong one, the "Mai departe" button moves on */
async function answer(right: boolean) {
  fireEvent.click(screen.getByRole('button', { name: right ? /^Bun/ : /^Rău/ }))
  await settle(1500)
  const next = screen.queryByRole('button', { name: 'Mai departe' })
  if (next) {
    fireEvent.click(next)
    await settle(1500)
  }
}

const renderAt = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/learn/plan/:planId" element={<StudyPlanPage />} />
        <Route path="/learn/plans" element={<StudyPlansPage />} />
        <Route path="/learn/report/:subject" element={<EvaluationReportPage />} />
        <Route path="/learn/challenge" element={<ChallengePage />} />
        <Route path="/learn" element={<p>learn home</p>} />
      </Routes>
      <Where />
    </MemoryRouter>,
  )

beforeAll(async () => {
  await i18n.changeLanguage('ro')
  window.matchMedia ??= ((query: string) => ({ matches: false, media: query, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia
  // the content packs the plans use are loaded once, with real timers (a dynamic import)
  await ensureContentForSkills(SKILLS.map((id) => ({ id })) as never)
})

beforeEach(() => {
  vi.useFakeTimers()
  resetFake()
  localStorage.clear()
  useProfileStore.setState({ profiles: [profile], activeProfile: profile, loaded: true })
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

describe('the plan page: wrong -> plan -> learn -> practise -> re-test -> result', () => {
  it('walks a plan through to the verification test and marks the skills fixed', async () => {
    seedPlan()
    renderAt('/learn/plan/test-plan')
    await settle()

    // overview: one card per skill, in route order, nothing is blamed, the test is locked
    expect(screen.getByTestId('plan-overview')).toBeInTheDocument()
    const cards = screen.getAllByTestId('plan-skill')
    expect(cards.map((c) => c.getAttribute('data-skill'))).toEqual(SKILLS)
    expect(screen.getByTestId('plan-progress')).toHaveTextContent('0')
    expect(screen.queryByTestId('start-retest')).toBeNull()
    expect(screen.getByTestId('retest-locked')).toBeInTheDocument()

    for (const [n, id] of SKILLS.entries()) {
      // open the skill: where it went wrong (read only), why, the lesson
      fireEvent.click(within(screen.getAllByTestId('plan-skill')[n]).getByTestId('open-skill'))
      await settle()
      const view = screen.getByTestId('skill-view')
      expect(view).toHaveAttribute('data-skill', id)
      expect(within(view).getAllByTestId('plan-mistake').length).toBeGreaterThan(0)
      expect(within(view).getByTestId('why-list')).toBeInTheDocument()
      expect(within(view).getByTestId('open-lesson')).toBeInTheDocument()

      fireEvent.click(screen.getByTestId('understood'))
      expect(screen.getByTestId('learned-note')).toBeInTheDocument()

      // practise: the runner records the attempts, the set result is kept in the plan
      fireEvent.click(screen.getByTestId('start-practice'))
      await settle()
      for (let i = 0; i < PRACTICE_ITEMS; i++) await answer(true)
      await settle(500)
      expect(getPlan(profile.id, 'test-plan')!.skills.find((s) => s.skillId === id)!.practised).toBeDefined()
      // back to the plan: results screen -> "done" button
      fireEvent.click(screen.getByRole('button', { name: /Gata|Înapoi|Continuă|Mai departe|Terminat/ }))
      await settle()
      if (screen.queryByTestId('skill-view')) fireEvent.click(screen.getByTestId('skill-back'))
      await settle()
    }

    // both skills learned and practised: the test opens
    const start = screen.getByTestId('start-retest')
    expect(start).toBeInTheDocument()
    fireEvent.click(start)
    await settle()
    for (let i = 0; i < 6; i++) {
      if (!screen.queryByRole('button', { name: /^Bun/ })) break
      await answer(true)
    }
    await settle(500)

    expect(screen.getByTestId('retest-result')).toBeInTheDocument()
    expect(screen.getByTestId('retest-compare')).toHaveTextContent(/Înainte: \d+\/\d+ · Acum: \d+\/\d+/)
    const stored = getPlan(profile.id, 'test-plan')!
    expect(stored.skills.every((s) => s.fixed)).toBe(true)
    expect(stored.completedAt).toBeDefined()
    expect(stored.retest?.after.correct).toBe(stored.retest?.after.total)
  })

  it('a skill that is still wrong stays in the plan after the test', async () => {
    const plan = seedPlan()
    // both skills learned + practised already
    savePlan(
      profile.id,
      {
        ...plan,
        skills: plan.skills.map((s) => ({ ...s, learned: true, practised: { correct: 4, total: 4 } })),
      },
    )
    renderAt('/learn/plan/test-plan')
    await settle()
    fireEvent.click(screen.getByTestId('start-retest'))
    await settle()
    for (let i = 0; i < 6; i++) {
      if (!screen.queryByRole('button', { name: /^Rău/ })) break
      await answer(false)
    }
    await settle(500)
    expect(screen.getByTestId('retest-result')).toBeInTheDocument()
    const stored = getPlan(profile.id, 'test-plan')!
    expect(stored.skills.some((s) => !s.fixed)).toBe(true)
    expect(stored.completedAt).toBeUndefined()
    // no dead end: the way back to the plan is right there
    expect(screen.getByTestId('retest-continue')).toBeInTheDocument()
  })

  it('an unknown plan id is a friendly page with a way on, not a dead end', async () => {
    renderAt('/learn/plan/nope')
    await settle()
    expect(screen.getByTestId('plan-missing')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('link', { name: /Planurile mele de studiu/ }))
    await settle()
    expect(screen.getByTestId('where')).toHaveTextContent('/learn/plans')
    expect(screen.getByTestId('plans-empty')).toBeInTheDocument()
  })
})

describe('"Vezi planul de studiu" entries', () => {
  it('the evaluation report offers the plan when the placement log has a wrong answer, and it opens', async () => {
    state.placement = {
      subject: 'mat',
      target: { grade: 2, semester: 1 },
      state: {},
      startedAt: 1,
      updatedAt: 1,
      completedAt: 2,
      log: [wrongAnswer('mat.add.carry.20'), rightAnswer('mat.add.10')],
    }
    renderAt('/learn/report/mat')
    await settle()
    expect(screen.getByTestId('study-plan-entry')).toBeInTheDocument()
    expect(screen.getByTestId('study-plan-link')).toHaveTextContent('Vezi planul de studiu')
    // the plan is stored once per evaluation, however often the report is opened
    expect(listPlans(profile.id)).toHaveLength(1)
    fireEvent.click(screen.getByTestId('study-plan-link'))
    await settle()
    expect(screen.getByTestId('where').textContent).toMatch(/^\/learn\/plan\//)
    expect(screen.getByTestId('plan-overview')).toBeInTheDocument()
    expect(screen.getAllByTestId('plan-skill')).toHaveLength(1)
    expect(listPlans(profile.id)).toHaveLength(1)
  })

  it('the evaluation report has no plan entry when everything was right', async () => {
    state.placement = {
      subject: 'mat',
      target: { grade: 2, semester: 1 },
      state: {},
      startedAt: 1,
      updatedAt: 1,
      completedAt: 2,
      log: [rightAnswer('mat.add.10')],
    }
    renderAt('/learn/report/mat')
    await settle()
    expect(screen.getByTestId('evaluation-report')).toBeInTheDocument()
    expect(screen.queryByTestId('study-plan-entry')).toBeNull()
    expect(listPlans(profile.id)).toHaveLength(0)
  })

  it('Testul-fulger: a wrong answer gives the plan entry on the result screen', async () => {
    const p6: ChildProfile = { ...profile, id: 'p6', grade: 6 }
    useProfileStore.setState({ profiles: [p6], activeProfile: p6, loaded: true })
    renderAt('/learn/challenge')
    await settle()
    fireEvent.click(screen.getByTestId('challenge-start'))
    await settle()
    for (let i = 0; i < 5; i++) await answer(i !== 0)
    expect(screen.getByTestId('challenge-done')).toBeInTheDocument()
    expect(screen.getByTestId('study-plan-entry')).toBeInTheDocument()
    expect(listPlans('p6')).toHaveLength(1)
    expect(listPlans('p6')[0].source).toBe('challenge')
  })

  it('Testul-fulger: all right gives no plan entry', async () => {
    const p6: ChildProfile = { ...profile, id: 'p6', grade: 6 }
    useProfileStore.setState({ profiles: [p6], activeProfile: p6, loaded: true })
    renderAt('/learn/challenge')
    await settle()
    fireEvent.click(screen.getByTestId('challenge-start'))
    await settle()
    for (let i = 0; i < 5; i++) await answer(true)
    expect(screen.getByTestId('challenge-done')).toBeInTheDocument()
    expect(screen.queryByTestId('study-plan-entry')).toBeNull()
    expect(listPlans('p6')).toHaveLength(0)
  })
})

describe('the other places that point at plans', () => {
  it('the learner home card counts what is left to fix and links on; no card without a plan', () => {
    const { unmount } = render(
      <MemoryRouter>
        <PlanHomeCard profileId={profile.id} />
      </MemoryRouter>,
    )
    expect(screen.queryByTestId('plan-home-card')).toBeNull()
    unmount()
    seedPlan()
    render(
      <MemoryRouter>
        <PlanHomeCard profileId={profile.id} />
      </MemoryRouter>,
    )
    expect(screen.getByTestId('plan-home-card')).toHaveTextContent('Ai un plan de studiu: 2 lucruri de reparat')
    expect(screen.getByTestId('plan-home-continue')).toHaveAttribute('href', '/learn/plan/test-plan')
    expect(screen.queryByTestId('plan-home-all')).toBeNull() // one plan: nothing more to list
  })

  it('"Planurile mele de studiu" lists the plans, the parent page has a short line per open plan', async () => {
    seedPlan()
    renderAt('/learn/plans')
    await settle()
    expect(screen.getAllByTestId('plan-row')).toHaveLength(1)
    cleanup()
    render(
      <MemoryRouter>
        <ParentPlans profileId={profile.id} />
      </MemoryRouter>,
    )
    expect(screen.getAllByTestId('parent-plan')).toHaveLength(1)
  })
})
