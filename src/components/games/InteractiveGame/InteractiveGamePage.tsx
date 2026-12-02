import { useEffect, useState, useCallback, useRef } from 'react';
import { useNavigate, Navigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useRoomStore } from '@/store/roomStore';
import { useAuthStore } from '@/store/authStore';
import { useSessionPort } from '@/services/session';
import type { RTDBGameState } from '@/services/gameState';
import { COUNTDOWN_SECONDS, EXPIRED_REVEAL_MS } from '@/utils/constants';
import { memoryTimeLimit, variantUsesTimer } from '@/memory/catalog';
import CountdownOverlay from '@/components/games/MathRace/CountdownOverlay';
import Button from '@/components/ui/Button';
import GameResults from '@/components/leaderboard/GameResults';
import InteractiveQuestionPanel from './InteractiveQuestionPanel';
import InteractiveShapePanel from './InteractiveShapePanel';
import InteractiveMemoryPanel from './InteractiveMemoryPanel';
import MissingBoard from '@/components/games/MemoryGame/MissingBoard';
import RaceTrack from '@/components/games/MathRace/RaceTrack';
import ItemQuestionCard from '@/components/games/shared/ItemQuestionCard';

export default function InteractiveGamePage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { room, currentPlayer, reset } = useRoomStore();
  const port = useSessionPort(room);
  /* The game's content could not be loaded (a skill's content pack, offline and never downloaded) */
  const [loadFailed, setLoadFailed] = useState(false);
  const { uid } = useAuthStore();

  const [gameState, setGameState] = useState<RTDBGameState | null>(null);
  const [countdown, setCountdown] = useState(COUNTDOWN_SECONDS);
  const [showCountdown, setShowCountdown] = useState(true);
  const [timeRemaining, setTimeRemaining] = useState(0);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  /* Each player tracks their own question index locally (math & shape) */
  const [localIndex1, setLocalIndex1] = useState(0);
  const [localIndex2, setLocalIndex2] = useState(0);
  /* Memory game: track matched pairs count locally per player */
  const [memoryScore1, setMemoryScore1] = useState(0);
  const [memoryScore2, setMemoryScore2] = useState(0);
  const finished1Ref = useRef(false);
  const finished2Ref = useRef(false);
  /* Per-question time ran out for a player: the right answer shows, then that player moves on */
  const [expired1, setExpired1] = useState(false);
  const [expired2, setExpired2] = useState(false);
  /* A question is locked by its player's tap or by the clock: whoever gets there first wins */
  const locked1Ref = useRef(false);
  const locked2Ref = useRef(false);
  const index1Ref = useRef(0);
  const index2Ref = useRef(0);
  index1Ref.current = localIndex1;
  index2Ref.current = localIndex2;
  const expiryTimersRef = useRef<ReturnType<typeof setTimeout>[]>([]);
  const lock1 = useCallback(() => (locked1Ref.current ? false : (locked1Ref.current = true)), []);
  const lock2 = useCallback(() => (locked2Ref.current ? false : (locked2Ref.current = true)), []);
  /* a new question for a player: unlocked again (set when the index changes, before any tap can come) */
  useEffect(() => { locked1Ref.current = false; setExpired1(false); }, [localIndex1]);
  useEffect(() => { locked2Ref.current = false; setExpired2(false); }, [localIndex2]);
  useEffect(() => () => { expiryTimersRef.current.forEach(clearTimeout); }, []);

  const settings = room?.settings;
  const gameType = settings?.gameType ?? 'mathRace';
  const isMemory = gameType === 'memoryGame';
  /* Memory variants: "Ce lipsește?" is a race over rounds (each player has their own position, like the item games) */
  const memoryVariant = settings?.memoryVariant ?? 'classic';
  const isMissing = isMemory && memoryVariant === 'missing';
  const memoryNames = !!settings?.memoryNames;
  /* Item games (v2) can hold fewer items / memory pairs than rounds asked for: trust what was generated */
  const itemCount = gameState?.items?.length;
  const pairCount = gameState?.memoryCards?.length ? gameState.memoryCards.length / 2 : undefined;
  const roundsSetting = settings?.rounds ?? 10;
  const displayTotal = isMissing
    ? (gameState?.missingRounds?.length ?? roundsSetting)
    : isMemory
    ? (pairCount ?? roundsSetting)
    : itemCount
      ? Math.min(roundsSetting, itemCount)
      : roundsSetting;

  const player1 = room?.players[0];
  const player2 = room?.players[1];

  const exitTarget = uid ? '/teacher' : '/';

  const handleExit = useCallback(() => {
    if (room) void port.close();
    reset();
    navigate(exitTarget);
  }, [reset, navigate, room, exitTarget, port]);

  /* Intercept browser back button */
  useEffect(() => {
    const onPopState = () => { handleExit(); };
    window.history.pushState(null, '', window.location.href);
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [handleExit]);

  /* Host generates questions / items / cards based on game type (v1) or skills (v2) */
  useEffect(() => {
    if (!room || !settings) return;
    const playerIds = room.players.map((p) => p.id);
    port.initGame(settings, playerIds).catch(() => setLoadFailed(true));
  }, [room?.id]);

  /* Subscribe to game state */
  useEffect(() => {
    if (!room) return;
    const unsubscribe = port.listenGame(setGameState);
    return () => unsubscribe();
  }, [room?.id]);

  /* Countdown */
  useEffect(() => {
    if (!showCountdown) return;
    /* Tick count kept locally: side effects run once in the interval, never inside a state updater */
    let left = countdown;
    const interval = setInterval(() => {
      if (left <= 0) {
        clearInterval(interval);
        setShowCountdown(false);
        if (room) port.setPhase('playing');
        return;
      }
      left -= 1;
      setCountdown(left);
    }, 1000);
    return () => clearInterval(interval);
  }, [showCountdown, room?.id]);

  /* Timer — per-question for math/shape, global for memory */
  useEffect(() => {
    if (!gameState || gameState.phase !== 'playing' || !settings) return;

    if (isMemory) {
      /* Global countdown timer for memory */
      let globalLeft = memoryTimeLimit(settings.memoryVariant, pairCount ?? 0, settings.timePerRound);
      setTimeRemaining(globalLeft);
      if (timerRef.current) clearInterval(timerRef.current);
      timerRef.current = setInterval(() => {
        if (globalLeft <= 1) {
          clearInterval(timerRef.current!);
          setTimeRemaining(0);
          if (room) port.setPhase('finished');
          return;
        }
        globalLeft -= 1;
        setTimeRemaining(globalLeft);
      }, 1000);
      return () => { if (timerRef.current) clearInterval(timerRef.current); };
    }

    /* Per-question timer for math & shape */
    const minIndex = Math.min(localIndex1, localIndex2);
    if (minIndex >= displayTotal) return;

    let questionLeft = settings.timePerRound;
    setTimeRemaining(questionLeft);
    if (timerRef.current) clearInterval(timerRef.current);

    timerRef.current = setInterval(() => {
      if (questionLeft <= 1) {
        clearInterval(timerRef.current!);
        setTimeRemaining(0);
        /* Each player who has not answered gets the time-out reveal, then moves on (counts as wrong);
           a player who tapped in the last moment already locked the question and moves on by themselves */
        const expire = (
          lock: () => boolean,
          setExpired: (v: boolean) => void,
          setIndex: (f: (i: number) => number) => void,
          indexRef: { current: number },
        ) => {
          /* a player already past this question answered it; the clock only concerns those still on it */
          const index = indexRef.current;
          if (index !== minIndex || index >= displayTotal || !lock()) return;
          setExpired(true);
          expiryTimersRef.current.push(
            setTimeout(() => {
              setExpired(false);
              setIndex((i) => (i === index ? i + 1 : i));
            }, EXPIRED_REVEAL_MS),
          );
        };
        expire(lock1, setExpired1, setLocalIndex1, index1Ref);
        expire(lock2, setExpired2, setLocalIndex2, index2Ref);
        return;
      }
      questionLeft -= 1;
      setTimeRemaining(questionLeft);
    }, 1000);

    return () => { if (timerRef.current) clearInterval(timerRef.current); };
  }, [
    isMemory ? gameState?.phase : Math.min(localIndex1, localIndex2),
    gameState?.phase,
  ]);

  /* Check finish for player 1 */
  useEffect(() => {
    if (!room || !player1 || !gameState || gameState.phase !== 'playing') return;
    const done = isMemory && !isMissing ? memoryScore1 >= displayTotal : localIndex1 >= displayTotal;
    if (done && !finished1Ref.current) {
      finished1Ref.current = true;
      port.recordPlayerFinished(player1.id);
    }
  }, [localIndex1, memoryScore1]);

  /* Check finish for player 2 */
  useEffect(() => {
    if (!room || !player2 || !gameState || gameState.phase !== 'playing') return;
    const done = isMemory && !isMissing ? memoryScore2 >= displayTotal : localIndex2 >= displayTotal;
    if (done && !finished2Ref.current) {
      finished2Ref.current = true;
      port.recordPlayerFinished(player2.id);
    }
  }, [localIndex2, memoryScore2]);

  /* Either player finishes -> end game (race to finish) */
  useEffect(() => {
    if (!room || !gameState || gameState.phase !== 'playing') return;
    if (finished1Ref.current || finished2Ref.current) {
      port.setPhase('finished');
    }
  }, [localIndex1, localIndex2, memoryScore1, memoryScore2, gameState?.phase]);

  /* Math answer handlers */
  const handleMathAnswer1 = useCallback(
    async (answer: number) => {
      if (!gameState || !room || !player1) return;
      const currentQ = gameState.questions?.[localIndex1];
      if (!currentQ) return;
      if (answer === currentQ.correctAnswer) {
        const newCount = (gameState.progress[player1.id] ?? 0) + 1;
        await port.recordCorrectAnswer(player1.id, newCount);
      }
      setLocalIndex1((prev) => prev + 1);
    },
    [gameState, room, player1, localIndex1, port],
  );

  const handleMathAnswer2 = useCallback(
    async (answer: number) => {
      if (!gameState || !room || !player2) return;
      const currentQ = gameState.questions?.[localIndex2];
      if (!currentQ) return;
      if (answer === currentQ.correctAnswer) {
        const newCount = (gameState.progress[player2.id] ?? 0) + 1;
        await port.recordCorrectAnswer(player2.id, newCount);
      }
      setLocalIndex2((prev) => prev + 1);
    },
    [gameState, room, player2, localIndex2, port],
  );

  /* Item answer handlers (v2): one point per correct item */
  const handleItemResult = useCallback(
    async (playerNo: 1 | 2, correct: boolean) => {
      const player = playerNo === 1 ? player1 : player2;
      if (!room || !player || !gameState) return;
      if (correct) {
        const newCount = (gameState.progress[player.id] ?? 0) + 1;
        await port.recordCorrectAnswer(player.id, newCount);
      }
      (playerNo === 1 ? setLocalIndex1 : setLocalIndex2)((prev) => prev + 1);
    },
    [room, player1, player2, gameState, port],
  );

  /* Shape answer handlers */
  const handleShapeAnswer1 = useCallback(
    async (correct: boolean) => {
      if (!room || !player1 || !gameState) return;
      if (correct) {
        const newCount = (gameState.progress[player1.id] ?? 0) + 1;
        await port.recordCorrectAnswer(player1.id, newCount);
      }
      setLocalIndex1((prev) => prev + 1);
    },
    [room, player1, gameState, port],
  );

  const handleShapeAnswer2 = useCallback(
    async (correct: boolean) => {
      if (!room || !player2 || !gameState) return;
      if (correct) {
        const newCount = (gameState.progress[player2.id] ?? 0) + 1;
        await port.recordCorrectAnswer(player2.id, newCount);
      }
      setLocalIndex2((prev) => prev + 1);
    },
    [room, player2, gameState, port],
  );

  /* Memory match handlers */
  const handleMemoryMatch1 = useCallback(async () => {
    if (!room || !player1 || !gameState) return;
    const newCount = (gameState.progress[player1.id] ?? 0) + 1;
    await port.recordCorrectAnswer(player1.id, newCount);
    setMemoryScore1((prev) => prev + 1);
  }, [room, player1, gameState, port]);

  const handleMemoryMatch2 = useCallback(async () => {
    if (!room || !player2 || !gameState) return;
    const newCount = (gameState.progress[player2.id] ?? 0) + 1;
    await port.recordCorrectAnswer(player2.id, newCount);
    setMemoryScore2((prev) => prev + 1);
  }, [room, player2, gameState, port]);

  /* Navigation guards */
  if (!room || !currentPlayer || !player1 || !player2) {
    return <Navigate to="/" replace />;
  }

  if (showCountdown) return <CountdownOverlay count={countdown} />;

  /* Replay: regenerate questions/cards */
  const handleReplay = async () => {
    if (!room || !settings) return;
    setLocalIndex1(0);
    setLocalIndex2(0);
    setMemoryScore1(0);
    setMemoryScore2(0);
    finished1Ref.current = false;
    finished2Ref.current = false;
    setShowCountdown(true);
    setCountdown(COUNTDOWN_SECONDS);

    await port.initGame(settings, room.players.map((p) => p.id)).catch(() => setLoadFailed(true));
  };

  if (gameState?.phase === 'finished') {
    return (
      <GameResults
        players={room.players}
        scores={gameState.progress ?? {}}
        totalQuestions={displayTotal}
        finishTimes={gameState.finishTimes}
        gameMode="raceToFinish"
        startedAt={gameState.startedAt}
        onPlayAgain={handleReplay}
        onNewGame={() => { if (room) void port.close(); reset(); navigate(exitTarget); }}
      />
    );
  }

  /* Loading guard — check based on game type; also ensure progress exists */
  const isReady = gameState && gameState.progress && (
    gameType === 'memoryGame'
      ? (isMissing ? gameState.missingRounds && gameState.missingRounds.length > 0 : gameState.memoryCards && gameState.memoryCards.length > 0)
      : gameType === 'shapeMatch'
        ? gameState.shapeQuestions && gameState.shapeQuestions.length > 0
        : (gameState.questions && gameState.questions.length > 0) || (gameState.items && gameState.items.length > 0)
  );

  if (!isReady) {
    return (
      <div className="page">
        {loadFailed ? (
          <div className="card w-full max-w-md text-center" role="alert">
            <p className="mb-4 text-lg font-bold">{t('game.loadFailed')}</p>
            <Button variant="blue" size="md" onClick={handleExit}>
              {t('game.exitGame')}
            </Button>
          </div>
        ) : (
          <p className="text-lg text-gray-500">{t('game.getReady')}</p>
        )}
      </div>
    );
  }

  /* Render player panels based on game type */
  const renderPanel1 = () => {
    if (gameType === 'memoryGame') {
      if (isMissing) {
        const round = gameState!.missingRounds![localIndex1];
        if (localIndex1 >= displayTotal || !round) {
          return (
            <div className="flex-1 flex items-center justify-center">
              <p className="text-lg font-bold text-ludiko-green">{t('game.finished')}</p>
            </div>
          );
        }
        return (
          <div className="flex-1 px-1">
            <MissingBoard key={`p1-${localIndex1}`} round={round} showNames={memoryNames} compact onAnswer={(correct) => handleItemResult(1, correct)} />
          </div>
        );
      }
      return (
        <InteractiveMemoryPanel
          cards={gameState!.memoryCards!}
          totalPairs={displayTotal}
          matchedCount={memoryScore1}
          onMatchFound={handleMemoryMatch1}
          colorAccent="blue"
          showNames={memoryNames}
          movesLabel={memoryVariant === 'moves'}
        />
      );
    }
    if (gameType === 'shapeMatch') {
      const q = gameState!.shapeQuestions![localIndex1];
      if (localIndex1 >= displayTotal || !q) {
        return (
          <div className="flex-1 flex items-center justify-center">
            <p className="text-lg font-bold text-ludiko-green">{t('game.finished')}</p>
          </div>
        );
      }
      return (
        <InteractiveShapePanel
          key={`p1-${localIndex1}`}
          question={q}
          questionNumber={localIndex1 + 1}
          totalQuestions={displayTotal}
          timeRemaining={timeRemaining}
          shapeMode={settings?.shapeMode ?? 'image'}
          onAnswer={handleShapeAnswer1}
          colorAccent="blue"
          expired={expired1}
          onLock={lock1}
        />
      );
    }
    /* item game (v2): any skill */
    if (gameState!.items?.length) {
      const item = gameState!.items[localIndex1];
      if (localIndex1 >= displayTotal || !item) {
        return (
          <div className="flex-1 flex items-center justify-center">
            <p className="text-lg font-bold text-ludiko-green">{t('game.finished')}</p>
          </div>
        );
      }
      return (
        <ItemQuestionCard
          key={`p1-${localIndex1}:${item.id}`}
          item={item}
          questionNumber={localIndex1 + 1}
          totalQuestions={displayTotal}
          timeRemaining={timeRemaining}
          compact
          expired={expired1}
          onLock={lock1}
          wrongAutoMs={EXPIRED_REVEAL_MS}
          onResult={(correct) => handleItemResult(1, correct)}
        />
      );
    }
    /* mathRace (v1 questions) */
    const q = gameState!.questions![localIndex1];
    if (localIndex1 >= displayTotal || !q) {
      return (
        <div className="flex-1 flex items-center justify-center">
          <p className="text-lg font-bold text-ludiko-green">{t('game.finished')}</p>
        </div>
      );
    }
    return (
      <InteractiveQuestionPanel
        key={`p1-${localIndex1}`}
        question={q}
        questionNumber={localIndex1 + 1}
        totalQuestions={displayTotal}
        timeRemaining={timeRemaining}
        onAnswer={handleMathAnswer1}
        colorAccent="blue"
        expired={expired1}
        onLock={lock1}
      />
    );
  };

  const renderPanel2 = () => {
    if (gameType === 'memoryGame') {
      if (isMissing) {
        const round = gameState!.missingRounds![localIndex2];
        if (localIndex2 >= displayTotal || !round) {
          return (
            <div className="flex-1 flex items-center justify-center">
              <p className="text-lg font-bold text-ludiko-green">{t('game.finished')}</p>
            </div>
          );
        }
        return (
          <div className="flex-1 px-1">
            <MissingBoard key={`p2-${localIndex2}`} round={round} showNames={memoryNames} compact onAnswer={(correct) => handleItemResult(2, correct)} />
          </div>
        );
      }
      return (
        <InteractiveMemoryPanel
          cards={gameState!.memoryCards!}
          totalPairs={displayTotal}
          matchedCount={memoryScore2}
          onMatchFound={handleMemoryMatch2}
          colorAccent="pink"
          showNames={memoryNames}
          movesLabel={memoryVariant === 'moves'}
        />
      );
    }
    if (gameType === 'shapeMatch') {
      const q = gameState!.shapeQuestions![localIndex2];
      if (localIndex2 >= displayTotal || !q) {
        return (
          <div className="flex-1 flex items-center justify-center">
            <p className="text-lg font-bold text-ludiko-green">{t('game.finished')}</p>
          </div>
        );
      }
      return (
        <InteractiveShapePanel
          key={`p2-${localIndex2}`}
          question={q}
          questionNumber={localIndex2 + 1}
          totalQuestions={displayTotal}
          timeRemaining={timeRemaining}
          shapeMode={settings?.shapeMode ?? 'image'}
          onAnswer={handleShapeAnswer2}
          colorAccent="pink"
          expired={expired2}
          onLock={lock2}
        />
      );
    }
    /* item game (v2): any skill */
    if (gameState!.items?.length) {
      const item = gameState!.items[localIndex2];
      if (localIndex2 >= displayTotal || !item) {
        return (
          <div className="flex-1 flex items-center justify-center">
            <p className="text-lg font-bold text-ludiko-green">{t('game.finished')}</p>
          </div>
        );
      }
      return (
        <ItemQuestionCard
          key={`p2-${localIndex2}:${item.id}`}
          item={item}
          questionNumber={localIndex2 + 1}
          totalQuestions={displayTotal}
          timeRemaining={timeRemaining}
          compact
          expired={expired2}
          onLock={lock2}
          wrongAutoMs={EXPIRED_REVEAL_MS}
          onResult={(correct) => handleItemResult(2, correct)}
        />
      );
    }
    /* mathRace (v1 questions) */
    const q = gameState!.questions![localIndex2];
    if (localIndex2 >= displayTotal || !q) {
      return (
        <div className="flex-1 flex items-center justify-center">
          <p className="text-lg font-bold text-ludiko-green">{t('game.finished')}</p>
        </div>
      );
    }
    return (
      <InteractiveQuestionPanel
        key={`p2-${localIndex2}`}
        question={q}
        questionNumber={localIndex2 + 1}
        totalQuestions={displayTotal}
        timeRemaining={timeRemaining}
        onAnswer={handleMathAnswer2}
        colorAccent="pink"
        expired={expired2}
        onLock={lock2}
      />
    );
  };

  /* Item panels (v2) need room: stacked on phones, side by side from `sm` up */
  const itemMode = !!gameState.items?.length || isMissing;

  return (
    <div className="min-h-screen bg-gradient-to-b from-ludiko-blue/10 to-ludiko-purple/10 flex flex-col" role="main">
      {/* Exit button + optional global timer for memory */}
      <div className="flex justify-between items-center px-4 pt-3">
        {isMemory && variantUsesTimer(memoryVariant) ? (
          <span
            className={`text-sm font-bold px-3 py-1 rounded-full ${
              timeRemaining <= 10 ? 'bg-red-100 text-red-600' : 'bg-gray-100 text-gray-600'
            }`}
            aria-live="polite"
          >
            {timeRemaining}s
          </span>
        ) : (
          <span />
        )}
        <button
          onClick={handleExit}
          aria-label={t('game.exitGame')}
          className="w-8 h-8 rounded-full bg-red-500 hover:bg-red-600 flex items-center justify-center transition-colors shadow-sm"
        >
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4 text-white">
            <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
          </svg>
        </button>
      </div>

      {/* Race track (math & shape only) */}
      {(!isMemory || isMissing) && (
        <div className="px-4 py-2">
          <RaceTrack
            players={room.players}
            progress={gameState.progress ?? {}}
            totalQuestions={displayTotal}
          />
        </div>
      )}

      {/* Split screen — two game panels side by side */}
      <div className={`flex flex-1 gap-1 px-1 pb-2 min-h-0 ${itemMode ? 'flex-col sm:flex-row' : ''}`}>
        {/* Player 1 panel */}
        <div className="flex-1 flex flex-col min-w-0" role="region" aria-label={player1.name}>
          <div className="text-center py-1">
            <span className="text-lg" aria-hidden="true">{player1.avatar}</span>
            <span className="text-xs font-bold ml-1 truncate">{player1.name}</span>
          </div>
          {renderPanel1()}
        </div>

        {/* Divider */}
        <div className={itemMode ? 'h-0.5 w-full sm:h-auto sm:w-0.5 bg-gray-300 sm:self-stretch sm:my-2 rounded-full' : 'w-0.5 bg-gray-300 self-stretch my-2 rounded-full'} />

        {/* Player 2 panel */}
        <div className="flex-1 flex flex-col min-w-0" role="region" aria-label={player2.name}>
          <div className="text-center py-1">
            <span className="text-lg" aria-hidden="true">{player2.avatar}</span>
            <span className="text-xs font-bold ml-1 truncate">{player2.name}</span>
          </div>
          {renderPanel2()}
        </div>
      </div>
    </div>
  );
}
