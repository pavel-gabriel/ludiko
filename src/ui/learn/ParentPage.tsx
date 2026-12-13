import { lazy, Suspense } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import FamilyAccountCard from '@/components/family/FamilyAccountCard'
import EraseAllCard from '@/components/privacy/EraseAllCard'
import ParentPlans from '@/ui/studyPlan/ParentPlans'
import GradeChangeCard from './GradeChangeCard'
import { getSkill } from '@/engine/content/registry'
import { localize } from '@/engine/types'
import { learnerService } from '@/learner'
import type { ChildProfile } from '@/profiles/types'
import LearnShell, { LearnError, LearnLoading } from './LearnShell'
import ParentView from './ParentView'
import RequireProfile from './RequireProfile'
import { isKinder } from '@/profiles/stage'
import '@/little/strings'
import { useAsync } from './useAsync'

/* The family extras (history, all children) are their own chunk: the parents page works without them */
const FamilyExtras = lazy(() => import('@/ui/family/FamilyExtras'))

function Parent({ profile }: { profile: ChildProfile }) {
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const { data, failed, reload } = useAsync(() => learnerService.getParentSummary(profile.id), profile.id)

  if (failed) return <LearnError onRetry={reload} backTo="/learn" />
  // a refresh (e.g. after a grade change) keeps the page on screen; the spinner is only for the first load
  if (!data) return <LearnLoading />

  const titleOf = (id: string) => {
    const skill = getSkill(id)
    return skill ? localize(skill.title, i18n.language) : id
  }

  return (
    <LearnShell title={t('learn.parent.title')} backTo="/learn">
      {isKinder(profile) ? (
        /* Grădiniță: no evaluation and no level verdict, only the "Cei mici" games */
        <section className="rounded-2xl bg-white p-4 shadow-sm" data-testid="parent-kinder">
          <h2 className="text-lg font-extrabold">{t('little.parent.title', { name: profile.nickname })}</h2>
          <p className="mt-1 text-sm">{t('little.parent.body')}</p>
          <button
            type="button"
            onClick={() => navigate('/mici')}
            className="mt-3 min-h-[48px] w-full rounded-2xl bg-ludiko-yellow px-4 font-extrabold shadow-sm active:scale-95"
          >
            🧸 {t('little.parent.open')}
          </button>
        </section>
      ) : (
        <ParentView
          profileName={profile.nickname}
          profileGrade={profile.grade}
          summary={data}
          titleOf={titleOf}
          onRedo={(subject) => {
            learnerService.resetPlacement(profile.id, subject).then(
              () => navigate(`/learn/check/${subject}`),
              reload,
            )
          }}
        />
      )}
      <div className="mt-4">
        <ParentPlans profileId={profile.id} />
      </div>
      <div className="mt-4">
        <GradeChangeCard profile={profile} onChanged={reload} />
      </div>
      <div className="mt-4">
        <Suspense fallback={null}>
          <FamilyExtras profile={profile} />
        </Suspense>
      </div>
      {/* "Cont de părinte": the parent area only, never on child screens */}
      <div className="mt-4">
        <FamilyAccountCard />
      </div>
      <div className="mt-4">
        <EraseAllCard />
      </div>
    </LearnShell>
  )
}

/** /learn/parent — plain-language summary for adults (the level statement lives here, not on the child's screens) */
export default function ParentPage() {
  return <RequireProfile allowKinder>{(profile) => <Parent profile={profile} />}</RequireProfile>
}
