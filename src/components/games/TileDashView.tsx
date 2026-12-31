import React, { useEffect, useRef, useState } from 'react';
import type { AuthoritativeRoomState } from '../../types/room';
import type { TileDashState } from '../../types/game';
import { TIPTOE_COLS, TIPTOE_ROWS, generateTipToeTruthGrid } from '../../engine/tileDashEngine';
import { GameLoop } from '../../engine/core/GameLoop';
import { CanvasManager } from '../../engine/core/CanvasManager';
import { JuiceEngine } from '../../engine/core/JuiceEngine';
import { drawStumbleRunner } from './stumbleShared';
import { StumbleTouchControls } from './StumbleTouchControls';
import { soundService } from '../../services/sound';
import { normalizeBotDifficulty, type BotDifficulty } from '../../engine/cyberBotAi';

interface TileDashViewProps {
  room: AuthoritativeRoomState<any>;
  playerUid: string;
  botDifficulty?: BotDifficulty;
  onDispatchAction: (type: string, payload: any) => void;
}

interface TipRunner {
  x: number;
  y: number;
  vx: number;
  vy: number;
  z: number;
  vz: number;
  facing: number;
  diving: boolean;
  diveTimer: number;
  fallingTimer: number;
}

const W = 680;
const H = 560;
const TILE_W = 64;
const TILE_H = 34;
const GRID_LEFT = (W - TIPTOE_COLS * TILE_W) / 2;
const BRIDGE_TOP = 92; // Crown Finish Podium sits above row 0!

