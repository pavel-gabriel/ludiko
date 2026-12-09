import { useState } from 'react'
import type { TFunction } from 'i18next'
import { useTranslation } from 'react-i18next'
import { Link, useSearchParams } from 'react-router-dom'
import type { SubjectId } from '@/engine/types'
import type { AssignmentBit, EvaluationVerdict, PlanBit } from '@/learner'
import { isBig } from '@/older/ageBand'
import { getShowMascot, setShowMascot } from '@/older/olderStore'
import type { MilestoneId } from '@/learner/extrasUnlocks'
import { MascotSvg } from '@/ui/mascot/Mascot'
import MascotLookPicker from '@/ui/mascot/MascotLookPicker'
import ChallengeCard from '@/ui/older/ChallengeCard'
import ChoosePanel from '@/ui/older/ChoosePanel'
import WeeklyGoalCard from '@/ui/older/WeeklyGoalCard'
import ExamEntryCard from '@/ui/exam/ExamEntryCard'
import CoachMarks, { type CoachStep } from '@/ui/guide/CoachMarks'
import GuideButton from '@/ui/guide/GuideButton'
import { ageBand, bandText } from '@/ui/guide/guideStore'
import { useFirstRunGuide } from '@/ui/guide/useFirstRunGuide'
import PlanHomeCard from '@/ui/studyPlan/PlanHomeCard'
import AssignmentCard from './AssignmentCard'
import BitTiles from './BitTiles'
import EvaluationSection from './EvaluationSection'
import { subjectEmoji } from './subjects'

export interface SubjectHome {
  subject: SubjectId
  placement: 'none' | 'inProgress' | 'done'
  /** Verdict vs. the child's class, when the evaluation is done */
  verdict?: EvaluationVerdict
}

export interface LockedSubject {
  subject: SubjectId
  /** Grade the subject's content starts at */
  minGrade: number
}

export type HomeTab = 'today' | 'eval' | 'islands'
const TABS: readonly { id: HomeTab; icon: string }[] = [
  { id: 'today', icon: '☀️' },
  { id: 'eval', icon: '🧭' },
  { id: 'islands', icon: '🏝️' },
]
const isTab = (v: string | null): v is HomeTab => TABS.some((x) => x.id === v)

export interface LearnHomeViewProps {
  profile: { id?: string; nickname: string; avatar: string; grade?: number }
  stars: number
  playDays: number
  /** Today's plan across subjects (Biții de azi, only from evaluated subjects); absent when it could not be prepared */
  plan?: PlanBit[]
  /** Subjects the child's grade has content for, for "Insule" */
  subjects: SubjectHome[]
  /**
   * Subjects of the "Evaluare" section (checkSubjects), with their evaluation state (and verdict once done).
   * Absent: the section is empty.
   */
  checks?: SubjectHome[]
  /** The child confirmed redoing an evaluation (the page resets it and starts a new one); absent: no redo button */
  onRedoEvaluation?: (subject: SubjectId) => void
  /** Subjects that start in a later grade: a small non-clickable teaser */
  locked?: LockedSubject[]
  /** A subject the child tried to open that has nothing for their grade yet (friendly note) */
  lockedNote?: LockedSubject
  /** Assignments from the child's class (docs/CLASSROOM.md), shown as an extra bit; absent without a class link */
  assignments?: AssignmentBit[]
  /** Stickers in the album (the chip shows it); absent in fixtures */
  stickerCount?: number
  /** Milestones reached (unlock Ludi's looks); absent in fixtures: no look picker */
  milestones?: MilestoneId[]
}

/** "N zile de joacă" with the language's own plural form; zero is an invitation, never a reset message */
function streakText(t: TFunction, lang: string, n: number): string {
  if (n <= 0) return t('learn.streak.zero')
  const category = new Intl.PluralRules(lang).select(n)
  const key = ['one', 'few'].includes(category) ? category : 'other'
  return t(`learn.streak.${key}`, { n })
}

/** "De la clasa a IV-a": the grade a teaser row starts at, in the child's language */
function gradeFrom(t: TFunction, grade: number): string {
  return t(`learn.locked.grades.${grade}`)
}

