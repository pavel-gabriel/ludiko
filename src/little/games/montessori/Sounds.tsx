/** "Sunetele": tap the shakers and listen; tap two that sound the same (Web Audio tones, from 3 pairs). */
import { useState } from 'react'
import { useSettingsStore } from '@/store/settingsStore'
import type { TaskFeedback } from '../../useTaskFeedback'
import type { LittleKit } from '../../types'
import { SHAKER_VOICES, WOOD, say, type SoundsTask } from './generator'
import { playShaker } from './tones'

const LIDS = ['#C8553D', '#4F7CAC', '#6E9A61', '#D9A441', '#8C6BB1', '#D77B9B', '#4FA3A5', '#9A7B5A']
const ink = 'rgba(60,40,20,0.6)'

function Shaker({ lid, locked }: { lid: string; locked?: boolean }) {
  return (
    <svg viewBox="0 0 64 84" width={56} height={74} aria-hidden="true">
      <rect x="10" y="22" width="44" height="56" rx="8" fill={WOOD.tones[0]} stroke={ink} strokeWidth={2} />
      <rect x="10" y="40" width="44" height="6" fill="#FFFFFF" opacity={0.28} />
      <rect x="6" y="10" width="52" height="16" rx="6" fill={lid} stroke={ink} strokeWidth={2} />
      {locked && <rect x="10" y="62" width="44" height="10" fill="#7FB77E" opacity={0.85} />}
    </svg>
  )
}

export function Sounds({ task, kit, fb }: { task: SoundsTask; kit: LittleKit; fb: TaskFeedback }) {
  const soundOn = useSettingsStore((s) => s.soundEnabled)
  const [selected, setSelected] = useState<string | null>(null)
  const [matched, setMatched] = useState<string[]>([])
  const byId = new Map(task.shakers.map((s) => [s.id, s]))
  const firstOpen = task.shakers.find((s) => !matched.includes(s.id))
  const hintPair = fb.state.hint && !fb.state.solved ? firstOpen?.pair : undefined

  const tap = (id: string) => {
    const s = byId.get(id)
    if (!s || fb.state.solved) return
    const v = SHAKER_VOICES[s.voice]
    if (soundOn) playShaker(v.hz, v.pulses)
    if (matched.includes(id)) return
    if (!selected) {
      setSelected(id)
      return
    }
    if (selected === id) {
      setSelected(null)
      return
    }
    const other = byId.get(selected)!
    setSelected(null)
    if (other.pair === s.pair) {
      const now = [...matched, selected, id]
      setMatched(now)
      if (now.length === task.shakers.length) fb.right(say.soundsDone(kit.lang))
    } else {
      fb.wrong(id)
    }
  }

  return (
    <div className="flex w-full flex-1 flex-col items-center justify-center gap-4" data-testid="mont-sounds" data-matched={matched.length}>
      {!soundOn && (
        <p className="rounded-2xl bg-white/70 px-4 py-2 text-3xl" role="status" aria-label={kit.lang === 'ro' ? 'Sunetul este oprit din Setări' : 'Sound is off in Settings'} data-testid="mont-sound-off">
          🔇
        </p>
      )}
      <div className="grid grid-cols-3 gap-3">
        {task.shakers.map((s, k) => {
          const done = matched.includes(s.id)
          const wiggle = fb.wiggles(s.id)
          const hint = hintPair === s.pair && !done
          return (
            <button
              key={`${s.id}-${wiggle ? fb.state.wiggleKey : 0}`}
              type="button"
              aria-label={kit.lang === 'ro' ? `cutia ${k + 1}` : `box ${k + 1}`}
              aria-pressed={selected === s.id}
              data-testid={`mont-shaker-${s.id}`}
              data-pair={s.pair}
              onClick={() => tap(s.id)}
              className={`mont-slow flex h-[96px] w-[88px] items-center justify-center rounded-2xl bg-white/60 shadow-sm active:scale-95 ${selected === s.id ? 'bg-white ring-4 ring-ludiko-purple' : ''} ${
                done ? 'ring-4 ring-green-400/70' : ''
              } ${wiggle ? 'little-wiggle' : hint ? 'little-hint' : ''}`}
            >
              <Shaker lid={LIDS[k % LIDS.length]} locked={done} />
            </button>
          )
        })}
      </div>
    </div>
  )
}
