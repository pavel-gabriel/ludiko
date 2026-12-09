import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { getSkill } from '@/engine/content/registry'
import { mulberry32 } from '@/engine/items/generators'
import { localize, type Explanation } from '@/engine/types'
import { diagnose, type Diagnosis } from '@/studyPlan/diagnose'
import { skillStage } from '@/studyPlan/build'
import { PRACTICE_ITEMS, type PlanSkill } from '@/studyPlan/types'
import { workedExample, type WorkedExample } from '@/studyPlan/worked'
import FramesPlayer from '@/ui/frames/FramesPlayer'
import { explanationFor } from '@/ui/learn/explanations'
import { getSessionItems } from '@/ui/session/itemSource'
import AnswerReview from './AnswerReview'
import { whyText } from './render'
import WorkedExampleView from './WorkedExampleView'

const WORKED_EXAMPLES = 2

/** A stable number for a string (the same plan and skill always show the same worked examples) */
function hash(s: string): number {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  return h >>> 0
}

/** Two freshly generated items of the skill, already solved; items with real steps first, distinct tasks */
export function makeExamples(skillId: string, seedKey: string): WorkedExample[] {
  const skill = getSkill(skillId)
  if (!skill) return []
  let items
  try {
    items = getSessionItems(skill, 8, mulberry32(hash(`${seedKey}:${skillId}`)))
  } catch {
    return []
  }
  const solved = items.map((item) => workedExample(item)).filter((e) => e.answer !== '')
  const seen = new Set<string>()
  const distinct = solved.filter((e) => {
    const key = e.prompt + (e.filled ?? '')
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
  distinct.sort((a, b) => Number(b.steps.length > 0) - Number(a.steps.length > 0))
  return distinct.slice(0, WORKED_EXAMPLES)
}

/** The distinct reasons for the skill's wrong answers (the same sentence is never shown twice) */
export function reasonsFor(skill: PlanSkill): Diagnosis[] {
  const out: Diagnosis[] = []
  for (const a of skill.wrong) {
    const d = diagnose(a)
    if (!out.some((x) => x.kind === d.kind && JSON.stringify(x.params) === JSON.stringify(d.params))) out.push(d)
  }
  return out
}

function Section({ n, title, done, children, testId }: { n: number; title: string; done?: boolean; children: ReactNode; testId: string }) {
  return (
    <section className="rounded-3xl bg-white p-4 shadow-md" aria-labelledby={`${testId}-h`} data-testid={testId}>
      <h2 id={`${testId}-h`} className="flex items-center gap-2 text-xl font-extrabold text-ludiko-text">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-ludiko-purple text-lg" aria-hidden="true">
          {done ? '✓' : n}
        </span>
        {title}
      </h2>
      <div className="mt-3">{children}</div>
    </section>
  )
}

function LessonLayer({ explanation, onClose }: { explanation: Explanation | 'none'; onClose: () => void }) {
  const { t } = useTranslation()
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  return (
    <div role="dialog" aria-modal="true" aria-label={t('studyPlan.skill.lesson')} className="fixed inset-0 z-50 overflow-y-auto bg-ludiko-bg px-4 pb-10 pt-4" data-testid="lesson-layer">
      <div className="mx-auto w-full max-w-md">
        <button
          type="button"
          onClick={onClose}
          className="mb-3 inline-flex min-h-[48px] items-center rounded-full bg-white px-5 text-sm font-extrabold text-ludiko-text shadow-sm"
        >
          <span aria-hidden="true">✕ </span>
          {t('studyPlan.skill.lessonClose')}
        </button>
        {explanation === 'none' ? (
          <p className="rounded-2xl bg-white p-4 text-base font-bold text-ludiko-text">{t('studyPlan.skill.lessonNone')}</p>
        ) : (
          <FramesPlayer explanation={explanation} onDone={onClose} />
        )}
      </div>
    </div>
  )
}

interface SkillViewProps {
  skill: PlanSkill
  /** Changes with every re-test round, so the worked examples are new in a new round */
  seedKey: string
  onLearned: () => void
  onPractise: () => void
  onBack: () => void
}

/**
 * One skill of the plan, top to bottom: where it went wrong (the child's own items), why (kind guesses), the lesson
 * and two worked examples, and the practice set. Never a dead end: "Înapoi la plan" is always on top.
 */
export default function SkillView({ skill, seedKey, onLearned, onPractise, onBack }: SkillViewProps) {
  const { t, i18n } = useTranslation()
  const def = getSkill(skill.skillId)
  const explanation = useMemo(() => explanationFor(skill.skillId), [skill.skillId])
  const examples = useMemo(() => makeExamples(skill.skillId, seedKey), [skill.skillId, seedKey])
  const reasons = useMemo(() => reasonsFor(skill), [skill])
  const [layer, setLayer] = useState(false)
  const stage = skillStage(skill)
  const remember = explanation?.frames[0] ? localize(explanation.frames[0].text, i18n.language) : ''
  const generic = reasons.every((r) => ['fallback', 'no-answer', 'number-other', 'text-other', 'chosen'].includes(r.kind))

  return (
    <div className="flex flex-col gap-4" data-testid="skill-view" data-skill={skill.skillId}>
      <div>
        <button
          type="button"
          onClick={onBack}
          data-testid="skill-back"
          className="inline-flex min-h-[48px] items-center rounded-full bg-white px-4 text-sm font-extrabold text-ludiko-text shadow-sm"
        >
          <span aria-hidden="true">← </span>
          {t('studyPlan.skill.back')}
        </button>
        <h1 className="mt-2 text-2xl font-extrabold leading-tight text-ludiko-text">{def ? localize(def.title, i18n.language) : skill.skillId}</h1>
        <p className="mt-1 inline-block rounded-full bg-ludiko-yellow px-3 py-1 text-sm font-extrabold text-ludiko-text">{t(`studyPlan.stage.${stage}`)}</p>
        {skill.rounds > 0 && <p className="mt-2 text-sm font-bold text-ludiko-text/70" data-testid="skill-round">{t('studyPlan.skill.round')}</p>}
      </div>

      <Section n={1} title={t('studyPlan.skill.where')} testId="sec-where">
        <ul className="flex flex-col gap-3">
          {skill.wrong.map((a, i) => (
            <AnswerReview key={`${a.at}-${i}`} answer={a} />
          ))}
        </ul>
      </Section>

      <Section n={2} title={t('studyPlan.skill.why')} testId="sec-why">
        <ul className="flex flex-col gap-2 text-base font-semibold text-ludiko-text" data-testid="why-list">
          {reasons.map((d, i) => (
            <li key={i} className="rounded-2xl bg-ludiko-yellow/50 p-3" data-testid="why" data-kind={d.kind}>
              <span aria-hidden="true">💡 </span>
              {whyText(t, d)}
            </li>
          ))}
        </ul>
        {remember && generic && (
          <p className="mt-2 rounded-2xl bg-ludiko-blue/40 p-3 text-base font-semibold text-ludiko-text" data-testid="why-remember">
            <span className="font-extrabold">{t('studyPlan.skill.remember')}: </span>
            {remember}
          </p>
        )}
      </Section>

      <Section n={3} title={t('studyPlan.skill.learn')} done={skill.learned} testId="sec-learn">
        <button
          type="button"
          onClick={() => setLayer(true)}
          data-testid="open-lesson"
          className="flex min-h-[56px] w-full items-center justify-center gap-2 rounded-2xl bg-ludiko-blue px-4 text-lg font-extrabold text-ludiko-text shadow-md active:scale-95"
        >
          <span aria-hidden="true">📖</span>
          {t('studyPlan.skill.lesson')}
        </button>
        {examples.length > 0 ? (
          <ul className="mt-3 flex flex-col gap-3" data-testid="worked-list">
            {examples.map((e, i) => (
              <WorkedExampleView key={e.itemId} example={e} n={i + 1} />
            ))}
          </ul>
        ) : (
          <p className="mt-3 text-base font-semibold text-ludiko-text/80">{t('studyPlan.skill.noExamples')}</p>
        )}
        {skill.learned ? (
          <p className="mt-3 rounded-xl bg-ludiko-green/70 px-3 py-2 text-center text-base font-extrabold text-ludiko-text" data-testid="learned-note">
            ✓ {t('studyPlan.skill.understoodDone')}
          </p>
        ) : (
          <button
            type="button"
            onClick={onLearned}
            data-testid="understood"
            className="mt-3 min-h-[56px] w-full rounded-2xl bg-ludiko-green text-lg font-extrabold text-ludiko-text shadow-md active:scale-95"
          >
            <span aria-hidden="true">👍 </span>
            {t('studyPlan.skill.understood')}
          </button>
        )}
      </Section>

      <Section n={4} title={t('studyPlan.skill.practise')} done={!!skill.practised} testId="sec-practise">
        {skill.practised && (
          <p className="mb-3 text-base font-bold text-ludiko-text" data-testid="practised-note">
            {t('studyPlan.skill.practised', { correct: skill.practised.correct, total: skill.practised.total })}
          </p>
        )}
        <button
          type="button"
          onClick={onPractise}
          data-testid="start-practice"
          className="min-h-[60px] w-full rounded-2xl bg-ludiko-green px-4 text-xl font-extrabold text-ludiko-text shadow-md active:scale-95"
        >
          <span aria-hidden="true">🎮 </span>
          {skill.practised ? t('studyPlan.skill.again') : t('studyPlan.skill.practiseCta', { count: PRACTICE_ITEMS })}
        </button>
      </Section>

      {layer && (
        <LessonLayer
          explanation={explanation ?? 'none'}
          onClose={() => {
            setLayer(false)
          }}
        />
      )}
    </div>
  )
}
