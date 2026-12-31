import React, { useEffect } from 'react';
import confetti from 'canvas-confetti';
import { RefreshCw, Grid, Home } from 'lucide-react';
import { soundService } from '../services/sound';
import type { AuthoritativeRoomState } from '../types/room';

interface RematchModalProps {
  room: AuthoritativeRoomState;
  playerUid: string;
  onVoteRematch: () => void;
  onSwitchGame: () => void;
  onReturnToLobby: () => void;
}

export const RematchModal: React.FC<RematchModalProps> = ({
  room,
  playerUid,
  onVoteRematch,
  onSwitchGame,
  onReturnToLobby
}) => {
  const isMatchEnd = room.status === 'match_end';
  const isRoundEnd = room.status === 'round_end';

  const winnerUid = isMatchEnd ? room.matchWinnerUid : room.roundWinnerUid;
  const isDraw = winnerUid === 'draw';
  const isWinner = winnerUid === playerUid;
  const winnerPlayer = winnerUid && winnerUid !== 'draw' ? room.players[winnerUid] : null;

  const playersList = Object.values(room.players);
  const p1 = playersList[0];
  const p2 = playersList[1];

  const hasVotedRematch = Boolean(room.rematchVotes[playerUid]);
  const totalRematchVotes = Object.values(room.rematchVotes).filter(Boolean).length;

  useEffect(() => {
    if (!isMatchEnd && !isRoundEnd) return;
    if (isMatchEnd) {
      if (isWinner) {
        soundService.playVictory();
        confetti({ particleCount: 130, spread: 85, origin: { y: 0.58 } });
      } else if (isDraw) {
        soundService.playDraw();
      } else {
        soundService.playDefeat();
      }
    } else if (isRoundEnd) {
      if (isWinner) soundService.playScore();
      else if (isDraw) soundService.playDraw();
    }
  }, [isMatchEnd, isRoundEnd, isWinner, isDraw]);

  if (!isMatchEnd && !isRoundEnd) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/82 backdrop-blur-md animate-fade-in">
      <div className="console-bezel max-w-md w-full p-6 sm:p-7 text-center relative border-2 border-white/15 shadow-2xl overflow-hidden rounded-3xl animate-slam-in">
        {/* Rotating Victory Sunburst Rays behind Trophy */}
        <div
          className={`-top-28 left-1/2 -translate-x-1/2 w-80 h-80 rounded-full absolute pointer-events-none animate-spin-slow opacity-45 ${
            isWinner ? '' : 'opacity-20'
          }`}
          style={{
            background: isWinner
              ? 'repeating-conic-gradient(from 0deg, rgba(251,191,36,0.35) 0deg 15deg, transparent 15deg 30deg)'
              : isDraw
              ? 'repeating-conic-gradient(from 0deg, rgba(34,211,238,0.28) 0deg 15deg, transparent 15deg 30deg)'
              : 'repeating-conic-gradient(from 0deg, rgba(244,63,94,0.25) 0deg 15deg, transparent 15deg 30deg)'
          }}
        />

        {/* Podium Emblem */}
        <div className="relative inline-block mb-3 z-10">
          <div
            className={`w-24 h-24 rounded-3xl flex items-center justify-center text-5xl border-4 shadow-2xl mx-auto ${
              isWinner
                ? 'bg-gradient-to-br from-amber-400 to-orange-600 border-yellow-200 shadow-amber-500/40'
                : isDraw
                ? 'bg-gradient-to-br from-cyan-500 to-blue-700 border-cyan-200 shadow-cyan-500/30'
                : 'bg-gradient-to-br from-slate-800 to-rose-950 border-rose-400/50'
            }`}
          >
            {isWinner ? '🏆' : isDraw ? '🤝' : '⚔️'}
          </div>
        </div>

        {/* Result Banner */}
        <h2 className="relative z-10 text-2xl sm:text-3xl font-black font-['Outfit'] tracking-tight">
          {isMatchEnd ? (
            isWinner ? (
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-yellow-200 via-amber-400 to-orange-400">
                VICTORY!
              </span>
            ) : isDraw ? (
              <span className="text-cyan-300">DRAW MATCH!</span>
            ) : (
              <span className="text-white">
                {winnerPlayer?.nickname || 'OPPONENT'} WINS!
              </span>
            )
          ) : isWinner ? (
            <span className="text-amber-300">ROUND WON!</span>
          ) : isDraw ? (
            <span className="text-cyan-300">ROUND DRAW!</span>
          ) : (
            <span className="text-rose-400">ROUND LOST!</span>
          )}
        </h2>

        {/* Head-to-head Final Podium Score Cards */}
        <div className="relative z-10 grid grid-cols-2 gap-2.5 my-5">
          {p1 && (
            <div className="p-3 rounded-2xl bg-slate-900/90 border border-amber-400/35 flex items-center justify-between">
              <div className="flex items-center gap-2 min-w-0">
                <span className="text-2xl">{p1.avatarId}</span>
                <span className="text-xs font-bold text-amber-200 truncate">
                  {p1.uid === playerUid ? 'You' : p1.nickname.split(' ')[0]}
                </span>
              </div>
              <span className="text-xl font-black font-['Outfit'] text-amber-300 tabular-nums">
                {room.scores[p1.uid] ?? 0}
              </span>
            </div>
          )}

          {p2 && (
            <div className="p-3 rounded-2xl bg-slate-900/90 border border-cyan-400/35 flex items-center justify-between">
              <div className="flex items-center gap-2 min-w-0">
                <span className="text-2xl">{p2.avatarId}</span>
                <span className="text-xs font-bold text-cyan-200 truncate">
                  {p2.uid === playerUid ? 'You' : p2.nickname.split(' ')[0]}
                </span>
              </div>
              <span className="text-xl font-black font-['Outfit'] text-cyan-300 tabular-nums">
                {room.scores[p2.uid] ?? 0}
              </span>
            </div>
          )}
        </div>

        {/* Actions */}
        <div className="relative z-10 space-y-2.5">
          <button
            onClick={() => {
              soundService.playClick();
              onVoteRematch();
            }}
            disabled={hasVotedRematch}
            className={`w-full py-3.5 px-4 rounded-2xl font-black font-['Outfit'] flex items-center justify-center gap-2 transition text-base cursor-pointer ${
              hasVotedRematch
                ? 'bg-emerald-950/70 border border-emerald-400/50 text-emerald-300 cursor-default'
                : 'btn-arcade btn-arcade-cyan text-slate-950'
            }`}
          >
            <RefreshCw className={`w-4 h-4 ${hasVotedRematch ? 'animate-spin' : ''}`} />
            <span>
              {hasVotedRematch
                ? `Rematch Ready (${totalRematchVotes}/2)`
                : `Play Again (${totalRematchVotes}/2)`}
            </span>
          </button>

          <button
            onClick={() => {
              soundService.playClick();
              onSwitchGame();
            }}
            className="w-full py-3 px-4 rounded-2xl bg-slate-800/90 border border-white/10 text-white font-bold font-['Outfit'] hover:border-cyan-400/50 transition flex items-center justify-center gap-2 text-sm cursor-pointer"
          >
            <Grid className="w-4 h-4 text-cyan-400" />
            <span>Switch Game</span>
          </button>

          <button
            onClick={() => {
              soundService.playClick();
              onReturnToLobby();
            }}
            className="w-full py-2 px-4 text-slate-400 hover:text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer"
          >
            <Home className="w-3.5 h-3.5" />
            <span>Back to Games</span>
          </button>
        </div>
      </div>
    </div>
  );
};