/** One row of "Insule": the subject's mission (once evaluated) or a nudge to evaluate, and its map */
function SubjectRow({ s }: { s: SubjectHome }) {
  const { t } = useTranslation()
  const done = s.placement === 'done'
  return (
    <li className="rounded-2xl bg-white p-3 shadow-sm" data-testid={`subject-${s.subject}`}>
      <h3 className="text-lg font-extrabold text-ludiko-purple">
        <span aria-hidden="true">{subjectEmoji(s.subject)} </span>
        {t(`learn.subject.${s.subject}`)}
      </h3>
      <div className="mt-2 grid grid-cols-2 gap-2">
        {done ? (
          <Link
            to={`/learn/mission/${s.subject}`}
            data-testid="card-mission"
            className="flex min-h-[56px] items-center justify-center gap-1 rounded-xl bg-ludiko-green px-2 text-center text-sm font-extrabold text-ludiko-text active:scale-95"
          >
            <span aria-hidden="true">🗺️</span>
            {t('evaluation.islands.mission')}
          </Link>
        ) : (
          <Link
            to={`/learn/check/${s.subject}`}
            data-testid="card-check"
            className="flex min-h-[56px] items-center justify-center gap-1 rounded-xl bg-ludiko-yellow px-2 text-center text-sm font-extrabold text-ludiko-text ring-2 ring-ludiko-orange active:scale-95"
          >
            <span aria-hidden="true">🧭</span>
            {s.placement === 'inProgress' ? t('evaluation.section.resume') : t('evaluation.islands.needEval')}
          </Link>
        )}
        <Link
          to={`/learn/map/${s.subject}`}
          data-testid="card-map"
          className="flex min-h-[56px] items-center justify-center gap-1 rounded-xl bg-ludiko-blue px-2 text-center text-sm font-extrabold text-ludiko-text active:scale-95"
        >
          <span aria-hidden="true">🏝️</span>
          {t('evaluation.islands.map')}
        </Link>
      </div>
    </li>
  )
}

/** The three sections as a segmented bar: big targets, icon + one word, one of them always selected */
function TabBar({ tab, onTab }: { tab: HomeTab; onTab: (t: HomeTab) => void }) {
  const { t } = useTranslation()
  return (
    <div
      role="tablist"
      aria-label={t('evaluation.tabs.label')}
      className="grid grid-cols-3 gap-2 rounded-3xl bg-white p-1.5 shadow-md"
      data-guide="tabs"
      data-testid="home-tabs"
    >
      {TABS.map(({ id, icon }) => {
        const on = tab === id
        return (
          <button
            key={id}
            type="button"
            role="tab"
            id={`tab-${id}`}
            aria-selected={on}
            aria-controls={`panel-${id}`}
            data-testid={`tab-${id}`}
            onClick={() => onTab(id)}
            className={`flex min-h-[64px] flex-col items-center justify-center gap-0.5 rounded-2xl px-1 text-base font-extrabold text-ludiko-text transition-transform active:scale-95 ${
              on ? 'bg-ludiko-purple shadow-sm ring-2 ring-ludiko-text/30' : 'bg-transparent'
            }`}
          >
            <span className="text-2xl leading-none" aria-hidden="true">{icon}</span>
            {t(`evaluation.tabs.${id}`)}
          </button>
        )
      })}
    </div>
  )
}

/**
 * The learner's front door: greeting, stars, gentle streak, then three clearly separate sections:
 *  Azi       today's bits (only from subjects with a finished evaluation) + the extras (challenge, exams, class homework)
 *  Evaluare  "Ce știu?": the level check per subject (once, redoable), with the verdict and the report
 *  Insule    the island map / mission per subject
 */
