import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import i18n from '@/i18n/config'

const learner = vi.hoisted(() => ({ restartForGrade: vi.fn(async () => {}) }))
vi.mock('@/learner', async (orig) => ({ ...(await orig<typeof import('@/learner')>()), learnerService: { ...(await orig<typeof import('@/learner')>()).learnerService, restartForGrade: learner.restartForGrade } }))

import { _resetMemoryForTests } from '@/profiles/db'
import { createProfile, exportProfile, getProfile, importProfile, updateProfile } from '@/profiles/profileService'
import { PROFILE_LEVELS, isKinder, levelLabelKey, levelOf, levelPatch, parseLevel } from '@/profiles/stage'
import type { ChildProfile } from '@/profiles/types'
import { useProfileStore } from '@/store/profileStore'
import { merge, parseChildDoc, toCloudProfile, toFamilyChild } from '@/family/merge'
import { emptyProgress } from '@/profiles/profileService'
import { buildFamilyRow } from '@/learner/historyModels'
import RequireProfile from '@/ui/learn/RequireProfile'
import HomePage from '@/components/lobby/HomePage'
import GradeChangeCard from '@/ui/learn/GradeChangeCard'
import ProfileForm from '@/components/profiles/ProfileForm'

const input = { nickname: 'Ilinca', avatar: '🐣', grade: 0 as const, language: 'ro' as const }
const kinderProfile = (o: Partial<ChildProfile> = {}): ChildProfile => ({
  id: 'k1', nickname: 'Ilinca', avatar: '🐣', grade: 0, stage: 'kinder', language: 'ro', createdAt: 1, updatedAt: 1, recoveryCode: 'AAAA-BBBB-CCCC', ...o,
})

function Where() {
  return <div data-testid="where">{useLocation().pathname}</div>
}

beforeAll(async () => {
  window.matchMedia ??= ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia
  await i18n.changeLanguage('ro')
})
beforeEach(() => {
  _resetMemoryForTests()
  localStorage.clear()
  vi.clearAllMocks()
  useProfileStore.setState({ profiles: [], activeProfile: null, loaded: true })
})
afterEach(() => cleanup())

describe('profile stage model (src/profiles/stage.ts)', () => {
  it('Grădiniță is a level of its own, before the grades; kinder keeps grade 0', () => {
    expect(PROFILE_LEVELS).toEqual(['kinder', 0, 1, 2, 3, 4, 5, 6, 7, 8])
    expect(levelPatch('kinder')).toEqual({ grade: 0, stage: 'kinder' })
    expect(levelPatch(0)).toEqual({ grade: 0, stage: null })
    expect(levelOf(kinderProfile())).toBe('kinder')
    expect(levelOf({ grade: 0 })).toBe(0)
    expect(parseLevel('kinder')).toBe('kinder')
    expect(parseLevel('3')).toBe(3)
    expect(parseLevel('x')).toBe(0)
    expect(isKinder(kinderProfile())).toBe(true)
    expect(isKinder({ grade: 0 } as ChildProfile)).toBe(false)
    expect(isKinder(null)).toBe(false)
    expect(i18n.t(levelLabelKey('kinder'))).toBe('Grădiniță (3–6 ani)')
    expect(i18n.t(levelLabelKey(0))).toBe('Clasa pregătitoare')
  })
})

