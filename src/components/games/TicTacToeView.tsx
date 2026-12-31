import React, { useState } from 'react';
import type { TicTacToeState } from '../../types/game';
import type { AuthoritativeRoomState } from '../../types/room';
import { soundService } from '../../services/sound';
import { RefreshCw } from 'lucide-react';

interface TicTacToeViewProps {
  room: AuthoritativeRoomState<TicTacToeState>;
  playerUid: string;
  onDispatchAction: (type: string, payload: any) => void;
}

export const TicTacToeView: React.FC<TicTacToeViewProps> = ({
  room,
  playerUid,
  onDispatchAction
}) => {
  const gameState = room.gameState;
  const isMyTurn = gameState.currentTurn === playerUid;
  const [shakingCell, setShakingCell] = useState<number | null>(null);
  const [lastTapped, setLastTapped] = useState<number | null>(null);

  const players = Object.values(room.players);
  const opponent = players.find(p => p.uid !== playerUid);
  const opponentUid = opponent?.uid || 'bot_rival';
  const mySymbol = gameState.symbols?.[playerUid] || 'X';
  const opSymbol = mySymbol === 'X' ? 'O' : 'X';

  const myHistory = gameState.history?.[playerUid] || [];
  const opHistory = gameState.history?.[opponentUid] || [];

  const myOldestCell = myHistory.length >= 3 ? myHistory[0] : null;
  const opOldestCell = opHistory.length >= 3 ? opHistory[0] : null;

  const handleCellClick = (index: number) => {
    if (!isMyTurn || gameState.board[index] !== null || gameState.winningLine !== null) {
      soundService.playFalseStart();
      setShakingCell(index);
      setTimeout(() => setShakingCell(null), 350);
      return;
    }
    soundService.playMove();
    if (navigator.vibrate) navigator.vibrate(25);
    setLastTapped(index);
    onDispatchAction('TICTACTOE_MOVE', { cellIndex: index });
  };

  const getCellOwner = (val: string | null) => {
    if (!val) return null;
    return gameState.symbols?.[val] || 'X';
  };

  const isWinner = gameState.winningLine !== null && gameState.board[gameState.winningLine[0]] === playerUid;

  // Status message
  let statusMsg = '';
  let statusClass = 'text-slate-400 border-slate-700 bg-slate-900/80';
  if (gameState.winningLine !== null) {
    statusMsg = isWinner ? '🎉 YOU CLAIMED 3-IN-A-ROW!' : '💥 RIVAL CLAIMED 3-IN-A-ROW!';
    statusClass = isWinner ? 'text-emerald-300 border-emerald-500 bg-emerald-950/80' : 'text-rose-300 border-rose-500 bg-rose-950/80';
  } else if (isMyTurn) {
    if (myHistory.length >= 3) {
      statusMsg = 'YOUR TURN — 4TH MOVE REMOVES BLINKING MARK!';
      statusClass = 'text-amber-300 border-amber-500/80 bg-amber-950/70 animate-pulse';
    } else {
      statusMsg = `YOUR TURN — PLACE MARK (${myHistory.length + 1}/3)`;
      statusClass = 'text-amber-300 border-amber-500/60 bg-amber-950/60';
    }
  } else {
    statusMsg = `RIVAL'S TURN (${opSymbol})...`;
    statusClass = 'text-slate-400 border-slate-700 bg-slate-900/80';
  }

  return (
    <div className="w-full max-w-xl mx-auto flex flex-col items-center select-none gap-2.5 px-1">
      {/* Clear Moving-3 Rule Pill */}
      <div className="flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-violet-600/20 text-violet-200 border border-violet-500/40 text-xs font-medium">
        <RefreshCw className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
        <span>Max 3 marks each — 4th removes oldest!</span>
      </div>

      {/* Status Pill */}
      <div className={`w-full px-4 py-2 rounded-2xl border-2 flex items-center justify-center gap-2 text-xs sm:text-sm font-black font-mono tracking-wider shadow-lg transition-all duration-200 ${statusClass}`}>
        {isMyTurn && !gameState.winningLine && (
          <span className="w-2 h-2 rounded-full bg-amber-400 animate-ping shrink-0" />
        )}
        <span className="text-center">{statusMsg}</span>
      </div>

      {/* Quick Player Slots */}
      <div className="w-full flex items-center justify-between px-3 py-1.5 rounded-2xl bg-slate-900/80 border border-slate-800 text-xs font-bold">
        <div className="flex items-center gap-2">
          <span className="text-amber-400 text-lg font-black leading-none">✕</span>
          <span className="text-slate-200">You ({mySymbol})</span>
          <div className="flex items-center gap-0.5">
            {[0, 1, 2].map((slot) => (
              <div
                key={slot}
                className={`w-2.5 h-1.5 rounded-full transition-all ${
                  slot < myHistory.length
                    ? 'bg-amber-400 shadow-[0_0_6px_#f59e0b]'
                    : 'bg-slate-800'
                }`}
              />
            ))}
          </div>
        </div>

        <span className="text-slate-600 font-black">VS</span>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-0.5">
            {[0, 1, 2].map((slot) => (
              <div
                key={slot}
                className={`w-2.5 h-1.5 rounded-full transition-all ${
                  slot < opHistory.length
                    ? 'bg-cyan-400 shadow-[0_0_6px_#06b6d4]'
                    : 'bg-slate-800'
                }`}
              />
            ))}
          </div>
          <span className="text-slate-300 truncate max-w-[90px]">{opponent?.nickname || 'CyberBot'} ({opSymbol})</span>
          <span className="text-cyan-400 text-lg font-black leading-none">○</span>
        </div>
      </div>

      {/* 3×3 Grid (Commands laptop viewport cleanly!) */}
      <div
        className="mx-auto p-3.5 sm:p-5 rounded-3xl bg-gradient-to-br from-slate-900 via-slate-900 to-slate-950 border-2 border-violet-500/40 shadow-2xl grid grid-cols-3 gap-3 sm:gap-4 relative"
        style={{
          width: 'min(100%, 72dvh, 470px)',
          aspectRatio: '1 / 1',
          boxShadow: '0 0 50px rgba(139,92,246,0.22), 0 24px 65px rgba(0,0,0,0.75)'
        }}
      >
        {gameState.board.map((cellValue, idx) => {
          const owner = getCellOwner(cellValue);
          const isWinningCell = gameState.winningLine?.includes(idx);
          const isShaking = shakingCell === idx;
          const justPlaced = lastTapped === idx;

          // Check if this mark is the oldest mark slated to disappear
          const isMyOldest = myOldestCell === idx;
          const isOpOldest = opOldestCell === idx;

          return (
            <button
              key={idx}
              onClick={() => handleCellClick(idx)}
              disabled={cellValue !== null || !isMyTurn || gameState.winningLine !== null}
              className={`rounded-2xl sm:rounded-3xl flex items-center justify-center relative transition-all duration-150 select-none shadow-lg
                ${isShaking ? 'animate-shake' : ''}
                ${isWinningCell
                  ? 'bg-emerald-500/30 border-2 border-emerald-400 shadow-xl shadow-emerald-500/50 scale-105 z-10'
                  : cellValue !== null
                  ? isMyOldest && isMyTurn
                    ? 'bg-amber-950/40 border-2 border-dashed border-amber-400/90 animate-pulse'
                    : isOpOldest && !isMyTurn
                    ? 'bg-cyan-950/40 border-2 border-dashed border-cyan-400/90 animate-pulse'
                    : 'bg-slate-800/95 border border-slate-700/80'
                  : isMyTurn
                  ? 'bg-slate-800/70 hover:bg-violet-900/50 border-2 border-slate-700 hover:border-violet-400 active:scale-95 cursor-pointer shadow-inner'
                  : 'bg-slate-900/60 border border-slate-800/60 cursor-not-allowed'
                }
              `}
            >
              {/* Oldest Mark Recycle Indicator Badge */}
              {isMyOldest && isMyTurn && (
                <div className="absolute top-1.5 right-1.5 px-1.5 py-0.5 rounded-full bg-amber-500/30 text-amber-300 border border-amber-400/50 text-[9px] font-mono font-bold animate-ping">
                  OUT
                </div>
              )}

              {owner === 'X' ? (
                <svg
                  className={`w-16 h-16 sm:w-20 sm:h-20 text-amber-400 drop-shadow-[0_0_18px_rgba(245,158,11,0.9)] transition-opacity duration-200 ${
                    isMyOldest && isMyTurn ? 'opacity-50' : 'opacity-100'
                  } ${justPlaced ? 'animate-pop-in' : ''}`}
                  viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round"
                >
                  <line x1="18" y1="6" x2="6" y2="18" />
                  <line x1="6" y1="6" x2="18" y2="18" />
                </svg>
              ) : owner === 'O' ? (
                <svg
                  className={`w-16 h-16 sm:w-20 sm:h-20 text-cyan-400 drop-shadow-[0_0_18px_rgba(6,182,212,0.9)] transition-opacity duration-200 ${
                    isOpOldest && !isMyTurn ? 'opacity-50' : 'opacity-100'
                  } ${justPlaced ? 'animate-pop-in' : ''}`}
                  viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.2"
                >
                  <circle cx="12" cy="12" r="8" />
                </svg>
              ) : (
                <div className={`w-8 h-8 rounded-full border-2 transition-all ${isMyTurn ? 'border-slate-700 hover:border-violet-500 opacity-40' : 'opacity-0'}`} />
              )}
            </button>
          );
        })}

        {/* Glowing Winning Strike Laser Line */}
        {gameState.winningLine && gameState.winningLine.length >= 2 && (() => {
          const first = gameState.winningLine[0];
          const last = gameState.winningLine[gameState.winningLine.length - 1];
          const x1 = (first % 3) * 33.333 + 16.666;
          const y1 = Math.floor(first / 3) * 33.333 + 16.666;
          const x2 = (last % 3) * 33.333 + 16.666;
          const y2 = Math.floor(last / 3) * 33.333 + 16.666;
          return (
            <svg
              viewBox="0 0 100 100"
              className="pointer-events-none absolute inset-0 w-full h-full z-20 animate-fade-in"
            >
              <line
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                stroke="#10b981"
                strokeWidth="4.2"
                strokeLinecap="round"
                style={{ filter: 'drop-shadow(0 0 6px #10b981)' }}
              />
              <line
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                stroke="#ffffff"
                strokeWidth="1.6"
                strokeLinecap="round"
              />
            </svg>
          );
        })()}
      </div>

      <p className="text-xs text-slate-400 font-medium font-mono text-center">
        Each player gets 3 marks. The 4th mark recycles your oldest mark.
      </p>
    </div>
  );
};
