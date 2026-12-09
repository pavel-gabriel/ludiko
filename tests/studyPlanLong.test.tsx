import { describe, expect, it } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import '@/i18n/config'
import { getAllSkills } from '@/engine/content/registry'
import { activeSkills, buildPlan, isSkillLocked, lockedSkills, nextSkill, readyForRetest, updateSkill } from '@/studyPlan/build'
import { applyRetest, retestSkillIds } from '@/studyPlan/retest'
import { registerStudyPlanStrings } from '@/studyPlan/strings'
import { ACTIVE_SKILLS, type StudyAnswer, type StudyPlan } from '@/studyPlan/types'
import PlanOverview from '@/ui/studyPlan/PlanOverview'

const NOW = Date.UTC(2026, 11, 9, 10)
const ans = (skillId: string, correct: boolean): StudyAnswer => ({
  at: NOW, skillId, type: 'number-input', prompt: 'Cât face 8 + 7?', correctText: '15', answerText: correct ? '15' : '14', correct,
})
/** A weak evaluation: 8 math skills wrong */
const SKILLS = getAllSkills().filter((s) => s.subject === 'mat' && s.grade <= 2).slice(0, 8).map((s) => s.id)
const longPlan = (): StudyPlan => buildPlan({ id: 'long', source: 'evaluation', subject: 'mat', now: NOW, answers: SKILLS.map((id) => ans(id, false)) })!
const learnAndPractise = (plan: StudyPlan, ids: string[]) =>
  ids.reduce((p, id) => updateSkill(p, id, { learned: true, practised: { correct: 4, total: 5 } }, NOW), plan)

describe('a long study plan is done a few topics at a time', () => {
  it('only the first 3 open topics are active, the rest wait (foundations first)', () => {
    const plan = longPlan()
    expect(plan.skills.length).toBe(8)
    expect(ACTIVE_SKILLS).toBe(3)
    const active = activeSkills(plan).map((s) => s.skillId)
    expect(active).toEqual(plan.skills.slice(0, 3).map((s) => s.skillId))
    expect(lockedSkills(plan)).toHaveLength(5)
    expect(isSkillLocked(plan, plan.skills[5].skillId)).toBe(true)
    expect(isSkillLocked(plan, plan.skills[0].skillId)).toBe(false)
    expect(active).toContain(nextSkill(plan)!.skillId)
  })

  it('the check test opens once the 3 active topics are learned and practised, and covers only them', () => {
    let plan = longPlan()
    expect(readyForRetest(plan)).toBe(false)
    const first3 = activeSkills(plan).map((s) => s.skillId)
    plan = learnAndPractise(plan, first3)
    expect(readyForRetest(plan)).toBe(true)
    expect(retestSkillIds(plan)).toEqual(first3)
  })

  it('fixed topics unlock the next ones; one not fixed stays active and goes first', () => {
    let plan = longPlan()
    const [a, b, c] = activeSkills(plan).map((s) => s.skillId)
    plan = learnAndPractise(plan, [a, b, c])
    // a and c fixed, b still wrong
    plan = applyRetest(plan, [ans(a, true), ans(a, true), ans(a, true), ans(b, false), ans(b, false), ans(b, true), ans(c, true), ans(c, true), ans(c, true)], NOW + 1)
    const now = activeSkills(plan).map((s) => s.skillId)
    expect(now[0]).toBe(b)
    expect(now).toEqual([b, plan.skills[3].skillId, plan.skills[4].skillId])
    expect(lockedSkills(plan)).toHaveLength(3)
    expect(readyForRetest(plan)).toBe(false) // b needs its lesson again, the new ones are not learned yet
  })
})

describe('plan overview with a long plan', () => {
  it('shows cards for the active topics and a locked list for the rest', () => {
    registerStudyPlanStrings()
    const plan = longPlan()
    const opened: string[] = []
    render(
      <MemoryRouter>
        <PlanOverview plan={plan} onOpenSkill={(id) => opened.push(id)} onRetest={() => {}} />
      </MemoryRouter>,
    )
    expect(screen.getAllByTestId('plan-skill')).toHaveLength(3)
    expect(screen.getAllByTestId('plan-later-skill')).toHaveLength(5)
    expect(screen.getByTestId('plan-later')).toHaveTextContent('Urmează după acestea (5)')
    // the progress still counts the whole plan
    expect(screen.getByTestId('plan-progress')).toHaveTextContent('8')
    fireEvent.click(screen.getAllByTestId('open-skill')[0])
    expect(opened).toEqual([plan.skills[0].skillId])
  })
})
