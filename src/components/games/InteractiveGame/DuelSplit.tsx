import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { Player } from '@/utils/types';

/**
 * Two on one phone, face to face (docs/ENGINE.md "Duel layout"): the phone lies between the players, the screen is
 * split into two equal halves, player 1 at the bottom and player 2 at the top, turned 180 degrees so each child reads
 * their own half the right way up. A slim middle strip holds the exit button (and the clock of the timed memory game).
 * Every game and item type draws inside its half (nothing scrolls the page, nothing reaches into the other half).
 */

/* 48 px controls stay at least 44 px */
export const DUEL_MIN_SCALE = 0.92;

/**
 * Content of one half. When it is a little taller than the half it is scaled down (CSS `zoom`, never below 92 %, so
 * 48 px targets stay at 44 px or more); past that it scrolls inside the half, never the page. With `fill` the child
 * gets the whole half (memory boards measure their own space).
 */
export function FitContent({ children, fill = false }: { children: ReactNode; fill?: boolean }) {
  const outer = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const o = outer.current;
    const i = inner.current;
    if (fill || !o || !i || typeof ResizeObserver === 'undefined') return;
    const fit = () => {
      /* measure at scale 1 (zoom changes the text wrapping, so measuring a zoomed box would make the scale flicker) */
      i.style.zoom = '1';
      const natural = i.getBoundingClientRect().height;
      const avail = o.clientHeight;
      /* 2 px of slack: sub-pixel rounding must not make a card that fits scale or scroll */
      const s = natural > avail + 2 && avail > 0 ? Math.max(DUEL_MIN_SCALE, avail / natural) : 1;
      i.style.zoom = s === 1 ? '' : String(Math.round(s * 100) / 100);
      i.dataset.scale = String(Math.round(s * 100) / 100);
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(i);
    ro.observe(o);
    return () => ro.disconnect();
  }, [fill]);

  if (fill) {
    return <div className="mx-auto flex min-h-0 w-full max-w-2xl flex-1 flex-col px-1.5 pb-1.5">{children}</div>;
  }
  return (
    <div ref={outer} className="flex min-h-0 flex-1 flex-col overflow-y-auto overflow-x-hidden px-1.5 pb-1.5" data-testid="duel-scroll">
      <div ref={inner} className="mx-auto my-auto w-full max-w-xl">
        {children}
      </div>
    </div>
  );
}

/** "3/14" and the seconds left of the question, in the name bar (so the game itself needs no header row) */
export function HalfMeta({ current, total, seconds }: { current: number; total: number; seconds?: number }) {
  return (
    <>
      <span className="shrink-0 text-xs font-semibold text-gray-600" data-testid="duel-counter">
        {Math.min(current, total)}/{total}
      </span>
      {seconds != null && (
        <span
          className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-bold ${seconds <= 5 ? 'bg-red-100 text-red-600' : 'bg-white/80 text-gray-600'}`}
          aria-live="off"
        >
          {seconds}s
        </span>
      )}
    </>
  );
}

interface DuelHalfProps {
  side: 1 | 2;
  player: Player;
  /** Question counter and clock (HalfMeta), shown in the name bar */
  meta?: ReactNode;
  /** Correct answers so far, shown with a thin progress bar (races); null = no score row */
  score: number | null;
  total: number;
  fill?: boolean;
  children: ReactNode;
}

/** One player's half: a name bar (avatar, name, score), then the game. Player 2's half is turned 180 degrees. */
export function DuelHalf({ side, player, meta, score, total, fill = false, children }: DuelHalfProps) {
  const rotated = side === 2;
  const pct = score !== null && total > 0 ? Math.min(100, (score / total) * 100) : 0;
  return (
    <section
      data-testid={`duel-half-${side}`}
      data-rotated={rotated ? 'true' : 'false'}
      role="region"
      aria-label={player.name}
      className={`relative flex min-h-0 flex-1 basis-0 flex-col overflow-hidden ${rotated ? 'rotate-180 bg-ludiko-pink/20' : 'bg-ludiko-blue/20'}`}
    >
      <header className="relative flex h-8 shrink-0 items-center gap-1.5 px-2">
        <span className="text-lg leading-none" aria-hidden="true">{player.avatar}</span>
        <span className="min-w-0 flex-1 truncate text-xs font-bold text-ludiko-text">{player.name}</span>
        {meta}
        {score !== null && (
          <span className="shrink-0 text-xs font-extrabold text-ludiko-text" aria-label={`${player.name}: ${score}/${total}`}>
            <span aria-hidden="true">⭐ </span>
            {score}/{total}
          </span>
        )}
      </header>
      {score !== null && (
        <div
          className="mx-2 mb-1 h-1 shrink-0 overflow-hidden rounded-full bg-white/70"
          role="progressbar"
          aria-valuenow={score}
          aria-valuemin={0}
          aria-valuemax={total}
          aria-label={`${player.name}: ${score}/${total}`}
        >
          <div className="h-full rounded-full bg-ludiko-green transition-all duration-500 motion-reduce:transition-none" style={{ width: `${pct}%` }} />
        </div>
      )}
      <FitContent fill={fill}>{children}</FitContent>
    </section>
  );
}

interface DuelSplitProps {
  player1: Player;
  player2: Player;
  panel1: ReactNode;
  panel2: ReactNode;
  meta1?: ReactNode;
  meta2?: ReactNode;
  /** Correct answers per player (races); null for the memory board (it counts pairs itself) */
  score1: number | null;
  score2: number | null;
  total: number;
  /** Memory board: the panels size their own grid */
  fill?: boolean;
  /** Seconds left of a global clock (timed memory), shown in the middle strip for both players; null = none */
  clock?: number | null;
  onExit: () => void;
}

export default function DuelSplit({ player1, player2, panel1, panel2, meta1, meta2, score1, score2, total, fill = false, clock = null, onExit }: DuelSplitProps) {
  const { t } = useTranslation();
  const clockClass = `rounded-full px-3 py-1 text-sm font-bold ${clock !== null && clock <= 10 ? 'bg-red-100 text-red-600' : 'bg-white/80 text-gray-600'}`;
  return (
    <div className="fixed inset-0 flex flex-col overflow-hidden bg-gradient-to-b from-ludiko-pink/30 to-ludiko-blue/30" role="main" data-testid="duel-split">
      {/* top: player 2, turned towards the other side of the table */}
      <DuelHalf side={2} player={player2} meta={meta2} score={score2} total={total} fill={fill}>
        {panel2}
      </DuelHalf>

      <div className="flex h-11 shrink-0 items-center justify-center gap-3 bg-white/80" data-testid="duel-strip">
        {clock !== null && (
          <span className={`${clockClass} rotate-180`} aria-hidden="true">
            {clock}s
          </span>
        )}
        <button
          type="button"
          onClick={onExit}
          aria-label={t('game.exitGame')}
          className="flex h-11 w-11 items-center justify-center rounded-full bg-red-500 shadow-sm transition-colors active:scale-95 hover:bg-red-600"
        >
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5 text-white" aria-hidden="true">
            <line x1="18" y1="6" x2="6" y2="18" />
            <line x1="6" y1="6" x2="18" y2="18" />
          </svg>
        </button>
        {clock !== null && (
          <span className={clockClass} aria-live="polite">
            {clock}s
          </span>
        )}
      </div>

      {/* bottom: player 1 */}
      <DuelHalf side={1} player={player1} meta={meta1} score={score1} total={total} fill={fill}>
        {panel1}
      </DuelHalf>
    </div>
  );
}
