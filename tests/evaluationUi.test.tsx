import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import i18n from '@/i18n/config'
import type { EvaluationVerdict } from '@/learner'
import type { ChildProfile } from '@/profiles/types'
import { useProfileStore } from '@/store/profileStore'
import { fakeLearner, REPORT, resetFake, state } from './helpers/fakeLearner'
import EvaluationReportPage from '@/ui/learn/EvaluationReportPage'
import EvaluationReportView from '@/ui/learn/EvaluationReportView'
import EvaluationSection from '@/ui/learn/EvaluationSection'
import LearnHomePage from '@/ui/learn/LearnHomePage'
import VerdictCard from '@/ui/learn/VerdictCard'

const printElement = vi.hoisted(() => vi.fn((..._a: unknown[]) => Promise.resolve('iframe')))
vi.mock('@/utils/printElement', () => ({ printElement }))

vi.mock('@/learner', async () => ({
  learnerService: (await import('./helpers/fakeLearner')).fakeLearner,
}))

const profile: ChildProfile = { id: 'p1', nickname: 'Matei', avatar: '🦊', grade: 2, language: 'ro', createdAt: 1, updatedAt: 1, recoveryCode: 'AAAA-BBBB' }

const verdict = (over: Partial<EvaluationVerdict>): EvaluationVerdict => ({ kind: 'near', grade: 2, reached: { grade: 2, semester: 1 }, missingCount: 3, ...over })

function Where() {
  const loc = useLocation()
  return <div data-testid="where">{loc.pathname + loc.search}</div>
}

const wrap = (ui: React.ReactElement, path = '/') =>
  render(
    <MemoryRouter initialEntries={[path]}>
      {ui}
      <Where />
    </MemoryRouter>,
  )

const settle = () => act(async () => void (await vi.advanceTimersByTimeAsync(0)))

