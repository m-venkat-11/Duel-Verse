import React, { useEffect, useRef } from 'react';
import type { GomokuState } from '../../types/game';
import type { AuthoritativeRoomState } from '../../types/room';
import { CanvasManager, GameLoop, JuiceEngine } from '../../engine/core';
import { soundService } from '../../services/sound';

interface GomokuViewProps {
  room: AuthoritativeRoomState<GomokuState>;
  playerUid: string;
  onDispatchAction: (type: string, payload: any) => void;
}

const STAR_POINTS = new Set([
  2 * 11 + 2,
  2 * 11 + 8,
  5 * 11 + 5,
  8 * 11 + 2,
  8 * 11 + 8
]);

export const GomokuView: React.FC<GomokuViewProps> = ({
  room,
  playerUid,
  onDispatchAction
}) => {
  const gameState = room.gameState;
  const N = gameState?.size || 11;
  const players = Object.values(room.players);
  const opponent = players.find((p) => p.uid !== playerUid);

  const isMyTurn = gameState?.currentTurn === playerUid && !gameState?.isGameOver;
  const myColor = gameState?.colors?.[playerUid] || 'amber';

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const juiceRef = useRef(new JuiceEngine(280));
  const hoverCellRef = useRef<number | null>(null);
  const prevMovesRef = useRef<number>(gameState?.moveCount || 0);

  const gameStateRef = useRef(gameState);
  gameStateRef.current = gameState;
  const isMyTurnRef = useRef(isMyTurn);
  isMyTurnRef.current = isMyTurn;
  const playerUidRef = useRef(playerUid);
  playerUidRef.current = playerUid;
  const onDispatchRef = useRef(onDispatchAction);
  onDispatchRef.current = onDispatchAction;

  const W = 480;
  const H = 480;
  const PAD = 28;
  const STEP = (W - PAD * 2) / (N - 1);

  useEffect(() => {
    const mc = gameState?.moveCount || 0;
    if (mc > prevMovesRef.current && gameState?.lastMove !== null && gameState?.lastMove !== undefined) {
      prevMovesRef.current = mc;
      const r = Math.floor(gameState.lastMove / N);
      const c = gameState.lastMove % N;
      const px = PAD + c * STEP;
      const py = PAD + r * STEP;
      const juice = juiceRef.current;
      const owner = gameState.board[gameState.lastMove];
      const col = owner ? gameState.colors?.[owner] || 'amber' : 'amber';

      juice.emitRing(px, py, 26, col === 'amber' ? '#fbbf24' : '#22d3ee', 2.5);
      juice.emitSparks(px, py, 10, '#ffffff', col === 'amber' ? '#f59e0b' : '#06b6d4', 2.5);

      if (gameState.winningLine) {
        soundService.playVictory();
        juice.pulseZoom(1.06);
        juice.addTrauma(0.5);
        juice.triggerSpeedLines('#10b981', 0.7);
        juice.emitFireball(px, py, 1.2);
        juice.emitFloatingText(240, 240, 'FIVE IN A ROW!!', '#fde047', 24, '#022c22', 1.2);
      } else {
        soundService.playMove();
      }
    } else if (mc === 0) {
      prevMovesRef.current = 0;
    }
  }, [gameState?.moveCount, gameState?.lastMove, gameState?.winningLine, gameState?.board, gameState?.colors, N, STEP]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const cm = new CanvasManager(canvas);
    let clock = 0;

    const getCellAtPointer = (e: PointerEvent): number | null => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;
      const x = ((e.clientX - rect.left) / rect.width) * W;
      const y = ((e.clientY - rect.top) / rect.height) * H;
      const c = Math.round((x - PAD) / STEP);
      const r = Math.round((y - PAD) / STEP);
      if (r < 0 || r >= N || c < 0 || c >= N) return null;
      return r * N + c;
    };

    const onMove = (e: PointerEvent) => {
      hoverCellRef.current = isMyTurnRef.current ? getCellAtPointer(e) : null;
    };
    const onLeave = () => {
      hoverCellRef.current = null;
    };
    const onDown = (e: PointerEvent) => {
      if (!isMyTurnRef.current) return;
      const idx = getCellAtPointer(e);
      if (idx === null) return;
      const gs = gameStateRef.current;
      if (gs?.board?.[idx] !== null) return;
      hoverCellRef.current = null;
      onDispatchRef.current('GOMOKU_PLACE', { cellIndex: idx });
    };

    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerleave', onLeave);
    canvas.addEventListener('pointerdown', onDown);

    const loop = new GameLoop({
      update: (dt) => {
        const cdt = Math.min(0.04, dt);
        clock += cdt;
        juiceRef.current.update(cdt);
      },
      render: () => {
        const gs = gameStateRef.current;
        if (!gs) return;
        const ctx = cm.ctx;
        const scale = cm.width / W;
        const juice = juiceRef.current;

        ctx.save();
        ctx.scale(scale, scale);

        const bg = ctx.createRadialGradient(W / 2, H / 2, 20, W / 2, H / 2, 340);
        bg.addColorStop(0, '#161b2e');
        bg.addColorStop(1, '#070a14');
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, W, H);

        ctx.translate(juice.offsetX, juice.offsetY);
        ctx.translate(W / 2, H / 2);
        ctx.scale(juice.zoom, juice.zoom);
        ctx.translate(-W / 2, -H / 2);

        // Obsidian & Gold Star Board Surface
        ctx.fillStyle = '#0e1624';
        ctx.strokeStyle = 'rgba(245, 158, 11, 0.42)';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.roundRect(12, 12, W - 24, H - 24, 18);
        ctx.fill();
        ctx.stroke();

        // 11x11 Intersection Lines
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
        ctx.lineWidth = 1.1;
        for (let i = 0; i < N; i++) {
          const pos = PAD + i * STEP;
          ctx.beginPath();
          ctx.moveTo(PAD, pos); ctx.lineTo(W - PAD, pos);
          ctx.moveTo(pos, PAD); ctx.lineTo(pos, H - PAD);
          ctx.stroke();
        }

        // Hoshi Star Points
        STAR_POINTS.forEach((spIdx) => {
          const r = Math.floor(spIdx / N);
          const c = spIdx % N;
          ctx.fillStyle = 'rgba(251, 191, 36, 0.5)';
          ctx.beginPath();
          ctx.arc(PAD + c * STEP, PAD + r * STEP, 3.5, 0, Math.PI * 2);
          ctx.fill();
        });

        // Ghost Hover Stone
        if (isMyTurnRef.current && hoverCellRef.current !== null && gs.board[hoverCellRef.current] === null) {
          const r = Math.floor(hoverCellRef.current / N);
          const c = hoverCellRef.current % N;
          const col = gs.colors?.[playerUidRef.current] || 'amber';
          ctx.save();
          ctx.globalAlpha = 0.45 + Math.sin(clock * 6) * 0.12;
          ctx.fillStyle = col === 'amber' ? '#f59e0b' : '#06b6d4';
          ctx.beginPath();
          ctx.arc(PAD + c * STEP, PAD + r * STEP, STEP * 0.36, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }

        const winSet = new Set(gs.winningLine || []);

        // Render Crystal Stones
        for (let idx = 0; idx < N * N; idx++) {
          const owner = gs.board[idx];
          if (!owner) continue;
          const r = Math.floor(idx / N);
          const c = idx % N;
          const cx = PAD + c * STEP;
          const cy = PAD + r * STEP;
          const col = gs.colors?.[owner] || 'amber';
          const rad = STEP * 0.38;

          ctx.save();
          ctx.fillStyle = 'rgba(0,0,0,0.55)';
          ctx.beginPath();
          ctx.arc(cx + 1.5, cy + 3, rad, 0, Math.PI * 2);
          ctx.fill();

          const grad = ctx.createRadialGradient(cx - rad * 0.3, cy - rad * 0.35, rad * 0.1, cx, cy, rad);
          if (col === 'amber') {
            grad.addColorStop(0, '#fef9c3');
            grad.addColorStop(0.5, '#f59e0b');
            grad.addColorStop(1, '#78350f');
          } else {
            grad.addColorStop(0, '#e0f2fe');
            grad.addColorStop(0.5, '#06b6d4');
            grad.addColorStop(1, '#164e63');
          }
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(cx, cy, rad, 0, Math.PI * 2);
          ctx.fill();

          if (gs.lastMove === idx) {
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(cx, cy, rad + 2.5, 0, Math.PI * 2);
            ctx.stroke();
          }

          if (winSet.has(idx)) {
            ctx.strokeStyle = '#34d399';
            ctx.lineWidth = 2.6;
            ctx.beginPath();
            ctx.arc(cx, cy, rad + 4, 0, Math.PI * 2);
            ctx.stroke();
          }
          ctx.restore();
        }

        // Winning 5-in-a-Row Laser Beam
        if (gs.winningLine && gs.winningLine.length >= 5) {
          const fIdx = gs.winningLine[0];
          const lIdx = gs.winningLine[gs.winningLine.length - 1];
          const fx = PAD + (fIdx % N) * STEP;
          const fy = PAD + Math.floor(fIdx / N) * STEP;
          const lx = PAD + (lIdx % N) * STEP;
          const ly = PAD + Math.floor(lIdx / N) * STEP;
          ctx.save();
          ctx.strokeStyle = '#10b981';
          ctx.shadowColor = '#34d399';
          ctx.shadowBlur = 14;
          ctx.lineWidth = 5;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(fx, fy);
          ctx.lineTo(lx, ly);
          ctx.stroke();
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 2;
          ctx.stroke();
          ctx.restore();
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
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerleave', onLeave);
      canvas.removeEventListener('pointerdown', onDown);
    };
  }, [N, STEP]);

  return (
    <div className="w-full max-w-[660px] mx-auto flex flex-col items-center select-none gap-2 px-0.5">
      <div className="w-full console-bezel rounded-2xl p-3 border border-white/10 flex items-center justify-between gap-2 text-xs sm:text-sm font-bold">
        <div className="flex items-center gap-2">
          <span className={`w-4 h-4 rounded-full border border-white/50 ${myColor === 'amber' ? 'bg-amber-500' : 'bg-cyan-500'}`} />
          <span className="text-white">You</span>
        </div>

        <div
          className={`px-3 py-1 rounded-full text-[11px] font-black uppercase tracking-wide border ${
            gameState?.isGameOver
              ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-300'
              : isMyTurn
              ? 'bg-amber-500/20 border-amber-400/60 text-amber-300 animate-pulse'
              : 'bg-cyan-500/20 border-cyan-400/50 text-cyan-300'
          }`}
        >
          {gameState?.isGameOver
            ? 'LINE COMPLETE!'
            : isMyTurn
            ? 'YOUR MOVE • CONNECT 5'
            : `${opponent?.nickname?.split(' ')[0] || 'CyberBot'} THINKING...`}
        </div>

        <div className="flex items-center gap-2">
          <span className="text-white truncate max-w-[90px]">{opponent?.nickname?.split(' ')[0] || 'CyberBot'}</span>
          <span className={`w-4 h-4 rounded-full border border-white/50 ${myColor === 'amber' ? 'bg-cyan-500' : 'bg-amber-500'}`} />
        </div>
      </div>

      <div
        className="rounded-2xl sm:rounded-3xl overflow-hidden shadow-[0_24px_65px_rgba(0,0,0,0.9)] border-2 border-amber-500/35 bg-[#070a14] mx-auto cursor-pointer"
        style={{ width: 'min(98vw, 76dvh, 620px)', aspectRatio: '1 / 1' }}
      >
        <canvas ref={canvasRef} style={{ touchAction: 'manipulation' }} className="w-full h-full block select-none" />
      </div>

      <p className="text-[11px] font-mono text-slate-400 text-center">
        Align 5 stones in any row, column, or diagonal! Block rival lines of 3 and 4.
      </p>
    </div>
  );
};
