import { useEffect, useState, useCallback, useRef } from 'react';
import { useNavigate, Navigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useRoomStore } from '@/store/roomStore';
import { useSessionPort } from '@/services/session';
import type { RTDBGameState } from '@/services/gameState';
import { COUNTDOWN_SECONDS } from '@/utils/constants';
import type { MemoryCard } from '@/utils/types';
import { cardsMatch, type MissingRound } from '@/memory/deck';
import { memoryTimeLimit, variantUsesTimer } from '@/memory/catalog';
import { submitRecord, type RecordResult } from '@/memory/records';
import CountdownOverlay from '@/components/games/MathRace/CountdownOverlay';
import MemoryBoard from './MemoryBoard';
import MissingBoard from './MissingBoard';
import MemoryBanner from './MemoryBanner';
import GameResults from '@/components/leaderboard/GameResults';

export default function MemoryGamePage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { room, currentPlayer, reset, setRoom } = useRoomStore();
  const port = useSessionPort(room);

  const [gameState, setGameState] = useState<RTDBGameState | null>(null);
  const [countdown, setCountdown] = useState(COUNTDOWN_SECONDS);
  const [showCountdown, setShowCountdown] = useState(true);
  const [timeRemaining, setTimeRemaining] = useState(0);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const finishedRef = useRef(false);

  /* Local flip state (each player flips independently) */
  const [cards, setCards] = useState<MemoryCard[]>([]);
  const [flippedIndices, setFlippedIndices] = useState<number[]>([]);
  const [matchedIndices, setMatchedIndices] = useState<Set<number>>(new Set());
  const [tries, setTries] = useState(0);
  const [checking, setChecking] = useState(false);
  const flipTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  /* "Ce lipsește?": rounds instead of a board; my position and score in them */
  const [missingRounds, setMissingRounds] = useState<MissingRound[]>([]);
  const [roundIndex, setRoundIndex] = useState(0);
  const [missingCorrect, setMissingCorrect] = useState(0);
  /* Variant extras: what the end-of-game banner shows */
  const [record, setRecord] = useState<RecordResult | null>(null);
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);
  const triesRef = useRef(0);
  const timeLeftRef = useRef(0);
  const limitRef = useRef(0);
  const cardsRef = useRef<MemoryCard[]>([]);
  cardsRef.current = cards;

  const isHost = currentPlayer?.isHost ?? false;
  const settings = room?.settings;
  const totalPairs = settings?.rounds ?? 8;
  const variant = settings?.memoryVariant ?? 'classic';
  const theme = settings?.memoryTheme ?? 'mixed';
  const isMissing = variant === 'missing';
  const showClock = variantUsesTimer(variant);

  const handleExit = useCallback(() => {
    if (isHost && room) void port.close();
    reset();
    navigate('/');
  }, [reset, navigate, isHost, room, port]);

  /* Intercept browser back button */
  useEffect(() => {
    const onPopState = () => { handleExit(); };
    window.history.pushState(null, '', window.location.href);
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [handleExit]);

  /* Listen for room changes — handle deletion (host left) and replay (back to waiting) */
  useEffect(() => {
    if (!room) return;
    const unsub = port.listenRoom((r) => {
      if (!r) { reset(); navigate('/'); return; }
      /* Keep players list fresh (disconnects) so finish checks stay correct */
      setRoom({ ...r, id: room.id });
      if (r.status === 'waiting') { navigate('/lobby'); }
    });
    return () => unsub();
  }, [room?.id]);

  /* ----- STEP 1: Host generates memory cards ----- */
  useEffect(() => {
    if (!room || !isHost || !settings) return;
    const playerIds = room.players.map((p) => p.id);
    void port.initGame(settings, playerIds);
  }, [room?.id, isHost]);

  /* ----- STEP 2: Subscribe to game state ----- */
  useEffect(() => {
    if (!room) return;
    const unsub = port.listenGame((state) => {
      setGameState(state);
      /* Adopt the board once — functional update avoids the stale-closure
         trap where `cards` is frozen at [] and every snapshot overwrites */
      if (state?.memoryCards) {
        setCards((prev) => (prev.length === 0 ? state.memoryCards! : prev));
      }
      if (state?.missingRounds) {
        setMissingRounds((prev) => (prev.length === 0 ? state.missingRounds! : prev));
      }
    });
    return () => unsub();
  }, [room?.id]);

  /* ----- STEP 3: Countdown ----- */
  useEffect(() => {
    if (!showCountdown) return;
    /* Tick count kept locally: side effects run once in the interval, never inside a state updater */
    let left = countdown;
    const interval = setInterval(() => {
      if (left <= 0) {
        clearInterval(interval);
        setShowCountdown(false);
        if (isHost && room) port.setPhase('playing');
        return;
      }
      left -= 1;
      setCountdown(left);
    }, 1000);
    return () => clearInterval(interval);
  }, [showCountdown, isHost, room?.id]);

  /* ----- STEP 4: Total time countdown ----- */
  useEffect(() => {
    if (!gameState || gameState.phase !== 'playing' || !settings) return;

    /* Clock kept locally: expiry side effects run once, never inside a state updater.
       "Contra cronometru" scales the time with the pairs on the board */
    const pairs = cardsRef.current.length / 2;
    let remaining = memoryTimeLimit(settings.memoryVariant, pairs, settings.timePerRound);
    limitRef.current = remaining;
    timeLeftRef.current = remaining;
    setTimeRemaining(remaining);
    if (timerRef.current) clearInterval(timerRef.current);

    timerRef.current = setInterval(() => {
      if (remaining <= 1) {
        clearInterval(timerRef.current!);
        setTimeRemaining(0);
        if (isHost && room) port.setPhase('finished');
        return;
      }
      remaining -= 1;
      timeLeftRef.current = remaining;
      setTimeRemaining(remaining);
    }, 1000);

    return () => { if (timerRef.current) clearInterval(timerRef.current); };
  }, [gameState?.phase]);

  /* ----- STEP 5: Host checks if ALL players have finished ----- */
  useEffect(() => {
    if (!room || !isHost || !gameState || gameState.phase !== 'playing') return;
    const finishTimes = gameState.finishTimes ?? {};
    const allFinished = room.players.every((p) => finishTimes[p.id]);
    if (allFinished) {
      port.setPhase('finished');
    }
  }, [gameState?.finishTimes, isHost]);

  /* ----- Handle card flip ----- */
  const handleFlip = useCallback(
    (index: number) => {
      if (checking || !gameState || !room || !currentPlayer) return;
      if (flippedIndices.includes(index) || matchedIndices.has(index)) return;
      if (gameState.phase !== 'playing') return;
      if (finishedRef.current) return;

      const newFlipped = [...flippedIndices, index];
      setFlippedIndices(newFlipped);

      if (newFlipped.length === 2) {
        setChecking(true);
        setTries((t) => t + 1);
        triesRef.current += 1;

        const [first, second] = newFlipped;
        /* identical pictures, or partners / a picture and its shadow: the same pairId */
        const isMatch = cardsMatch(cards[first], cards[second]);

        flipTimeoutRef.current = setTimeout(async () => {
          if (isMatch) {
            const newMatched = new Set(matchedIndices);
            newMatched.add(first);
            newMatched.add(second);
            setMatchedIndices(newMatched);

            const pairsFound = newMatched.size / 2;
            await port.recordCorrectAnswer(currentPlayer.id, pairsFound);

            /* This player found all pairs — record finish (game continues for others) */
            if (pairsFound >= cards.length / 2 && !finishedRef.current) {
              finishedRef.current = true;
              /* a personal best only counts when playing alone: moves for "Mutări", seconds for "Contra cronometru" */
              if (port.local && room.players.length === 1) {
                if (variant === 'moves') setRecord(submitRecord('moves', theme, pairsFound, triesRef.current));
                if (variant === 'timer') setRecord(submitRecord('timer', theme, pairsFound, Math.max(1, limitRef.current - timeLeftRef.current)));
              }
              setSecondsLeft(timeLeftRef.current);
              await port.recordPlayerFinished(currentPlayer.id);
            }
          }

          setFlippedIndices([]);
          setChecking(false);
        }, isMatch ? 500 : 800);
      }
    },
    [flippedIndices, matchedIndices, checking, cards, gameState, room, currentPlayer, port, variant, theme],
  );

  /* ----- "Ce lipsește?": one answer per round; the score is what is guessed, the game ends after the last round ----- */
  const handleMissingAnswer = useCallback(
    async (correct: boolean) => {
      if (!currentPlayer || finishedRef.current) return;
      const next = roundIndex + 1;
      let score = missingCorrect;
      if (correct) {
        score += 1;
        setMissingCorrect(score);
        await port.recordCorrectAnswer(currentPlayer.id, score);
      }
      setRoundIndex(next);
      if (next >= missingRounds.length && !finishedRef.current) {
        finishedRef.current = true;
        await port.recordPlayerFinished(currentPlayer.id);
      }
    },
    [currentPlayer, roundIndex, missingCorrect, missingRounds.length, port],
  );

  /* Cleanup timeout on unmount */
  useEffect(() => {
    return () => {
      if (flipTimeoutRef.current) clearTimeout(flipTimeoutRef.current);
    };
  }, []);

  if (!room || !currentPlayer) {
    return <Navigate to="/" replace />;
  }

  if (showCountdown) return <CountdownOverlay count={countdown} />;

  /* Actual pairs in the game (cards.length / 2); in "Ce lipsește?" the rounds */
  const actualPairs = isMissing ? missingRounds.length : cards.length > 0 ? cards.length / 2 : totalPairs;
  const iAmDone = finishedRef.current || (isMissing ? roundIndex >= actualPairs && actualPairs > 0 : matchedIndices.size / 2 >= actualPairs);

  const isSinglePlayer = room.players.length === 1 && !room.classroomSessionId;
  const restartInPlace = isSinglePlayer || port.local;

  if (gameState?.phase === 'finished') {
    const handleReplay = async () => {
      if (restartInPlace) {
        setFlippedIndices([]);
        setMatchedIndices(new Set());
        setTries(0);
        triesRef.current = 0;
        setRecord(null);
        setSecondsLeft(null);
        setRoundIndex(0);
        setMissingCorrect(0);
        setMissingRounds([]);
        setChecking(false);
        finishedRef.current = false;
        setShowCountdown(true);
        setCountdown(COUNTDOWN_SECONDS);
        /* The board arrives through listenGame once the new game is generated; keep the old one until then */
        setCards([]);
        await port.initGame(settings!, [currentPlayer.id]);
      } else {
        await port.replay();
        navigate('/lobby');
      }
    };

    return (
      <GameResults
        players={room.players}
        scores={gameState.progress}
        totalQuestions={actualPairs}
        finishTimes={gameState.finishTimes}
        gameMode="raceToFinish"
        startedAt={gameState.startedAt}
        isSinglePlayer={isSinglePlayer}
        banner={
          <MemoryBanner
            variant={variant}
            found={isMissing ? missingCorrect : matchedIndices.size / 2}
            total={actualPairs}
            moves={tries}
            secondsLeft={secondsLeft}
            record={record}
          />
        }
        onPlayAgain={handleReplay}
        onNewGame={async () => { await port.leave(currentPlayer.id); reset(); navigate('/'); }}
      />
    );
  }

  if (!gameState || (isMissing ? missingRounds.length === 0 : cards.length === 0)) {
    return (
      <div className="page">
        <p className="text-lg text-gray-500">{t('game.getReady')}</p>
      </div>
    );
  }

  const myScore = gameState.progress[currentPlayer.id] ?? 0;
  const timerWarn = timeRemaining <= 10;

  /* Player finished but waiting for others / timer */
  if (iAmDone && gameState.phase === 'playing') {
    return (
      <div className="page">
        <div className="card w-full max-w-md text-center">
          <p className="text-lg font-bold text-ludiko-purple mb-2">
            {t('game.finished')}
          </p>
          <p className="text-4xl font-extrabold text-ludiko-green mb-2">
            {myScore}/{actualPairs}
          </p>
          {!isMissing && <p className="text-sm text-gray-500 mb-1">{variant === 'moves' ? t('game.moves') : t('game.tries')}: {tries}</p>}
          <p className="text-sm text-gray-500">{t('game.waitingForOthers')}</p>
          {showClock && (
            <span
              className={`inline-block mt-3 text-lg font-bold px-4 py-1 rounded-full ${
                timerWarn ? 'bg-red-100 text-red-600 motion-safe:animate-pulse' : 'bg-ludiko-blue/20'
              }`}
            >
              {timeRemaining}s
            </span>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-ludiko-pink/10 to-ludiko-yellow/10 px-4 py-6 flex flex-col items-center justify-center">
      <div className="w-full max-w-lg flex flex-col gap-4 relative">
        {/* Exit button */}
        <button
          onClick={handleExit}
          aria-label={t('game.exitGame')}
          className="absolute -top-2 right-0 w-8 h-8 rounded-full bg-red-500 hover:bg-red-600 flex items-center justify-center transition-colors shadow-sm z-10"
        >
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4 text-white">
            <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
          </svg>
        </button>

        {/* Score header in a card */}
        <div className="card">
          <div className="flex justify-between items-center gap-2">
            <span className="text-sm font-bold bg-ludiko-green/20 text-ludiko-text px-3 py-1 rounded-full">
              {isMissing ? `${t('memory.missing.score')}: ${myScore}/${actualPairs}` : `${t('game.matchesFound')}: ${myScore}/${actualPairs}`}
            </span>
            {showClock && (
              <span
                className={`text-sm font-bold px-3 py-1 rounded-full ${
                  timerWarn
                    ? 'bg-red-100 text-red-600 motion-safe:animate-pulse'
                    : 'bg-ludiko-blue/20 text-ludiko-text'
                }`}
                data-testid="memory-clock"
              >
                {timeRemaining}s
              </span>
            )}
            {isMissing ? (
              <span className="text-sm font-bold bg-ludiko-purple/20 text-ludiko-text px-3 py-1 rounded-full" data-testid="memory-round">
                {t('memory.missing.round', { n: Math.min(roundIndex + 1, actualPairs), total: actualPairs })}
              </span>
            ) : (
              <span className="text-sm font-bold bg-ludiko-purple/20 text-ludiko-text px-3 py-1 rounded-full" data-testid="memory-tries">
                {variant === 'moves' ? t('game.moves') : t('game.tries')}: {tries}
              </span>
            )}
          </div>
          {variant === 'timer' && limitRef.current > 0 && (
            <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-gray-100" role="presentation">
              <div
                className={`h-full rounded-full ${timerWarn ? 'bg-red-400' : 'bg-ludiko-blue'}`}
                style={{ width: `${Math.max(0, Math.min(100, (timeRemaining / limitRef.current) * 100))}%` }}
              />
            </div>
          )}
        </div>

        {/* Card grid in a card container */}
        <div className="card flex-1 flex items-center justify-center">
          {isMissing ? (
            roundIndex < actualPairs && (
              <MissingBoard
                key={roundIndex}
                round={missingRounds[roundIndex]}
                showNames={!!settings?.memoryNames}
                onAnswer={handleMissingAnswer}
              />
            )
          ) : (
            <MemoryBoard
              cards={cards}
              flippedIndices={flippedIndices}
              matchedIndices={matchedIndices}
              onFlip={handleFlip}
              disabled={checking || gameState.phase !== 'playing'}
              showNames={!!settings?.memoryNames}
            />
          )}
        </div>
      </div>
    </div>
  );
}
