import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, Navigate, useParams, useSearchParams } from 'react-router-dom'
import { ensureContentForSkills } from '@/engine/content/packs'
import { getSkill } from '@/engine/content/registry'
import { localize, type Explanation, type SubjectId } from '@/engine/types'
import { learnerService } from '@/learner'
import type { ChildProfile } from '@/profiles/types'
import FramesPlayer from '@/ui/frames/FramesPlayer'
import { ageBand } from '@/ui/guide/guideStore'
import { EvaluationPlanEntry } from '@/ui/studyPlan/PlanEntry'
import EvaluationReportView from './EvaluationReportView'
import { explanationFor } from './explanations'
import LearnShell, { LearnError, LearnLoading } from './LearnShell'
import RequireSubject from './RequireSubject'
import { parseSubject } from './subjects'
import { useAsync } from './useAsync'

/** The explanation of a skill in a full-screen layer: the same FramesPlayer the games use */
function ExplanationLayer({ explanation, onClose }: { explanation: Explanation | 'none'; onClose: () => void }) {
  const { t } = useTranslation()
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  return (
    <div role="dialog" aria-modal="true" aria-label={t('evaluation.report.how')} className="fixed inset-0 z-50 overflow-y-auto bg-ludiko-bg px-4 pb-10 pt-4" data-testid="explanation-layer">
      <div className="mx-auto w-full max-w-md">
        <button
          type="button"
          onClick={onClose}
          className="mb-3 inline-flex min-h-[44px] items-center rounded-full bg-white px-5 text-sm font-extrabold text-ludiko-text shadow-sm"
        >
          <span aria-hidden="true">✕ </span>
          {t('evaluation.report.explainClose')}
        </button>
        {explanation === 'none' ? (
          <p className="rounded-2xl bg-white p-4 text-base font-bold text-ludiko-text">{t('evaluation.report.explainNone')}</p>
        ) : (
          <FramesPlayer explanation={explanation} onDone={onClose} />
        )}
      </div>
    </div>
  )
}

function Report({ profile, subject }: { profile: ChildProfile; subject: SubjectId }) {
  const { t, i18n } = useTranslation()
  const [params] = useSearchParams()
  const fromParent = params.get('from') === 'parent'
  const { data, loading, failed, reload } = useAsync(() => learnerService.getEvaluationReport(profile.id, subject), `${profile.id}:${subject}`)
  const [layer, setLayer] = useState<Explanation | 'none' | null>(null)

  const titleOf = useCallback(
    (id: string) => {
      const skill = getSkill(id)
      return skill ? localize(skill.title, i18n.language) : id
    },
    [i18n.language],
  )

  const explain = useCallback(async (skillId: string) => {
    try {
      await ensureContentForSkills([skillId])
    } catch {
      /* the explanation may simply be missing */
    }
    setLayer(explanationFor(skillId) ?? 'none')
  }, [])

  const backTo = fromParent ? '/learn/parent' : '/learn?tab=eval'
  const backLabel = fromParent ? t('evaluation.report.toParent') : t('evaluation.report.toToday')

  if (failed) return <LearnError onRetry={reload} backTo={backTo} />
  if (loading) return <LearnLoading />

  if (!data) {
    return (
      <LearnShell backTo={backTo} backLabel={backLabel}>
        <div className="rounded-3xl bg-white p-6 text-center shadow-md" data-testid="report-missing">
          <p className="text-5xl" aria-hidden="true">🧭</p>
          <h1 className="mt-2 text-xl font-extrabold text-ludiko-text">
            {t('evaluation.report.notFound', { subject: t(`learn.subject.${subject}`) })}
          </h1>
          <Link
            to={`/learn/check/${subject}`}
            className="mt-4 flex min-h-[56px] items-center justify-center rounded-2xl bg-ludiko-yellow px-4 text-lg font-extrabold text-ludiko-text shadow-md ring-2 ring-ludiko-orange"
          >
            {t('evaluation.report.doIt')}
          </Link>
        </div>
      </LearnShell>
    )
  }

  return (
    <LearnShell backTo={backTo} backLabel={backLabel}>
      <EvaluationReportView
        report={data}
        tone={fromParent ? 'parent' : 'child'}
        band={ageBand(profile.grade)}
        titleOf={titleOf}
        name={profile.nickname}
        onExplain={(id) => void explain(id)}
        mapTo={`/learn/map/${subject}`}
        mistakesOpen={params.get('mistakes') === '1'}
        planSlot={<EvaluationPlanEntry profileId={profile.id} subject={subject} />}
      />
      {layer && <ExplanationLayer explanation={layer} onClose={() => setLayer(null)} />}
    </LearnShell>
  )
}

/** /learn/report/:subject — the evaluation report (`?from=parent`: factual tone, back to the parents page) */
export default function EvaluationReportPage() {
  const { subject: raw } = useParams()
  const subject = parseSubject(raw)
  if (!subject) return <Navigate to="/learn" replace />
  return <RequireSubject subject={subject}>{(profile) => <Report key={subject} profile={profile} subject={subject} />}</RequireSubject>
}
