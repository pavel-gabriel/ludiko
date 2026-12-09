import { useTranslation } from 'react-i18next'
import { ageBand } from '@/older/ageBand'
import { useProfileStore } from '@/store/profileStore'
import type { WorkedColumn, WorkedExample } from '@/studyPlan/worked'
import ReadAloudButton from '@/ui/speech/ReadAloudButton'
import VisualSlot from '@/ui/items/VisualSlot'
import { stepText } from './render'

/** A column calculation with the carry (+1) or borrow marked above the column that hands it on */
function ColumnView({ column }: { column: WorkedColumn }) {
  const { t } = useTranslation()
  const w = column.top.length
  const cell = 'flex h-10 w-9 items-center justify-center text-2xl font-extrabold tabular-nums'
  return (
    <div
      className="mx-auto my-2 w-fit rounded-2xl bg-ludiko-bg px-4 py-3 font-mono"
      role="img"
      aria-label={t('studyPlan.skill.howTo')}
      data-testid="worked-column"
    >
      <div className="flex" aria-hidden="true">
        <span className={`${cell} text-base`} />
        {column.marks.map((_m, i) => (
          // the mark sits above the column to the LEFT of the one that hands it on
          <span key={i} className={`${cell} text-base`}>
            {column.marks[i + 1] ? <span className="rounded-full bg-ludiko-yellow px-1.5 text-sm text-ludiko-text">{column.op === '+' ? '+1' : '−1'}</span> : ''}
          </span>
        ))}
      </div>
      <div className="flex" aria-hidden="true">
        <span className={cell} />
        {column.top.map((c, i) => (
          <span key={i} className={cell}>{c}</span>
        ))}
      </div>
      <div className="flex border-b-4 border-ludiko-text/70 pb-0.5" aria-hidden="true">
        <span className={cell}>{column.op}</span>
        {column.bottom.map((c, i) => (
          <span key={i} className={cell}>{c}</span>
        ))}
      </div>
      <div className="flex" aria-hidden="true">
        <span className={cell} />
        {column.result.map((c, i) => (
          <span key={i} className={`${cell} text-ludiko-green`} style={{ color: '#15803d' }}>{c}</span>
        ))}
        {Array.from({ length: Math.max(0, w - column.result.length) }).map((_, i) => (
          <span key={`p${i}`} className={cell} />
        ))}
      </div>
    </div>
  )
}

/** A freshly generated item shown already solved: the task, the steps (a column when it is a +/−), the right answer */
export default function WorkedExampleView({ example, n }: { example: WorkedExample; n: number }) {
  const { t } = useTranslation()
  const band = ageBand(useProfileStore((s) => s.activeProfile?.grade))
  const prompt = example.prompt.replace(/\{\{gap\}\}/g, '___')
  return (
    <li className="rounded-2xl bg-white p-3 shadow-sm ring-2 ring-ludiko-blue/40" data-testid="worked-example">
      <p className="text-xs font-extrabold uppercase tracking-wide text-ludiko-text/60">{t('studyPlan.skill.example', { n })}</p>
      <p className="mt-1 text-lg font-extrabold leading-snug text-ludiko-text">{prompt}</p>
      {example.filled && <p className="mt-1 text-lg font-extrabold text-ludiko-text">{example.filled}</p>}
      <ReadAloudButton text={prompt} band={band} className="mt-1" />
      {example.visual && (
        <div className="mt-2 flex justify-center">
          <VisualSlot spec={example.visual} />
        </div>
      )}
      {example.steps.length > 0 && (
        <>
          <h4 className="mt-3 text-sm font-extrabold text-ludiko-purple">{t('studyPlan.skill.howTo')}</h4>
          {example.column && <ColumnView column={example.column} />}
          <ol className="mt-1 list-decimal space-y-1 pl-5 text-base font-semibold text-ludiko-text" data-testid="worked-steps">
            {example.steps.map((s, i) => (
              <li key={i}>{stepText(t, s)}</li>
            ))}
          </ol>
        </>
      )}
      <p className="mt-3 rounded-xl bg-ludiko-green/70 px-3 py-2 text-lg font-extrabold text-ludiko-text" data-testid="worked-answer">
        <span aria-hidden="true">✅ </span>
        {t('studyPlan.skill.answerIs', { answer: example.answer })}
      </p>
    </li>
  )
}
