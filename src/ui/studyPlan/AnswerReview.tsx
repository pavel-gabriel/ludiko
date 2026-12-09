import { useTranslation } from 'react-i18next'
import type { StudyAnswer } from '@/studyPlan/types'
import { ageBand } from '@/older/ageBand'
import { useProfileStore } from '@/store/profileStore'
import ReadAloudButton from '@/ui/speech/ReadAloudButton'

/** One of the child's wrong answers, read-only: the question as it was, what was answered, the right answer */
export default function AnswerReview({ answer }: { answer: StudyAnswer }) {
  const { t } = useTranslation()
  const band = ageBand(useProfileStore((s) => s.activeProfile?.grade))
  const prompt = answer.prompt.replace(/\{\{gap\}\}/g, '___')
  return (
    <li className="rounded-2xl bg-ludiko-bg p-3" data-testid="plan-mistake" data-skill={answer.skillId}>
      <p className="text-base font-extrabold text-ludiko-text">{prompt}</p>
      <ReadAloudButton text={prompt} band={band} className="mt-1" />
      {answer.options && answer.options.length > 0 && (
        <p className="mt-1 text-sm font-semibold text-ludiko-text/70">
          {t('evaluation.report.options')}: {answer.options.join(' · ')}
        </p>
      )}
      <p className="mt-2 text-base font-bold text-ludiko-text" data-testid="plan-mistake-answer">
        <span aria-hidden="true">❌ </span>
        {t('evaluation.report.yourAnswer')}: <span className="rounded bg-ludiko-pink/60 px-1">{answer.answerText || t('evaluation.report.noAnswer')}</span>
      </p>
      <p className="mt-1 text-base font-bold text-ludiko-text" data-testid="plan-mistake-correct">
        <span aria-hidden="true">✅ </span>
        {t('evaluation.report.correctAnswer')}: <span className="rounded bg-ludiko-green/70 px-1">{answer.correctText}</span>
      </p>
    </li>
  )
}