export default function LearnHomeView({ profile, stars, playDays, plan, subjects, checks, onRedoEvaluation, locked, lockedNote, assignments, stickerCount, milestones }: LearnHomeViewProps) {
  const { t, i18n } = useTranslation()
  const [params, setParams] = useSearchParams()
  const big = isBig(profile.grade)
  const band = ageBand(profile.grade)
  const pid = profile.id ?? ''
  const guide = useFirstRunGuide('learn', pid || undefined)
  const hasPlan = !!plan && plan.length > 0
  // the front door: today's bits (or the class homework) once there is something for today, else the evaluation itself
  const fallback: HomeTab = hasPlan || (assignments?.length ?? 0) > 0 ? 'today' : 'eval'
  const [chosen, setChosen] = useState<HomeTab | null>(() => (isTab(params.get('tab')) ? (params.get('tab') as HomeTab) : null))
  const tab = chosen ?? fallback
  const chooseTab = (next: HomeTab) => {
    setChosen(next)
    const p = new URLSearchParams(params)
    p.set('tab', next)
    setParams(p, { replace: true })
  }
  const rows = checks ?? []
  const toCheck = rows.filter((c) => c.placement !== 'done')
  const guideSteps: CoachStep[] = [
    { target: 'tabs', text: bandText(t, 'guide.learn.tabs', band) },
    ...(tab === 'eval' ? [{ target: 'check-cta', text: bandText(t, 'guide.learn.check', band) }] : []),
    ...(tab === 'today' && hasPlan ? [{ target: 'plan', text: bandText(t, 'guide.learn.plan', band) }] : []),
    ...(tab === 'islands' ? [{ target: 'subjects', text: bandText(t, 'guide.learn.subjects', band) }] : []),
    { target: 'help', text: bandText(t, 'guide.learn.help', band) },
  ]
  const [mascotOn, setMascotOn] = useState(() => (big && pid ? getShowMascot(pid) : true))
  const showMascot = !big || mascotOn
  const streak = big && playDays <= 0 ? t('older.streakZero') : streakText(t, i18n.language, playDays)
  // teaser rows: one per grade, "Istorie, Geografie — de la clasa a IV-a"
  const teasers = [...new Set((locked ?? []).map((l) => l.minGrade))].map((minGrade) => ({
    minGrade,
    names: (locked ?? []).filter((l) => l.minGrade === minGrade).map((l) => t(`learn.subject.${l.subject}`)),
  }))

  return (
    <div className="flex flex-col gap-4">
      <header className="flex items-center gap-3 rounded-3xl bg-white p-4 shadow-md">
        <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-ludiko-purple text-3xl" aria-hidden="true">
          {profile.avatar}
        </span>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-2xl font-extrabold leading-tight text-ludiko-text">
            {t(big ? 'older.greeting' : 'learn.greeting', { name: profile.nickname })}
          </h1>
          <p className="text-sm font-semibold text-ludiko-text/70">{t(big ? 'older.greetingSub' : 'learn.greetingSub')}</p>
        </div>
        {showMascot && <MascotSvg mood="wave" size={big ? 56 : 72} className="-my-2 shrink-0" label={t('mascot.label.wave')} />}
      </header>

      {lockedNote && (
        <p role="status" className="rounded-2xl bg-ludiko-yellow p-4 text-base font-bold text-ludiko-text shadow-sm" data-testid="locked-note">
          <span aria-hidden="true">🌱 </span>
          {t('learn.locked.note', {
            subject: t(`learn.subject.${lockedNote.subject}`),
            grade: gradeFrom(t, lockedNote.minGrade),
          })}
        </p>
      )}

      <div className="flex flex-wrap gap-2" data-testid="learn-chips">
        <span className="rounded-full bg-ludiko-yellow px-4 py-2 text-sm font-extrabold text-ludiko-text shadow-sm">
          <span aria-hidden="true">⭐ </span>
          {t('learn.starsLabel', { n: stars })}
        </span>
        <span className="rounded-full bg-ludiko-pink px-4 py-2 text-sm font-extrabold text-ludiko-text shadow-sm" data-testid="streak">
          <span aria-hidden="true">🌈 </span>
          {streak}
        </span>
        <Link
          to="/learn/album"
          className="inline-flex min-h-[44px] items-center gap-1 rounded-full bg-ludiko-purple px-4 py-2 text-sm font-extrabold text-ludiko-text shadow-sm"
          data-testid="link-album"
        >
          <span aria-hidden="true">🎨 </span>
          {t('album.homeChip')}
          {stickerCount !== undefined && <span className="ml-1 rounded-full bg-white/70 px-2 text-xs">{stickerCount}</span>}
        </Link>
        <GuideButton onClick={guide.show} className="ml-auto" />
      </div>

      {pid && <PlanHomeCard profileId={pid} />}

      <TabBar tab={tab} onTab={chooseTab} />

      {tab === 'today' && (
        <div role="tabpanel" id="panel-today" aria-labelledby="tab-today" className="flex flex-col gap-4" data-testid="section-today">
          {hasPlan ? (
            <div data-guide="plan">
              <BitTiles bits={plan!} big={big} mascot={showMascot} />
            </div>
          ) : (
            <section className="rounded-3xl bg-white p-5 text-center shadow-md ring-4 ring-ludiko-yellow" aria-labelledby="today-empty-title" data-testid="today-empty">
              <p className="text-5xl" aria-hidden="true">🧭</p>
              <h2 id="today-empty-title" className="mt-1 text-2xl font-extrabold leading-tight text-ludiko-text">
                {t('evaluation.today.emptyTitle')}
              </h2>
              <p className="mt-2 text-base font-semibold text-ludiko-text/80">{bandText(t, 'evaluation.today.emptyBody', band)}</p>
              <button
                type="button"
                onClick={() => chooseTab('eval')}
                data-testid="today-go-eval"
                className="mt-4 min-h-[60px] w-full rounded-2xl bg-ludiko-green px-4 text-xl font-extrabold text-ludiko-text shadow-md active:scale-95"
              >
                <span aria-hidden="true">🧭 </span>
                {t('evaluation.today.emptyCta')}
              </button>
            </section>
          )}

          {hasPlan && toCheck.length > 0 && (
            <p className="flex flex-wrap items-center gap-2 rounded-2xl bg-white/70 px-4 py-3 text-sm font-bold text-ludiko-text" data-testid="today-more">
              <span className="min-w-0 flex-1">
                {t('evaluation.today.more', { subjects: toCheck.map((c) => t(`learn.subject.${c.subject}`)).join(', ') })}
              </span>
              <button
                type="button"
                onClick={() => chooseTab('eval')}
                className="min-h-[44px] rounded-full bg-ludiko-yellow px-4 text-sm font-extrabold text-ludiko-text shadow-sm"
              >
                {t('evaluation.today.moreCta')}
              </button>
            </p>
          )}

          {big && pid && (
            <>
              <ChoosePanel subjects={subjects.map((x) => x.subject)} grade={profile.grade ?? 5} profileId={pid} />
              <WeeklyGoalCard profileId={pid} />
              <ChallengeCard profileId={pid} />
            </>
          )}

          {assignments && assignments.length > 0 && <AssignmentCard assignments={assignments} />}

          <ExamEntryCard grade={profile.grade} />
        </div>
      )}

      {tab === 'eval' && (
        <div role="tabpanel" id="panel-eval" aria-labelledby="tab-eval" data-testid="section-eval">
          <EvaluationSection rows={rows} band={band} onRedo={onRedoEvaluation} />
        </div>
      )}

      {tab === 'islands' && (
        <div role="tabpanel" id="panel-islands" aria-labelledby="tab-islands" className="flex flex-col gap-2" data-testid="section-islands" data-guide="subjects">
          <section aria-labelledby="islands-title" className="rounded-3xl bg-ludiko-blue p-4 shadow-md">
            <h2 id="islands-title" className="text-2xl font-extrabold leading-tight text-ludiko-text">
              <span aria-hidden="true">🏝️ </span>
              {t('evaluation.islands.title')}
            </h2>
            <p className="mt-1 text-sm font-semibold text-ludiko-text/80">{bandText(t, 'evaluation.islands.body', band)}</p>
          </section>
          <ul id="all-subjects" className="flex flex-col gap-2" data-testid="all-subjects">
            {subjects.map((s) => (
              <SubjectRow key={s.subject} s={s} />
            ))}
          </ul>
          {teasers.map((row) => (
            <p
              key={row.minGrade}
              className="rounded-2xl bg-white/60 px-4 py-2 text-sm font-bold text-ludiko-text/70"
              data-testid="locked-teaser"
            >
              <span aria-hidden="true">🌱 </span>
              {t('learn.locked.teaser', { subjects: row.names.join(', '), grade: gradeFrom(t, row.minGrade) })}
            </p>
          ))}
        </div>
      )}

      {pid && milestones && showMascot && <MascotLookPicker profileId={pid} earned={milestones} />}

      {big && pid && (
        <label className="mx-auto flex min-h-[44px] items-center gap-3 text-sm font-bold text-ludiko-text">
          <input
            type="checkbox"
            checked={mascotOn}
            data-testid="toggle-mascot"
            onChange={(e) => {
              setShowMascot(pid, e.target.checked)
              setMascotOn(e.target.checked)
            }}
            className="h-6 w-6"
          />
          {t('older.mascot.toggle')}
        </label>
      )}

      {guide.open && <CoachMarks steps={guideSteps} band={band} onClose={guide.close} />}

      <Link
        to="/learn/parent"
        className="mx-auto mt-2 inline-flex min-h-[44px] items-center rounded-full bg-white px-5 text-sm font-bold text-ludiko-text shadow-sm"
        data-testid="link-parents"
      >
        <span aria-hidden="true">👨‍👩‍👧 </span>
        {t('learn.home.parents')}
      </Link>
    </div>
  )
}
