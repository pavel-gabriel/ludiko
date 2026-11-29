import { useTranslation } from 'react-i18next';
import type { MemoryVariant } from '@/utils/types';
import type { RecordResult } from '@/memory/records';

interface MemoryBannerProps {
  variant: MemoryVariant;
  /** Pairs found (or pictures guessed in "Ce lipsește?") */
  found: number;
  /** Pairs on the board (or rounds) */
  total: number;
  moves: number;
  /** "Contra cronometru": seconds left when the last pair was found (null = time ran out) */
  secondsLeft: number | null;
  /** The personal best after this game (solo "Mutări" and "Contra cronometru" only) */
  record: RecordResult | null;
}

/** What the child sees above the podium after a memory variant: the result in words, and "Record nou!" */
export default function MemoryBanner({ variant, found, total, moves, secondsLeft, record }: MemoryBannerProps) {
  const { t } = useTranslation();
  if (variant === 'classic') return null;

  const done = found >= total;
  const lines: string[] = [];
  let tone = 'bg-ludiko-blue/20';

  if (variant === 'timer') {
    if (done && secondsLeft !== null) {
      tone = 'bg-ludiko-green/30';
      lines.push(t('memory.result.timerWon', { s: secondsLeft }));
    } else {
      tone = 'bg-ludiko-orange/50';
      lines.push(t('memory.result.timerLost', { found, total }));
    }
  } else if (variant === 'moves') {
    tone = done ? 'bg-ludiko-green/30' : 'bg-ludiko-blue/20';
    lines.push(done ? t('memory.result.moves', { n: moves }) : t('memory.result.notFinished', { found, total }));
  } else {
    tone = 'bg-ludiko-green/30';
    lines.push(t('memory.result.missing', { found, total }));
  }

  return (
    <div className={`mb-4 rounded-2xl px-4 py-3 text-center ${tone}`} role="status" data-testid="memory-banner">
      {record?.isNew && (
        <p className="mb-1 text-xl font-extrabold text-purple-700 motion-safe:animate-bounce" data-testid="memory-record-new">
          🏆 {t('memory.result.newRecord')}
        </p>
      )}
      {lines.map((l) => (
        <p key={l} className="text-base font-bold text-ludiko-text">
          {l}
        </p>
      ))}
      {record && !record.isNew && (
        <p className="mt-1 text-sm font-semibold text-ludiko-text/80" data-testid="memory-record-best">
          {variant === 'moves' ? t('memory.result.bestMoves', { n: record.best }) : t('memory.result.bestTime', { s: record.best })}
        </p>
      )}
      {record?.isNew && record.previous !== null && (
        <p className="text-sm font-semibold text-ludiko-text/80">
          {variant === 'moves' ? t('memory.result.beforeMoves', { n: record.previous }) : t('memory.result.beforeTime', { s: record.previous })}
        </p>
      )}
    </div>
  );
}
