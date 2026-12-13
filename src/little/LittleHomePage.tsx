import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useProfileStore } from '@/store/profileStore'
import { MascotSvg } from '@/ui/mascot/Mascot'
import { Emoji } from './art'
import LittleShell from './LittleShell'
import { ageFor, loadLittleProgress, saveLittleProgress, withAge } from './progress'
import { isPlayable, visibleGames } from './registry'
import { useLittleKit } from './useLittleKit'
import { LITTLE_AGES, type LittleGameDef, type LittleTone } from './types'

const TONE: Record<LittleTone, string> = {
  pink: 'bg-ludiko-pink',
  blue: 'bg-ludiko-blue',
  green: 'bg-ludiko-green',
  yellow: 'bg-ludiko-yellow',
  purple: 'bg-ludiko-purple',
  orange: 'bg-ludiko-orange',
}

/**
 * `/mici`: the little-kids home. Big picture cards (the game's name is spoken when it opens), the stickers won so far,
 * and a small parent corner (age band, hints). Nothing has to be read by the child.
 */
export default function LittleHomePage() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const kit = useLittleKit()
  const profile = useProfileStore((s) => s.activeProfile)
  const loaded = useProfileStore((s) => s.loaded)
  const load = useProfileStore((s) => s.load)
  useEffect(() => {
    if (!loaded) void load().catch(() => {})
  }, [loaded, load])
  const profileId = profile?.id ?? null
  const [progress, setProgress] = useState(() => loadLittleProgress(profileId))
  useEffect(() => setProgress(loadLittleProgress(profileId)), [profileId])
  const age = ageFor(progress, profile)
  const games = visibleGames()

  /* greet: "Alege un joc!" (only with sound on: the cards speak for themselves) */
  useEffect(() => {
    if (kit.voiceOn) kit.say(t('little.home.choose'))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kit.voiceOn])

  const open = (g: LittleGameDef) => {
    if (!isPlayable(g)) return
    navigate(`/mici/${g.id}`)
  }

  return (
    <LittleShell
      onExit={() => navigate('/')}
      exitLabel={t('little.home.back')}
      onReplay={kit.hasVoice ? () => kit.say(`${t('little.home.choose')} ${games.filter(isPlayable).map((g) => g.title[kit.lang]).join('. ')}.`) : undefined}
    >
      <h1 className="sr-only">{t('little.home.title')}</h1>
      <div className="flex w-full max-w-3xl flex-col items-center gap-5">
        <MascotSvg mood="wave" size={88} decorative />

        <div className="grid w-full grid-cols-2 gap-4 sm:grid-cols-3" data-testid="little-games">
          {games.map((g) => {
            const playable = isPlayable(g)
            return (
              <button
                key={g.id}
                type="button"
                disabled={!playable}
                onClick={() => open(g)}
                aria-label={g.title[kit.lang]}
                data-testid={`little-game-${g.id}`}
                className={`flex min-h-[160px] flex-col items-center justify-center gap-2 rounded-3xl p-3 shadow-lg transition-transform active:scale-95 disabled:opacity-40 ${TONE[g.tone]}`}
              >
                <span className="flex h-24 w-24 items-center justify-center rounded-full bg-white/70">
                  <Emoji emoji={g.emoji} size={60} />
                </span>
                {/* for the grown-ups (the child hears the name when the game opens) */}
                <span className="text-center text-base font-extrabold leading-tight text-ludiko-text">
                  {playable ? g.title[kit.lang] : t('little.home.comingSoon')}
                </span>
              </button>
            )
          })}
        </div>

        <section className="w-full rounded-3xl bg-white/80 p-3 shadow-sm" aria-label={t('little.home.stickers')} data-testid="little-stickers">
          <div className="flex flex-wrap items-center justify-center gap-1">
            <Emoji emoji="📒" size={36} />
            {progress.stickers.length === 0 ? (
              <span className="text-sm text-ludiko-text/60">{t('little.home.noStickers')}</span>
            ) : (
              progress.stickers.map((s) => <Emoji key={s} emoji={s} size={36} />)
            )}
          </div>
        </section>

        <details className="w-full rounded-2xl bg-white/60 p-3 text-sm text-ludiko-text" data-testid="little-parents">
          <summary className="min-h-[44px] cursor-pointer py-2 font-bold">👨‍👩‍👧 {t('little.home.parentTitle')}</summary>
          <p className="mt-1">{t('little.home.parentHint')}</p>
          {!kit.hasVoice ? <p className="mt-2 font-semibold">{t('little.home.noVoice')}</p> : !kit.soundOn ? <p className="mt-2 font-semibold">{t('little.home.soundOff')}</p> : null}
          <div className="mt-3" role="group" aria-label={t('little.home.age')}>
            <p className="mb-1 font-bold">{t('little.home.age')}</p>
            <div className="flex gap-2">
              {LITTLE_AGES.map((a) => (
                <button
                  key={a}
                  type="button"
                  aria-pressed={age === a}
                  data-testid={`little-age-${a}`}
                  onClick={() => {
                    const next = withAge(progress, a)
                    setProgress(next)
                    saveLittleProgress(profileId, next)
                  }}
                  className={`min-h-[48px] flex-1 rounded-xl border-2 font-bold ${age === a ? 'border-ludiko-purple bg-ludiko-purple/20' : 'border-gray-200 bg-white'}`}
                >
                  {t(`little.age.${a}`)}
                </button>
              ))}
            </div>
          </div>
        </details>
      </div>
    </LittleShell>
  )
}