export const TileDashView: React.FC<TileDashViewProps> = ({
  room,
  playerUid,
  botDifficulty,
  onDispatchAction
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const gameState = room.gameState;
  const players = Object.keys(room.players);
  const p1Uid = players[0] || 'p1';
  const p2Uid = players[1] || (p1Uid === 'bot_rival' ? 'player' : 'bot_rival');
  const isHost = room.hostUid === playerUid;
  const isBotPlaying = Boolean(room.players['bot_rival'] || p2Uid === 'bot_rival' || players.length < 2);
  const oppUid = playerUid === p1Uid ? p2Uid : p1Uid;
  const oppName = room.players[oppUid]?.nickname?.split(' ')[0] || 'CyberBot';

  const [discoveredUi, setDiscoveredUi] = useState(0);
  const [myProgressUi, setMyProgressUi] = useState(0);

  const gameStateRef = useRef(gameState);
  gameStateRef.current = gameState;
  const roomRef = useRef(room);
  roomRef.current = room;
  const onDispatchRef = useRef(onDispatchAction);
  onDispatchRef.current = onDispatchAction;
  const botDifficultyRef = useRef<BotDifficulty>(normalizeBotDifficulty(botDifficulty || room.gameConfig?.difficulty));
  botDifficultyRef.current = normalizeBotDifficulty(botDifficulty || room.gameConfig?.difficulty);

  const inputRef = useRef<{ dx: number; dy: number; jumpQueued: boolean }>({
    dx: 0,
    dy: 0,
    jumpQueued: false
  });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const cm = new CanvasManager(canvas);
    const juice = new JuiceEngine(340);

    let activeRoundNum = gameStateRef.current?.roundNumber || 1;
    let truthGrid = generateTipToeTruthGrid(gameStateRef.current?.seed || 777, TIPTOE_COLS, TIPTOE_ROWS);
    let revealedTrue = new Set<number>();
    let brokenTimers = Array(TIPTOE_COLS * TIPTOE_ROWS).fill(0);
    let roundResolvedLocal = false;
    let elapsed = 0;
    let lastSyncTs = 0;
    let botDecisionTimer = 0;
    let botTarget = { x: W / 2 + 52, y: BRIDGE_TOP + TIPTOE_ROWS * TILE_H + 18 };

    const startDeckY = BRIDGE_TOP + TIPTOE_ROWS * TILE_H + 22;
    const crownX = W / 2;
    const crownY = BRIDGE_TOP - 32;

    const makeRunner = (offsetX: number): TipRunner => ({
      x: W / 2 + offsetX,
      y: startDeckY,
      vx: 0,
      vy: 0,
      z: 0,
      vz: 0,
      facing: -Math.PI / 2,
      diving: false,
      diveTimer: 0,
      fallingTimer: 0
    });

    let runners: Record<string, TipRunner> = {
      [p1Uid]: makeRunner(-60),
      [p2Uid]: makeRunner(60)
    };

    const resetLocalRound = (newSeed: number) => {
      truthGrid = generateTipToeTruthGrid(newSeed, TIPTOE_COLS, TIPTOE_ROWS);
      revealedTrue = new Set<number>();
      brokenTimers = Array(TIPTOE_COLS * TIPTOE_ROWS).fill(0);
      roundResolvedLocal = false;
      runners = {
        [p1Uid]: makeRunner(-60),
        [p2Uid]: makeRunner(60)
      };
      setDiscoveredUi(0);
      setMyProgressUi(0);
    };

    const triggerJumpOrDive = (uid: string) => {
      const r = runners[uid];
      if (!r || r.fallingTimer > 0) return;
      if (r.z <= 1.5 && r.vz === 0) {
        r.vz = 158;
        if (uid === playerUid) soundService.playMove();
      } else if (!r.diving && r.z > 6) {
        r.diving = true;
        r.diveTimer = 0.28;
        r.vz = Math.max(r.vz, 50);
        r.vx = Math.cos(r.facing) * 195;
        r.vy = Math.sin(r.facing) * 195;
        if (uid === playerUid) soundService.playClick();
      }
    };

    const keysDown = new Set<string>();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.key === 'Shift' || e.key === 'Enter') {
        e.preventDefault();
        inputRef.current.jumpQueued = true;
        return;
      }
      keysDown.add(e.key.toLowerCase());
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keysDown.delete(e.key.toLowerCase());
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    const stepRunnerTileChecks = (uid: string, r: TipRunner) => {
      if (r.z > 4 || r.fallingTimer > 0) return;

      // Safe Start Deck OR Crown Finish Podium OR Checkpoint Island!
      if (r.y >= BRIDGE_TOP + TIPTOE_ROWS * TILE_H - 2 || r.y <= BRIDGE_TOP - 8) {
        return;
      }

      const col = Math.floor((r.x - GRID_LEFT) / TILE_W);
      const row = Math.floor((r.y - BRIDGE_TOP) / TILE_H);
      if (col < 0 || col >= TIPTOE_COLS || row < 0 || row >= TIPTOE_ROWS) {
        // Slipped off side bridge edge!
        r.fallingTimer = 0.72;
        if (uid === playerUid) soundService.playFalseStart();
        return;
      }

      const idx = row * TIPTOE_COLS + col;
      if (brokenTimers[idx] > 0) {
        r.fallingTimer = 0.72;
        if (uid === playerUid) soundService.playFalseStart();
        return;
      }

      if (truthGrid[idx]) {
        if (!revealedTrue.has(idx)) {
          revealedTrue.add(idx);
          const tx = GRID_LEFT + col * TILE_W + TILE_W / 2;
          const ty = BRIDGE_TOP + row * TILE_H + TILE_H / 2;
          juice.emitSparks(tx, ty, 6, '#34d399', '#fde047', 2.4);
          if (uid === playerUid) soundService.playClick();
          if (!isBotPlaying && uid === playerUid) {
            onDispatchRef.current('TILEDASH_REVEAL', { tileIdx: idx });
          }
        }
      } else {
        // TRAP TILE SHATTERS!!
        brokenTimers[idx] = 3.8;
        r.fallingTimer = 0.72;
        const tx = GRID_LEFT + col * TILE_W + TILE_W / 2;
        const ty = BRIDGE_TOP + row * TILE_H + TILE_H / 2;
        juice.emitDebris(tx, ty, 14, '#38bdf8', '#e0f2fe', 230, 210);
        juice.emitFloatingText(tx, ty - 10, 'TRAP!', '#fb7185', 14, '#090d16', 0.6);
        soundService.playImpact(1.1);
      }
    };

    const stepBotAi = (dt: number) => {
      const bot = runners[p2Uid];
      if (!bot || bot.fallingTimer > 0) return;

      botDecisionTimer -= dt;
      const diff = botDifficultyRef.current;

      if (botDecisionTimer <= 0) {
        botDecisionTimer = diff === 'master' ? 0.14 : diff === 'pro' ? 0.22 : 0.34;
        const curRow = Math.min(TIPTOE_ROWS, Math.max(-1, Math.floor((bot.y - BRIDGE_TOP) / TILE_H)));

        if (curRow <= 0) {
          botTarget = { x: crownX, y: crownY };
          if (bot.y < BRIDGE_TOP + 18 && bot.z <= 2) triggerJumpOrDive(p2Uid);
        } else {
          // Scout next row up: prioritize revealedTrue tiles, avoid brokenTimers, occasionally recall true paths on Hard
          const targetRow = curRow - 1;
          const candidates: Array<{ col: number; score: number }> = [];
          for (let c = 0; c < TIPTOE_COLS; c++) {
            const idx = targetRow * TIPTOE_COLS + c;
            if (brokenTimers[idx] > 0) continue;
            const tileX = GRID_LEFT + c * TILE_W + TILE_W / 2;
            let sc = -Math.abs(tileX - bot.x) * 0.22;
            if (revealedTrue.has(idx)) sc += 120;
            else if (truthGrid[idx] && Math.random() < (diff === 'master' ? 0.48 : diff === 'pro' ? 0.3 : 0.12)) sc += 45;
            candidates.push({ col: c, score: sc + (Math.random() - 0.5) * 18 });
          }
          candidates.sort((a, b) => b.score - a.score);
          const pickCol = candidates[0]?.col ?? Math.floor(TIPTOE_COLS / 2);
          botTarget = {
            x: GRID_LEFT + pickCol * TILE_W + TILE_W / 2,
            y: BRIDGE_TOP + targetRow * TILE_H + TILE_H / 2
          };
        }
      }

      const dx = botTarget.x - bot.x;
      const dy = botTarget.y - bot.y;
      const dist = Math.hypot(dx, dy) || 1;
      const spd = diff === 'master' ? 132 : diff === 'pro' ? 116 : 98;
      if (!bot.diving) {
        bot.vx += ((dx / dist) * spd - bot.vx) * Math.min(1, dt * 8);
        bot.vy += ((dy / dist) * spd - bot.vy) * Math.min(1, dt * 8);
        bot.facing = Math.atan2(bot.vy, bot.vx);
      }
    };

    const stepRunnerPhysics = (uid: string, r: TipRunner, dt: number) => {
      if (r.fallingTimer > 0) {
        r.fallingTimer -= dt;
        r.z -= 190 * dt;
        if (r.fallingTimer <= 0) {
          // Respawn back safely on Start Deck!
          r.x = W / 2 + (uid === playerUid ? -56 : 56);
          r.y = startDeckY;
          r.vx = 0;
          r.vy = 0;
          r.z = 40;
          r.vz = 0;
          r.diving = false;
        }
        return;
      }

      if (r.diving) {
        r.diveTimer -= dt;
        if (r.diveTimer <= 0) r.diving = false;
      }

      r.x += r.vx * dt;
      r.y += r.vy * dt;
      r.x = Math.max(GRID_LEFT - 18, Math.min(GRID_LEFT + TIPTOE_COLS * TILE_W + 18, r.x));
      r.y = Math.max(crownY - 6, Math.min(startDeckY + 24, r.y));

      if (r.z > 0 || r.vz !== 0) {
        r.z += r.vz * dt;
        r.vz -= 430 * dt;
        if (r.z <= 0) {
          r.z = 0;
          r.vz = 0;
          r.diving = false;
          stepRunnerTileChecks(uid, r);
        }
      } else {
        stepRunnerTileChecks(uid, r);
      }
    };

    const loop = new GameLoop({
      update: (dt) => {
        const cdt = Math.min(0.04, dt);
        elapsed += cdt;
        juice.update(cdt);

        const gs = gameStateRef.current as TileDashState | undefined;
        if (!gs || gs.roundWinner !== null || roomRef.current?.status !== 'playing') {
          if (gs && gs.roundNumber > activeRoundNum) {
            activeRoundNum = gs.roundNumber;
            resetLocalRound(gs.seed);
          }
          return;
        }

        if (gs.roundNumber !== activeRoundNum) {
          activeRoundNum = gs.roundNumber;
          resetLocalRound(gs.seed);
        }

        // Sync peer-discovered safe tiles
        if (Array.isArray(gs.revealedTrue)) {
          gs.revealedTrue.forEach((idx: number) => revealedTrue.add(idx));
        }

        for (let i = 0; i < brokenTimers.length; i++) {
          if (brokenTimers[i] > 0) brokenTimers[i] = Math.max(0, brokenTimers[i] - cdt);
        }

        const me = runners[playerUid];
        if (me) {
          let kx = 0;
          let ky = 0;
          if (keysDown.has('a') || keysDown.has('arrowleft')) kx -= 1;
          if (keysDown.has('d') || keysDown.has('arrowright')) kx += 1;
          if (keysDown.has('w') || keysDown.has('arrowup')) ky -= 1;
          if (keysDown.has('s') || keysDown.has('arrowdown')) ky += 1;
          if (Math.abs(inputRef.current.dx) > 0.05 || Math.abs(inputRef.current.dy) > 0.05) {
            kx = inputRef.current.dx;
            ky = inputRef.current.dy;
          }
          const mag = Math.hypot(kx, ky);
          if (mag > 1) {
            kx /= mag;
            ky /= mag;
          }

          if (!me.diving && me.fallingTimer <= 0) {
            const SPEED = 142;
            me.vx += (kx * SPEED - me.vx) * Math.min(1, cdt * 12);
            me.vy += (ky * SPEED - me.vy) * Math.min(1, cdt * 12);
            if (Math.hypot(kx, ky) > 0.12) me.facing = Math.atan2(ky, kx);
          }

          if (inputRef.current.jumpQueued) {
            inputRef.current.jumpQueued = false;
            triggerJumpOrDive(playerUid);
          }

          stepRunnerPhysics(playerUid, me, cdt);
          const pct = Math.max(0, Math.min(100, Math.round(((startDeckY - me.y) / (startDeckY - crownY)) * 100)));
          setMyProgressUi(pct);
        }

        const rival = runners[oppUid];
        if (rival) {
          if (isBotPlaying) {
            stepBotAi(cdt);
            stepRunnerPhysics(oppUid, rival, cdt);
          } else if (gs.players?.[oppUid]) {
            const np = gs.players[oppUid];
            rival.x += (np.x - rival.x) * Math.min(1, cdt * 16);
            rival.y += (np.y - rival.y) * Math.min(1, cdt * 16);
            rival.z = np.z;
            rival.diving = np.diving;
            stepRunnerTileChecks(oppUid, rival);
          }
        }

        // Rotating Sweeper Bar on Safe Middle Checkpoint Row 6!
        const sweepY = BRIDGE_TOP + Math.floor(TIPTOE_ROWS / 2) * TILE_H + TILE_H / 2;
        const beamAngle = elapsed * 2.1;
        const tipX = W / 2 + Math.cos(beamAngle) * 145;
        const tipY = sweepY + Math.sin(beamAngle) * 26;
        [
          { uid: playerUid, r: me },
          { uid: oppUid, r: rival }
        ].forEach(({ uid, r }) => {
          if (!r || r.fallingTimer > 0 || r.z > 16) return;
          if (Math.hypot(r.x - tipX, r.y - tipY) < 28) {
            r.vx += Math.cos(beamAngle + Math.PI / 2) * 170;
            r.vy += 90;
            if (uid === playerUid) soundService.playImpact(0.8);
          }
        });

        setDiscoveredUi(revealedTrue.size);

        if (!isBotPlaying && me && Date.now() - lastSyncTs > 42) {
          lastSyncTs = Date.now();
          onDispatchRef.current('STUMBLE_SYNC', {
            game: 'tiledash',
            state: {
              x: Math.round(me.x),
              y: Math.round(me.y),
              z: Math.round(me.z),
              vz: Math.round(me.vz),
              diving: me.diving,
              stunnedUntil: me.fallingTimer > 0 ? Date.now() + 600 : 0,
              updatedAt: Date.now()
            }
          });
        }

        // Check Finish Line Crown Touch!
        if (!roundResolvedLocal && (isHost || isBotPlaying)) {
          if (me && me.fallingTimer <= 0 && Math.hypot(me.x - crownX, me.y - crownY) < 34) {
            roundResolvedLocal = true;
            soundService.playGoal();
            juice.emitSparks(crownX, crownY, 26, '#fde047', '#ffffff', 5);
            onDispatchRef.current('STUMBLE_ROUND_WIN', { winnerUid: playerUid });
          } else if (rival && rival.fallingTimer <= 0 && Math.hypot(rival.x - crownX, rival.y - crownY) < 34) {
            roundResolvedLocal = true;
            onDispatchRef.current('STUMBLE_ROUND_WIN', { winnerUid: oppUid });
          }
        }
      },
      render: () => {
        const ctx = cm.ctx;
        const scale = cm.width / W;
        ctx.save();
        ctx.scale(scale, scale);

        // Radiant Neon Clouds Panorama
        const sky = ctx.createLinearGradient(0, 0, 0, H);
        sky.addColorStop(0, '#3b0764');
        sky.addColorStop(0.45, '#1e1b4b');
        sky.addColorStop(1, '#090d16');
        ctx.fillStyle = sky;
        ctx.fillRect(0, 0, W, H);

        ctx.translate(juice.offsetX, juice.offsetY);

        // Golden Crown Finish Platform at Top!
        const podG = ctx.createLinearGradient(W / 2 - 90, crownY - 20, W / 2 + 90, BRIDGE_TOP);
        podG.addColorStop(0, '#fef08a');
        podG.addColorStop(0.5, '#f59e0b');
        podG.addColorStop(1, '#92400e');
        ctx.fillStyle = podG;
        ctx.beginPath();
        ctx.roundRect(W / 2 - 110, crownY - 18, 220, 48, 18);
        ctx.fill();
        ctx.strokeStyle = '#fef9c3';
        ctx.lineWidth = 2.4;
        ctx.stroke();

        // Spinning Radiant Golden Crown Pickup
        ctx.save();
        ctx.translate(crownX, crownY - 2 + Math.sin(elapsed * 4) * 3);
        ctx.fillStyle = '#fde047';
        ctx.shadowColor = '#facc15';
        ctx.shadowBlur = 18;
        ctx.strokeStyle = '#78350f';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-16, 8);
        ctx.lineTo(-19, -8);
        ctx.lineTo(-7, 0);
        ctx.lineTo(0, -14);
        ctx.lineTo(7, 0);
        ctx.lineTo(19, -8);
        ctx.lineTo(16, 8);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();

        // Mystery Bridge 5x12 Tile Grid
        for (let r = 0; r < TIPTOE_ROWS; r++) {
          const isMidIsland = r === Math.floor(TIPTOE_ROWS / 2);
          for (let c = 0; c < TIPTOE_COLS; c++) {
            const idx = r * TIPTOE_COLS + c;
            const tx = GRID_LEFT + c * TILE_W + 2;
            const ty = BRIDGE_TOP + r * TILE_H + 2;
            const tw = TILE_W - 4;
            const th = TILE_H - 4;

            if (brokenTimers[idx] > 0) {
              // Empty Shattered Trap Hole
              ctx.strokeStyle = 'rgba(244, 63, 94, 0.35)';
              ctx.setLineDash([4, 4]);
              ctx.strokeRect(tx, ty, tw, th);
              ctx.setLineDash([]);
              continue;
            }

            const isProven = isMidIsland || revealedTrue.has(idx);
            ctx.fillStyle = isProven ? '#064e3b' : '#1e293b';
            ctx.fillRect(tx, ty + 6, tw, th); // extruded bevel edge

            const tGrad = ctx.createLinearGradient(tx, ty, tx + tw, ty + th);
            if (isProven) {
              tGrad.addColorStop(0, '#34d399');
              tGrad.addColorStop(1, '#059669');
            } else {
              tGrad.addColorStop(0, '#475569');
              tGrad.addColorStop(1, '#1e293b');
            }
            ctx.fillStyle = tGrad;
            ctx.beginPath();
            ctx.roundRect(tx, ty, tw, th, 6);
            ctx.fill();
            ctx.strokeStyle = isProven ? '#a7f3d0' : 'rgba(148, 163, 184, 0.42)';
            ctx.lineWidth = isProven ? 2 : 1.2;
            ctx.stroke();

            if (isProven) {
              ctx.fillStyle = 'rgba(255,255,255,0.22)';
              ctx.fillRect(tx + 8, ty + 5, tw - 16, 4);
            }
          }
        }

        // Start Launch Deck at Bottom
        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.roundRect(GRID_LEFT - 14, BRIDGE_TOP + TIPTOE_ROWS * TILE_H + 2, TIPTOE_COLS * TILE_W + 28, 46, 12);
        ctx.fill();
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 2;
        ctx.stroke();

        // Spinning Mid-Bridge Sweeper Laser Beam
        const sweepY = BRIDGE_TOP + Math.floor(TIPTOE_ROWS / 2) * TILE_H + TILE_H / 2;
        const beamAngle = elapsed * 2.1;
        const tipX = W / 2 + Math.cos(beamAngle) * 145;
        const tipY = sweepY + Math.sin(beamAngle) * 26;
        ctx.save();
        ctx.strokeStyle = '#fb7185';
        ctx.shadowColor = '#f43f5e';
        ctx.shadowBlur = 12;
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(W / 2, sweepY);
        ctx.lineTo(tipX, tipY);
        ctx.stroke();
        ctx.fillStyle = '#f59e0b';
        ctx.beginPath();
        ctx.arc(W / 2, sweepY, 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        // Render Runners Depth-Sorted
        const list = [
          { uid: p1Uid, r: runners[p1Uid] },
          { uid: p2Uid, r: runners[p2Uid] }
        ]
          .filter((e) => e.r && e.r.fallingTimer <= 0.35)
          .sort((a, b) => a.r.y - b.r.y);

        list.forEach(({ uid, r }) => {
          const isLocal = uid === playerUid;
          drawStumbleRunner(ctx, {
            cx: r.x,
            cy: r.y,
            z: r.z,
            vx: r.vx,
            vy: r.vy,
            facing: r.facing,
            diving: r.diving,
            isLocal,
            colorScheme: isLocal ? 'gold' : 'cyan',
            label: isLocal ? 'YOU' : oppName,
            time: elapsed
          });
        });

        const gs = gameStateRef.current as TileDashState | undefined;
        if (gs?.roundWinner) {
          ctx.fillStyle = 'rgba(2, 6, 23, 0.72)';
          ctx.fillRect(0, H / 2 - 44, W, 88);
          ctx.fillStyle = gs.roundWinner === playerUid ? '#fde047' : '#38bdf8';
          ctx.font = '900 32px "Outfit", sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(
            gs.roundWinner === playerUid ? '👑 CROWN CLAIMED! +1 POINT' : `🤖 ${oppName.toUpperCase()} GRABBED CROWN`,
            W / 2,
            H / 2
          );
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
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [p1Uid, p2Uid, playerUid, oppUid, oppName, isHost, isBotPlaying]);

  return (
    <div className="w-full max-w-[780px] mx-auto flex flex-col items-center select-none gap-2 px-1">
      {/* Progress & Path Discovery Strip */}
      <div className="w-full console-bezel rounded-2xl px-4 py-2.5 border border-emerald-500/35 flex items-center justify-between gap-2 text-xs font-bold">
        <div className="flex items-center gap-2">
          <span className="text-amber-300 font-black">BRIDGE PROGRESS: {myProgressUi}%</span>
        </div>

        <div className="px-3 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/50 text-emerald-200 font-mono text-[11px]">
          {discoveredUi} SAFE TILES PROVEN
        </div>

        <div className="text-cyan-300 font-black">👑 FIRST TO 3</div>
      </div>

      {/* Main Tip-Toe Bridge Stage */}
      <div
        className="relative rounded-3xl overflow-hidden shadow-[0_24px_65px_rgba(0,0,0,0.9)] border-2 border-emerald-500/40 bg-[#090d16] mx-auto touch-none"
        style={{ width: 'min(100%, calc(66dvh * 680 / 560), 680px)', aspectRatio: '680 / 560' }}
      >
        <canvas ref={canvasRef} className="w-full h-full block select-none" />

        <StumbleTouchControls
          accent="emerald"
          actionLabel="JUMP / DIVE"
          onVectorChange={(dx, dy) => {
            inputRef.current.dx = dx;
            inputRef.current.dy = dy;
          }}
          onActionPress={() => {
            inputRef.current.jumpQueued = true;
          }}
        />
      </div>

      <p className="text-[11px] font-mono text-slate-400 text-center">
        Test hidden tiles (Green = Safe, Glass = Trap!) &bull; Dodge the spinning bar &amp; dive onto the Golden Crown!
      </p>
    </div>
  );
};
