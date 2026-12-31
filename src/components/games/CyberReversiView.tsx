import React, { useEffect, useRef } from 'react';
import type { CyberReversiState } from '../../types/game';
import type { AuthoritativeRoomState } from '../../types/room';
import { getFlippedDiscsForMove } from '../../engine/cyberReversiEngine';
import { CanvasManager, GameLoop, JuiceEngine } from '../../engine/core';
import { soundService } from '../../services/sound';

interface CyberReversiViewProps {
  room: AuthoritativeRoomState<CyberReversiState>;
  playerUid: string;
  onDispatchAction: (type: string, payload: any) => void;
}

const CORNERS = new Set([0, 7, 56, 63]);
const COL_LABELS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];

interface FlipAnim {
  idx: number;
  fromColor: 'amber' | 'cyan';
  toColor: 'amber' | 'cyan';
  delay: number;
  elapsed: number;
  duration: number;
  sparkDone: boolean;
}

export const CyberReversiView: React.FC<CyberReversiViewProps> = ({
  room,
  playerUid,
  onDispatchAction
}) => {
  const gameState = room.gameState;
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

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const juiceRef = useRef(new JuiceEngine(260));
  const hoveredCellRef = useRef<number | null>(null);
  const flipAnimsRef = useRef<Map<number, FlipAnim>>(new Map());
  const dropAnimsRef = useRef<Map<number, number>>(new Map());
  const prevMoveCountRef = useRef<number>(gameState?.moveCount || 0);

  const gameStateRef = useRef(gameState);
  gameStateRef.current = gameState;
  const playerUidRef = useRef(playerUid);
  playerUidRef.current = playerUid;
  const isMyTurnRef = useRef(isMyTurn);
  isMyTurnRef.current = isMyTurn;
  const onDispatchRef = useRef(onDispatchAction);
  onDispatchRef.current = onDispatchAction;

  const boardLayout = {
    W: 480,
    H: 480,
    PAD_L: 28,
    PAD_T: 28,
    BOARD_SIZE: 432,
    CELL: 54
  };

  // Trigger wave coin flips, sparks & combo juice whenever a move lands
  useEffect(() => {
    const gs = gameState;
    if (!gs) return;
    const mc = gs.moveCount || 0;
    if (mc > prevMoveCountRef.current) {
      prevMoveCountRef.current = mc;
      const juice = juiceRef.current;
      const placedIdx = gs.lastMove;
      const flipped = gs.lastFlipped || [];
      const actorColor = placedIdx !== null ? gs.colors?.[gs.board[placedIdx] || ''] || 'amber' : 'amber';
      const oldColor = actorColor === 'amber' ? 'cyan' : 'amber';

      if (placedIdx !== null) {
        dropAnimsRef.current.set(placedIdx, 0);
        const r = Math.floor(placedIdx / 8);
        const c = placedIdx % 8;
        const px = boardLayout.PAD_L + c * boardLayout.CELL + boardLayout.CELL / 2;
        const py = boardLayout.PAD_T + r * boardLayout.CELL + boardLayout.CELL / 2;

        juice.emitRing(px, py, 44, actorColor === 'amber' ? '#fbbf24' : '#22d3ee', 3.5);
        juice.emitSparks(px, py, 14, '#ffffff', actorColor === 'amber' ? '#f59e0b' : '#06b6d4', 3.5);

        if (CORNERS.has(placedIdx)) {
          juice.pulseZoom(1.06);
          juice.addTrauma(0.45);
          juice.triggerSpeedLines('#fbbf24', 0.6);
          juice.triggerFlash('#fbbf24', 0.22);
          juice.emitFloatingText(px, py - 18, 'CORNER LOCK!!', '#fde047', 22, '#451a03', 1.1);
          soundService.playGoal();
        } else if (flipped.length >= 4) {
          juice.pulseZoom(1.045);
          juice.addTrauma(0.32);
          juice.triggerSpeedLines(actorColor === 'amber' ? '#f59e0b' : '#06b6d4', 0.45);
          juice.emitFloatingText(px, py - 18, `MEGA FLANK +${flipped.length}!`, '#fde047', 20, '#0f172a', 1.0);
          soundService.playVictory();
        } else if (flipped.length >= 2) {
          juice.pulseZoom(1.025);
          juice.emitFloatingText(px, py - 16, `+${flipped.length} FLIP!`, '#fef08a', 16, '#0f172a', 0.85);
          soundService.playScore();
        } else {
          soundService.playMove();
        }

        // Stagger 3D coin flip wave outward by Manhattan distance from placed disc
        flipped.forEach((fi) => {
          const fr = Math.floor(fi / 8);
          const fc = fi % 8;
          const dist = Math.max(Math.abs(fr - r), Math.abs(fc - c));
          flipAnimsRef.current.set(fi, {
            idx: fi,
            fromColor: oldColor,
            toColor: actorColor,
            delay: dist * 0.055,
            elapsed: 0,
            duration: 0.34,
            sparkDone: false
          });
        });
      }

      if (gs.passedTurnNotice) {
        juice.emitFloatingText(240, 240, 'NO MOVES — TURN PASSED!', '#38bdf8', 18, '#020617', 1.35);
        soundService.playNotification();
      }
    } else if (mc === 0) {
      prevMoveCountRef.current = 0;
      flipAnimsRef.current.clear();
      dropAnimsRef.current.clear();
    }
  }, [gameState]);

  // 60 FPS Canvas GameLoop with Tactical Capture Laser Preview & 3D Wave Coin Flips
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const cm = new CanvasManager(canvas);
    const { W, H, PAD_L, PAD_T, BOARD_SIZE, CELL } = boardLayout;
    let clock = 0;

    const getCellAtPointer = (e: PointerEvent): number | null => {
      const rect = canvas.getBoundingClientRect();
      const x = ((e.clientX - rect.left) / rect.width) * W;
      const y = ((e.clientY - rect.top) / rect.height) * H;
      const c = Math.floor((x - PAD_L) / CELL);
      const r = Math.floor((y - PAD_T) / CELL);
      if (r < 0 || r >= 8 || c < 0 || c >= 8) return null;
      return r * 8 + c;
    };

    const handlePointerMove = (e: PointerEvent) => {
      const idx = getCellAtPointer(e);
      hoveredCellRef.current = idx;
    };

    const handlePointerLeave = () => {
      hoveredCellRef.current = null;
    };

    const handlePointerDown = (e: PointerEvent) => {
      const idx = getCellAtPointer(e);
      if (idx === null || !isMyTurnRef.current) return;
      const gs = gameStateRef.current;
      if (!gs?.validMoves?.includes(idx)) return;
      hoveredCellRef.current = null;
      onDispatchRef.current('REVERSI_MOVE', { cellIndex: idx });
    };

    canvas.addEventListener('pointermove', handlePointerMove);
    canvas.addEventListener('pointerleave', handlePointerLeave);
    canvas.addEventListener('pointerdown', handlePointerDown);

    const drawDisc = (
      ctx: CanvasRenderingContext2D,
      cx: number,
      cy: number,
      radius: number,
      color: 'amber' | 'cyan',
      scaleX: number = 1,
      scaleY: number = 1,
      alpha: number = 1
    ) => {
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(cx, cy);
      ctx.scale(scaleX, scaleY);

      // Grounded shadow
      ctx.fillStyle = 'rgba(0,0,0,0.52)';
      ctx.beginPath();
      ctx.arc(0, 3.5, radius, 0, Math.PI * 2);
      ctx.fill();

      // Metallic disc body
      const grad = ctx.createRadialGradient(-radius * 0.3, -radius * 0.35, radius * 0.12, 0, 0, radius);
      if (color === 'amber') {
        grad.addColorStop(0, '#fef9c3');
        grad.addColorStop(0.45, '#f59e0b');
        grad.addColorStop(0.88, '#b45309');
        grad.addColorStop(1, '#78350f');
      } else {
        grad.addColorStop(0, '#e0f2fe');
        grad.addColorStop(0.45, '#06b6d4');
        grad.addColorStop(0.88, '#0e7490');
        grad.addColorStop(1, '#164e63');
      }
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, radius, 0, Math.PI * 2);
      ctx.fill();

      // Engraved inner beveled ring
      ctx.strokeStyle = 'rgba(255,255,255,0.42)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, 0, radius * 0.72, 0, Math.PI * 2);
      ctx.stroke();

      // Glossy reflection crescent
      ctx.fillStyle = 'rgba(255,255,255,0.34)';
      ctx.beginPath();
      ctx.ellipse(-radius * 0.24, -radius * 0.34, radius * 0.36, radius * 0.18, -0.45, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    };

    const loop = new GameLoop({
      update: (dt) => {
        const cdt = Math.min(0.04, dt);
        clock += cdt;
        const juice = juiceRef.current;
        juice.update(cdt);

        dropAnimsRef.current.forEach((elapsed, idx) => {
          const next = elapsed + cdt * 5.2;
          if (next >= 1) dropAnimsRef.current.delete(idx);
          else dropAnimsRef.current.set(idx, next);
        });

        flipAnimsRef.current.forEach((anim, idx) => {
          if (anim.delay > 0) {
            anim.delay -= cdt;
            return;
          }
          anim.elapsed += cdt;
          const p = anim.elapsed / anim.duration;
          if (p >= 0.5 && !anim.sparkDone) {
            anim.sparkDone = true;
            const r = Math.floor(idx / 8);
            const c = idx % 8;
            const cx = PAD_L + c * CELL + CELL / 2;
            const cy = PAD_T + r * CELL + CELL / 2;
            juice.emitSparks(cx, cy, 8, '#ffffff', anim.toColor === 'amber' ? '#fbbf24' : '#38bdf8', 2.4);
          }
          if (p >= 1) {
            flipAnimsRef.current.delete(idx);
          }
        });
      },
      render: () => {
        const gs = gameStateRef.current;
        if (!gs) return;
        const ctx = cm.ctx;
        const scale = cm.width / W;
        const juice = juiceRef.current;

        ctx.save();
        ctx.scale(scale, scale);

        // Deep Tactical Obsidian Dojo Surface
        const bg = ctx.createRadialGradient(W / 2, H / 2, 24, W / 2, H / 2, 340);
        bg.addColorStop(0, '#0a2232');
        bg.addColorStop(0.65, '#06141f');
        bg.addColorStop(1, '#03090f');
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, W, H);

        // Screen shake & punch zoom
        ctx.translate(juice.offsetX, juice.offsetY);
        ctx.translate(W / 2, H / 2);
        ctx.scale(juice.zoom, juice.zoom);
        ctx.translate(-W / 2, -H / 2);

        // Coordinate Headers A-H & 1-8
        ctx.fillStyle = 'rgba(148, 163, 184, 0.72)';
        ctx.font = '800 10px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        for (let i = 0; i < 8; i++) {
          ctx.fillText(COL_LABELS[i], PAD_L + i * CELL + CELL / 2, 14);
          ctx.fillText(String(i + 1), 14, PAD_T + i * CELL + CELL / 2);
        }

        // Outer Metallic Rim Frame around 8x8 Felt
        ctx.fillStyle = '#0f172a';
        ctx.strokeStyle = 'rgba(245, 158, 11, 0.45)';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.roundRect(PAD_L - 6, PAD_T - 6, BOARD_SIZE + 12, BOARD_SIZE + 12, 14);
        ctx.fill();
        ctx.stroke();

        // Check if hovered cell is a valid move -> compute exact victim discs to preview!
        const uid = playerUidRef.current;
        const myCol = gs.colors?.[uid] || 'amber';
        const validSet = new Set(gs.validMoves || []);
        const hovered = isMyTurnRef.current ? hoveredCellRef.current : null;
        const previewVictims =
          hovered !== null && validSet.has(hovered)
            ? getFlippedDiscsForMove(gs.board, hovered, uid)
            : [];
        const previewVictimSet = new Set(previewVictims);

        // Draw 64 Squares
        for (let r = 0; r < 8; r++) {
          for (let c = 0; c < 8; c++) {
            const idx = r * 8 + c;
            const x = PAD_L + c * CELL;
            const y = PAD_T + r * CELL;
            const isCorner = CORNERS.has(idx);
            const isLast = gs.lastMove === idx;
            const isLegal = isMyTurnRef.current && validSet.has(idx);
            const isVict = previewVictimSet.has(idx);

            // Tile Felt Shade (subtle checkerboard depth + corner gold highlight)
            const checker = (r + c) % 2 === 0;
            ctx.fillStyle = isCorner
              ? 'rgba(180, 83, 9, 0.24)'
              : checker
              ? '#0b2d29'
              : '#08221f';
            ctx.beginPath();
            ctx.roundRect(x + 2, y + 2, CELL - 4, CELL - 4, 7);
            ctx.fill();

            ctx.strokeStyle = isCorner
              ? 'rgba(251, 191, 36, 0.45)'
              : isLast
              ? 'rgba(255, 255, 255, 0.72)'
              : isVict
              ? 'rgba(253, 224, 71, 0.9)'
              : 'rgba(16, 185, 129, 0.16)';
            ctx.lineWidth = isLast || isVict ? 2.2 : 1;
            ctx.stroke();

            // Corner Shield Emblem on Empty Corners
            if (isCorner && gs.board[idx] === null) {
              ctx.fillStyle = 'rgba(251, 191, 36, 0.28)';
              ctx.font = '800 9px "Outfit", sans-serif';
              ctx.fillText('★', x + CELL / 2, y + CELL / 2);
            }

            // Legal Move Beacon with Flip Count Preview (+N)
            if (isLegal) {
              const cnt = getFlippedDiscsForMove(gs.board, idx, uid).length;
              const isHov = hovered === idx;
              const pulseR = (isHov ? 18 : 13) + Math.sin(clock * 5 + idx) * 1.6;

              ctx.save();
              ctx.fillStyle = myCol === 'amber' ? 'rgba(245, 158, 11, 0.2)' : 'rgba(6, 182, 212, 0.2)';
              ctx.strokeStyle = myCol === 'amber' ? '#fbbf24' : '#22d3ee';
              ctx.lineWidth = isHov ? 2.4 : 1.5;
              ctx.beginPath();
              ctx.arc(x + CELL / 2, y + CELL / 2, pulseR, 0, Math.PI * 2);
              ctx.fill();
              ctx.stroke();

              ctx.fillStyle = isHov ? '#ffffff' : myCol === 'amber' ? '#fde68a' : '#bae6fd';
              ctx.font = `900 ${isHov ? 12 : 10}px "Outfit", sans-serif`;
              ctx.fillText(`+${cnt}`, x + CELL / 2, y + CELL / 2 + 0.5);
              ctx.restore();
            }
          }
        }

        // Draw Live Capture Laser Lines Connecting Hovered Move -> Every Trapped Rival Disc!
        if (hovered !== null && previewVictims.length > 0) {
          const hr = Math.floor(hovered / 8);
          const hc = hovered % 8;
          const hx = PAD_L + hc * CELL + CELL / 2;
          const hy = PAD_T + hr * CELL + CELL / 2;

          ctx.save();
          ctx.strokeStyle = myCol === 'amber' ? 'rgba(251, 191, 36, 0.72)' : 'rgba(34, 211, 238, 0.72)';
          ctx.lineWidth = 3;
          ctx.setLineDash([5, 4]);
          previewVictims.forEach((vi) => {
            const vr = Math.floor(vi / 8);
            const vc = vi % 8;
            ctx.beginPath();
            ctx.moveTo(hx, hy);
            ctx.lineTo(PAD_L + vc * CELL + CELL / 2, PAD_T + vr * CELL + CELL / 2);
            ctx.stroke();
          });
          ctx.restore();
        }

        // Render All Placed Discs + Animated 3D Wave Coin Flips
        for (let idx = 0; idx < 64; idx++) {
          const owner = gs.board[idx];
          if (!owner) continue;
          const r = Math.floor(idx / 8);
          const c = idx % 8;
          const cx = PAD_L + c * CELL + CELL / 2;
          const cy = PAD_T + r * CELL + CELL / 2;

          const baseColor: 'amber' | 'cyan' = gs.colors?.[owner] || 'amber';
          const dropProg = dropAnimsRef.current.get(idx);
          const flipAnim = flipAnimsRef.current.get(idx);

          let drawCol = baseColor;
          let sx = 1;
          let sy = 1;

          if (dropProg !== undefined) {
            const bounce = 1 + Math.sin(dropProg * Math.PI) * 0.22;
            sx = bounce;
            sy = bounce;
          }

          if (flipAnim) {
            if (flipAnim.delay > 0) {
              // Still waiting for wave front -> render previous color
              drawCol = flipAnim.fromColor;
            } else {
              const p = Math.min(1, flipAnim.elapsed / flipAnim.duration);
              const cosVal = Math.cos(p * Math.PI);
              drawCol = cosVal >= 0 ? flipAnim.fromColor : flipAnim.toColor;
              sx = Math.max(0.08, Math.abs(cosVal));
              sy = 1 + Math.sin(p * Math.PI) * 0.16;
            }
          }

          drawDisc(ctx, cx, cy, CELL * 0.37, drawCol, sx, sy, 1);

          // Highlight target ring on enemy discs about to flip when hovering
          if (previewVictimSet.has(idx)) {
            ctx.save();
            ctx.strokeStyle = '#fde047';
            ctx.lineWidth = 2.5;
            ctx.beginPath();
            ctx.arc(cx, cy, CELL * 0.42 + Math.sin(clock * 12) * 2, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
          }
        }

        // Particles & Flash
        juice.renderParticles(ctx, 1);
        juice.renderFlash(ctx, W, H);
        ctx.restore();
      }
    });

    loop.start();
    return () => {
      loop.stop();
      cm.destroy();
      canvas.removeEventListener('pointermove', handlePointerMove);
      canvas.removeEventListener('pointerleave', handlePointerLeave);
      canvas.removeEventListener('pointerdown', handlePointerDown);
    };
  }, []);

  return (
    <div className="w-full max-w-[660px] mx-auto flex flex-col items-center select-none gap-2 px-0.5">
      {/* Clear Visual Territory Bar */}
      <div className="w-full console-bezel rounded-2xl p-3 border border-white/10 flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2 text-xs sm:text-sm font-bold">
          <div className="flex items-center gap-2">
            <span
              className={`w-4 h-4 rounded-full border border-white/50 shadow ${
                myColor === 'amber'
                  ? 'bg-gradient-to-br from-yellow-300 to-amber-600'
                  : 'bg-gradient-to-br from-cyan-300 to-blue-600'
              }`}
            />
            <span className="text-white truncate max-w-[95px]">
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
              ? 'FINAL SCORE'
              : isMyTurn
              ? `YOUR MOVE • ${(gameState?.validMoves?.length || 0)} MOVES`
              : `${opponent?.nickname?.split(' ')[0] || 'BOT'} THINKING...`}
          </div>

          <div className="flex items-center gap-2">
            <span className="font-['Outfit'] font-black text-lg text-cyan-300 tabular-nums">
              {oppCount}
            </span>
            <span className="text-white truncate max-w-[95px]">
              {p2?.uid === playerUid ? p1?.nickname?.split(' ')[0] : opponent?.nickname?.split(' ')[0] || 'CyberBot'}
            </span>
            <span
              className={`w-4 h-4 rounded-full border border-white/50 shadow ${
                oppColor === 'amber'
                  ? 'bg-gradient-to-br from-yellow-300 to-amber-600'
                  : 'bg-gradient-to-br from-cyan-300 to-blue-600'
              }`}
            />
          </div>
        </div>

        {/* Visual Mini Rule Explainer — Instantly Understandable in 1 Second! */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-300 bg-slate-950/60 px-3 py-1.5 rounded-xl border border-white/5">
          <span className="font-medium">
            Trap enemy discs between two of yours to flip them:
          </span>
          <span className="inline-flex items-center gap-1 font-mono font-bold text-[10px]">
            <span>🟡</span><span>🔵</span><span>🟡</span>
            <span className="text-slate-400 px-0.5">→</span>
            <span>🟡</span><span>🟡</span><span>🟡</span>
          </span>
        </div>

        <div className="w-full h-2 rounded-full bg-slate-950 overflow-hidden border border-white/10 flex">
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

      {/* 60 FPS Canvas Board */}
      <div
        className="rounded-2xl sm:rounded-3xl overflow-hidden shadow-[0_24px_65px_rgba(0,0,0,0.9)] border-2 border-amber-500/35 bg-[#03090f] mx-auto cursor-pointer"
        style={{ width: 'min(98vw, 76dvh, 620px)', aspectRatio: '1 / 1' }}
      >
        <canvas
          ref={canvasRef}
          style={{ touchAction: 'manipulation' }}
          className="w-full h-full block select-none"
        />
      </div>

      <p className="text-[11px] font-mono text-slate-400 text-center">
        Tap any glowing <strong className="text-amber-300">+N</strong> circle (hover shows exact discs you&rsquo;ll flip). Move #{gameState?.moveCount || 0} / 60
      </p>
    </div>
  );
};
