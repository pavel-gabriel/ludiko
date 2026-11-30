import { describe, it, expect, beforeAll, beforeEach, afterEach } from 'vitest'
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import i18n from '@/i18n/config'
import { _resetMemoryForTests } from '@/profiles/db'
import { createProfile } from '@/profiles/profileService'
import { useProfileStore } from '@/store/profileStore'
import { learnerService } from '@/learner'
import { isSubjectAvailable, isSubjectCurrent } from '@/learner/availability'
import LearnHomePage from '@/ui/learn/LearnHomePage'
import ParentPage from '@/ui/learn/ParentPage'
import PlacementPage from '@/ui/learn/PlacementPage'

/* Real learnerService + real routes: the parent view is the entry point under test */

function Where() {
  const loc = useLocation()
  return <div data-testid="where">{loc.pathname + loc.search}</div>
}

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/learn" element={<LearnHomePage />} />
        <Route path="/learn/check/:subject" element={<PlacementPage />} />
        <Route path="/learn/parent" element={<ParentPage />} />
        <Route path="/profiles" element={<p>profile picker</p>} />
      </Routes>
      <Where />
    </MemoryRouter>,
  )
}

const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 30))))

beforeAll(async () => {
  await i18n.changeLanguage('ro')
  window.matchMedia ??= ((query: string) => ({ matches: false, media: query, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia
})
beforeEach(async () => {
  _resetMemoryForTests()
  localStorage.clear()
  const profile = await createProfile({ nickname: 'Ana', avatar: '🦊', grade: 2, language: 'ro' })
  useProfileStore.setState({ profiles: [profile], activeProfile: profile, loaded: true })
})
afterEach(() => cleanup())

const sectionsShown = () =>
  Array.from(document.querySelectorAll('section[data-testid^="parent-"]')).map((e) => e.getAttribute('data-testid')!.replace('parent-', ''))

describe('parent page: evaluation buttons (regression)', () => {
  it('grade II: only subjects of the grade get a section', async () => {
    renderAt('/learn/parent')
    await settle()
    const sections = sectionsShown()
    expect(sections.length).toBeGreaterThan(0)
    for (const s of sections) expect(isSubjectAvailable(s as never, 2)).toBe(true)
    expect(sections).not.toContain('geo')
    expect(sections).not.toContain('ist')
  })

  it("every evaluation button starts that subject's evaluation (it used to bounce back to /learn)", async () => {
    renderAt('/learn/parent')
    await settle()
    const subjects = sectionsShown()
    expect(subjects).toEqual(expect.arrayContaining(['mat', 'rom']))
    for (const subject of subjects) {
      cleanup()
      renderAt('/learn/parent')
      await settle()
      fireEvent.click(screen.getByTestId(`parent-eval-${subject}`))
      await settle()
      expect(screen.getByTestId('where')).toHaveTextContent(`/learn/check/${subject}`)
      expect(screen.getByRole('button', { name: /Să începem|Continuăm/ })).toBeInTheDocument()
    }
  })

  it('grades V and up follow the current subjects (primary-only Științe leaves), never all subjects', async () => {
    const profile = await createProfile({ nickname: 'Dan', avatar: '🦊', grade: 5, language: 'ro' })
    useProfileStore.setState({ profiles: [profile], activeProfile: profile, loaded: true })
    renderAt('/learn/parent')
    await settle()
    const sections = sectionsShown()
    expect(sections.length).toBeGreaterThan(0)
    for (const s of sections) expect(isSubjectCurrent(s as never, 5), s).toBe(true)
    expect(sections).not.toContain('stiinte')
    expect(sections).toEqual(expect.arrayContaining(['mat', 'rom']))
  })

  it('a started evaluation offers to continue it; a finished one shows the verdict and the report instead of the button', async () => {
    const profile = useProfileStore.getState().activeProfile!
    // mat: one probe answered (started); rom: finished
    const first = await learnerService.placementNext(profile.id, 'mat')
    if ('skillId' in first) await learnerService.placementRecord(profile.id, 'mat', first.skillId, Array(first.itemCount).fill(true))
    for (let i = 0; i < 80; i++) {
      const r = await learnerService.placementNext(profile.id, 'rom')
      if ('unavailable' in r || r.done) break
      await learnerService.placementRecord(profile.id, 'rom', r.skillId, Array(r.itemCount).fill(true))
    }
    renderAt('/learn/parent')
    await settle()
    expect(screen.getByTestId('parent-eval-mat')).toHaveTextContent('Continuă evaluarea')
    expect(screen.queryByTestId('parent-eval-rom')).toBeNull()
    expect(screen.getByTestId('parent-report-rom')).toHaveAttribute('href', '/learn/report/rom?from=parent')
    const verdict = within(screen.getByTestId('parent-evaluation-rom')).getByTestId('verdict')
    expect(verdict).toHaveAttribute('data-kind', 'at')
    fireEvent.click(screen.getByTestId('parent-eval-mat'))
    await settle()
    expect(screen.getByTestId('where')).toHaveTextContent('/learn/check/mat')
    expect(screen.getByRole('button', { name: 'Continuăm' })).toBeInTheDocument()
  })

  it('a link to a subject above the grade is not a door: it explains and returns home (guard stays)', async () => {
    renderAt('/learn/check/geo')
    await settle()
    expect(screen.getByTestId('where')).toHaveTextContent('/learn?locked=geo')
  })
})
