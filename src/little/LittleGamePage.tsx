import { useCallback, useEffect, useRef, useState } from 'react'
import { Navigate, useNavigate, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useProfileStore } from '@/store/profileStore'
import { MascotSvg } from '@/ui/mascot/Mascot'
import { track } from '@/telemetry/track'
import { firstTryScore } from './adaptive'
import { ROUND_LINES, lineAt } from './feedback'
import LittleShell from './LittleShell'
import { InstructionCard, RoundCelebration } from './LittleFeedback'
import { ageFor, levelFor, loadLittleProgress, recordRound, saveLittleProgress } from './progress'
import { getLittleGame, isPlayable } from './registry'
import { newSeed } from './rng'
import { useLittleKit } from './useLittleKit'
import type { LittleGameDef, LittleGameModule, LittleTask, LittleTaskResult } from './types'

interface Round {
  n: number
  level: number
  tasks: LittleTask[]
}

/** `/mici/:game`: one little game, round after round, inside the shell */
export default function LittleGamePage() {
  const { game } = useParams()
  const def = getLittleGame(game)
  const loaded = useProfileStore((s) => s.loaded)
  const load = useProfileStore((s) => s.load)
  useEffect(() => {
    if (!loaded) void load().catch(() => {})
  }, [loaded, load])
  if (!def || !isPlayable(def)) return <Navigate to="/mici" replace />
  if (!loaded) return <Loading />
  return <Runner key={def.id} def={def} />
}

function Loading() {
  const { t } = useTranslation()
  return (
    <div className="flex min-h-[100dvh] flex-col items-center justify-center gap-3 bg-ludiko-bg" role="status" aria-label={t('little.shell.loading')}>
      <MascotSvg mood="wave" size={120} decorative />
    </div>
  )
}

/**
 * The round runner (the same for every game): makes a round with the game's pure generator, speaks each instruction
 * as the task appears (sound on) or shows it as picture + word (sound off), fills a star per task, then celebrates,
 * stores the progress, picks the next level and gives a sticker. Records one anonymous `game_end` per round.
 */
function Runner({ def }: { def: LittleGameDef }) {
  const navigate = useNavigate()
  const kit = useLittleKit()
  const profile = useProfileStore((s) => s.activeProfile)
  const profileId = profile?.id ?? null
  const [mod, setMod] = useState<LittleGameModule | null>(null)
  const [failed, setFailed] = useState(false)
  const [progress, setProgress] = useState(() => loadLittleProgress(profileId))
  const age = ageFor(progress, profile)
  const [round, setRound] = useState<Round | null>(null)
  const [index, setIndex] = useState(0)
  const [results, setResults] = useState<LittleTaskResult[]>([])
  const [end, setEnd] = useState<{ sticker: string; next: number } | null>(null)
  const startedAt = useRef(Date.now())
  /* for the "left in the middle" record */
  const live = useRef({ round, results, end })
  live.current = { round, results, end }

  useEffect(() => {
    let alive = true
    def.load?.()
      .then((m) => alive && setMod(m.default))
      .catch(() => alive && setFailed(true))
    return () => {
      alive = false
    }
  }, [def])

  const start = useCallback(
    (level: number, n: number) => {
      if (!mod) return
      setRound({ n, level, tasks: mod.makeRound({ level, age, lang: kit.lang, seed: newSeed() }) })
      setIndex(0)
      setResults([])
      setEnd(null)
      startedAt.current = Date.now()
    },
    [mod, age, kit.lang],
  )

  useEffect(() => {
    if (mod && !round) start(levelFor(progress, def, age), 0)
  }, [mod, round, start, progress, def, age])

  const report = useCallback(
    (level: number, res: LittleTaskResult[], ok: boolean) => {
      track('game_end', {
        type: def.id,
        variant: `l${level}`,
        theme: age,
        ctx: 'little',
        pace: '',
        players: 1,
        answered: res.length,
        pct: res.length > 0 ? Math.round((firstTryScore(res) / res.length) * 100) : -1,
        sec: Math.round((Date.now() - startedAt.current) / 1000),
        ok,
        skills: [],
      })
    },
    [def.id, age],
  )

  /* leaving in the middle of a round: an "abandoned" record (only when something was played) */
  useEffect(
    () => () => {
      const { round: r, results: res, end: e } = live.current
      if (r && !e && res.length > 0) report(r.level, res, false)
    },
    [report],
  )

  const task = round && !end ? round.tasks[index] : null

  /* say the instruction when a task appears (sound on); the first one starts with the game's intro */
  useEffect(() => {
    if (!task || !kit.voiceOn) return
    const intro = round?.n === 0 && index === 0 ? `${def.intro[kit.lang]} ` : ''
    kit.say(intro + task.instruction.say)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [task?.id, round?.n, kit.voiceOn])

  const onDone = useCallback(
    (r: LittleTaskResult) => {
      if (!round) return
      const res = [...results, r]
      setResults(res)
      if (index + 1 < round.tasks.length) {
        setIndex(index + 1)
        return
      }
      const rec = recordRound(progress, def, { gameId: def.id, level: round.level, age, results: res, at: Date.now() })
      saveLittleProgress(profileId, rec.progress)
      setProgress(rec.progress)
      setEnd({ sticker: rec.sticker, next: rec.nextLevel })
      kit.playRound()
      report(round.level, res, true)
    },
    [round, results, index, progress, def, age, profileId, kit, report],
  )

  if (failed) return <Navigate to="/mici" replace />
  const exit = () => navigate('/mici')
  const total = round?.tasks.length ?? 5
  const done = end ? total : results.length

  return (
    <LittleShell
      onExit={exit}
      onReplay={kit.hasVoice && task ? () => kit.say(task.instruction.say) : undefined}
      progress={{ done, total }}
    >
      {!mod || !round ? (
        <Loading />
      ) : end ? (
        <RoundCelebration
          sticker={end.sticker}
          reducedMotion={kit.reducedMotion}
          say={() => kit.sayTap(lineAt(ROUND_LINES[kit.lang], round.n))}
          onAgain={() => start(end.next, round.n + 1)}
          onHome={exit}
        />
      ) : (
        task && (
          <div className="flex w-full flex-1 flex-col items-center" data-testid="little-task" data-kind={task.kind} data-level={round.level}>
            {!kit.voiceOn && <InstructionCard instruction={task.instruction} big />}
            <mod.TaskView key={`${round.n}-${task.id}`} task={task} age={age} kit={kit} onDone={onDone} />
          </div>
        )
      )}
    </LittleShell>
  )
}
