import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { Question } from '@/utils/types';
import { playCorrect, playWrong } from '@/utils/sounds';
import { opSymbol } from '@/utils/constants';
import EquationExpression from './EquationExpression';
import ExpressionView from './ExpressionView';

interface QuestionCardProps {
  question: Question;
  questionNumber: number;
  totalQuestions?: number;
  timeRemaining?: number;
  onAnswer: (answer: number) => void;
  /** The time ran out: the card locks, shows the right answer in green and the "Timpul a expirat!" line */
  expired?: boolean;
  /** Called when a tap wants to lock the question; false means the clock got there first (the tap is ignored) */
  onLock?: () => boolean;
}

export default function QuestionCard({
  question,
  questionNumber,
  totalQuestions,
  timeRemaining,
  onAnswer,
  expired = false,
  onLock,
}: QuestionCardProps) {
  const { t } = useTranslation();
  const [selected, setSelected] = useState<number | null>(null);
  const [correct, setCorrect] = useState(false);

  useEffect(() => {
    if (expired) playWrong();
  }, [expired]);

  const handleAnswer = (answer: number) => {
    if (selected !== null || expired) return;
    if (onLock && !onLock()) return;

    const isCorrect = answer === question.correctAnswer;
    setSelected(answer);
    setCorrect(isCorrect);

    if (isCorrect) playCorrect();
    else playWrong();

    setTimeout(() => onAnswer(answer), isCorrect ? 500 : 1200);
  };

  const getButtonStyle = (option: number) => {
    if (selected === null && !expired) {
      return 'bg-white border-2 border-ludiko-blue text-ludiko-text hover:bg-ludiko-blue/10 active:bg-ludiko-blue/20';
    }
    if (option === question.correctAnswer) {
      return 'bg-green-100 border-2 border-green-400 text-green-800 ring-2 ring-green-400';
    }
    if (option === selected && !correct) {
      return 'bg-red-100 border-2 border-red-400 text-red-700';
    }
    return 'bg-gray-50 border-2 border-gray-200 text-gray-300';
  };

  return (
    <div className="card w-full max-w-md mx-auto" role="region" aria-label={t('game.question')}>
      <div className="flex justify-between items-center mb-4">
        <span className="text-sm font-semibold text-gray-500">
          {totalQuestions != null
            ? `${t('game.question')} ${questionNumber}/${totalQuestions}`
            : `#${questionNumber}`}
        </span>
        {timeRemaining != null && (
          <span
            className={`text-sm font-bold px-3 py-1 rounded-full ${
              timeRemaining <= 5
                ? 'bg-red-100 text-red-600'
                : 'bg-gray-100 text-gray-600'
            }`}
            aria-live="polite"
          >
            {timeRemaining}s
          </span>
        )}
      </div>

      <div className="text-center mb-6">
        {question.kind === 'counting' ? (
          <>
            <p className="text-lg font-bold text-ludiko-purple mb-3" aria-live="polite">
              {t('game.howMany')} {question.targetEmoji}?
            </p>
            <div className="flex flex-wrap justify-center gap-1.5 text-4xl" aria-hidden="true">
              {question.emojis?.map((emoji, i) => (
                <span key={i}>{emoji}</span>
              ))}
            </div>
          </>
        ) : question.kind === 'equation' ? (
          <EquationExpression
            question={question}
            className={question.terms && question.terms.length > 3 ? 'text-3xl sm:text-4xl' : 'text-4xl sm:text-5xl'}
          />
        ) : question.kind === 'sequence' ? (
          <>
            <p className="text-lg font-bold text-ludiko-purple mb-3" aria-live="polite">
              {t('game.findMissing')}
            </p>
            <p className="text-4xl font-extrabold text-ludiko-text tracking-wide">
              {question.prompt}
            </p>
          </>
        ) : question.terms && question.ops ? (
          <ExpressionView terms={question.terms} ops={question.ops} />
        ) : (
          <p className="text-5xl font-extrabold text-ludiko-text" aria-live="polite">
            {question.a} {opSymbol(question.operation)} {question.b}
          </p>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3 mb-4">
        {question.options.map((option) => (
          <button
            key={option}
            onClick={() => handleAnswer(option)}
            disabled={selected !== null || expired}
            className={`py-5 rounded-2xl text-2xl font-extrabold transition-all active:scale-95 ${getButtonStyle(option)}`}
            aria-label={String(option)}
          >
            {option}
          </button>
        ))}
      </div>

      {expired && (
        <p className="text-center text-lg font-bold text-red-500" role="status" aria-live="assertive" data-testid="time-expired">
          {t('game.timeUpReveal', { answer: question.correctAnswer })}
        </p>
      )}

      {selected !== null && (
        <p
          className={`text-center text-lg font-bold ${
            correct ? 'text-green-500' : 'text-red-500'
          }`}
          aria-live="assertive"
        >
          {correct ? t('game.correct') : t('game.wrong')}
        </p>
      )}
    </div>
  );
}
