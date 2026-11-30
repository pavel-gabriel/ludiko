import { useCallback, useEffect } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { refreshClassData } from '@/classroom/syncGate'
import { knownStickers } from '@/ui/album/earning'
import { learnerService, type AssignmentBit } from '@/learner'
import { availableSubjects, lockedSubjects, subjectMinGrade } from '@/learner/availability'
import { earnedMilestones, type MilestoneId } from '@/learner/extrasUnlocks'
import { checkSubjects } from '@/learner/checkSubjects'
import { prefetchProfileContent } from '@/learner/prefetch'
import type { ChildProfile } from '@/profiles/types'
import { getProgress } from '@/profiles/profileService'
import LearnHomeView, { type LearnHomeViewProps, type SubjectHome } from './LearnHomeView'
import LearnShell, { LearnError, LearnLoading } from './LearnShell'
import RequireProfile from './RequireProfile'
import { LEARN_SUBJECTS, parseSubject } from './subjects'
import { useAsync } from './useAsync'

type HomeData = Pick<LearnHomeViewProps, 'stars' | 'playDays' | 'plan' | 'subjects' | 'checks' | 'locked' | 'assignments' | 'stickerCount' | 'milestones'>

async function loadSubject(profileId: string, subject: SubjectHome['subject']): Promise<SubjectHome> {
  const placement = await learnerService.getPlacement(profileId, subject)
  const state = placement?.completedAt ? 'done' : placement ? 'inProgress' : 'none'
  // the verdict is a nicety on the evaluation card: never block the home on it
  const verdict =
    state === 'done' ? await learnerService.getEvaluationReport(profileId, subject).then((r) => r?.verdict, () => undefined) : undefined
  return { subject, placement: state, ...(verdict ? { verdict } : {}) }
}

async function loadHome(profile: ChildProfile): Promise<HomeData> {
  const profileId = profile.id
  // only subjects the child's grade has content for are playable; the rest are a teaser
  const playable = availableSubjects(LEARN_SUBJECTS, profile.grade)
  const [subjects, plan] = await Promise.all([
    Promise.all(playable.map((s) => loadSubject(profileId, s))),
    // the plan is the front door, but a failure to prepare it must not block the rest of the page
    learnerService.getTodayPlan(profileId).then((p) => p.bits, () => undefined),
  ])
  // stars and the streak are nice-to-have: never block the front door on them
  const [playDays, progress] = await Promise.all([
    learnerService.getParentSummary(profileId).then((s) => s.playDaysThisWeek, () => 0),
    getProgress(profileId).then(
      (p) => ({ stars: p.stars, stickers: knownStickers(p.stickers).length, milestones: earnedMilestones(p, profile) }),
      () => ({ stars: 0, stickers: 0, milestones: [] as MilestoneId[] }),
    ),
  ])
  // class assignments come from a local copy: absent link, empty cache or a failure all mean "none"
  const assignments: AssignmentBit[] = await (async () => learnerService.getClassAssignments(profileId))().catch(() => [])
  // "Evaluare": the subjects the section tracks (current at this grade, something to check)
  const tracked = new Set(checkSubjects(profile, playable))
  return {
    subjects,
    checks: subjects.filter((s) => tracked.has(s.subject)),
    plan,
    locked: lockedSubjects(LEARN_SUBJECTS, profile.grade),
    playDays,
    stars: progress.stars,
    assignments,
    stickerCount: progress.stickers,
    milestones: progress.milestones,
  }
}

function LearnHome({ profile }: { profile: ChildProfile }) {
  const { data, failed, reload } = useAsync(() => loadHome(profile), `${profile.id}:${profile.grade}`)
  const refresh = useCallback(() => reload(), [reload])
  const navigate = useNavigate()
  // "Refă evaluarea": discard the finished one and start again (the level history stays)
  const redo = useCallback(
    (subject: SubjectHome['subject']) => {
      learnerService.resetPlacement(profile.id, subject).then(() => navigate(`/learn/check/${subject}`), reload)
    },
    [profile.id, navigate, reload],
  )

  // linked to a class: refresh the cached assignments in the background (offline-safe) and sync the summary if due
  useEffect(() => {
    if (profile.classLink) refreshClassData(profile.id, refresh)
  }, [profile.id, profile.classLink, refresh])

  // once the home is on screen: download this child's content packs in the background (offline afterwards)
  const loaded = data !== undefined && data !== null
  useEffect(() => {
    if (loaded) prefetchProfileContent(profile.grade, LEARN_SUBJECTS)
  }, [loaded, profile.grade])

  // /learn?locked=geo: a screen for a subject above the child's grade sent them here (see RequireSubject)
  const [params] = useSearchParams()
  const lockedSubject = parseSubject(params.get('locked') ?? undefined)
  const lockedMin = lockedSubject ? subjectMinGrade(lockedSubject) : undefined
  const lockedNote =
    lockedSubject && lockedMin !== undefined && lockedMin > profile.grade ? { subject: lockedSubject, minGrade: lockedMin } : undefined

  if (failed) return <LearnError onRetry={reload} />
  if (!data) return <LearnLoading />

  return (
    <LearnShell backTo="/" backLabel="Ludiko">
      <LearnHomeView profile={profile} lockedNote={lockedNote} onRedoEvaluation={redo} {...data} />
    </LearnShell>
  )
}

/** /learn — the learner's home: three sections (Azi: today's bits · Evaluare: ce știu? · Insule), stars and the gentle streak */
export default function LearnHomePage() {
  return <RequireProfile>{(profile) => <LearnHome profile={profile} />}</RequireProfile>
}