describe('profile service: stage', () => {
  it('creates a kinder profile (grade 0 + stage) and moves it to pregătitoare and back', async () => {
    const p = await createProfile({ ...input, grade: 3, stage: 'kinder' })
    expect(p).toMatchObject({ grade: 0, stage: 'kinder' })
    const school = await updateProfile(p.id, { grade: 0, stage: null })
    expect(school.grade).toBe(0)
    expect(school).not.toHaveProperty('stage')
    const back = await updateProfile(p.id, { grade: 4, stage: 'kinder' })
    expect(back).toMatchObject({ grade: 0, stage: 'kinder' })
    /* a grade without a stage is a school grade */
    const g2 = await updateProfile(p.id, { grade: 2 })
    expect(g2).not.toHaveProperty('stage')
    /* other edits keep the stage */
    await updateProfile(p.id, { stage: 'kinder' })
    expect(await updateProfile(p.id, { nickname: 'Ili' })).toMatchObject({ stage: 'kinder', grade: 0 })
    const plain = await createProfile({ ...input, grade: 0 })
    expect(plain).not.toHaveProperty('stage')
  })

  it('a backup keeps a valid stage and drops anything else', async () => {
    const p = await createProfile({ ...input, stage: 'kinder' })
    const backup = await exportProfile(p.id)
    expect(backup.profile.stage).toBe('kinder')
    const restored = await importProfile(JSON.stringify(backup))
    expect(restored).toMatchObject({ stage: 'kinder', grade: 0 })
    const junk = await importProfile(JSON.stringify({ ...backup, profile: { ...backup.profile, stage: 'nursery', grade: 2 } }))
    expect(junk).not.toHaveProperty('stage')
    expect(junk.grade).toBe(2)
    expect((await getProfile(p.id))?.stage).toBeUndefined()
  })

  it('profileStore.update: Grădiniță <-> pregătitoare restarts the evaluations (like a grade change); a nickname edit does not', async () => {
    await useProfileStore.getState().load()
    const p = await useProfileStore.getState().create({ ...input, stage: 'kinder' })
    await useProfileStore.getState().update(p.id, levelPatch(0))
    expect(learner.restartForGrade).toHaveBeenCalledTimes(1)
    expect(useProfileStore.getState().profiles[0].stage).toBeUndefined()
    await useProfileStore.getState().update(p.id, levelPatch('kinder'))
    expect(learner.restartForGrade).toHaveBeenCalledTimes(2)
    await useProfileStore.getState().update(p.id, { nickname: 'Ili' })
    expect(learner.restartForGrade).toHaveBeenCalledTimes(2)
  })
})

describe('family sync: the stage round-trips', () => {
  it('toCloudProfile keeps it (and never recoveryCode); parseChildDoc reads it back', () => {
    const doc = toFamilyChild(kinderProfile(), emptyProgress('k1'), 'dev')
    expect(doc.profile).toEqual({ id: 'k1', nickname: 'Ilinca', avatar: '🐣', grade: 0, stage: 'kinder', language: 'ro', createdAt: 1, updatedAt: 1 })
    const back = parseChildDoc('k1', JSON.parse(JSON.stringify(doc)))
    expect(back?.profile).toEqual(doc.profile)
    expect(toCloudProfile({ ...kinderProfile(), stage: undefined })).not.toHaveProperty('stage')
  })

  it('an unknown stage is dropped on read; kinder always reads as grade 0', () => {
    const doc = JSON.parse(JSON.stringify(toFamilyChild(kinderProfile(), emptyProgress('k1'), 'dev')))
    expect(parseChildDoc('k1', { ...doc, profile: { ...doc.profile, stage: 'nursery' } })?.profile).not.toHaveProperty('stage')
    expect(parseChildDoc('k1', { ...doc, profile: { ...doc.profile, grade: 3 } })?.profile).toMatchObject({ grade: 0, stage: 'kinder' })
  })

  it('merge: the newer profile decides the stage (moving to pregătitoare syncs); on a tie the side with the stage wins', () => {
    const kinder = toFamilyChild(kinderProfile({ updatedAt: 100 }), emptyProgress('k1'), 'a')
    const school = toFamilyChild(kinderProfile({ updatedAt: 200, stage: undefined }), emptyProgress('k1'), 'b')
    expect(merge(kinder, school).profile).not.toHaveProperty('stage')
    expect(merge(school, kinder).profile).not.toHaveProperty('stage')
    const oldApp = toFamilyChild(kinderProfile({ updatedAt: 100, stage: undefined }), emptyProgress('k1'), 'old')
    expect(merge(kinder, oldApp).profile.stage).toBe('kinder')
    expect(merge(oldApp, kinder).profile.stage).toBe('kinder')
  })

  it('the family overview shows "Grădiniță", not the grade', () => {
    expect(buildFamilyRow(kinderProfile(), emptyProgress('k1'), Date.now()).kinder).toBe(true)
    expect(buildFamilyRow(kinderProfile({ stage: undefined }), emptyProgress('k1'), Date.now())).not.toHaveProperty('kinder')
  })
})

