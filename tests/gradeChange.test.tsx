import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { learnerService } from '@/learner'
import { checkStateOf } from '@/learner/checkSubjects'
import { _resetMemoryForTests } from '@/profiles/db'
import { createProfile, getProfile, getProgress, setActiveProfileId } from '@/profiles/profileService'
import { merge, toFamilyChild } from '@/family/merge'
import { useProfileStore } from '@/store/profileStore'
import GradeChangeCard from '@/ui/learn/GradeChangeCard'
import { DAY_MS } from '@/engine/mastery'
import type { SubjectId } from '@/engine/types'
import '@/i18n/config'

const at = (y: number, m: number, d: number, h = 10) => new Date(y, m - 1, d, h).getTime()
const MAR_20 = at(2027, 3, 20)

beforeEach(() => {
  _resetMemoryForTests()
  localStorage.clear()
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(MAR_20)
})
afterEach(() => vi.useRealTimers())

async function evaluated(grade: 2 | 3, subject: SubjectId = 'mat') {
  const p = await createProfile({ nickname: 'Ana', avatar: '🦊', grade, language: 'ro' })
  for (let i = 0; i < 60; i++) {
    const r = await learnerService.placementNext(p.id, subject, MAR_20)
    if (r.done || 'unavailable' in r) break
    await learnerService.placementRecord(p.id, subject, r.skillId, Array(r.itemCount).fill(true))
  }
  return p
}

describe('changing the grade', () => {
  it('restarts every evaluation for the new grade; skill progress stays; today is replanned', async () => {
    const p = await evaluated(2)
    expect(await learnerService.getTodayMission(p.id, 'mat', MAR_20)).toBeDefined()
    const before = await getProgress(p.id)
    expect(checkStateOf(before, 'mat')).toBe('done')
    const skillsBefore = JSON.stringify(before.skills)

    vi.setSystemTime(MAR_20 + 1000)
    await useProfileStore.getState().load()
    await useProfileStore.getState().update(p.id, { grade: 3 })

    expect((await getProfile(p.id))!.grade).toBe(3)
    const after = await getProgress(p.id)
    const rec = after.placements!.mat!
    expect(rec.completedAt).toBeUndefined()
    expect(rec.summary).toBeUndefined()
    expect(rec.startedAt).toBe(MAR_20 + 1000)
    expect(rec.target.grade).toBe(3)
    expect(checkStateOf(after, 'mat')).toBe('none') // "not started", not "in progress"
    expect(JSON.stringify(after.skills)).toBe(skillsBefore)
    expect(after.levelHistory?.mat).toHaveLength(1)
    // no mission until the new evaluation is done, and no leftover mission of the old grade today
    expect(after.missions?.some((m) => m.day === new Date(MAR_20).toISOString().slice(0, 10))).toBeFalsy()
    expect(await learnerService.getTodayMission(p.id, 'mat', MAR_20 + 2000)).toBeUndefined()

    // the new evaluation runs over grade III's window and finishes
    for (let i = 0; i < 60; i++) {
      const r = await learnerService.placementNext(p.id, 'mat', MAR_20 + 3000)
      if (r.done) break
      if ('unavailable' in r) throw new Error('unavailable')
      await learnerService.placementRecord(p.id, 'mat', r.skillId, Array(r.itemCount).fill(true))
    }
    const report = await learnerService.getEvaluationReport(p.id, 'mat')
    expect(report?.verdict.grade).toBe(3)
  })

  it('saving the same grade (e.g. only the nickname changed) keeps the evaluations', async () => {
    const p = await evaluated(2)
    await useProfileStore.getState().load()
    await useProfileStore.getState().update(p.id, { nickname: 'Ana Maria', grade: 2 })
    expect((await getProgress(p.id)).placements!.mat!.completedAt).toBeDefined()
  })

  it('family sync: the restarted evaluation wins over the old completed one from another device', async () => {
    const p = await evaluated(2)
    const old = toFamilyChild((await getProfile(p.id))!, await getProgress(p.id), 'other')
    vi.setSystemTime(MAR_20 + DAY_MS)
    await useProfileStore.getState().load()
    await useProfileStore.getState().update(p.id, { grade: 3 })
    const fresh = toFamilyChild((await getProfile(p.id))!, await getProgress(p.id), 'this')
    for (const m of [merge(fresh, old), merge(old, fresh)]) {
      expect(m.profile.grade).toBe(3)
      expect(m.progress.placements!.mat!.completedAt).toBeUndefined()
      expect(m.progress.placements!.mat!.startedAt).toBe(MAR_20 + DAY_MS)
    }
  })

  it('family sync: the same evaluation on two devices still keeps the completed copy', async () => {
    const p = await evaluated(2)
    const prog = await getProgress(p.id)
    const done = toFamilyChild((await getProfile(p.id))!, prog, 'a')
    const half = JSON.parse(JSON.stringify(done))
    delete half.progress.placements.mat.completedAt
    delete half.progress.placements.mat.summary
    half.progress.placements.mat.updatedAt += 50
    expect(merge(done, half).progress.placements!.mat!.completedAt).toBeDefined()
    expect(merge(half, done).progress.placements!.mat!.completedAt).toBeDefined()
  })
})

describe('GradeChangeCard (parent area)', () => {
  it('asks before changing, then saves the new grade', async () => {
    const p = await evaluated(2)
    setActiveProfileId(p.id)
    await useProfileStore.getState().load()
    const onChanged = vi.fn()
    render(<GradeChangeCard profile={p} onChanged={onChanged} />)
    const change = screen.getByRole('button', { name: 'Schimbă clasa' })
    expect(change).toBeDisabled() // same grade
    fireEvent.change(screen.getByLabelText('Schimbă clasa'), { target: { value: '3' } })
    fireEvent.click(screen.getByRole('button', { name: 'Schimbă clasa' }))
    expect(screen.getByRole('alertdialog')).toHaveTextContent('Treci pe Ana în Clasa a III-a?')
    expect((await getProfile(p.id))!.grade).toBe(2) // nothing saved before the confirm
    fireEvent.click(screen.getByRole('button', { name: 'Da, schimbă clasa' }))
    await waitFor(() => expect(onChanged).toHaveBeenCalled())
    expect((await getProfile(p.id))!.grade).toBe(3)
    expect(useProfileStore.getState().activeProfile?.grade).toBe(3)
    expect(screen.getByRole('status')).toHaveTextContent('Gata!')
  })

  it('"Nu" cancels and puts the select back', async () => {
    const p = await evaluated(2)
    render(<GradeChangeCard profile={p} onChanged={() => {}} />)
    fireEvent.change(screen.getByLabelText('Schimbă clasa'), { target: { value: '5' } })
    fireEvent.click(screen.getByRole('button', { name: 'Schimbă clasa' }))
    fireEvent.click(screen.getByRole('button', { name: 'Nu, rămâne așa' }))
    expect(screen.queryByRole('alertdialog')).toBeNull()
    expect((screen.getByLabelText('Schimbă clasa') as HTMLSelectElement).value).toBe('2')
    expect((await getProfile(p.id))!.grade).toBe(2)
  })
})
