import React from 'react';
import type { MemoryMatchState } from '../../types/game';
import type { AuthoritativeRoomState } from '../../types/room';
import { soundService } from '../../services/sound';

interface MemoryMatchViewProps {
  room: AuthoritativeRoomState<MemoryMatchState>;
  playerUid: string;
  onDispatchAction: (type: string, payload: any) => void;
}

export const MemoryMatchView: React.FC<MemoryMatchViewProps> = ({
  room,
  playerUid,
  onDispatchAction
}) => {
  const gameState = room.gameState;
  const myFlips = gameState.playerFlips?.[playerUid] || [];
  const myScore = gameState.scores?.[playerUid] || 0;

  const opponent = Object.values(room.players).find(p => p.uid !== playerUid);
  const opFlips = gameState.playerFlips?.[opponent?.uid || 'bot_rival'] || [];
  const opScore = gameState.scores?.[opponent?.uid || ''] || 0;
  const totalPairs = Math.floor((gameState.cards?.length || 0) / 2);
  const totalMatched = gameState.cards?.filter(c => c.isMatched).length || 0;

  const handleCardClick = (index: number) => {
    const card = gameState.cards?.[index];
    if (!card) return;
    if (card.isMatched || myFlips.includes(index) || myFlips.length >= 2) return;
    soundService.playMove();
    onDispatchAction('MEMORY_FLIP', { cardIndex: index });
  };

  const matchedByMe = myScore;
  const matchedByOp = opScore;

  return (
    <div className="w-full max-w-[540px] mx-auto flex flex-col items-center select-none gap-2.5 px-1">
      {/* Compact Pairs HUD */}
      <div className="w-full flex items-center gap-3 px-4 py-2 rounded-2xl bg-slate-900/90 border border-slate-700/60 shadow-lg">
        <div className="flex-1 text-center">
          <div className="text-2xl font-black font-mono text-amber-400">{matchedByMe}</div>
          <div className="text-[10px] text-amber-300 font-bold">YOUR PAIRS</div>
        </div>

        <div className="flex flex-col items-center">
          <div className="text-[10px] font-black font-mono text-slate-300">
            {totalMatched / 2} / {totalPairs} MATCHED
          </div>
          <div className="w-28 h-2 mt-1 bg-slate-800 rounded-full overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-violet-500 to-cyan-400 rounded-full transition-all"
              style={{ width: `${(totalMatched / (gameState.cards?.length || 1)) * 100}%` }}
            />
          </div>
        </div>

        <div className="flex-1 text-center">
          <div className="text-2xl font-black font-mono text-cyan-400">{matchedByOp}</div>
          <div className="text-[10px] text-cyan-300 font-bold">{opponent?.nickname?.split(' ')[0] || 'CYBERBOT'}</div>
        </div>
      </div>

      {/* 4×4 Card Grid (Big tactile cards on laptop!) */}
      <div
        className="mx-auto rounded-3xl p-3 sm:p-4 grid grid-cols-4 gap-2.5 sm:gap-3 shadow-2xl"
        style={{
          width: 'min(100%, 58dvh, 490px)',
          background: 'linear-gradient(160deg, #0f0a1e 0%, #1a1033 50%, #0d0818 100%)',
          border: '2px solid rgba(139,92,246,0.35)',
          boxShadow: '0 0 45px rgba(139,92,246,0.18), 0 24px 65px rgba(0,0,0,0.75)',
          aspectRatio: '1 / 1',
        }}
      >
        {gameState.cards?.map((card, idx) => {
          const isFlipped = myFlips.includes(idx);
          const isOpPeeking = !isFlipped && opFlips.includes(idx);
          const isMatched = card.isMatched;
          const matchedByPlayer = card.matchedBy === playerUid;

          return (
            <button
              key={card.id || idx}
              onClick={() => handleCardClick(idx)}
              disabled={isMatched || isFlipped || myFlips.length >= 2}
              className={`
                rounded-2xl aspect-square flex items-center justify-center text-3xl sm:text-4xl select-none transition-all duration-200 relative overflow-hidden touch-manipulation shadow-md
                ${isMatched
                  ? matchedByPlayer
                    ? 'bg-amber-500/20 border-2 border-amber-400 shadow-md shadow-amber-500/20 scale-95'
                    : 'bg-rose-500/20 border-2 border-rose-400 opacity-50 scale-95'
                  : isFlipped
                  ? 'bg-gradient-to-br from-violet-600 to-indigo-800 border-2 border-cyan-400 shadow-xl shadow-violet-500/40 scale-105 z-10'
                  : isOpPeeking
                  ? 'bg-cyan-950/70 border-2 border-dashed border-cyan-400 shadow-lg shadow-cyan-500/30 animate-pulse'
                  : 'bg-slate-800/90 hover:bg-slate-700/90 border-2 border-slate-700 active:scale-95 cursor-pointer shadow-inner'
                }
              `}
            >
              {isMatched || isFlipped ? (
                <span className={isMatched || isFlipped ? 'animate-pop-in' : ''}>{card.icon}</span>
              ) : isOpPeeking ? (
                <span className="text-cyan-300 text-2xl animate-bounce">👁️</span>
              ) : (
                <span className="text-slate-600 text-2xl">🛡️</span>
              )}
              {/* Shine on flipped */}
              {isFlipped && !isMatched && (
                <div className="absolute top-0 left-0 w-full h-1/2 bg-white/15 rounded-t-xl" />
              )}
            </button>
          );
        })}
      </div>

      <p className="text-[11px] text-slate-500 font-medium text-center">
        Find matching pairs faster than your rival! Flip 2 cards at a time.
      </p>
    </div>
  );
};
