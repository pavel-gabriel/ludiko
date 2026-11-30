import { useEffect, useId, useRef } from 'react'
import { useTranslation } from 'react-i18next'

/** "Refacem evaluarea?" confirmation: the safe answer ("keep it") has the focus */
export default function ConfirmRedo({ onYes, onNo }: { onYes: () => void; onNo: () => void }) {
  const { t } = useTranslation()
  const titleId = useId()
  const noRef = useRef<HTMLButtonElement>(null)
  useEffect(() => noRef.current?.focus(), [])
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      onMouseDown={(e) => e.target === e.currentTarget && onNo()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onKeyDown={(e) => e.key === 'Escape' && onNo()}
        className="w-full max-w-sm rounded-3xl bg-white p-6 text-center shadow-xl"
      >
        <div className="text-5xl" aria-hidden="true">🧭</div>
        <h2 id={titleId} className="mt-2 text-2xl font-extrabold text-ludiko-text">{t('learn.parent.redoTitle')}</h2>
        <p className="mt-2 text-base font-semibold text-ludiko-text/80">{t('learn.parent.redoBody')}</p>
        <div className="mt-5 flex flex-col gap-3">
          <button
            ref={noRef}
            type="button"
            onClick={onNo}
            className="min-h-[52px] rounded-2xl bg-ludiko-green text-lg font-extrabold text-ludiko-text shadow-md active:scale-95"
          >
            {t('learn.parent.redoNo')}
          </button>
          <button
            type="button"
            onClick={onYes}
            className="min-h-[48px] rounded-2xl bg-ludiko-orange text-base font-extrabold text-ludiko-text shadow-sm active:scale-95"
          >
            {t('learn.parent.redoYes')}
          </button>
        </div>
      </div>
    </div>
  )
}
