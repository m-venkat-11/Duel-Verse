import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { NumberBlitzState } from '../../types/game';
import type { AuthoritativeRoomState } from '../../types/room';
import { soundService } from '../../services/sound';

interface NumberBlitzViewProps {
  room: AuthoritativeRoomState<NumberBlitzState>;
  playerUid: string;
  onDispatchAction: (type: string, payload: any) => void;
}

const OPTION_THEMES = [
  { bg: 'from-violet-700 to-violet-900', border: 'border-violet-500', shadow: 'shadow-violet-500/30', key: '1' },
  { bg: 'from-cyan-700 to-cyan-900', border: 'border-cyan-500', shadow: 'shadow-cyan-500/30', key: '2' },
  { bg: 'from-amber-600 to-amber-800', border: 'border-amber-500', shadow: 'shadow-amber-500/30', key: '3' },
  { bg: 'from-rose-700 to-rose-900', border: 'border-rose-500', shadow: 'shadow-rose-500/30', key: '4' },
];

export const NumberBlitzView: React.FC<NumberBlitzViewProps> = ({
  room,
  playerUid,
  onDispatchAction
}) => {
  const gameState = room.gameState;
  const totalQuestions = gameState.questions?.length || 30;
  const durationTotal = gameState.timeRemaining || 45;
  const currentIdx = gameState.playerQuestionIndex?.[playerUid] || 0;
  const question = gameState.questions?.[currentIdx];
  const myScore = gameState.playerScores?.[playerUid] || 0;
  const myStreak = gameState.streaks?.[playerUid] || 0;

  const opponent = Object.values(room.players).find((p) => p.uid !== playerUid);
  const opScore = gameState.playerScores?.[opponent?.uid || ''] || 0;
  const opIdx = gameState.playerQuestionIndex?.[opponent?.uid || ''] || 0;

  const [timeLeft, setTimeLeft] = useState(durationTotal);
  const [lastAnswer, setLastAnswer] = useState<{ correct: boolean; idx: number; pts: number } | null>(null);
  const finishSentRef = useRef(false);
  const onDispatchActionRef = useRef(onDispatchAction);
  useEffect(() => {
    onDispatchActionRef.current = onDispatchAction;
  }, [onDispatchAction]);

  // Reset finish flag when fresh round starts
  useEffect(() => {
    finishSentRef.current = false;
  }, [gameState.endTime]);

  // Live countdown timer + authoritative BLITZ_FINISH trigger on clock expiry
  useEffect(() => {
    const updateTime = () => {
      const remaining = Math.max(0, Math.ceil((gameState.endTime - Date.now()) / 1000));
      setTimeLeft(remaining);
      if (remaining <= 0 && !finishSentRef.current && room.status === 'playing') {
        finishSentRef.current = true;
        onDispatchActionRef.current('BLITZ_FINISH', { actingUid: playerUid });
      }
    };
    updateTime();
    const interval = setInterval(updateTime, 200);
    return () => clearInterval(interval);
  }, [gameState.endTime, room.status, playerUid]);

  const handleSelectOption = useCallback(
    (index: number) => {
      if (!question || timeLeft <= 0) return;
      const isCorrect = index === question.correctIndex;
      const pts = isCorrect ? 100 + myStreak * 15 : -30;
      setLastAnswer({ correct: isCorrect, idx: index, pts });
      setTimeout(() => setLastAnswer(null), 450);

      if (isCorrect) soundService.playScore();
      else soundService.playFalseStart();

      onDispatchActionRef.current('BLITZ_ANSWER', { chosenIndex: index });
    },
    [question, timeLeft, myStreak]
  );

  // Desktop keyboard shortcuts (1, 2, 3, 4)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      if (e.key >= '1' && e.key <= '4') {
        e.preventDefault();
        handleSelectOption(parseInt(e.key, 10) - 1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleSelectOption]);

  const timerPercent = Math.max(0, Math.min(100, (timeLeft / durationTotal) * 100));
  const timerColor = timeLeft > 20 ? '#10b981' : timeLeft > 10 ? '#f59e0b' : '#ef4444';

  if (!question) {
    return (
      <div className="w-full max-w-xl mx-auto flex flex-col items-center gap-4 p-6 rounded-3xl bg-slate-900/90 border border-cyan-500/30 shadow-2xl">
        <span className="text-5xl animate-bounce">🏁</span>
        <h3 className="text-2xl font-black font-['Outfit'] text-white">All {totalQuestions} Equations Solved!</h3>
        <div className="flex items-center gap-6 font-mono text-sm">
          <span className="text-amber-400 font-black">YOU: {myScore} pts</span>
          <span className="text-cyan-400 font-black">{opponent?.nickname?.split(' ')[0] || 'RIVAL'}: {opScore} pts</span>
        </div>
        <p className="text-xs text-slate-400 font-mono">
          Waiting for clock ({timeLeft}s) or rival ({opIdx}/{totalQuestions})...
        </p>
        {timeLeft === 0 && (
          <button
            onClick={() => onDispatchActionRef.current('BLITZ_FINISH', { actingUid: playerUid })}
            className="px-5 py-2.5 rounded-xl bg-cyan-500 text-slate-950 font-black text-xs"
          >
            Resolve Winner
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="w-full max-w-3xl mx-auto flex flex-col items-center select-none gap-3.5 px-1">
      {/* HUD: timer + score + rival */}
      <div className="w-full flex items-center gap-2.5">
        <div className="relative w-14 h-14 shrink-0">
          <svg className="w-14 h-14 -rotate-90" viewBox="0 0 56 56">
            <circle cx="28" cy="28" r="24" fill="none" stroke="#1e293b" strokeWidth="5" />
            <circle
              cx="28" cy="28" r="24" fill="none"
              stroke={timerColor} strokeWidth="5"
              strokeDasharray={`${2 * Math.PI * 24}`}
              strokeDashoffset={`${2 * Math.PI * 24 * (1 - timerPercent / 100)}`}
              className="transition-all duration-200"
            />
          </svg>
          <span className={`absolute inset-0 flex items-center justify-center text-sm font-black font-mono ${timeLeft <= 8 ? 'text-rose-400 animate-pulse' : 'text-white'}`}>
            {timeLeft}
          </span>
        </div>

        {/* Score vs rival */}
        <div className="flex-1 glass-card p-2.5 px-4 rounded-2xl flex items-center justify-between border border-white/10">
          <div className="text-center">
            <div className="text-xl font-black font-mono text-amber-400 tabular-nums">{myScore}</div>
            <div className="text-[10px] text-amber-300 font-bold">YOU (Q{Math.min(totalQuestions, currentIdx + 1)})</div>
          </div>
          <div className="text-slate-600 font-black text-xs font-mono">VS</div>
          <div className="text-center">
            <div className="text-xl font-black font-mono text-cyan-400 tabular-nums">{opScore}</div>
            <div className="text-[10px] text-cyan-300 font-bold">
              {opponent?.nickname?.split(' ')[0] || 'RIVAL'} (Q{Math.min(totalQuestions, opIdx + 1)})
            </div>
          </div>
        </div>

        {/* Streak badge */}
        <div className={`shrink-0 flex flex-col items-center px-3 py-1.5 rounded-xl border ${myStreak >= 2 ? 'bg-amber-950/80 border-amber-500/60' : 'bg-slate-900/70 border-slate-800'}`}>
          <span className="text-base">{myStreak >= 2 ? '🔥' : '⚡'}</span>
          <span className={`text-[10px] font-black font-mono ${myStreak >= 2 ? 'text-amber-400' : 'text-slate-400'}`}>{myStreak}x</span>
        </div>
      </div>

      {/* Question Billboard */}
      <div
        className={`w-full rounded-3xl border-2 p-6 text-center shadow-2xl relative overflow-hidden transition-colors duration-150 ${
          lastAnswer
            ? lastAnswer.correct
              ? 'border-emerald-400'
              : 'border-rose-500 animate-shake'
            : 'border-cyan-500/35'
        }`}
        style={{ background: 'linear-gradient(160deg, #030d1a 0%, #051525 100%)', boxShadow: '0 0 30px rgba(6,182,212,0.12)' }}
      >
        <div className="flex items-center justify-between text-[10px] font-black font-mono text-cyan-500/80 tracking-widest mb-2">
          <span>EQUATION {currentIdx + 1} / {totalQuestions}</span>
          {lastAnswer && (
            <span className={lastAnswer.correct ? 'text-emerald-400' : 'text-rose-400'}>
              {lastAnswer.correct ? `+${lastAnswer.pts} PTS!` : '-30 MISS'}
            </span>
          )}
        </div>
        <div className="text-4xl sm:text-5xl font-black font-mono text-white tracking-tight">
          {question.expression} <span className="text-cyan-400">=?</span>
        </div>
        {myStreak >= 2 && (
          <div className="mt-2 text-xs font-bold text-amber-400 font-mono">
            🔥 {myStreak}x Streak Bonus (+{myStreak * 15} extra per solve!)
          </div>
        )}
      </div>

      {/* 4 Answer Options */}
      <div className="grid grid-cols-2 gap-2.5 w-full">
        {question.options.map((opt, i) => {
          const theme = OPTION_THEMES[i % OPTION_THEMES.length];
          const wasJustChosen = lastAnswer?.idx === i;
          return (
            <button
              key={i}
              onClick={() => handleSelectOption(i)}
              className={`relative h-20 rounded-2xl border-2 flex items-center justify-center text-3xl font-black font-mono text-white
                active:scale-90 transition-all duration-100 overflow-hidden select-none touch-manipulation cursor-pointer
                bg-gradient-to-b ${theme.bg} ${theme.border} shadow-lg ${theme.shadow}
                ${wasJustChosen ? 'scale-95 brightness-150' : 'hover:brightness-110 hover:scale-[1.03]'}
              `}
            >
              <div className="absolute top-0 left-0 right-0 h-1/2 bg-white/10 rounded-t-xl pointer-events-none" />
              <span className="absolute top-1.5 left-2.5 text-[10px] font-mono text-white/50">[{theme.key}]</span>
              <span className="relative z-10">{opt}</span>
            </button>
          );
        })}
      </div>

      <p className="text-[11px] text-slate-500 font-mono text-center">
        ⌨️ Desktop: Keys 1–4 • Highest score when timer hits 0 wins!
      </p>
    </div>
  );
};