beforeAll(async () => {
  await i18n.changeLanguage('ro')
  window.matchMedia ??= ((query: string) => ({ matches: false, media: query, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia
  window.print = vi.fn()
})
const originalGetPlacement = fakeLearner.getPlacement.getMockImplementation()!
/** Only Matematică has the scripted placement; the other subjects have none (the fake answers the same for all) */
const onlyMat = () =>
  fakeLearner.getPlacement.mockImplementation(async (_p?: string, subject?: string) =>
    subject === 'mat' && state.placement ? JSON.parse(JSON.stringify(state.placement)) : undefined,
  )

beforeEach(() => {
  vi.useFakeTimers()
  resetFake()
  fakeLearner.getPlacement.mockImplementation(originalGetPlacement)
  localStorage.clear()
  useProfileStore.setState({ profiles: [profile], activeProfile: profile, loaded: true })
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

describe('the verdict headline and the grade scale', () => {
  it.each([
    [{ kind: 'at', missingCount: 0 }, 'child', 'Ești la nivelul clasei a II-a!'],
    [{ kind: 'above', missingCount: 0 }, 'child', 'Super! Ești peste nivelul clasei a II-a!'],
    [{ kind: 'near', missingCount: 3 }, 'child', 'Aproape de nivelul clasei! Mai avem 3 lucruri de descoperit împreună.'],
    [{ kind: 'below', missingCount: 9, reached: { grade: 1, semester: 2 } }, 'child', 'Pornim de la nivel de clasa I și urcăm împreună, insulă cu insulă!'],
    [{ kind: 'at', missingCount: 0 }, 'parent', 'La nivelul clasei (a II-a)'],
    [{ kind: 'above', missingCount: 0 }, 'parent', 'Peste nivelul clasei (a II-a)'],
    [{ kind: 'near', missingCount: 3 }, 'parent', 'Aproape de nivelul clasei (a II-a): mai sunt de recuperat 3 lucruri'],
    [{ kind: 'near', missingCount: 1 }, 'parent', 'Aproape de nivelul clasei (a II-a): mai sunt de recuperat 1 lucru'],
    [{ kind: 'near', missingCount: 25 }, 'parent', 'Aproape de nivelul clasei (a II-a): mai sunt de recuperat 25 de lucruri'],
    [{ kind: 'below', missingCount: 9, reached: { grade: 1, semester: 2 } }, 'parent', 'Sub nivelul clasei (a II-a): lucrăm la nivel de clasa I'],
  ] as const)('%j (%s) says "%s"', (over, tone, text) => {
    wrap(<VerdictCard verdict={verdict(over as Partial<EvaluationVerdict>)} tone={tone} />)
    expect(screen.getByTestId('verdict-headline')).toHaveTextContent(text)
    expect(screen.getByTestId('verdict')).toHaveAttribute('data-kind', over.kind)
  })

  it('says it in English too', async () => {
    await i18n.changeLanguage('en')
    try {
      wrap(<VerdictCard verdict={verdict({ kind: 'below', missingCount: 9, reached: { grade: 1, semester: 2 } })} tone="parent" />)
      expect(screen.getByTestId('verdict-headline')).toHaveTextContent('Below class level (grade II): working at grade I level')
    } finally {
      cleanup()
      await i18n.changeLanguage('ro')
    }
  })

  it('draws the 0–VIII scale: the class marker, the level marker, the filled cells and the gap count', () => {
    wrap(<VerdictCard verdict={verdict({ kind: 'below', missingCount: 9, reached: { grade: 1, semester: 2 } })} tone="parent" />)
    const scale = screen.getByTestId('grade-scale')
    const cells = scale.querySelectorAll('li')
    expect(cells).toHaveLength(9)
    // ▼ above the class (II), ★ below the level reached (I)
    expect(Array.from(cells).map((c) => c.textContent)).toEqual(['P', 'I★', '▼II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII'])
    expect(cells[2]).toHaveAttribute('data-class', 'true') // the child's class
    expect(cells[1]).toHaveAttribute('data-reached', 'true') // the level reached
    expect(screen.getByTestId('verdict-gaps')).toHaveTextContent('De recuperat: 9')
    expect(within(scale).getByRole('img')).toHaveAccessibleName(/Clasa ta: clasa a II-a\. Nivel atins: clasa I\. De recuperat: 9 lucruri\./)
  })
})

describe('the evaluation report with the mistakes', () => {
  const titleOf = (id: string) => `titlu ${id}`

  it('child tone: gentle verdict, what is known, the gaps in words, what happens next', () => {
    wrap(<EvaluationReportView report={REPORT} tone="child" band="small" titleOf={titleOf} mapTo="/learn/map/mat" />)
    expect(screen.getByTestId('report-title')).toHaveTextContent('Cum a ieșit aventura la Matematică')
    expect(screen.getByTestId('verdict-headline')).toHaveTextContent('Aproape de nivelul clasei')
    expect(within(screen.getByTestId('report-known')).getByText('titlu mat.count.20')).toBeInTheDocument()
    const gaps = screen.getByTestId('report-gaps')
    expect(within(gaps).getByText('titlu mat.add.carry.20')).toBeInTheDocument()
    expect(within(gaps).getByText('titlu mat.sub.borrow.20')).toBeInTheDocument()
    expect(screen.getByTestId('report-covered')).toHaveTextContent('Știi 4 din 6 lucruri verificate.')
    expect(screen.getByTestId('report-next')).toHaveTextContent('Urcăm insulă cu insulă')
    expect(screen.getByRole('link', { name: /La insule/ })).toHaveAttribute('href', '/learn/map/mat')
    expect(screen.queryByTestId('report-statement')).toBeNull() // the parent sentence is not for the child
  })

  it('parent tone: factual verdict, the level statement and the estimate', () => {
    wrap(<EvaluationReportView report={REPORT} tone="parent" band="small" titleOf={titleOf} />)
    expect(screen.getByTestId('verdict-headline')).toHaveTextContent('Aproape de nivelul clasei (a II-a): mai sunt de recuperat 2 lucruri')
    expect(screen.getByTestId('report-statement')).toHaveTextContent('Matematică: nivel clasa I')
    expect(screen.getByTestId('report-next')).toHaveTextContent('aproximativ 2 săptămâni de misiuni')
  })

  it('"Vezi greșelile" lists each wrong answer: the question, the child\'s answer, the correct answer and a way to the explanation', () => {
    const onExplain = vi.fn()
    wrap(<EvaluationReportView report={REPORT} tone="child" band="small" titleOf={titleOf} onExplain={onExplain} />)
    const toggle = screen.getByRole('button', { name: /Vezi greșelile \(1\)/ })
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    expect(screen.getByTestId('mistakes-list')).toHaveClass('hidden') // closed on screen (prints open)
    fireEvent.click(toggle)
    expect(screen.getByRole('button', { name: /Ascunde greșelile/ })).toHaveAttribute('aria-expanded', 'true')
    const item = screen.getByTestId('mistake')
    expect(item).toHaveTextContent('Cât face 8 + 7?')
    expect(item).toHaveTextContent('14 · 15 · 16')
    expect(within(item).getByTestId('mistake-answer')).toHaveTextContent('Ai răspuns: 14')
    expect(within(item).getByTestId('mistake-correct')).toHaveTextContent('Răspuns corect: 15')
    expect(item).toHaveTextContent('Competență: titlu mat.add.carry.20')
    fireEvent.click(within(item).getByRole('button', { name: /Cum se rezolvă\?/ }))
    expect(onExplain).toHaveBeenCalledWith('mat.add.carry.20')
  })

  it('no mistakes is celebrated; an evaluation from before the log says so honestly', () => {
    const { unmount } = wrap(<EvaluationReportView report={{ ...REPORT, mistakes: [], answeredCount: 12 }} tone="child" band="small" titleOf={titleOf} />)
    expect(screen.getByTestId('report-mistakes')).toHaveTextContent('Nicio greșeală. Bravo!')
    expect(screen.queryByTestId('toggle-mistakes')).toBeNull()
    unmount()
    wrap(<EvaluationReportView report={{ ...REPORT, mistakes: [], answeredCount: 0 }} tone="parent" band="small" titleOf={titleOf} />)
    expect(screen.getByTestId('report-nolog')).toHaveTextContent('înainte să păstrăm răspunsurile')
  })

  it('prints through the print styles: the report is the print area and the controls are not', () => {
    wrap(<EvaluationReportView report={REPORT} tone="parent" band="small" titleOf={titleOf} name="Matei" />)
    expect(screen.getByTestId('evaluation-report')).toHaveClass('family-print')
    expect(screen.getByRole('heading', { name: 'Raport de evaluare: Matematică, Matei', hidden: true })).toHaveClass('family-print-only')
    printElement.mockClear()
    fireEvent.click(screen.getByTestId('print-report'))
    expect(printElement).toHaveBeenCalledTimes(1)
    expect(printElement.mock.calls[0][0]).toBe(screen.getByTestId('evaluation-report'))
    expect(printElement.mock.calls[0][1]).toBe('Raport de evaluare: Matematică, Matei')
  })

  it('big targets: every button is at least 44px tall', () => {
    wrap(<EvaluationReportView report={REPORT} tone="child" band="small" titleOf={titleOf} onExplain={() => {}} mistakesOpen />)
    for (const b of screen.getAllByRole('button')) expect(b.className, b.textContent ?? '').toMatch(/min-h-\[(4[4-9]|[5-9]\d)px\]/)
  })
})

describe('/learn/report/:subject', () => {
  function renderPage(path: string) {
    return render(
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/learn/report/:subject" element={<EvaluationReportPage />} />
          <Route path="/learn/check/:subject" element={<p>check</p>} />
          <Route path="/learn" element={<p>learn</p>} />
        </Routes>
        <Where />
      </MemoryRouter>,
    )
  }

  it('shows the report of a finished evaluation, and the explanation opens in a layer (FramesPlayer)', async () => {
    state.placement = { subject: 'mat', target: { grade: 2, semester: 1 }, state: {}, startedAt: 1, updatedAt: 1, completedAt: 2 }
    renderPage('/learn/report/mat')
    await settle()
    expect(fakeLearner.getEvaluationReport).toHaveBeenCalledWith('p1', 'mat')
    expect(screen.getByTestId('evaluation-report')).toHaveAttribute('data-tone', 'child')
    fireEvent.click(screen.getByTestId('toggle-mistakes'))
    fireEvent.click(screen.getByTestId('mistake-explain'))
    await settle()
    const layer = screen.getByTestId('explanation-layer')
    expect(layer).toBeInTheDocument()
    fireEvent.click(within(layer).getByRole('button', { name: /Închide explicația/ }))
    expect(screen.queryByTestId('explanation-layer')).toBeNull()
  })

  it('from the parent page: factual tone and back to the parents page', async () => {
    state.placement = { subject: 'mat', target: { grade: 2, semester: 1 }, state: {}, startedAt: 1, updatedAt: 1, completedAt: 2 }
    renderPage('/learn/report/mat?from=parent')
    await settle()
    expect(screen.getByTestId('evaluation-report')).toHaveAttribute('data-tone', 'parent')
    expect(screen.getAllByRole('link', { name: /Înapoi la pagina pentru părinți/ })[0]).toHaveAttribute('href', '/learn/parent')
  })

  it('without a finished evaluation it invites to start one', async () => {
    fakeLearner.getEvaluationReport.mockResolvedValueOnce(undefined)
    renderPage('/learn/report/mat')
    await settle()
    expect(screen.getByTestId('report-missing')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Începe evaluarea' })).toHaveAttribute('href', '/learn/check/mat')
  })
})

describe('the Evaluare section of /learn', () => {
  const rows = [
    { subject: 'mat' as const, placement: 'done' as const, verdict: verdict({ kind: 'at', missingCount: 0 }) },
    { subject: 'rom' as const, placement: 'inProgress' as const },
    { subject: 'stiinte' as const, placement: 'none' as const },
  ]

  it('per subject: not started / started / done with the verdict, the report and a redo', () => {
    const onRedo = vi.fn()
    wrap(<EvaluationSection rows={rows} band="small" onRedo={onRedo} />)
    expect(screen.getByTestId('eval-count')).toHaveTextContent('Evaluate: 1 din 3')
    expect(screen.getByTestId('eval-go')).toHaveAttribute('href', '/learn/check/rom') // a started one is resumed first
    expect(within(screen.getByTestId('eval-mat')).getByTestId('verdict-headline')).toHaveTextContent('Ești la nivelul clasei a II-a!')
    expect(screen.getByTestId('eval-report-mat')).toHaveAttribute('href', '/learn/report/mat')
    expect(screen.getByTestId('eval-start-rom')).toHaveTextContent('Continuă evaluarea')
    expect(screen.getByTestId('eval-start-stiinte')).toHaveTextContent('Începe evaluarea')
    expect(screen.queryByTestId('eval-start-mat')).toBeNull()

    // redo asks first
    fireEvent.click(screen.getByTestId('eval-redo-mat'))
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Nu, las-o așa' }))
    expect(onRedo).not.toHaveBeenCalled()
    fireEvent.click(screen.getByTestId('eval-redo-mat'))
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Da, o refacem' }))
    expect(onRedo).toHaveBeenCalledWith('mat')
  })

  it('has a heading, and every action is a big target', () => {
    wrap(<EvaluationSection rows={rows} band="small" onRedo={() => {}} />)
    expect(screen.getByRole('heading', { level: 2, name: /Evaluare: ce știu\?/ })).toBeInTheDocument()
    for (const el of [...screen.getAllByRole('link'), ...screen.getAllByRole('button')]) {
      expect(el.className, el.textContent ?? '').toMatch(/min-h-\[(4[4-9]|[5-9]\d)px\]/)
    }
  })
})

describe('/learn: the three sections', () => {
  function renderHome(path = '/learn') {
    return render(
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/learn" element={<LearnHomePage />} />
          <Route path="/learn/check/:subject" element={<p>check</p>} />
          <Route path="/learn/report/:subject" element={<p>report</p>} />
        </Routes>
        <Where />
      </MemoryRouter>,
    )
  }

  it('has a tab bar with Azi · Evaluare · Insule, one section shown at a time, tabs are big targets', async () => {
    renderHome()
    await settle()
    const tabs = within(screen.getByRole('tablist')).getAllByRole('tab')
    expect(tabs.map((t) => t.textContent)).toEqual(expect.arrayContaining([expect.stringContaining('Azi'), expect.stringContaining('Evaluare'), expect.stringContaining('Insule')]))
    for (const t of tabs) expect(t.className).toContain('min-h-[64px]')
    expect(screen.getAllByRole('tabpanel')).toHaveLength(1)
    fireEvent.click(screen.getByTestId('tab-islands'))
    expect(screen.getByRole('tabpanel')).toHaveAttribute('id', 'panel-islands')
    expect(screen.getByTestId('where')).toHaveTextContent('tab=islands')
    fireEvent.click(screen.getByTestId('tab-today'))
    expect(screen.getByRole('tabpanel')).toHaveAttribute('id', 'panel-today')
  })

  it('opens on the section named in the link (?tab=eval), e.g. when coming back from a report', async () => {
    state.mission = {
      day: '2026-11-25',
      subject: 'mat',
      estimatedSeconds: 540,
      steps: [{ kind: 'new', skillId: 'mat.count.10', itemCount: 4, done: false }],
    }
    renderHome('/learn?tab=eval')
    await settle()
    expect(screen.getByTestId('tab-eval')).toHaveAttribute('aria-selected', 'true')
    cleanup()
    renderHome('/learn')
    await settle()
    expect(screen.getByTestId('tab-today')).toHaveAttribute('aria-selected', 'true') // there is a plan: it is the front door
  })

  it('with some subjects still to evaluate, Azi mentions them and leads to the evaluation', async () => {
    state.mission = {
      day: '2026-11-25',
      subject: 'mat',
      estimatedSeconds: 540,
      steps: [{ kind: 'new', skillId: 'mat.count.10', itemCount: 4, done: false }],
    }
    state.placement = { subject: 'mat', target: { grade: 2, semester: 1 }, state: {}, startedAt: 1, updatedAt: 1, completedAt: 2 }
    onlyMat()
    renderHome()
    await settle()
    const more = screen.getByTestId('today-more')
    expect(more).toHaveTextContent('Mai ai de evaluat')
    fireEvent.click(within(more).getByRole('button', { name: 'Mergi la evaluare' }))
    expect(screen.getByTestId('tab-eval')).toHaveAttribute('aria-selected', 'true')
  })

  it('redoing an evaluation from Evaluare resets it and starts it again', async () => {
    state.placement = { subject: 'mat', target: { grade: 2, semester: 1 }, state: {}, startedAt: 1, updatedAt: 1, completedAt: 2 }
    onlyMat()
    renderHome('/learn?tab=eval')
    await settle()
    fireEvent.click(screen.getByTestId('eval-redo-mat'))
    fireEvent.click(within(screen.getByRole('dialog', { name: /Refacem evaluarea/ })).getByRole('button', { name: 'Da, o refacem' }))
    await settle()
    expect(fakeLearner.resetPlacement).toHaveBeenCalledWith('p1', 'mat')
    expect(screen.getByTestId('where')).toHaveTextContent('/learn/check/mat')
  })
})
