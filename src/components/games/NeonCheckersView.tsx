import React, { useEffect, useRef, useState } from 'react';
import type { NeonCheckersState } from '../../types/game';
import type { AuthoritativeRoomState } from '../../types/room';
import { getLegalCheckersMoves } from '../../engine/neonCheckersEngine';
import { CanvasManager, GameLoop, JuiceEngine } from '../../engine/core';
import { soundService } from '../../services/sound';

interface NeonCheckersViewProps {
  room: AuthoritativeRoomState<NeonCheckersState>;
  playerUid: string;
  onDispatchAction: (type: string, payload: any) => void;
}

const COL_LABELS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];

interface HopAnim {
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  color: 'amber' | 'cyan';
  king: boolean;
  progress: number;
  toCell: number;
  captured: number | null;
}

export const NeonCheckersView: React.FC<NeonCheckersViewProps> = ({
  room,
  playerUid,
  onDispatchAction
}) => {
  const gameState = room.gameState;
  const players = Object.values(room.players);
  const opponent = players.find((p) => p.uid !== playerUid);

  const isMyTurn = gameState?.currentTurn === playerUid && !gameState?.isGameOver;
  const isP1Local = playerUid === gameState?.p1Uid;
  const myColor = gameState?.colors?.[playerUid] || (isP1Local ? 'amber' : 'cyan');

  const { moves: legalMoves, isForcedCapture } = getLegalCheckersMoves(
    gameState?.board || [],
    playerUid,
    gameState?.p1Uid || playerUid,
    gameState?.mustContinueFrom ?? null
  );

  const [selectedFrom, setSelectedFrom] = useState<number | null>(gameState?.mustContinueFrom ?? null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const juiceRef = useRef(new JuiceEngine(280));
  const hopAnimRef = useRef<HopAnim | null>(null);
  const hoveredCellRef = useRef<number | null>(null);
  const prevMoveTsRef = useRef<number>(gameState?.lastMove?.ts || 0);

  const gameStateRef = useRef(gameState);
  gameStateRef.current = gameState;
  const selectedFromRef = useRef<number | null>(selectedFrom);
  selectedFromRef.current = selectedFrom;
  const legalMovesRef = useRef(legalMoves);
  legalMovesRef.current = legalMoves;
  const playerUidRef = useRef(playerUid);
  playerUidRef.current = playerUid;
  const isMyTurnRef = useRef(isMyTurn);
  isMyTurnRef.current = isMyTurn;
  const isP1LocalRef = useRef(isP1Local);
  isP1LocalRef.current = isP1Local;
  const onDispatchRef = useRef(onDispatchAction);
  onDispatchRef.current = onDispatchAction;

  const W = 480;
  const H = 480;
  const PAD = 28;
  const AREA = 432;
  const CELL = AREA / 8;

  // Auto-select forced multi-jump piece cleanly
  useEffect(() => {
    if (isMyTurn && gameState?.mustContinueFrom !== null && gameState?.mustContinueFrom !== undefined) {
      setSelectedFrom(gameState.mustContinueFrom);
    } else if (!isMyTurn) {
      setSelectedFrom(null);
    }
  }, [isMyTurn, gameState?.mustContinueFrom]);

  // Animate piece arc hop & capture explosions whenever a move lands
  useEffect(() => {
    const lm = gameState?.lastMove;
    if (lm && lm.ts > prevMoveTsRef.current) {
      prevMoveTsRef.current = lm.ts;
      const toViewRow = (r: number) => (isP1Local ? r : 7 - r);
      const toViewCol = (c: number) => (isP1Local ? c : 7 - c);

      const fR = toViewRow(Math.floor(lm.from / 8));
      const fC = toViewCol(lm.from % 8);
      const tR = toViewRow(Math.floor(lm.to / 8));
      const tC = toViewCol(lm.to % 8);

      const fX = PAD + fC * CELL + CELL / 2;
      const fY = PAD + fR * CELL + CELL / 2;
      const tX = PAD + tC * CELL + CELL / 2;
      const tY = PAD + tR * CELL + CELL / 2;

      const movedPiece = gameState.board[lm.to];
      const movedColor = movedPiece ? gameState.colors?.[movedPiece.owner] || 'amber' : 'amber';

      hopAnimRef.current = {
        fromX: fX,
        fromY: fY,
        toX: tX,
        toY: tY,
        color: movedColor,
        king: Boolean(movedPiece?.king),
        progress: 0,
        toCell: lm.to,
        captured: lm.captured
      };

      const juice = juiceRef.current;
      if (lm.captured !== null) {
        const capR = toViewRow(Math.floor(lm.captured / 8));
        const capC = toViewCol(lm.captured % 8);
        const cx = PAD + capC * CELL + CELL / 2;
        const cy = PAD + capR * CELL + CELL / 2;
        juice.addTrauma(0.38);
        juice.pulseZoom(1.045);
        juice.emitFireball(cx, cy, 0.95);
        juice.emitDebris(cx, cy, 12, movedColor === 'amber' ? '#22d3ee' : '#fbbf24', '#0f172a', 210, 260);
        juice.emitFloatingText(cx, cy - 12, 'CAPTURE!', '#fde047', 18, '#0f172a', 0.9);
        soundService.playImpact(1.3);
      } else {
        soundService.playMove();
      }
    }
  }, [gameState?.lastMove, gameState?.board, gameState?.colors, isP1Local, CELL]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const cm = new CanvasManager(canvas);
    let clock = 0;

    const toBoardIdx = (viewR: number, viewC: number): number => {
      const r = isP1LocalRef.current ? viewR : 7 - viewR;
      const c = isP1LocalRef.current ? viewC : 7 - viewC;
      return r * 8 + c;
    };

    const getCellFromPointer = (e: PointerEvent): number | null => {
      const rect = canvas.getBoundingClientRect();
      const x = ((e.clientX - rect.left) / rect.width) * W;
      const y = ((e.clientY - rect.top) / rect.height) * H;
      const vc = Math.floor((x - PAD) / CELL);
      const vr = Math.floor((y - PAD) / CELL);
      if (vr < 0 || vr >= 8 || vc < 0 || vc >= 8) return null;
      return toBoardIdx(vr, vc);
    };

    const handleMove = (e: PointerEvent) => {
      hoveredCellRef.current = getCellFromPointer(e);
    };
    const handleLeave = () => {
      hoveredCellRef.current = null;
    };
    const handleDown = (e: PointerEvent) => {
      if (!isMyTurnRef.current) return;
      const idx = getCellFromPointer(e);
      if (idx === null) return;

      const moves = legalMovesRef.current;
      const curSel = selectedFromRef.current;

      // 1. Check if clicked destination matches a legal move from selected piece
      if (curSel !== null) {
        const matchedMove = moves.find((m) => m.from === curSel && m.to === idx);
        if (matchedMove) {
          setSelectedFrom(null);
          onDispatchRef.current('CHECKERS_MOVE', { fromIdx: curSel, toIdx: idx });
          return;
        }
      }

      // 2. Otherwise check if clicked square contains one of our pieces that has a legal move
      if (moves.some((m) => m.from === idx)) {
        soundService.playClick();
        setSelectedFrom(idx);
      } else {
        setSelectedFrom(null);
      }
    };

    canvas.addEventListener('pointermove', handleMove);
    canvas.addEventListener('pointerleave', handleLeave);
    canvas.addEventListener('pointerdown', handleDown);

    const drawChecker = (
      ctx: CanvasRenderingContext2D,
      cx: number,
      cy: number,
      r: number,
      color: 'amber' | 'cyan',
      king: boolean,
      scale: number = 1
    ) => {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(scale, scale);

      // 3D Stacked Bevel Base
      ctx.fillStyle = 'rgba(0,0,0,0.6)';
      ctx.beginPath();
      ctx.arc(0, 4.5, r, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = color === 'amber' ? '#92400e' : '#164e63';
      ctx.beginPath();
      ctx.arc(0, 2.5, r, 0, Math.PI * 2);
      ctx.fill();

      const grad = ctx.createRadialGradient(-r * 0.3, -r * 0.35, r * 0.1, 0, 0, r);
      if (color === 'amber') {
        grad.addColorStop(0, '#fef08a');
        grad.addColorStop(0.55, '#f59e0b');
        grad.addColorStop(1, '#b45309');
      } else {
        grad.addColorStop(0, '#e0f2fe');
        grad.addColorStop(0.55, '#06b6d4');
        grad.addColorStop(1, '#0e7490');
      }
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();

      // Concentric Ridged Checker Rings
      ctx.strokeStyle = 'rgba(255,255,255,0.38)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.72, 0, Math.PI * 2);
      ctx.stroke();

      if (king) {
        // Radiant Gold Holographic Crown
        ctx.fillStyle = '#fef08a';
        ctx.shadowColor = '#fde047';
        ctx.shadowBlur = 10;
        ctx.font = '900 17px "Outfit", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('♛', 0, 1);
      }

      ctx.restore();
    };

    const loop = new GameLoop({
      update: (dt) => {
        const cdt = Math.min(0.04, dt);
        clock += cdt;
        juiceRef.current.update(cdt);
        if (hopAnimRef.current) {
          hopAnimRef.current.progress += cdt * 5.2;
          if (hopAnimRef.current.progress >= 1) {
            hopAnimRef.current = null;
          }
        }
      },
      render: () => {
        const gs = gameStateRef.current;
        if (!gs) return;
        const ctx = cm.ctx;
        const scale = cm.width / W;
        const juice = juiceRef.current;

        ctx.save();
        ctx.scale(scale, scale);

        const bg = ctx.createRadialGradient(W / 2, H / 2, 24, W / 2, H / 2, 340);
        bg.addColorStop(0, '#171226');
        bg.addColorStop(1, '#07060f');
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, W, H);

        ctx.translate(juice.offsetX, juice.offsetY);
        ctx.translate(W / 2, H / 2);
        ctx.scale(juice.zoom, juice.zoom);
        ctx.translate(-W / 2, -H / 2);

        // Coordinate Headers
        ctx.fillStyle = 'rgba(148, 163, 184, 0.72)';
        ctx.font = '800 10px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        for (let i = 0; i < 8; i++) {
          const colLabel = COL_LABELS[isP1LocalRef.current ? i : 7 - i];
          const rowLabel = String(isP1LocalRef.current ? 8 - i : i + 1);
          ctx.fillText(colLabel, PAD + i * CELL + CELL / 2, 14);
          ctx.fillText(rowLabel, 14, PAD + i * CELL + CELL / 2);
        }

        // Brass Board Rim
        ctx.strokeStyle = 'rgba(245, 158, 11, 0.5)';
        ctx.lineWidth = 2.6;
        ctx.strokeRect(PAD - 4, PAD - 4, AREA + 8, AREA + 8);

        const curSel = selectedFromRef.current;
        const moves = legalMovesRef.current;
        const playableFromSet = new Set(moves.map((m) => m.from));
        const destMap = new Map(moves.filter((m) => m.from === curSel).map((m) => [m.to, m]));

        // 8x8 Squares
        for (let vr = 0; vr < 8; vr++) {
          for (let vc = 0; vc < 8; vc++) {
            const bIdx = toBoardIdx(vr, vc);
            const br = Math.floor(bIdx / 8);
            const bc = bIdx % 8;
            const isDarkSquare = (br + bc) % 2 === 1;
            const x = PAD + vc * CELL;
            const y = PAD + vr * CELL;

            ctx.fillStyle = isDarkSquare ? '#0f172a' : '#1e293b';
            ctx.fillRect(x, y, CELL, CELL);

            if (isDarkSquare) {
              ctx.strokeStyle = 'rgba(148, 163, 184, 0.1)';
              ctx.lineWidth = 1;
              ctx.strokeRect(x + 1, y + 1, CELL - 2, CELL - 2);
            }

            // Selected square highlight
            if (curSel === bIdx) {
              ctx.fillStyle = 'rgba(245, 158, 11, 0.25)';
              ctx.fillRect(x, y, CELL, CELL);
              ctx.strokeStyle = '#fbbf24';
              ctx.lineWidth = 2.5;
              ctx.strokeRect(x + 2, y + 2, CELL - 4, CELL - 4);
            } else if (isMyTurnRef.current && playableFromSet.has(bIdx) && curSel === null) {
              // Subtle ready glow on pieces with legal moves
              ctx.strokeStyle = 'rgba(56, 189, 248, 0.55)';
              ctx.lineWidth = 1.6;
              ctx.strokeRect(x + 3, y + 3, CELL - 6, CELL - 6);
            }

            // Destination markers for selected piece
            const destMove = destMap.get(bIdx);
            if (isMyTurnRef.current && destMove) {
              const isJump = destMove.capturedIdx !== null;
              const pulse = 12 + Math.sin(clock * 6) * 2;
              ctx.save();
              ctx.fillStyle = isJump ? 'rgba(244, 63, 94, 0.26)' : 'rgba(16, 185, 129, 0.24)';
              ctx.strokeStyle = isJump ? '#fb7185' : '#34d399';
              ctx.lineWidth = 2.2;
              ctx.beginPath();
              ctx.arc(x + CELL / 2, y + CELL / 2, pulse, 0, Math.PI * 2);
              ctx.fill();
              ctx.stroke();

              if (isJump) {
                ctx.fillStyle = '#fef08a';
                ctx.font = '900 9px "Outfit", sans-serif';
                ctx.fillText('JUMP!', x + CELL / 2, y + CELL / 2);
              }
              ctx.restore();
            }
          }
        }

        // Render Checkers
        for (let bIdx = 0; bIdx < 64; bIdx++) {
          const piece = gs.board[bIdx];
          if (!piece) continue;
          if (hopAnimRef.current && hopAnimRef.current.toCell === bIdx) continue; // Drawn by arc anim below

          const br = Math.floor(bIdx / 8);
          const bc = bIdx % 8;
          const vr = isP1LocalRef.current ? br : 7 - br;
          const vc = isP1LocalRef.current ? bc : 7 - bc;
          const cx = PAD + vc * CELL + CELL / 2;
          const cy = PAD + vr * CELL + CELL / 2;
          const pColor = gs.colors?.[piece.owner] || 'amber';
          const isSel = curSel === bIdx;

          drawChecker(ctx, cx, cy, CELL * 0.36, pColor, piece.king, isSel ? 1.1 : 1);
        }

        // In-Flight Parabolic Arc Jump Animation
        if (hopAnimRef.current) {
          const h = hopAnimRef.current;
          const p = Math.min(1, h.progress);
          const cx = h.fromX + (h.toX - h.fromX) * p;
          const cy = h.fromY + (h.toY - h.fromY) * p - Math.sin(p * Math.PI) * 26;
          drawChecker(ctx, cx, cy, CELL * 0.36, h.color, h.king, 1 + Math.sin(p * Math.PI) * 0.18);
        }

        juice.renderParticles(ctx, 1);
        juice.renderFlash(ctx, W, H);
        ctx.restore();
      }
    });

    loop.start();
    return () => {
      loop.stop();
      cm.destroy();
      canvas.removeEventListener('pointermove', handleMove);
      canvas.removeEventListener('pointerleave', handleLeave);
      canvas.removeEventListener('pointerdown', handleDown);
    };
  }, [CELL]);

  const myPieces = gameState?.board?.filter((p) => p?.owner === playerUid).length ?? 0;
  const oppPieces = gameState?.board?.filter((p) => p && p.owner !== playerUid).length ?? 0;

  return (
    <div className="w-full max-w-[540px] mx-auto flex flex-col items-center select-none gap-2 px-1">
      {/* Checkers Tactical Status Strip */}
      <div className="w-full console-bezel rounded-2xl p-3 border border-amber-500/30 flex items-center justify-between gap-2 text-xs sm:text-sm font-bold">
        <div className="flex items-center gap-2">
          <span
            className={`w-4 h-4 rounded-full border border-white/60 ${
              myColor === 'amber' ? 'bg-amber-500' : 'bg-cyan-500'
            }`}
          />
          <span className="text-white">You:</span>
          <span className="font-['Outfit'] font-black text-lg text-amber-300 tabular-nums">{myPieces}</span>
        </div>

        <div
          className={`px-3 py-1 rounded-full text-[11px] font-black uppercase tracking-wide border ${
            gameState?.isGameOver
              ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-300'
              : isMyTurn && isForcedCapture
              ? 'bg-rose-500/25 border-rose-400 text-rose-200 animate-pulse'
              : isMyTurn
              ? 'bg-amber-500/20 border-amber-400/60 text-amber-300'
              : 'bg-cyan-500/20 border-cyan-400/50 text-cyan-300'
          }`}
        >
          {gameState?.isGameOver
            ? 'MATCH COMPLETE'
            : isMyTurn && isForcedCapture
            ? '⚡ MANDATORY JUMP!'
            : isMyTurn
            ? gameState?.mustContinueFrom !== null
              ? 'DOUBLE JUMP CONTINUES!'
              : 'YOUR MOVE'
            : `${opponent?.nickname?.split(' ')[0] || 'CyberBot'} THINKING...`}
        </div>

        <div className="flex items-center gap-2">
          <span className="font-['Outfit'] font-black text-lg text-cyan-300 tabular-nums">{oppPieces}</span>
          <span className="text-white truncate max-w-[85px]">{opponent?.nickname?.split(' ')[0] || 'CyberBot'}</span>
          <span
            className={`w-4 h-4 rounded-full border border-white/60 ${
              myColor === 'amber' ? 'bg-cyan-500' : 'bg-amber-500'
            }`}
          />
        </div>
      </div>

      {/* 8x8 Canvas Arena */}
      <div
        className="rounded-3xl overflow-hidden shadow-[0_24px_65px_rgba(0,0,0,0.9)] border-2 border-amber-500/35 bg-[#07060f] mx-auto cursor-pointer"
        style={{ width: 'min(100%, 58dvh, 480px)', aspectRatio: '1 / 1' }}
      >
        <canvas ref={canvasRef} style={{ touchAction: 'manipulation' }} className="w-full h-full block select-none" />
      </div>

      <p className="text-[11px] font-mono text-slate-400 text-center">
        Tap a glowing piece &rarr; jump diagonally to capture! Reach the far row to unlock a King (♛).
      </p>
    </div>
  );
};
