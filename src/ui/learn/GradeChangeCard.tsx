import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { Grade } from '@/engine/types'
import type { ChildProfile } from '@/profiles/types'
import { useProfileStore } from '@/store/profileStore'

const GRADES: Grade[] = [0, 1, 2, 3, 4, 5, 6, 7, 8]

/**
 * Parent area → "Clasa": change the child's grade (a new school year, or a wrong pick at sign-up).
 * After a confirm the profile is saved and every evaluation restarts for the new grade (profileStore.update →
 * learnerService.restartForGrade); islands, stars and stickers stay.
 */
export default function GradeChangeCard({ profile, onChanged }: { profile: ChildProfile; onChanged: () => void }) {
  const { t } = useTranslation()
  const update = useProfileStore((s) => s.update)
  const id = useId()
  const [grade, setGrade] = useState<Grade>(profile.grade)
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(false)

  const apply = async () => {
    setBusy(true)
    try {
      await update(profile.id, { grade })
      setConfirming(false)
      setDone(true)
      onChanged()
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="rounded-2xl bg-white p-4 shadow-sm" aria-labelledby={`${id}-title`} data-testid="grade-change">
      <h2 id={`${id}-title`} className="text-sm font-extrabold uppercase tracking-wide text-ludiko-text/60">
        {t('learn.parent.grade.title')}
      </h2>
      <p className="mt-1 text-sm">{t('learn.parent.grade.current', { grade: t(`profiles.gradeLabels.${profile.grade}`) })}</p>
      <label htmlFor={`${id}-select`} className="mt-3 block text-sm font-bold">
        {t('learn.parent.grade.label')}
      </label>
      <select
        id={`${id}-select`}
        value={grade}
        disabled={busy}
        onChange={(e) => {
          setGrade(Number(e.target.value) as Grade)
          setConfirming(false)
          setDone(false)
        }}
        className="mt-1 min-h-[48px] w-full rounded-xl border-2 border-ludiko-purple/30 bg-white px-3 text-base focus:border-ludiko-purple focus:outline-none"
      >
        {GRADES.map((g) => (
          <option key={g} value={g}>
            {t(`profiles.gradeLabels.${g}`)}
          </option>
        ))}
      </select>
      <p className="mt-2 text-xs text-ludiko-text/70">{t('learn.parent.grade.hint')}</p>

      {confirming ? (
        <div role="alertdialog" aria-labelledby={`${id}-confirm`} className="mt-3 flex flex-col gap-2 rounded-xl bg-ludiko-yellow/40 p-3">
          <p id={`${id}-confirm`} className="font-bold">
            {t('learn.parent.grade.confirm', { name: profile.nickname, grade: t(`profiles.gradeLabels.${grade}`) })}
          </p>
          <p className="text-sm">{t('learn.parent.grade.confirmBody')}</p>
          <button
            type="button"
            disabled={busy}
            onClick={apply}
            className="min-h-[48px] rounded-2xl bg-ludiko-green px-4 font-extrabold shadow-sm active:scale-95 disabled:opacity-50"
          >
            {t('learn.parent.grade.yes')}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              setConfirming(false)
              setGrade(profile.grade)
            }}
            className="min-h-[48px] rounded-2xl bg-white px-4 font-bold shadow-sm active:scale-95"
          >
            {t('learn.parent.grade.no')}
          </button>
        </div>
      ) : (
        <button
          type="button"
          disabled={grade === profile.grade}
          onClick={() => setConfirming(true)}
          className="mt-3 min-h-[48px] w-full rounded-2xl bg-ludiko-yellow px-4 font-extrabold shadow-sm active:scale-95 disabled:opacity-50 disabled:active:scale-100"
        >
          {t('learn.parent.grade.change')}
        </button>
      )}
      {done && (
        <p role="status" className="mt-2 text-sm font-bold text-green-700">
          {t('learn.parent.grade.done')}
        </p>
      )}
    </section>
  )
}
