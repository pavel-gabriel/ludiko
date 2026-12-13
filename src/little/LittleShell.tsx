import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { StarsProgress } from './LittleFeedback'
import './strings'
import './little.css'

/** How long the home button must be held (ms): a toddler's tap never leaves the game */
export const HOLD_MS = 900

/** Big round button (≥ 64 px) */
const ROUND = 'relative flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-white text-3xl shadow-md active:scale-95'

/**
 * Parent-safe exit: it acts only after being held for HOLD_MS (a ring fills meanwhile). A short tap just wiggles the
 * ring. Keyboard and screen-reader activation (a click without a pointer, `detail === 0`) exits at once: those are
 * adults.
 */
export function HoldButton({ onHold, label, emoji = '🏠', testId }: { onHold: () => void; label: string; emoji?: string; testId?: string }) {
  const [holding, setHolding] = useState(false)
  const [nudge, setNudge] = useState(0)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const stop = () => {
    if (timer.current) clearTimeout(timer.current)
    timer.current = null
    setHolding(false)
  }
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current)
  }, [])
  const C = 2 * Math.PI * 30
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      data-testid={testId}
      className={`${ROUND} little-drag ${nudge ? 'little-wiggle' : ''}`}
      key={nudge}
      onPointerDown={(e) => {
        if (e.pointerType === 'mouse' && e.button !== 0) return
        setHolding(true)
        timer.current = setTimeout(() => {
          timer.current = null
          setHolding(false)
          onHold()
        }, HOLD_MS)
      }}
      onPointerUp={() => {
        if (timer.current) setNudge((n) => n + 1)
        stop()
      }}
      onPointerLeave={stop}
      onPointerCancel={stop}
      onContextMenu={(e) => e.preventDefault()}
      onClick={(e) => {
        if (e.detail === 0) onHold()
      }}
    >
      <svg viewBox="0 0 68 68" className="pointer-events-none absolute -inset-0.5 h-[68px] w-[68px] -rotate-90" aria-hidden="true">
        <circle
          cx="34"
          cy="34"
          r="30"
          fill="none"
          stroke="#8E24AA"
          strokeWidth="5"
          strokeLinecap="round"
          strokeDasharray={C}
          strokeDashoffset={holding ? 0 : C}
          className={`little-hold-ring ${holding ? '' : 'is-idle'}`}
        />
      </svg>
      <span aria-hidden="true">{emoji}</span>
    </button>
  )
}

export interface LittleShellProps {
  /** Hold the 🏠 button: back to the games (or out of the area) */
  onExit: () => void
  exitLabel?: string
  /** 🔊: say the instruction again; omit to hide the button (no voice on the device) */
  onReplay?: () => void
  /** Pictures instead of numbers: stars that fill as tasks are solved */
  progress?: { done: number; total: number }
  children: ReactNode
}

/**
 * The frame of every little game: a top bar with ONLY the hold-to-exit 🏠 button, the stars and the 🔊 button,
 * then the play area. No timer, no text to read. Fills the screen at 360×740 portrait and on landscape tablets.
 */
export default function LittleShell({ onExit, exitLabel, onReplay, progress, children }: LittleShellProps) {
  const { t } = useTranslation()
  return (
    <div className="flex min-h-[100dvh] w-full flex-col bg-ludiko-bg" data-testid="little-shell">
      <header className="flex items-center justify-between gap-2 px-3 pb-1 pt-3">
        <HoldButton onHold={onExit} label={exitLabel ?? t('little.shell.exit')} testId="little-exit" />
        <div className="flex min-w-0 flex-1 justify-center">
          {progress && <StarsProgress done={progress.done} total={progress.total} label={t('little.shell.progress', progress)} />}
        </div>
        {onReplay ? (
          <button type="button" onClick={onReplay} aria-label={t('little.shell.replay')} title={t('little.shell.replay')} className={ROUND} data-testid="little-replay">
            <span aria-hidden="true">🔊</span>
          </button>
        ) : (
          <span className="h-16 w-16 shrink-0" aria-hidden="true" />
        )}
      </header>
      <main className="flex w-full flex-1 flex-col items-center px-3 pb-4">{children}</main>
    </div>
  )
}
