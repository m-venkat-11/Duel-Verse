import React, { useEffect, useRef } from 'react';
import type { LaserBoxesState } from '../../types/game';
import type { AuthoritativeRoomState } from '../../types/room';
import { BOX_COLS, BOX_ROWS, countBoxesCompletedByEdge } from '../../engine/laserBoxesEngine';
import { CanvasManager, GameLoop, JuiceEngine } from '../../engine/core';
import { soundService } from '../../services/sound';

interface LaserBoxesViewProps {
  room: AuthoritativeRoomState<LaserBoxesState>;
  playerUid: string;
  onDispatchAction: (type: string, payload: any) => void;
}

export const LaserBoxesView: React.FC<LaserBoxesViewProps> = ({
  room,
  playerUid,
  onDispatchAction
}) => {
  const gameState = room.gameState;
  const players = Object.values(room.players);
  const opponent = players.find((p) => p.uid !== playerUid);

  const isMyTurn = gameState?.currentTurn === playerUid && !gameState?.isGameOver;
  const myColor = gameState?.colors?.[playerUid] || 'amber';
  const myScore = gameState?.scores?.[playerUid] ?? 0;
  const oppScore = gameState?.scores?.[opponent?.uid || 'bot_rival'] ?? 0;

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const juiceRef = useRef(new JuiceEngine(280));
  const hoverEdgeRef = useRef<{ kind: 'h' | 'v'; index: number } | null>(null);
  const prevMoveTsRef = useRef<number>(gameState?.lastMove?.ts || 0);

  const gameStateRef = useRef(gameState);
  gameStateRef.current = gameState;
  const isMyTurnRef = useRef(isMyTurn);
  isMyTurnRef.current = isMyTurn;
  const playerUidRef = useRef(playerUid);
  playerUidRef.current = playerUid;
  const onDispatchRef = useRef(onDispatchAction);
  onDispatchRef.current = onDispatchAction;

  // Crisp square circuit grid (460x460 internal, works cleanly on both laptop & 390px mobile!)
  const W = 460;
  const H = 460;
  const PAD = 38;
  const STEP = (W - PAD * 2) / BOX_COLS; // 76.8px between dots -> generous tap targets!

  useEffect(() => {
    const lm = gameState?.lastMove;
    if (lm && lm.ts > prevMoveTsRef.current) {
      prevMoveTsRef.current = lm.ts;
      const juice = juiceRef.current;

      const r = lm.kind === 'h' ? Math.floor(lm.index / BOX_COLS) : Math.floor(lm.index / (BOX_COLS + 1));
      const c = lm.kind === 'h' ? lm.index % BOX_COLS : lm.index % (BOX_COLS + 1);
      const ex = PAD + c * STEP + (lm.kind === 'h' ? STEP / 2 : 0);
      const ey = PAD + r * STEP + (lm.kind === 'v' ? STEP / 2 : 0);

      const actColor = gameState?.colors?.[lm.actorUid] || 'amber';
      juice.emitSparks(ex, ey, 10, '#ffffff', actColor === 'amber' ? '#fbbf24' : '#38bdf8', 3);

      if (lm.capturedBoxes.length > 0) {
        lm.capturedBoxes.forEach((bIdx) => {
          const br = Math.floor(bIdx / BOX_COLS);
          const bc = bIdx % BOX_COLS;
          const bx = PAD + bc * STEP + STEP / 2;
          const by = PAD + br * STEP + STEP / 2;
          juice.emitFireball(bx, by, 0.9);
          juice.emitRing(bx, by, 44, actColor === 'amber' ? '#fde047' : '#22d3ee', 3);
        });
        juice.pulseZoom(1.045);
        juice.addTrauma(0.32);
        juice.emitFloatingText(
          ex,
          Math.max(50, ey - 14),
          lm.capturedBoxes.length >= 2 ? `DOUBLE BOX +${lm.capturedBoxes.length}!!` : 'CAPTURED! +TURN',
          '#fde047',
          18,
          '#0f172a',
          0.95
        );
        soundService.playScore();
      } else {
        soundService.playMove();
      }
    }
  }, [gameState?.lastMove, gameState?.colors, STEP]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const cm = new CanvasManager(canvas);
    let clock = 0;

    const findNearestEdge = (e: PointerEvent): { kind: 'h' | 'v'; index: number } | null => {
      const gs = gameStateRef.current;
      if (!gs) return null;
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;
      const x = ((e.clientX - rect.left) / rect.width) * W;
      const y = ((e.clientY - rect.top) / rect.height) * H;

      let best: { kind: 'h' | 'v'; index: number } | null = null;
      let bestDist = 28; // Generous 28px magnetic tap zone for mobile fingers!

      for (let r = 0; r <= BOX_ROWS; r++) {
        for (let c = 0; c < BOX_COLS; c++) {
          const idx = r * BOX_COLS + c;
          if (gs.hEdges[idx] !== null) continue;
          const cx = PAD + c * STEP + STEP / 2;
          const cy = PAD + r * STEP;
          const dx = Math.max(0, Math.abs(x - cx) - STEP * 0.38);
          const dy = Math.abs(y - cy);
          const d = Math.hypot(dx, dy);
          if (d < bestDist) {
            bestDist = d;
            best = { kind: 'h', index: idx };
          }
        }
      }

      for (let r = 0; r < BOX_ROWS; r++) {
        for (let c = 0; c <= BOX_COLS; c++) {
          const idx = r * (BOX_COLS + 1) + c;
          if (gs.vEdges[idx] !== null) continue;
          const cx = PAD + c * STEP;
          const cy = PAD + r * STEP + STEP / 2;
          const dx = Math.abs(x - cx);
          const dy = Math.max(0, Math.abs(y - cy) - STEP * 0.38);
          const d = Math.hypot(dx, dy);
          if (d < bestDist) {
            bestDist = d;
            best = { kind: 'v', index: idx };
          }
        }
      }

      return best;
    };

    const onMove = (e: PointerEvent) => {
      hoverEdgeRef.current = isMyTurnRef.current ? findNearestEdge(e) : null;
    };
    const onLeave = () => {
      hoverEdgeRef.current = null;
    };
    const onDown = (e: PointerEvent) => {
      if (!isMyTurnRef.current) return;
      const edge = findNearestEdge(e);
      if (!edge) return;
      hoverEdgeRef.current = null;
      onDispatchRef.current('BOXES_CLAIM_EDGE', { kind: edge.kind, index: edge.index });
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

        const bg = ctx.createRadialGradient(W / 2, H / 2, 20, W / 2, H / 2, 330);
        bg.addColorStop(0, '#10182b');
        bg.addColorStop(1, '#060913');
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, W, H);

        ctx.translate(juice.offsetX, juice.offsetY);
        ctx.translate(W / 2, H / 2);
        ctx.scale(juice.zoom, juice.zoom);
        ctx.translate(-W / 2, -H / 2);

        // Captured Box Reactor Cores
        for (let r = 0; r < BOX_ROWS; r++) {
          for (let c = 0; c < BOX_COLS; c++) {
            const owner = gs.boxes[r * BOX_COLS + c];
            const bx = PAD + c * STEP + 6;
            const by = PAD + r * STEP + 6;
            const bw = STEP - 12;

            if (owner) {
              const col = gs.colors?.[owner] || 'amber';
              ctx.fillStyle = col === 'amber' ? 'rgba(245, 158, 11, 0.28)' : 'rgba(6, 182, 212, 0.28)';
              ctx.strokeStyle = col === 'amber' ? '#fbbf24' : '#22d3ee';
              ctx.lineWidth = 1.6;
              ctx.beginPath();
              ctx.roundRect(bx, by, bw, bw, 10);
              ctx.fill();
              ctx.stroke();

              ctx.fillStyle = col === 'amber' ? '#fde68a' : '#bae6fd';
              ctx.font = '900 18px "Outfit", sans-serif';
              ctx.textAlign = 'center';
              ctx.textBaseline = 'middle';
              ctx.fillText(owner === playerUidRef.current ? '★' : '◆', bx + bw / 2, by + bw / 2);
            } else {
              ctx.fillStyle = 'rgba(255,255,255,0.025)';
              ctx.beginPath();
              ctx.roundRect(bx, by, bw, bw, 10);
              ctx.fill();
            }
          }
        }

        // Horizontal Edges
        for (let r = 0; r <= BOX_ROWS; r++) {
          for (let c = 0; c < BOX_COLS; c++) {
            const idx = r * BOX_COLS + c;
            const owner = gs.hEdges[idx];
            const x1 = PAD + c * STEP;
            const x2 = PAD + (c + 1) * STEP;
            const y = PAD + r * STEP;
            const isHov = hoverEdgeRef.current?.kind === 'h' && hoverEdgeRef.current.index === idx;

            if (owner) {
              const col = gs.colors?.[owner] || 'amber';
              ctx.save();
              ctx.strokeStyle = col === 'amber' ? '#fbbf24' : '#22d3ee';
              ctx.shadowColor = col === 'amber' ? '#f59e0b' : '#06b6d4';
              ctx.shadowBlur = 10;
              ctx.lineWidth = 5.5;
              ctx.lineCap = 'round';
              ctx.beginPath();
              ctx.moveTo(x1 + 8, y);
              ctx.lineTo(x2 - 8, y);
              ctx.stroke();
              ctx.restore();
            } else {
              const completes = isMyTurnRef.current ? countBoxesCompletedByEdge(gs.hEdges, gs.vEdges, 'h', idx) : 0;
              ctx.save();
              ctx.setLineDash([5, 5]);
              ctx.strokeStyle = isHov
                ? '#ffffff'
                : completes > 0
                ? 'rgba(52, 211, 153, 0.7)'
                : 'rgba(148, 163, 184, 0.25)';
              ctx.lineWidth = isHov ? 5 : completes > 0 ? 3 : 2;
              ctx.beginPath();
              ctx.moveTo(x1 + 9, y);
              ctx.lineTo(x2 - 9, y);
              ctx.stroke();
              ctx.restore();
            }
          }
        }

        // Vertical Edges
        for (let r = 0; r < BOX_ROWS; r++) {
          for (let c = 0; c <= BOX_COLS; c++) {
            const idx = r * (BOX_COLS + 1) + c;
            const owner = gs.vEdges[idx];
            const x = PAD + c * STEP;
            const y1 = PAD + r * STEP;
            const y2 = PAD + (r + 1) * STEP;
            const isHov = hoverEdgeRef.current?.kind === 'v' && hoverEdgeRef.current.index === idx;

            if (owner) {
              const col = gs.colors?.[owner] || 'amber';
              ctx.save();
              ctx.strokeStyle = col === 'amber' ? '#fbbf24' : '#22d3ee';
              ctx.shadowColor = col === 'amber' ? '#f59e0b' : '#06b6d4';
              ctx.shadowBlur = 10;
              ctx.lineWidth = 5.5;
              ctx.lineCap = 'round';
              ctx.beginPath();
              ctx.moveTo(x, y1 + 8);
              ctx.lineTo(x, y2 - 8);
              ctx.stroke();
              ctx.restore();
            } else {
              const completes = isMyTurnRef.current ? countBoxesCompletedByEdge(gs.hEdges, gs.vEdges, 'v', idx) : 0;
              ctx.save();
              ctx.setLineDash([5, 5]);
              ctx.strokeStyle = isHov
                ? '#ffffff'
                : completes > 0
                ? 'rgba(52, 211, 153, 0.7)'
                : 'rgba(148, 163, 184, 0.25)';
              ctx.lineWidth = isHov ? 5 : completes > 0 ? 3 : 2;
              ctx.beginPath();
              ctx.moveTo(x, y1 + 9);
              ctx.lineTo(x, y2 - 9);
              ctx.stroke();
              ctx.restore();
            }
          }
        }

        // Circuit Nodes (6x6 Glowing Junction Dots)
        for (let r = 0; r <= BOX_ROWS; r++) {
          for (let c = 0; c <= BOX_COLS; c++) {
            const x = PAD + c * STEP;
            const y = PAD + r * STEP;
            ctx.fillStyle = '#0f172a';
            ctx.strokeStyle = '#94a3b8';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(x, y, 5.5, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();

            ctx.fillStyle = '#f8fafc';
            ctx.beginPath();
            ctx.arc(x, y, 2.2, 0, Math.PI * 2);
            ctx.fill();
          }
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
  }, [STEP]);

  return (
    <div className="w-full max-w-[660px] mx-auto flex flex-col items-center select-none gap-2 px-0.5">
      <div className="w-full console-bezel rounded-2xl p-3 border border-cyan-500/30 flex items-center justify-between gap-2 text-xs sm:text-sm font-bold">
        <div className="flex items-center gap-2">
          <span className={`w-4 h-4 rounded-md ${myColor === 'amber' ? 'bg-amber-500' : 'bg-cyan-500'}`} />
          <span className="text-white">You:</span>
          <span className="font-['Outfit'] font-black text-lg text-amber-300 tabular-nums">{myScore}</span>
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
            ? 'GRID LOCKED'
            : isMyTurn
            ? gameState?.bonusTurn
              ? '★ BONUS TURN — CONNECT EDGE!'
              : 'YOUR MOVE • TAP AN EDGE'
            : `${opponent?.nickname?.split(' ')[0] || 'CyberBot'} CONNECTING...`}
        </div>

        <div className="flex items-center gap-2">
          <span className="font-['Outfit'] font-black text-lg text-cyan-300 tabular-nums">{oppScore}</span>
          <span className="text-white truncate max-w-[85px]">{opponent?.nickname?.split(' ')[0] || 'CyberBot'}</span>
          <span className={`w-4 h-4 rounded-md ${myColor === 'amber' ? 'bg-cyan-500' : 'bg-amber-500'}`} />
        </div>
      </div>

      <div
        className="rounded-2xl sm:rounded-3xl overflow-hidden shadow-[0_24px_65px_rgba(0,0,0,0.9)] border-2 border-cyan-500/35 bg-[#060913] mx-auto cursor-pointer"
        style={{ width: 'min(98vw, 76dvh, 620px)', aspectRatio: '1 / 1' }}
      >
        <canvas ref={canvasRef} style={{ touchAction: 'manipulation' }} className="w-full h-full block select-none" />
      </div>

      <p className="text-[11px] font-mono text-slate-400 text-center">
        Connect two dots with a laser beam! Complete the 4th side of any box to score +1 and earn an extra turn.
      </p>
    </div>
  );
};