describe('a kinder profile is not treated as pregătitoare', () => {
  const renderLearn = (allowKinder = false) =>
    render(
      <MemoryRouter initialEntries={['/learn']}>
        <Routes>
          <Route path="/learn" element={<RequireProfile allowKinder={allowKinder}>{(p) => <p>learner area of {p.nickname}</p>}</RequireProfile>} />
          <Route path="/mici" element={<p>little home</p>} />
        </Routes>
        <Where />
      </MemoryRouter>,
    )

  it('the learner area (evaluation, daily challenge, islands…) redirects a kinder profile to /mici', () => {
    useProfileStore.setState({ profiles: [kinderProfile()], activeProfile: kinderProfile(), loaded: true })
    renderLearn()
    expect(screen.getByTestId('where').textContent).toBe('/mici')
    expect(screen.getByText('little home')).toBeInTheDocument()
  })

  it('…but a pregătitoare profile stays, and the parent area (allowKinder) stays for kinder', () => {
    useProfileStore.setState({ activeProfile: kinderProfile({ stage: undefined }), loaded: true })
    const a = renderLearn()
    expect(screen.getByText('learner area of Ilinca')).toBeInTheDocument()
    a.unmount()
    useProfileStore.setState({ activeProfile: kinderProfile(), loaded: true })
    renderLearn(true)
    expect(screen.getByText('learner area of Ilinca')).toBeInTheDocument()
  })

  it('home: "Cei mici" is the first, big entry for a kinder profile and opens /mici; other profiles keep "Învață"', () => {
    useProfileStore.setState({ profiles: [kinderProfile()], activeProfile: kinderProfile(), loaded: true })
    const r = render(
      <MemoryRouter>
        <HomePage />
        <Where />
      </MemoryRouter>,
    )
    expect(screen.queryByTestId('learn-entry')).toBeNull()
    const entry = screen.getByTestId('little-entry')
    expect(entry.textContent).toContain('Cei mici')
    fireEvent.click(entry)
    expect(screen.getByTestId('where').textContent).toBe('/mici')
    r.unmount()
    useProfileStore.setState({ activeProfile: kinderProfile({ stage: undefined }), loaded: true })
    render(
      <MemoryRouter>
        <HomePage />
      </MemoryRouter>,
    )
    expect(screen.getByTestId('learn-entry')).toBeInTheDocument()
    expect(screen.queryByTestId('little-entry')).toBeNull()
  })

  it('GradeChangeCard: shows Grădiniță and moves the child to pregătitoare', async () => {
    const p = await createProfile({ ...input, stage: 'kinder' })
    await useProfileStore.getState().load()
    const onChanged = vi.fn()
    render(<GradeChangeCard profile={p} onChanged={onChanged} />)
    expect(screen.getByText(/Grădiniță \(3–6 ani\)/, { selector: 'p' })).toBeInTheDocument()
    const select = screen.getByRole('combobox') as HTMLSelectElement
    expect(select.value).toBe('kinder')
    fireEvent.change(select, { target: { value: '0' } })
    fireEvent.click(screen.getByRole('button', { name: /Schimbă/ }))
    fireEvent.click(await screen.findByRole('button', { name: /Da/ }))
    await waitFor(() => expect(onChanged).toHaveBeenCalled())
    const after = await getProfile(p.id)
    expect(after?.grade).toBe(0)
    expect(after?.stage).toBeUndefined()
  })

  it('the profile form offers "Grădiniță (3–6 ani)" and submits it as stage kinder, grade 0', async () => {
    const onSubmit = vi.fn()
    render(<ProfileForm defaultLanguage="ro" onSubmit={onSubmit} onCancel={() => {}} />)
    const select = screen.getByLabelText(/clas/i) as HTMLSelectElement
    expect([...select.options].map((o) => o.value)).toEqual(['kinder', '0', '1', '2', '3', '4', '5', '6', '7', '8'])
    expect(select.options[0].textContent).toBe('Grădiniță (3–6 ani)')
    fireEvent.change(select, { target: { value: 'kinder' } })
    fireEvent.change(screen.getByPlaceholderText(/.+/), { target: { value: 'Ilinca' } })
    fireEvent.submit(select.closest('form')!)
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ nickname: 'Ilinca', grade: 0, stage: 'kinder' })))
  })
})
