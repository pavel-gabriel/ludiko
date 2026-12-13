import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import i18n from '@/i18n/config'
import {
  FEEDBACK_SOUNDS,
  HINT_AFTER_WRONG,
  KIND_LINES,
  NEVER_SAY,
  PRAISE_LINES,
  RIGHT_PAUSE_MS,
  ROUND_LINES,
  initialTries,
  resultOf,
  rightTry,
  wrongTry,
} from '@/little/feedback'
import { useTaskFeedback } from '@/little/useTaskFeedback'
import LittleShell, { HOLD_MS } from '@/little/LittleShell'
import type { LittleKit, LittleTaskResult } from '@/little/types'

const kitStub = (): LittleKit & { said: string[] } => {
  const said: string[] = []
  return {
    lang: 'ro',
    said,
    say: vi.fn((t: string) => said.push(t)),
    sayTap: vi.fn((t: string) => said.push(t)),
    voiceOn: true,
    reducedMotion: false,
    playRight: vi.fn(),
  }
}

beforeAll(async () => {
  window.matchMedia ??= ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia
  await i18n.changeLanguage('ro')
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

describe('gentle feedback: pure state', () => {
  it('there is no wrong sound at all (no buzzer)', () => {
    expect(FEEDBACK_SOUNDS.wrong).toBeNull()
    expect(FEEDBACK_SOUNDS.right).toBe('correct')
  })

  it('a hint after 2 wrong tries, unlimited tries, then the right answer', () => {
    expect(HINT_AFTER_WRONG).toBe(2)
    let s = initialTries()
    s = wrongTry(s, 'a')
    expect(s).toMatchObject({ wrong: 1, wiggle: 'a', hint: false, solved: false })
    s = wrongTry(s, 'a')
    expect(s).toMatchObject({ wrong: 2, wiggle: 'a', wiggleKey: 2, hint: true })
    for (let i = 0; i < 10; i++) s = wrongTry(s, 'b')
    expect(s.solved).toBe(false)
    s = rightTry(s)
    expect(s.solved).toBe(true)
    expect(resultOf(s)).toEqual({ firstTry: false, wrongTries: 12 })
    expect(wrongTry(s, 'c')).toBe(s) // nothing changes once solved
    expect(resultOf(rightTry(initialTries()))).toEqual({ firstTry: true, wrongTries: 0 })
  })

  it('every line is kind: never "greșit", "wrong"…, in both languages', () => {
    for (const lines of [KIND_LINES, PRAISE_LINES, ROUND_LINES]) {
      for (const lang of ['ro', 'en'] as const) {
        expect(lines[lang].length).toBeGreaterThan(0)
        for (const l of lines[lang]) for (const w of NEVER_SAY) expect(l.toLowerCase()).not.toContain(w)
      }
    }
    expect(KIND_LINES.ro).toContain('Hai să mai încercăm!')
  })
})

function Probe({ kit, onDone }: { kit: LittleKit; onDone: (r: LittleTaskResult) => void }) {
  const fb = useTaskFeedback(kit, onDone)
  return (
    <div>
      <button type="button" onClick={() => fb.wrong('x', 'Acesta e verde.')}>wrong</button>
      <button type="button" onClick={() => fb.right('Mingea este roșie.')}>right</button>
      <span data-testid="state">{JSON.stringify(fb.state)}</span>
      <span data-testid="wiggle">{String(fb.wiggles('x'))}</span>
    </div>
  )
}

describe('useTaskFeedback', () => {
  it('wrong: wiggle + a kind spoken line, NO sound effect; after 2 the hint is on; right: happy sound, praise, then done', () => {
    vi.useFakeTimers()
    const kit = kitStub()
    const onDone = vi.fn()
    render(<Probe kit={kit} onDone={onDone} />)
    fireEvent.click(screen.getByText('wrong'))
    expect(screen.getByTestId('wiggle').textContent).toBe('true')
    expect(kit.said[0]).toBe('Acesta e verde. Hai să mai încercăm!')
    expect(kit.playRight).not.toHaveBeenCalled()
    expect(JSON.parse(screen.getByTestId('state').textContent!).hint).toBe(false)
    fireEvent.click(screen.getByText('wrong'))
    expect(JSON.parse(screen.getByTestId('state').textContent!).hint).toBe(true)
    expect(kit.playRight).not.toHaveBeenCalled()
    fireEvent.click(screen.getByText('right'))
    expect(kit.playRight).toHaveBeenCalledTimes(1)
    expect(kit.said[2]).toMatch(/^(Bravo!|Super!|Foarte bine!|Ai reușit!|Grozav!) Mingea este roșie\.$/)
    expect(onDone).not.toHaveBeenCalled()
    act(() => vi.advanceTimersByTime(RIGHT_PAUSE_MS))
    expect(onDone).toHaveBeenCalledWith({ firstTry: false, wrongTries: 2 })
    // a second tap on "right" does nothing
    fireEvent.click(screen.getByText('right'))
    act(() => vi.advanceTimersByTime(RIGHT_PAUSE_MS))
    expect(onDone).toHaveBeenCalledTimes(1)
    expect(kit.playRight).toHaveBeenCalledTimes(1)
  })
})

describe('LittleShell', () => {
  const renderShell = (onExit = vi.fn(), onReplay?: () => void) =>
    render(
      <LittleShell onExit={onExit} onReplay={onReplay} progress={{ done: 2, total: 5 }}>
        <p>play area</p>
      </LittleShell>,
    )

  it('shows progress as 5 stars (2 filled), a 🔊 button and the play area; no timer, no numbers to read', () => {
    const onReplay = vi.fn()
    renderShell(vi.fn(), onReplay)
    const stars = screen.getByTestId('little-stars')
    expect(stars).toHaveAttribute('aria-label', '2 din 5')
    expect(stars.textContent).toBe('⭐⭐⭐⭐⭐')
    expect(stars.getAttribute('data-done')).toBe('2')
    expect(screen.getByText('play area')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Ascultă din nou' }))
    expect(onReplay).toHaveBeenCalledTimes(1)
    expect(screen.getByTestId('little-shell').textContent).not.toMatch(/\d/)
  })

  it('without a voice there is no 🔊 button', () => {
    renderShell()
    expect(screen.queryByTestId('little-replay')).toBeNull()
  })

  it('the 🏠 button exits only when HELD; a short tap does nothing (toddler-safe)', () => {
    vi.useFakeTimers()
    const onExit = vi.fn()
    renderShell(onExit)
    const exit = screen.getByTestId('little-exit')
    expect(exit).toHaveAccessibleName('Acasă (ține apăsat)')
    fireEvent.pointerDown(exit, { pointerType: 'touch' })
    act(() => vi.advanceTimersByTime(HOLD_MS / 3))
    fireEvent.pointerUp(screen.getByTestId('little-exit'))
    fireEvent.click(screen.getByTestId('little-exit'), { detail: 1 })
    act(() => vi.advanceTimersByTime(HOLD_MS * 2))
    expect(onExit).not.toHaveBeenCalled()
    fireEvent.pointerDown(screen.getByTestId('little-exit'), { pointerType: 'touch' })
    act(() => vi.advanceTimersByTime(HOLD_MS + 10))
    expect(onExit).toHaveBeenCalledTimes(1)
  })

  it('keyboard / screen reader activation (a click without a pointer) exits at once', () => {
    const onExit = vi.fn()
    renderShell(onExit)
    fireEvent.click(screen.getByTestId('little-exit'), { detail: 0 })
    expect(onExit).toHaveBeenCalledTimes(1)
  })

  it('every button in the top bar is at least 64 px (h-16 w-16)', () => {
    renderShell(vi.fn(), vi.fn())
    for (const id of ['little-exit', 'little-replay']) expect(screen.getByTestId(id).className).toMatch(/h-16 w-16/)
  })
})
