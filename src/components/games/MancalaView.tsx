import React, { useEffect, useRef } from 'react';
import type { MancalaState } from '../../types/game';
import type { AuthoritativeRoomState } from '../../types/room';
import { P1_STORE, P2_STORE, previewMancalaLanding } from '../../engine/mancalaEngine';
import { CanvasManager, GameLoop, JuiceEngine } from '../../engine/core';
import { soundService } from '../../services/sound';

interface MancalaViewProps {
  room: AuthoritativeRoomState<MancalaState>;
  playerUid: string;
  onDispatchAction: (type: string, payload: any) => void;
}

const GEM_PALETTE = ['#f43f5e', '#f59e0b', '#10b981', '#06b6d4', '#a855f7', '#fde047'];

export const MancalaView: React.FC<MancalaViewProps> = ({
  room,
  playerUid,
  onDispatchAction
}) => {
  const gameState = room.gameState;
  const players = Object.values(room.players);
  const opponent = players.find((p) => p.uid !== playerUid);

  const isMyTurn = gameState?.currentTurn === playerUid && !gameState?.isGameOver;
  const isP1Local = playerUid === gameState?.p1Uid;

  const myStoreIdx = isP1Local ? P1_STORE : P2_STORE;
  const oppStoreIdx = isP1Local ? P2_STORE : P1_STORE;
  const myStoreScore = gameState?.pits?.[myStoreIdx] ?? 0;
  const oppStoreScore = gameState?.pits?.[oppStoreIdx] ?? 0;

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const juiceRef = useRef(new JuiceEngine(280));
  const hoveredPitRef = useRef<number | null>(null);
  const prevSowTsRef = useRef<number>(gameState?.lastSowing?.ts || 0);

  const gameStateRef = useRef(gameState);
  gameStateRef.current = gameState;
  const isMyTurnRef = useRef(isMyTurn);
  isMyTurnRef.current = isMyTurn;
  const isP1LocalRef = useRef(isP1Local);
  isP1LocalRef.current = isP1Local;
  const playerUidRef = useRef(playerUid);
  playerUidRef.current = playerUid;
  const onDispatchRef = useRef(onDispatchAction);
  onDispatchRef.current = onDispatchAction;

  // Widescreen Handcrafted Obsidian-Walnut Board Geometry (680 x 330)
  const W = 680;
  const H = 330;

  // Compute screen coordinates for physical pit index (0..13) oriented so local player ALWAYS owns Bottom Row + Right Store!
  const getPitScreenRect = (physIdx: number): { cx: number; cy: number; rx: number; ry: number } => {
    // Map to local perspective: local player always owns logical slots 0..5 (bottom L->R) + logical 6 (Right Store)
    const p1Perspective = isP1LocalRef.current;
    const myStart = p1Perspective ? 0 : 7;
    const oppStart = p1Perspective ? 7 : 0;

    if (physIdx === (p1Perspective ? P1_STORE : P2_STORE)) {
      return { cx: W - 64, cy: H / 2, rx: 40, ry: 120 };
    }
    if (physIdx === (p1Perspective ? P2_STORE : P1_STORE)) {
      return { cx: 64, cy: H / 2, rx: 40, ry: 120 };
    }
    if (physIdx >= myStart && physIdx < myStart + 6) {
      const col = physIdx - myStart; // 0..5 left to right
      return { cx: 148 + col * 76, cy: 230, rx: 32, ry: 36 };
    }
    const col = 5 - (physIdx - oppStart); // Top row goes Right -> Left (5..0) counter-clockwise
    return { cx: 148 + col * 76, cy: 100, rx: 32, ry: 36 };
  };

  // Trigger sequential crystal chime + sparks + store celebration on every sow
  useEffect(() => {
    const sow = gameState?.lastSowing;
    if (sow && sow.ts > prevSowTsRef.current) {
      prevSowTsRef.current = sow.ts;
      const juice = juiceRef.current;

      sow.path.forEach((pitIdx, step) => {
        const pos = getPitScreenRect(pitIdx);
        juice.emitSparks(pos.cx, pos.cy, 4, '#fde047', '#38bdf8', 2.2);
        if (step === sow.path.length - 1) {
          juice.emitRing(pos.cx, pos.cy, 42, '#fbbf24', 2.5);
        }
      });

      if (sow.captured > 0) {
        const storeIdx = sow.actorUid === gameState?.p1Uid ? P1_STORE : P2_STORE;
        const spos = getPitScreenRect(storeIdx);
        soundService.playGoal();
        juice.pulseZoom(1.045);
        juice.addTrauma(0.35);
        juice.emitFireball(spos.cx, spos.cy, 0.9);
        juice.emitFloatingText(W / 2, H / 2, `CAPTURED +${sow.captured}!`, '#fde047', 24, '#451a03', 1.1);
      } else if (sow.bonusTurn) {
        soundService.playScore();
        juice.pulseZoom(1.025);
        juice.emitFloatingText(W / 2, H / 2, '★ BONUS TURN! ★', '#38bdf8', 22, '#020617', 1.0);
      } else {
        soundService.playMove();
      }
    }
  }, [gameState?.lastSowing]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const cm = new CanvasManager(canvas);
    let clock = 0;

    const getPlayablePitAtPointer = (e: PointerEvent): number | null => {
      const gs = gameStateRef.current;
      if (!gs) return null;
      const rect = canvas.getBoundingClientRect();
      const x = ((e.clientX - rect.left) / rect.width) * W;
      const y = ((e.clientY - rect.top) / rect.height) * H;
      const start = isP1LocalRef.current ? 0 : 7;

      for (let i = start; i < start + 6; i++) {
        if ((gs.pits?.[i] || 0) <= 0) continue;
        const p = getPitScreenRect(i);
        if (Math.hypot((x - p.cx) / p.rx, (y - p.cy) / p.ry) <= 1.08) {
          return i;
        }
      }
      return null;
    };

    const onMove = (e: PointerEvent) => {
      hoveredPitRef.current = isMyTurnRef.current ? getPlayablePitAtPointer(e) : null;
    };
    const onLeave = () => {
      hoveredPitRef.current = null;
    };
    const onDown = (e: PointerEvent) => {
      if (!isMyTurnRef.current) return;
      const pit = getPlayablePitAtPointer(e);
      if (pit === null) return;
      hoveredPitRef.current = null;
      onDispatchRef.current('MANCALA_SOW', { pitIndex: pit });
    };

    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerleave', onLeave);
    canvas.addEventListener('pointerdown', onDown);

    const drawGemCluster = (
      ctx: CanvasRenderingContext2D,
      cx: number,
      cy: number,
      count: number,
      pitSeed: number,
      spreadR: number
    ) => {
      const drawN = Math.min(18, count);
      for (let i = 0; i < drawN; i++) {
        const angle = i * 2.39996 + pitSeed * 1.1; // Golden angle packing!
        const dist = drawN === 1 ? 0 : Math.sqrt((i + 0.5) / drawN) * spreadR;
        const gx = cx + Math.cos(angle) * dist;
        const gy = cy + Math.sin(angle) * dist;
        const col = GEM_PALETTE[(i + pitSeed * 3) % GEM_PALETTE.length];

        ctx.save();
        ctx.fillStyle = 'rgba(0,0,0,0.45)';
        ctx.beginPath();
        ctx.arc(gx + 1, gy + 2, 5.5, 0, Math.PI * 2);
        ctx.fill();

        const gGrad = ctx.createRadialGradient(gx - 2, gy - 2, 1, gx, gy, 5.5);
        gGrad.addColorStop(0, '#ffffff');
        gGrad.addColorStop(0.45, col);
        gGrad.addColorStop(1, '#0f172a');
        ctx.fillStyle = gGrad;
        ctx.beginPath();
        ctx.arc(gx, gy, 5.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    };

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

        ctx.fillStyle = '#070a12';
        ctx.fillRect(0, 0, W, H);

        ctx.translate(juice.offsetX, juice.offsetY);
        ctx.translate(W / 2, H / 2);
        ctx.scale(juice.zoom, juice.zoom);
        ctx.translate(-W / 2, -H / 2);

        // Sculpted Obsidian-Walnut Mancala Case
        const boardGrad = ctx.createLinearGradient(10, 12, W - 10, H - 12);
        boardGrad.addColorStop(0, '#2d1810');
        boardGrad.addColorStop(0.5, '#1e100b');
        boardGrad.addColorStop(1, '#27140d');
        ctx.fillStyle = boardGrad;
        ctx.strokeStyle = 'rgba(245, 158, 11, 0.52)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.roundRect(12, 16, W - 24, H - 32, 34);
        ctx.fill();
        ctx.stroke();

        // Determine Live Sowing Preview if Hovering Playable Pit
        const hov = isMyTurnRef.current ? hoveredPitRef.current : null;
        const preview =
          hov !== null ? previewMancalaLanding(gs.pits, hov, playerUidRef.current, gs.p1Uid) : null;

        // Draw All 14 Carved Bowls & Stores
        for (let i = 0; i < 14; i++) {
          const isStore = i === P1_STORE || i === P2_STORE;
          const isMine =
            (isP1LocalRef.current && (i < 6 || i === P1_STORE)) ||
            (!isP1LocalRef.current && ((i >= 7 && i <= 12) || i === P2_STORE));
          const p = getPitScreenRect(i);
          const count = gs.pits[i] || 0;
          const isHov = hov === i;
          const isLandingTarget = preview?.landingIndex === i;

          ctx.save();
          // Deep recessed bowl interior
          const pitGrad = ctx.createRadialGradient(p.cx, p.cy + 4, 4, p.cx, p.cy, p.ry);
          pitGrad.addColorStop(0, '#070a10');
          pitGrad.addColorStop(0.75, '#0f1622');
          pitGrad.addColorStop(1, '#1e293b');
          ctx.fillStyle = pitGrad;
          ctx.beginPath();
          ctx.roundRect(p.cx - p.rx, p.cy - p.ry, p.rx * 2, p.ry * 2, isStore ? 26 : 999);
          ctx.fill();

          // Rim glow on playable / hovered / bonus landing targets
          if (isLandingTarget) {
            ctx.strokeStyle = preview?.earnsExtraTurn ? '#38bdf8' : preview?.capturesCount ? '#fbbf24' : '#34d399';
            ctx.lineWidth = 3;
          } else if (isHov) {
            ctx.strokeStyle = '#fbbf24';
            ctx.lineWidth = 2.8;
          } else if (isMyTurnRef.current && isMine && !isStore && count > 0) {
            ctx.strokeStyle = 'rgba(251, 191, 36, 0.55)';
            ctx.lineWidth = 1.8;
          } else {
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
            ctx.lineWidth = 1.2;
          }
          ctx.stroke();

          // Gemstones inside bowl
          if (count > 0) {
            drawGemCluster(ctx, p.cx, p.cy, count, i + 1, isStore ? 28 : 19);
          }

          // Numeric Gem Counter Badge
          ctx.fillStyle = isMine ? '#fde68a' : '#7dd3fc';
          ctx.font = `900 ${isStore ? 16 : 12}px "Outfit", sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          const badgeY = isStore ? (p.cy - p.ry + 18) : isMine ? p.cy + p.ry + 15 : p.cy - p.ry - 15;
          ctx.fillText(String(count), p.cx, badgeY);

          ctx.restore();
        }

        // Hover Outcome Tooltip Banner right on Center Divider!
        ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
        ctx.font = '800 10px "Outfit", sans-serif';
        ctx.textAlign = 'center';
        if (preview) {
          ctx.fillStyle = preview.earnsExtraTurn ? '#38bdf8' : preview.capturesCount > 0 ? '#fbbf24' : '#a7f3d0';
          ctx.font = '900 12px "Outfit", sans-serif';
          const msg = preview.earnsExtraTurn
            ? '★ LANDS IN STORE = EXTRA TURN!'
            : preview.capturesCount > 0
            ? `⚡ LANDS IN EMPTY BOWL = CAPTURE ${preview.capturesCount} GEMS!`
            : `SOWS ${gs.pits[hov!]} GEMS COUNTER-CLOCKWISE`;
          ctx.fillText(msg, W / 2, H / 2);
        } else {
          ctx.fillStyle = 'rgba(245, 158, 11, 0.45)';
          ctx.fillText('← SOW COUNTER-CLOCKWISE TO FILL YOUR RIGHT POT →', W / 2, H / 2);
        }

        // Store Labels
        ctx.font = '800 9px "Outfit", sans-serif';
        ctx.fillStyle = '#7dd3fc';
        ctx.fillText('RIVAL POT', 64, H - 24);
        ctx.fillStyle = '#fde047';
        ctx.fillText('YOUR POT', W - 64, H - 24);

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
  }, []);

  return (
    <div className="w-full max-w-4xl mx-auto flex flex-col items-center select-none gap-2.5 px-1 sm:px-3">
      {/* Turn & Store Balance Header */}
      <div className="w-full max-w-[740px] console-bezel rounded-2xl px-4 py-2.5 border border-amber-500/30 flex items-center justify-between gap-2 text-xs sm:text-sm font-bold">
        <div className="flex items-center gap-2">
          <span className="text-slate-300 truncate max-w-[100px]">{opponent?.nickname?.split(' ')[0] || 'CyberBot'}:</span>
          <span className="font-['Outfit'] font-black text-xl text-cyan-300 tabular-nums">{oppStoreScore}</span>
        </div>

        <div
          className={`px-3.5 py-1 rounded-full text-[11px] font-black uppercase tracking-wide border ${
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
            ? gameState?.bonusTurn
              ? '★ BONUS TURN — GO AGAIN!'
              : 'YOUR MOVE • PICK A BOTTOM BOWL'
            : `${opponent?.nickname?.split(' ')[0] || 'CyberBot'} SOWING...`}
        </div>

        <div className="flex items-center gap-2">
          <span className="font-['Outfit'] font-black text-xl text-amber-300 tabular-nums">{myStoreScore}</span>
          <span className="text-white">Your Pot</span>
        </div>
      </div>

      {/* Widescreen 60 FPS Crystal Mancala Board */}
      <div
        className="rounded-3xl overflow-hidden shadow-[0_24px_65px_rgba(0,0,0,0.9)] border-2 border-amber-500/40 bg-[#070a12] mx-auto cursor-pointer"
        style={{ width: 'min(100%, 740px)', aspectRatio: '680 / 330' }}
      >
        <canvas ref={canvasRef} style={{ touchAction: 'manipulation' }} className="w-full h-full block select-none" />
      </div>

      <p className="text-[11px] font-mono text-slate-400 text-center">
        Hover any bottom bowl to preview where your last gem lands! Empty pot captures + store hits grant extra turns.
      </p>
    </div>
  );
};
