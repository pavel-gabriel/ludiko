import { useId, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { gradeName } from '@/engine/diagnostic'
import type { Grade } from '@/engine/types'
import type { EvaluationReport, PlacementLogEntry } from '@/learner'
import { type AgeBand } from '@/older/ageBand'
import { bandText } from '@/ui/guide/guideStore'
import { printElement } from '@/utils/printElement'
import { subjectEmoji } from './subjects'
import VerdictCard, { type VerdictTone } from './VerdictCard'
import '@/ui/family/print.css'

const card = 'rounded-2xl bg-white p-4 shadow-sm'
const heading = 'text-sm font-extrabold uppercase tracking-wide text-ludiko-text/60'
/** Gaps listed before "…and N more" */
export const GAPS_SHOWN = 10

interface ReportViewProps {
  report: EvaluationReport
  tone: VerdictTone
  band: AgeBand
  /** Kid-readable skill title for an id */
  titleOf: (skillId: string) => string
  /** The child's name, for the printed title */
  name?: string
  /** Show the explanation of a skill (FramesPlayer, opened by the page) */
  onExplain?: (skillId: string) => void
  /** Where the "next" button goes (the islands of this subject) */
  mapTo?: string
  backTo?: { to: string; label: string }
  /** Open the list of mistakes at first (tests, deep links) */
  mistakesOpen?: boolean
  /** Under the verdict: "Vezi planul de studiu" (the study plan made from the wrong answers) */
  planSlot?: ReactNode
}

function Mistake({ m, titleOf, onExplain }: { m: PlacementLogEntry; titleOf: (id: string) => string; onExplain?: (id: string) => void }) {
  const { t } = useTranslation()
  return (
    <li className="rounded-2xl bg-ludiko-bg p-3" data-testid="mistake" data-skill={m.skillId}>
      <p className="text-base font-extrabold text-ludiko-text">{m.prompt.replace(/\{\{gap\}\}/g, "___")}</p>
      {m.options && m.options.length > 0 && (
        <p className="mt-1 text-sm font-semibold text-ludiko-text/70">
          {t('evaluation.report.options')}: {m.options.join(' · ')}
        </p>
      )}
      <p className="mt-2 text-base font-bold text-ludiko-text" data-testid="mistake-answer">
        <span aria-hidden="true">❌ </span>
        {t('evaluation.report.yourAnswer')}: <span className="rounded bg-ludiko-pink/60 px-1">{m.answerText || t('evaluation.report.noAnswer')}</span>
      </p>
      <p className="mt-1 text-base font-bold text-ludiko-text" data-testid="mistake-correct">
        <span aria-hidden="true">✅ </span>
        {t('evaluation.report.correctAnswer')}: <span className="rounded bg-ludiko-green/70 px-1">{m.correctText}</span>
      </p>
      <p className="mt-1 text-xs font-semibold text-ludiko-text/70">{t('evaluation.report.skill', { skill: titleOf(m.skillId) })}</p>
      {onExplain && (
        <button
          type="button"
          onClick={() => onExplain(m.skillId)}
          data-testid="mistake-explain"
          className="family-noprint mt-2 inline-flex min-h-[44px] items-center gap-1 rounded-xl bg-ludiko-yellow px-4 text-sm font-extrabold text-ludiko-text shadow-sm active:scale-95"
        >
          <span aria-hidden="true">💡</span>
          {t('evaluation.report.how')}
        </button>
      )}
    </li>
  )
}

/**
 * The evaluation report of one subject: verdict vs. the child's class, what is known, the gaps, what happens next,
 * and "Vezi greșelile" (each wrong answer with the correct one and an explanation). Child tone is gentle, parent
 * tone is factual; the same content prints through the family print styles.
 */
export default function EvaluationReportView({ report, tone, band, titleOf, name, onExplain, mapTo, backTo, mistakesOpen = false, planSlot }: ReportViewProps) {
  const { t, i18n } = useTranslation()
  const lang = i18n.language
  const [open, setOpen] = useState(mistakesOpen)
  const listId = useId()
  const rootRef = useRef<HTMLDivElement>(null)
  const subject = t(`learn.subject.${report.subject}`)
  const reached = report.verdict.reached
  const gapsShown = report.gaps.slice(0, GAPS_SHOWN)
  const weeks = report.estimatedWeeks
  const weeksText = t(`evaluation.report.weeks_${weeks === 1 ? 'one' : 'other'}`, { n: weeks })

  return (
    <div ref={rootRef} className="family-print flex flex-col gap-4" data-testid="evaluation-report" data-tone={tone}>
      <h2 className="family-print-only text-xl font-extrabold">{t('evaluation.report.printTitle', { subject, name: name ?? '' })}</h2>

      <header className="text-center">
        <p className="text-5xl" aria-hidden="true">{subjectEmoji(report.subject)}</p>
        <h1 className="text-2xl font-extrabold leading-tight text-ludiko-text" data-testid="report-title">
          {tone === 'child' ? t('evaluation.report.childTitle', { subject }) : `${t('evaluation.report.title')}: ${subject}`}
        </h1>
      </header>

      <VerdictCard verdict={report.verdict} tone={tone} />

      {planSlot && <div className="family-noprint">{planSlot}</div>}

      <section className={card} aria-labelledby={`${listId}-level`}>
        <h2 id={`${listId}-level`} className={heading}>{t('learn.parent.level')}</h2>
        <p className="mt-1 text-base font-bold text-ludiko-text">
          {t('evaluation.report.level', { level: `${gradeName((reached?.grade ?? 0) as Grade, lang)}, ${lang.startsWith('en') ? 'semester' : 'semestrul'} ${reached?.semester ?? 1}` })}
        </p>
        {report.scopeCount > 0 && (
          <p className="text-sm font-semibold text-ludiko-text/80" data-testid="report-covered">
            {t('evaluation.report.covered', { known: report.knownCount, total: report.scopeCount })}
          </p>
        )}
        {tone === 'parent' && (
          <p className="mt-1 text-sm font-semibold text-ludiko-text/80" data-testid="report-statement">
            {(lang.startsWith('en') && report.statement.en) || report.statement.ro}
          </p>
        )}
      </section>

      <section className={card} aria-labelledby={`${listId}-known`} data-testid="report-known">
        <h2 id={`${listId}-known`} className={heading}>
          <span aria-hidden="true">🌟 </span>
          {t('evaluation.report.known')}
        </h2>
        {report.known.length === 0 ? (
          <p className="mt-1 text-base font-semibold text-ludiko-text/80">{t('evaluation.report.knownNone')}</p>
        ) : (
          <ul className="mt-1 list-disc pl-5 text-base font-semibold text-ludiko-text">
            {report.known.map((id) => (
              <li key={id}>{titleOf(id)}</li>
            ))}
          </ul>
        )}
      </section>

      <section className={card} aria-labelledby={`${listId}-gaps`} data-testid="report-gaps">
        <h2 id={`${listId}-gaps`} className={heading}>
          <span aria-hidden="true">🌱 </span>
          {t('evaluation.report.gaps')}
        </h2>
        {report.gaps.length === 0 ? (
          <p className="mt-1 text-base font-semibold text-ludiko-text/80">{t('evaluation.report.gapsNone')}</p>
        ) : (
          <>
            <ul className="mt-1 list-disc pl-5 text-base font-semibold text-ludiko-text">
              {gapsShown.map((id) => (
                <li key={id}>{titleOf(id)}</li>
              ))}
            </ul>
            {report.gaps.length > gapsShown.length && (
              <p className="mt-1 text-sm font-bold text-ludiko-text/70">{t('evaluation.report.gapsMore', { n: report.gaps.length - gapsShown.length })}</p>
            )}
          </>
        )}
      </section>

      <section className={card} aria-labelledby={`${listId}-next`} data-testid="report-next">
        <h2 id={`${listId}-next`} className={heading}>
          <span aria-hidden="true">🧭 </span>
          {t('evaluation.report.next')}
        </h2>
        <p className="mt-1 text-base font-semibold text-ludiko-text">
          {tone === 'child'
            ? bandText(t, 'evaluation.report.nextChild', band)
            : report.gaps.length > 0
              ? t('evaluation.report.nextParent', { weeks: weeksText })
              : t('evaluation.report.nextParentNone')}
        </p>
        {mapTo && (
          <Link
            to={mapTo}
            className="family-noprint mt-3 flex min-h-[52px] items-center justify-center gap-2 rounded-2xl bg-ludiko-blue px-4 text-center text-lg font-extrabold text-ludiko-text shadow-sm active:scale-95"
          >
            <span aria-hidden="true">🏝️</span>
            {t('evaluation.report.toIslands')}
          </Link>
        )}
      </section>

      <section className={card} aria-labelledby={`${listId}-mistakes`} data-testid="report-mistakes">
        <h2 id={`${listId}-mistakes`} className={heading}>
          <span aria-hidden="true">🔍 </span>
          {t('evaluation.report.mistakesTitle')}
        </h2>
        {report.answeredCount === 0 ? (
          <p className="mt-1 text-sm font-semibold text-ludiko-text/80" data-testid="report-nolog">{t('evaluation.report.noLog')}</p>
        ) : report.mistakes.length === 0 ? (
          <p className="mt-1 text-base font-bold text-ludiko-text">{t('evaluation.report.mistakesNone')}</p>
        ) : (
          <>
            <p className="mt-1 text-sm font-semibold text-ludiko-text/80">{t('evaluation.report.mistakesHint')}</p>
            <button
              type="button"
              aria-expanded={open}
              aria-controls={listId}
              onClick={() => setOpen((o) => !o)}
              data-testid="toggle-mistakes"
              className="family-noprint mt-2 flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-ludiko-yellow px-4 text-lg font-extrabold text-ludiko-text shadow-sm ring-2 ring-ludiko-orange active:scale-95"
            >
              <span aria-hidden="true">{open ? '▴' : '▾'}</span>
              {open ? t('evaluation.report.mistakesHide') : t('evaluation.report.mistakes', { n: report.mistakes.length })}
            </button>
            <ul id={listId} data-print-expand className={`mt-3 gap-3 ${open ? 'flex flex-col' : 'hidden print:flex print:flex-col'}`} data-testid="mistakes-list">
              {report.mistakes.map((m, i) => (
                <Mistake key={`${m.at}-${i}`} m={m} titleOf={titleOf} onExplain={onExplain} />
              ))}
            </ul>
          </>
        )}
        {report.answeredCount > 0 && (
          <p className="mt-2 text-xs font-semibold text-ludiko-text/60">{t('evaluation.report.answered', { n: report.answeredCount })}</p>
        )}
      </section>

      <div className="family-noprint flex flex-col items-center gap-2">
        <button
          type="button"
          onClick={() => void printElement(rootRef.current, t('evaluation.report.printTitle', { subject, name: name ?? '' })).catch(() => {})}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-white px-5 text-sm font-bold text-ludiko-text shadow-sm"
          data-testid="print-report"
        >
          <span aria-hidden="true">🖨️</span>
          {t('evaluation.report.print')}
        </button>
        {backTo && (
          <Link to={backTo.to} className="inline-flex min-h-[44px] items-center text-sm font-bold text-ludiko-text underline">
            {backTo.label}
          </Link>
        )}
      </div>
    </div>
  )
}
