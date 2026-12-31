import React, { useState, useEffect, useRef } from 'react';
import { Flag, Search, Bomb } from 'lucide-react';
import type { MineDuelState } from '../../types/game';
import type { AuthoritativeRoomState } from '../../types/room';
import { CanvasManager, GameLoop, JuiceEngine } from '../../engine/core';
import { soundService } from '../../services/sound';

interface MineDuelViewProps {
  room: AuthoritativeRoomState<MineDuelState>;
  playerUid: string;
  onDispatchAction: (type: string, payload: any) => void;
}

const NUMBER_COLORS: Record<number, string> = {
  1: '#38bdf8',
  2: '#34d399',
  3: '#f87171',
  4: '#a78bfa',
  5: '#fbbf24',
  6: '#2dd4bf',
  7: '#e2e8f0',
  8: '#fb7185'
};

export const MineDuelView: React.FC<MineDuelViewProps> = ({
  room,
  playerUid,
  onDispatchAction
}) => {
  const gameState = room.gameState;
  const N = gameState?.size || 9;
  const players = Object.values(room.players);
  const opponent = players.find((p) => p.uid !== playerUid);
  const oppUid = opponent?.uid || 'bot_rival';

  const [actionMode, setActionMode] = useState<'scan' | 'flag'>('flag');
  const isMyTurn = gameState?.currentTurn === playerUid && !gameState?.isGameOver;
  const myScore = gameState?.scores?.[playerUid] ?? 0;
  const oppScore = gameState?.scores?.[oppUid] ?? 0;
  const minesLeft = (gameState?.totalMines || 15) - (gameState?.claimedBy?.filter(Boolean).length || 0);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const juiceRef = useRef(new JuiceEngine(300));
  const hoverCellRef = useRef<number | null>(null);
  const prevEvTsRef = useRef<number>(gameState?.lastEvent?.ts || 0);

  const gameStateRef = useRef(gameState);
  gameStateRef.current = gameState;
  const isMyTurnRef = useRef(isMyTurn);
  isMyTurnRef.current = isMyTurn;
  const modeRef = useRef<'scan' | 'flag'>(actionMode);
  modeRef.current = actionMode;
  const playerUidRef = useRef(playerUid);
  playerUidRef.current = playerUid;
  const onDispatchRef = useRef(onDispatchAction);
  onDispatchRef.current = onDispatchAction;

  const W = 460;
  const H = 460;
  const PAD = 16;
  const CELL = (W - PAD * 2) / N;

  useEffect(() => {
    const ev = gameState?.lastEvent;
    if (ev && ev.ts > prevEvTsRef.current) {
      prevEvTsRef.current = ev.ts;
      const r = Math.floor(ev.cell / N);
      const c = ev.cell % N;
      const cx = PAD + c * CELL + CELL / 2;
      const cy = PAD + r * CELL + CELL / 2;
      const juice = juiceRef.current;

      if (ev.outcome === 'flagged_mine') {
        soundService.playScore();
        juice.pulseZoom(1.045);
        juice.addTrauma(0.28);
        juice.emitRing(cx, cy, 38, '#fbbf24', 3);
        juice.emitSparks(cx, cy, 16, '#fef08a', '#f59e0b', 3.8);
        juice.emitFloatingText(cx, Math.max(40, cy - 12), 'MINE +1! +TURN', '#fde047', 16, '#451a03', 0.9);
      } else if (ev.outcome === 'triggered_mine') {
        soundService.playCannon();
        juice.pulseZoom(1.08);
        juice.addTrauma(0.6);
        juice.triggerFlash('#ef4444', 0.3);
        juice.emitFireball(cx, cy, 1.25);
        juice.emitDebris(cx, cy, 14, '#f87171', '#450a0a', 220, 260);
        juice.emitFloatingText(cx, Math.max(40, cy - 12), 'BOOM!!', '#fda4af', 20, '#450a0a', 1.0);
      } else if (ev.outcome === 'false_flag') {
        soundService.playFalseStart();
        juice.emitFloatingText(cx, Math.max(40, cy - 10), 'NOT A MINE!', '#cbd5e1', 14, '#0f172a', 0.8);
      } else {
        soundService.playMove();
        juice.emitSparks(cx, cy, 8, '#e0f2fe', '#38bdf8', 2.4);
      }
    }
  }, [gameState?.lastEvent, N, CELL]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const cm = new CanvasManager(canvas);

    const getCell = (e: PointerEvent): number | null => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;
      const x = ((e.clientX - rect.left) / rect.width) * W;
      const y = ((e.clientY - rect.top) / rect.height) * H;
      const c = Math.floor((x - PAD) / CELL);
      const r = Math.floor((y - PAD) / CELL);
      if (r < 0 || r >= N || c < 0 || c >= N) return null;
      return r * N + c;
    };

    const onMove = (e: PointerEvent) => {
      hoverCellRef.current = isMyTurnRef.current ? getCell(e) : null;
    };
    const onLeave = () => {
      hoverCellRef.current = null;
    };
    const onDown = (e: PointerEvent) => {
      if (!isMyTurnRef.current) return;
      const cell = getCell(e);
      if (cell === null) return;
      const gs = gameStateRef.current;
      if (!gs || gs.revealed[cell] || gs.claimedBy[cell] !== null) return;
      // Right click on desktop always toggles Flag mode cleanly!
      const effectiveMode = e.button === 2 ? 'flag' : modeRef.current;
      hoverCellRef.current = null;
      onDispatchRef.current('MINE_ACTION', { cellIndex: cell, mode: effectiveMode });
    };
    const onContext = (e: MouseEvent) => e.preventDefault();

    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerleave', onLeave);
    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('contextmenu', onContext);

    const loop = new GameLoop({
      update: (dt) => {
        juiceRef.current.update(Math.min(0.04, dt));
      },
      render: () => {
        const gs = gameStateRef.current;
        if (!gs) return;
        const ctx = cm.ctx;
        const scale = cm.width / W;
        const juice = juiceRef.current;

        ctx.save();
        ctx.scale(scale, scale);

        ctx.fillStyle = '#070b14';
        ctx.fillRect(0, 0, W, H);

        ctx.translate(juice.offsetX, juice.offsetY);
        ctx.translate(W / 2, H / 2);
        ctx.scale(juice.zoom, juice.zoom);
        ctx.translate(-W / 2, -H / 2);

        for (let r = 0; r < N; r++) {
          for (let c = 0; c < N; c++) {
            const idx = r * N + c;
            const x = PAD + c * CELL + 2;
            const y = PAD + r * CELL + 2;
            const sz = CELL - 4;
            const revealed = gs.revealed[idx];
            const claimUid = gs.claimedBy[idx];
            const exploder = gs.explodedBy[idx];
            const isHov = hoverCellRef.current === idx && !revealed && claimUid === null;

            ctx.save();
            if (claimUid) {
              const mineOwnerIsMe = claimUid === playerUidRef.current;
              ctx.fillStyle = exploder
                ? 'rgba(225, 29, 72, 0.35)'
                : mineOwnerIsMe
                ? 'rgba(245, 158, 11, 0.28)'
                : 'rgba(6, 182, 212, 0.28)';
              ctx.strokeStyle = exploder ? '#f43f5e' : mineOwnerIsMe ? '#fbbf24' : '#22d3ee';
              ctx.lineWidth = 2;
              ctx.beginPath();
              ctx.roundRect(x, y, sz, sz, 7);
              ctx.fill();
              ctx.stroke();

              ctx.font = '900 18px "Outfit", sans-serif';
              ctx.textAlign = 'center';
              ctx.textBaseline = 'middle';
              ctx.fillText(exploder ? '💥' : '🚩', x + sz / 2, y + sz / 2 + 1);
            } else if (revealed) {
              ctx.fillStyle = '#0c1424';
              ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
              ctx.lineWidth = 1;
              ctx.beginPath();
              ctx.roundRect(x, y, sz, sz, 6);
              ctx.fill();
              ctx.stroke();

              const num = gs.counts[idx];
              if (num > 0) {
                ctx.fillStyle = NUMBER_COLORS[num] || '#f8fafc';
                ctx.font = '900 19px "Outfit", sans-serif';
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.fillText(String(num), x + sz / 2, y + sz / 2 + 1);
              }
            } else {
              // Armored Unrevealed Tile
              const tileGrad = ctx.createLinearGradient(x, y, x, y + sz);
              tileGrad.addColorStop(0, isHov ? '#334155' : '#1e293b');
              tileGrad.addColorStop(1, isHov ? '#1e293b' : '#0f172a');
              ctx.fillStyle = tileGrad;
              ctx.strokeStyle = isHov
                ? modeRef.current === 'flag'
                  ? '#fbbf24'
                  : '#38bdf8'
                : 'rgba(148, 163, 184, 0.28)';
              ctx.lineWidth = isHov ? 2.2 : 1.2;
              ctx.beginPath();
              ctx.roundRect(x, y, sz, sz, 7);
              ctx.fill();
              ctx.stroke();
            }
            ctx.restore();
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
      canvas.removeEventListener('contextmenu', onContext);
    };
  }, [N, CELL]);

  return (
    <div className="w-full max-w-[540px] mx-auto flex flex-col items-center select-none gap-2.5 px-1">
      {/* Mine Score & Target Counter */}
      <div className="w-full console-bezel rounded-2xl p-3 border border-amber-500/30 flex items-center justify-between gap-2 text-xs sm:text-sm font-bold">
        <div className="flex items-center gap-2">
          <span className="text-amber-300 font-black">🚩 You:</span>
          <span className="font-['Outfit'] font-black text-lg text-amber-300 tabular-nums">
            {myScore}/{gameState?.targetToWin || 8}
          </span>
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
            ? 'SECTOR CLEARED'
            : isMyTurn
            ? `YOUR TURN • ${minesLeft} MINES LEFT`
            : `${opponent?.nickname?.split(' ')[0] || 'CyberBot'} SCANNING...`}
        </div>

        <div className="flex items-center gap-2">
          <span className="font-['Outfit'] font-black text-lg text-cyan-300 tabular-nums">
            {oppScore}/{gameState?.targetToWin || 8}
          </span>
          <span className="text-cyan-300 truncate max-w-[85px]">{opponent?.nickname?.split(' ')[0] || 'Bot'}</span>
        </div>
      </div>

      {/* Prominent Desktop & Mobile Action Mode Toggle */}
      <div className="w-full max-w-[460px] grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => {
            soundService.playClick();
            setActionMode('flag');
          }}
          className={`py-2.5 px-3 rounded-2xl font-['Outfit'] font-black text-xs sm:text-sm flex items-center justify-center gap-1.5 border-2 transition cursor-pointer ${
            actionMode === 'flag'
              ? 'bg-amber-500 text-slate-950 border-amber-300 shadow-lg shadow-amber-500/25'
              : 'bg-slate-900/90 text-slate-300 border-white/10 hover:border-amber-400/50'
          }`}
        >
          <Flag className="w-4 h-4" />
          <span>Claim Mine (+1 Pt)</span>
        </button>

        <button
          type="button"
          onClick={() => {
            soundService.playClick();
            setActionMode('scan');
          }}
          className={`py-2.5 px-3 rounded-2xl font-['Outfit'] font-black text-xs sm:text-sm flex items-center justify-center gap-1.5 border-2 transition cursor-pointer ${
            actionMode === 'scan'
              ? 'bg-cyan-500 text-slate-950 border-cyan-300 shadow-lg shadow-cyan-500/25'
              : 'bg-slate-900/90 text-slate-300 border-white/10 hover:border-cyan-400/50'
          }`}
        >
          <Search className="w-4 h-4" />
          <span>Reveal Safe Tile</span>
        </button>
      </div>

      {/* 9x9 Tactical Mine Grid */}
      <div
        className="rounded-3xl overflow-hidden shadow-[0_24px_65px_rgba(0,0,0,0.9)] border-2 border-amber-500/35 bg-[#070b14] mx-auto cursor-pointer"
        style={{ width: 'min(100%, 54dvh, 460px)', aspectRatio: '1 / 1' }}
      >
        <canvas ref={canvasRef} style={{ touchAction: 'manipulation' }} className="w-full h-full block select-none" />
      </div>

      <p className="text-[11px] font-mono text-slate-400 text-center flex items-center gap-1.5">
        <Bomb className="w-3.5 h-3.5 text-amber-400 shrink-0" />
        <span>Numbers show touching mines. First to claim 8 mines wins! Finding a mine gives an extra turn.</span>
      </p>
    </div>
  );
};
