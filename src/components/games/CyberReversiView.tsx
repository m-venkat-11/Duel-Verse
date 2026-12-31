import React, { useState, useEffect, useRef } from 'react';
import type { CyberReversiState } from '../../types/game';
import type { AuthoritativeRoomState } from '../../types/room';
import { getFlippedDiscsForMove } from '../../engine/cyberReversiEngine';
import { soundService } from '../../services/sound';

interface CyberReversiViewProps {
  room: AuthoritativeRoomState<CyberReversiState>;
  playerUid: string;
  onDispatchAction: (type: string, payload: any) => void;
}

const CORNERS = new Set([0, 7, 56, 63]);
const COL_LABELS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];

export const CyberReversiView: React.FC<CyberReversiViewProps> = ({
  room,
  playerUid,
  onDispatchAction
}) => {
  const gameState = room.gameState;
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [comboText, setComboText] = useState<string | null>(null);
  const prevMoveCountRef = useRef<number>(gameState?.moveCount || 0);

  const players = Object.values(room.players);
  const p1 = players[0];
  const p2 = players[1];
  const opponent = players.find((p) => p.uid !== playerUid);

  const isMyTurn = gameState?.currentTurn === playerUid && !gameState?.isGameOver;
  const myColor = gameState?.colors?.[playerUid] || 'amber';
  const oppColor = myColor === 'amber' ? 'cyan' : 'amber';

  const myCount = gameState?.counts?.[playerUid] ?? 2;
  const oppCount = gameState?.counts?.[opponent?.uid || 'bot_rival'] ?? 2;
  const totalDiscs = Math.max(1, myCount + oppCount);
  const myPct = Math.round((myCount / totalDiscs) * 100);

  const validSet = new Set(gameState?.validMoves || []);
  const lastFlippedSet = new Set(gameState?.lastFlipped || []);

  // Combo & cascade flip feedback on each completed move
  useEffect(() => {
    const mc = gameState?.moveCount || 0;
    if (mc > prevMoveCountRef.current) {
      prevMoveCountRef.current = mc;
      const flippedLen = gameState?.lastFlipped?.length || 0;
      const lastMove = gameState?.lastMove;
      if (lastMove !== null && CORNERS.has(lastMove)) {
        setComboText('CORNER LOCK!!');
        soundService.playGoal();
      } else if (flippedLen >= 5) {
        setComboText(`MEGA FLANK +${flippedLen}!`);
        soundService.playVictory();
      } else if (flippedLen >= 3) {
        setComboText(`COMBO +${flippedLen}`);
        soundService.playScore();
      } else {
        setComboText(null);
      }

      if (gameState?.passedTurnNotice) {
        setComboText('NO LEGAL MOVES — TURN PASSED!');
      }

      const t = window.setTimeout(() => setComboText(null), 1600);
      return () => window.clearTimeout(t);
    }
    prevMoveCountRef.current = mc;
  }, [gameState?.moveCount, gameState?.lastFlipped?.length, gameState?.lastMove, gameState?.passedTurnNotice]);

  const handleCellClick = (idx: number) => {
    if (!isMyTurn || !validSet.has(idx)) return;
    soundService.playMove();
    setHoveredIdx(null);
    onDispatchAction('REVERSI_MOVE', { cellIndex: idx });
  };

  const previewFlipCount =
    isMyTurn && hoveredIdx !== null && validSet.has(hoveredIdx)
      ? getFlippedDiscsForMove(gameState.board, hoveredIdx, playerUid).length
      : 0;

  return (
    <div className="w-full max-w-[600px] mx-auto flex flex-col items-center select-none gap-2.5 px-1">
      {/* Turn & Territory Balance Console */}
      <div className="w-full console-bezel rounded-2xl p-3 sm:p-3.5 border border-white/10 flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2 text-xs sm:text-sm font-bold">
          <div className="flex items-center gap-2">
            <span
              className={`w-4 h-4 rounded-full border border-white/40 shadow-md ${
                myColor === 'amber'
                  ? 'bg-gradient-to-br from-yellow-300 to-amber-600'
                  : 'bg-gradient-to-br from-cyan-300 to-blue-600'
              }`}
            />
            <span className="text-white truncate max-w-[110px]">
              {p1?.uid === playerUid ? 'You' : p1?.nickname?.split(' ')[0] || 'You'}
            </span>
            <span className="font-['Outfit'] font-black text-lg text-amber-300 tabular-nums">
              {myCount}
            </span>
          </div>

          <div
            className={`px-3 py-1 rounded-full text-[11px] font-black tracking-wide uppercase border ${
              gameState?.isGameOver
                ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-300'
                : isMyTurn
                ? 'bg-amber-500/20 border-amber-400/60 text-amber-300 animate-pulse'
                : 'bg-cyan-500/20 border-cyan-400/50 text-cyan-300'
            }`}
          >
            {gameState?.isGameOver
              ? 'MATCH COMPLETE'
              : isMyTurn
              ? `YOUR MOVE • ${(gameState?.validMoves?.length || 0)} OPTIONS`
              : `${opponent?.nickname?.split(' ')[0] || 'RIVAL'} THINKING...`}
          </div>

          <div className="flex items-center gap-2">
            <span className="font-['Outfit'] font-black text-lg text-cyan-300 tabular-nums">
              {oppCount}
            </span>
            <span className="text-white truncate max-w-[110px]">
              {p2?.uid === playerUid ? p1?.nickname?.split(' ')[0] : opponent?.nickname?.split(' ')[0] || 'CyberBot'}
            </span>
            <span
              className={`w-4 h-4 rounded-full border border-white/40 shadow-md ${
                oppColor === 'amber'
                  ? 'bg-gradient-to-br from-yellow-300 to-amber-600'
                  : 'bg-gradient-to-br from-cyan-300 to-blue-600'
              }`}
            />
          </div>
        </div>

        {/* Territory Tug Bar */}
        <div className="w-full h-2.5 rounded-full bg-slate-950 overflow-hidden border border-white/10 flex">
          <div
            className={`h-full transition-all duration-300 ${
              myColor === 'amber'
                ? 'bg-gradient-to-r from-amber-500 to-yellow-400'
                : 'bg-gradient-to-r from-cyan-500 to-blue-500'
            }`}
            style={{ width: `${myPct}%` }}
          />
          <div
            className={`h-full transition-all duration-300 flex-1 ${
              oppColor === 'cyan'
                ? 'bg-gradient-to-r from-cyan-500 to-blue-600'
                : 'bg-gradient-to-r from-amber-500 to-orange-600'
            }`}
          />
        </div>
      </div>

      {/* 8x8 Obsidian Strategic Board */}
      <div
        className="w-full relative rounded-3xl p-2.5 sm:p-3.5 border-2 border-amber-500/35 shadow-2xl"
        style={{
          width: 'min(100%, 58dvh, 520px)',
          background: 'linear-gradient(160deg, #06131c 0%, #091d2b 50%, #040d14 100%)',
          boxShadow: '0 0 50px rgba(245, 158, 11, 0.14), 0 24px 65px rgba(0, 0, 0, 0.8)'
        }}
      >
        {/* Column Coordinate Letters */}
        <div className="grid grid-cols-8 gap-1 sm:gap-1.5 mb-1 px-0.5 text-center text-[9px] font-mono font-bold text-slate-500">
          {COL_LABELS.map((lbl) => (
            <span key={lbl}>{lbl}</span>
          ))}
        </div>

        <div className="grid grid-cols-8 gap-1 sm:gap-1.5 aspect-square relative">
          {gameState.board.map((cellOwner, idx) => {
            const isValid = isMyTurn && validSet.has(idx);
            const isCorner = CORNERS.has(idx);
            const isLastPlaced = gameState.lastMove === idx;
            const isJustFlipped = lastFlippedSet.has(idx);
            const cellColor = cellOwner ? gameState.colors?.[cellOwner] : null;
            const flipCount = isValid ? getFlippedDiscsForMove(gameState.board, idx, playerUid).length : 0;
            const isHovered = hoveredIdx === idx;

            return (
              <button
                key={idx}
                type="button"
                disabled={!isValid}
                onClick={() => handleCellClick(idx)}
                onMouseEnter={() => isValid && setHoveredIdx(idx)}
                onMouseLeave={() => hoveredIdx === idx && setHoveredIdx(null)}
                className={`relative aspect-square w-full rounded-lg sm:rounded-xl flex items-center justify-center transition-all duration-150 select-none ${
                  isCorner
                    ? 'bg-emerald-950/65 border border-amber-400/35'
                    : 'bg-emerald-950/35 border border-emerald-500/15'
                } ${
                  isValid
                    ? 'cursor-pointer hover:bg-emerald-800/50 hover:border-amber-400/80 hover:scale-[1.03]'
                    : 'cursor-default'
                } ${isLastPlaced ? 'ring-2 ring-white/80' : ''}`}
              >
                {/* Legal Move Tactical Beacon */}
                {cellOwner === null && isValid && (
                  <div
                    className={`flex items-center justify-center rounded-full transition-all ${
                      isHovered
                        ? 'w-7 h-7 sm:w-8 sm:h-8 bg-amber-400/30 border-2 border-amber-300 text-[10px] font-black text-amber-200 scale-110'
                        : 'w-3 h-3 sm:w-3.5 sm:h-3.5 bg-amber-400/40 border border-amber-300/70 animate-pulse'
                    }`}
                  >
                    {isHovered ? `+${flipCount}` : null}
                  </div>
                )}

                {/* 3D Metallic Game Disc */}
                {cellOwner !== null && (
                  <div
                    className={`w-[82%] h-[82%] rounded-full relative transition-all duration-300 ${
                      isJustFlipped ? 'animate-pop-in ring-2 ring-white/60' : ''
                    } ${isLastPlaced ? 'scale-105' : ''}`}
                    style={{
                      background:
                        cellColor === 'amber'
                          ? 'radial-gradient(circle at 30% 25%, #fef08a 0%, #f59e0b 48%, #92400e 100%)'
                          : 'radial-gradient(circle at 30% 25%, #e0f2fe 0%, #06b6d4 48%, #0e7490 100%)',
                      boxShadow:
                        cellColor === 'amber'
                          ? '0 4px 10px rgba(0,0,0,0.65), inset 0 2px 4px rgba(255,255,255,0.55), 0 0 12px rgba(245,158,11,0.35)'
                          : '0 4px 10px rgba(0,0,0,0.65), inset 0 2px 4px rgba(255,255,255,0.55), 0 0 12px rgba(6,182,212,0.35)',
                      transitionDelay: isJustFlipped ? `${(idx % 8) * 30}ms` : '0ms'
                    }}
                  >
                    <div className="absolute top-[14%] left-[18%] w-[36%] h-[22%] rounded-full bg-white/40 pointer-events-none" />
                  </div>
                )}
              </button>
            );
          })}

          {/* Combo / Corner / Pass Floating Callout */}
          {comboText && (
            <div className="pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 flex justify-center z-20 animate-slam-in">
              <span className="px-4 py-1.5 rounded-full bg-slate-950/92 border-2 border-amber-400 text-amber-300 font-['Outfit'] font-black text-sm sm:text-base shadow-2xl">
                {comboText}
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Footer Hint Bar */}
      <div className="flex items-center justify-between w-full max-w-[520px] px-2 text-[11px] font-mono text-slate-400">
        <span>Move #{gameState?.moveCount || 0} / 60</span>
        <span>
          {previewFlipCount > 0
            ? `Flips +${previewFlipCount} disc${previewFlipCount > 1 ? 's' : ''}`
            : 'Tip: Lock down corners (A1, H1, A8, H8) first!'}
        </span>
      </div>
    </div>
  );
};
