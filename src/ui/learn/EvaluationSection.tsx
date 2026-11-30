import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import type { SubjectId } from '@/engine/types'
import type { EvaluationVerdict } from '@/learner'
import type { AgeBand } from '@/older/ageBand'
import { bandText } from '@/ui/guide/guideStore'
import { nextToCheck, type CheckStatus } from './CheckProgressCard'
import ConfirmRedo from './ConfirmRedo'
import ProgressBar from './ProgressBar'
import { subjectEmoji } from './subjects'
import VerdictCard from './VerdictCard'

export interface EvaluationRow extends CheckStatus {
  /** Verdict vs. the child's class, once the evaluation is done */
  verdict?: EvaluationVerdict
}

const CHIP: Record<CheckStatus['placement'], string> = { none: 'bg-white', inProgress: 'bg-ludiko-yellow', done: 'bg-ludiko-green' }
const ICON: Record<CheckStatus['placement'], string> = { done: '✅', inProgress: '⏳', none: '⭕' }

/**
 * "Evaluare: ce știu?" — the level check per subject, as its own section of /learn: done once, redoable.
 * Not started / started (resume) / done (verdict vs. the child's class, the report, redo).
 */
export default function EvaluationSection({
  rows,
  band,
  onRedo,
}: {
  rows: readonly EvaluationRow[]
  band: AgeBand
  /** The child confirmed: discard this subject's evaluation (the page then starts a new one) */
  onRedo?: (subject: SubjectId) => void
}) {
  const { t } = useTranslation()
  const [confirm, setConfirm] = useState<SubjectId | null>(null)
  const done = rows.filter((r) => r.placement === 'done').length
  const next = nextToCheck(rows)
  const name = (s: SubjectId) => t(`learn.subject.${s}`)

  return (
    <section aria-labelledby="eval-title" className="flex flex-col gap-3" data-testid="eval-section" data-guide="check-cta">
      <div className="rounded-3xl bg-ludiko-yellow p-4 shadow-md ring-4 ring-ludiko-orange">
        <h2 id="eval-title" className="text-2xl font-extrabold leading-tight text-ludiko-text">
          <span aria-hidden="true">🧭 </span>
          {t('evaluation.section.title')}
        </h2>
        <p className="mt-1 text-sm font-semibold text-ludiko-text/80">{bandText(t, 'evaluation.section.body', band)}</p>
        {rows.length > 0 && (
          <>
            <p className="mt-3 text-xs font-extrabold uppercase tracking-wide text-ludiko-text/70" data-testid="eval-count">
              {t('evaluation.section.progress', { done, total: rows.length })}
            </p>
            <ProgressBar thin className="mt-1" value={rows.length ? done / rows.length : 0} label={t('evaluation.section.progress', { done, total: rows.length })} />
          </>
        )}
        {next && (
          <Link
            to={`/learn/check/${next.subject}`}
            data-testid="eval-go"
            className="mt-3 flex min-h-[60px] w-full items-center justify-center gap-2 rounded-2xl bg-ludiko-green px-4 text-center text-xl font-extrabold text-ludiko-text shadow-md active:scale-95"
          >
            <span aria-hidden="true">{subjectEmoji(next.subject)}</span>
            {t(next.placement === 'inProgress' ? 'guide.check.resume' : 'guide.check.start', { subject: name(next.subject) })}
            <span aria-hidden="true">→</span>
          </Link>
        )}
      </div>

      {rows.length === 0 && (
        <p className="rounded-2xl bg-white p-4 text-center text-base font-bold text-ludiko-text shadow-sm">{t('evaluation.section.nothing')}</p>
      )}

      <ul className="flex flex-col gap-3">
        {rows.map((r) => {
          const state = t(`evaluation.section.${r.placement}`)
          return (
            <li
              key={r.subject}
              className="rounded-3xl bg-white p-3 shadow-sm"
              data-testid={`eval-${r.subject}`}
              data-state={r.placement}
              aria-label={t('evaluation.section.row', { subject: name(r.subject), state })}
            >
              <div className="flex items-center gap-2">
                <h3 className="min-w-0 flex-1 text-lg font-extrabold text-ludiko-purple">
                  <span aria-hidden="true">{subjectEmoji(r.subject)} </span>
                  {name(r.subject)}
                </h3>
                <span className={`shrink-0 rounded-full px-3 py-1 text-xs font-extrabold text-ludiko-text ${CHIP[r.placement]} ring-1 ring-black/10`}>
                  <span aria-hidden="true">{ICON[r.placement]} </span>
                  {state}
                </span>
              </div>

              {r.placement === 'done' ? (
                <>
                  {r.verdict && <VerdictCard verdict={r.verdict} tone="child" className="mt-2" />}
                  <div className="mt-2 grid grid-cols-2 gap-2">
                    <Link
                      to={`/learn/report/${r.subject}`}
                      data-testid={`eval-report-${r.subject}`}
                      className="flex min-h-[52px] items-center justify-center gap-1 rounded-xl bg-ludiko-blue px-2 text-center text-sm font-extrabold text-ludiko-text active:scale-95"
                    >
                      <span aria-hidden="true">📋</span>
                      {t('evaluation.section.report')}
                    </Link>
                    {onRedo && (
                      <button
                        type="button"
                        onClick={() => setConfirm(r.subject)}
                        data-testid={`eval-redo-${r.subject}`}
                        className="min-h-[52px] rounded-xl bg-ludiko-bg px-2 text-center text-sm font-extrabold text-ludiko-text active:scale-95"
                      >
                        <span aria-hidden="true">🔁 </span>
                        {t('evaluation.section.redo')}
                      </button>
                    )}
                  </div>
                </>
              ) : (
                <Link
                  to={`/learn/check/${r.subject}`}
                  data-testid={`eval-start-${r.subject}`}
                  className="mt-2 flex min-h-[56px] items-center justify-center gap-1 rounded-xl bg-ludiko-yellow px-2 text-center text-base font-extrabold text-ludiko-text ring-2 ring-ludiko-orange active:scale-95"
                >
                  <span aria-hidden="true">🧭</span>
                  {t(r.placement === 'inProgress' ? 'evaluation.section.resume' : 'evaluation.section.start')}
                </Link>
              )}
            </li>
          )
        })}
      </ul>

      {confirm && onRedo && (
        <ConfirmRedo
          onNo={() => setConfirm(null)}
          onYes={() => {
            const subject = confirm
            setConfirm(null)
            onRedo(subject)
          }}
        />
      )}
    </section>
  )
}
