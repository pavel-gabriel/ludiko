import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { playCountdownBeep, playGo } from '@/utils/sounds';

interface CountdownOverlayProps {
  count: number;
  /** Two on one phone: the number shows twice, the top one turned 180 degrees, so both players can read it */
  faceToFace?: boolean;
}

export default function CountdownOverlay({ count, faceToFace = false }: CountdownOverlayProps) {
  const { t } = useTranslation();
  const mounted = useRef(false);

  useEffect(() => {
    if (!mounted.current) {
      mounted.current = true;
      /* Play beep for the initial count (e.g. "3") */
      if (count > 0) playCountdownBeep();
      return;
    }
    if (count > 0) playCountdownBeep();
    else playGo();
  }, [count]);

  const label =
    count > 0 ? (
      <span className={`${faceToFace ? 'text-6xl' : 'text-6xl sm:text-9xl'} font-extrabold text-white drop-shadow-lg`}>{count}</span>
    ) : (
      <span className={`${faceToFace ? 'text-5xl' : 'text-5xl sm:text-7xl'} font-extrabold text-ludiko-yellow drop-shadow-lg`}>
        {t('game.go')}
      </span>
    );

  if (faceToFace) {
    return (
      <div className="fixed inset-0 z-50 flex flex-col bg-ludiko-purple/90" role="alert" aria-live="assertive" data-testid="duel-countdown">
        <div className="flex flex-1 basis-0 rotate-180 items-center justify-center animate-pulse" aria-hidden="true">
          {label}
        </div>
        <div className="flex flex-1 basis-0 items-center justify-center animate-pulse">{label}</div>
      </div>
    );
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ludiko-purple/90"
      role="alert"
      aria-live="assertive"
    >
      <div className="text-center animate-pulse">{label}</div>
    </div>
  );
}
