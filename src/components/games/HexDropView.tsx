import React, { useEffect, useRef, useState } from 'react';
import type { AuthoritativeRoomState } from '../../types/room';
import type { HexDropState } from '../../types/game';
import {
  HEX_COORDS,
  HEX_LAYERS,
  HEX_SIZE,
  findClosestHexIndex
} from '../../engine/hexDropEngine';
import { GameLoop } from '../../engine/core/GameLoop';
import { CanvasManager } from '../../engine/core/CanvasManager';
import { JuiceEngine } from '../../engine/core/JuiceEngine';
import { drawStumbleRunner } from './stumbleShared';
import { StumbleTouchControls } from './StumbleTouchControls';
import { soundService } from '../../services/sound';
import { normalizeBotDifficulty, type BotDifficulty } from '../../engine/cyberBotAi';

interface HexDropViewProps {
  room: AuthoritativeRoomState<any>;
  playerUid: string;
  botDifficulty?: BotDifficulty;
  onDispatchAction: (type: string, payload: any) => void;
}

interface HexTileRuntime {
  status: 'solid' | 'cracking' | 'fallen';
  crackTimer: number;
  fallY: number;
  rot: number;
}

interface RunnerRuntime {
  x: number;
  y: number;
  vx: number;
  vy: number;
  z: number;
  vz: number;
  layer: number;
  facing: number;
  diving: boolean;
  diveTimer: number;
  eliminated: boolean;
}

const W = 680;
const H = 560;
const CENTER_X = W / 2;
const CENTER_Y = 266;
const ISO_Y = 0.62;
const TIER_OFFSET_Y = 66;
const TIER_SCALE = [1.0, 0.89, 0.78];

const LAYER_THEMES = [
  { top: '#f59e0b', light: '#fef08a', dark: '#92400e', side: '#78350f', edge: '#fde047', name: 'GOLD TIER' },
  { top: '#06b6d4', light: '#bae6fd', dark: '#0e7490', side: '#155e75', edge: '#67e8f9', name: 'CYAN TIER' },
  { top: '#ec4899', light: '#fbcfe8', dark: '#9d174d', side: '#831843', edge: '#f472b6', name: 'FINAL TIER' }
];

const toScreen = (wx: number, wy: number, viewerLayer: number, tileLayer: number): { sx: number; sy: number; sc: number } => {
  const relLayer = tileLayer - viewerLayer;
  const sc = TIER_SCALE[tileLayer] ?? 0.78;
  return {
    sx: CENTER_X + wx * sc,
    sy: CENTER_Y + wy * ISO_Y * sc + relLayer * TIER_OFFSET_Y,
    sc
  };
};

export const HexDropView: React.FC<HexDropViewProps> = ({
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

  const [myLayerUi, setMyLayerUi] = useState(1);
  const [oppLayerUi, setOppLayerUi] = useState(1);
  const [tilesLeftUi, setTilesLeftUi] = useState(111);
  const [diveReadyUi, setDiveReadyUi] = useState(true);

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

    const makeBoard = (): HexTileRuntime[][] =>
      Array.from({ length: HEX_LAYERS }, () =>
        HEX_COORDS.map(() => ({ status: 'solid', crackTimer: 0, fallY: 0, rot: 0 }))
      );

    let board = makeBoard();
    let activeRoundNum = gameStateRef.current?.roundNumber || 1;
    let roundResolvedLocal = false;
    let elapsed = 0;
    let lastSyncTs = 0;
    let lastAppliedCrackTs = 0;
    let botDecisionTimer = 0;
    let botTargetVec = { x: 0, y: 0 };

    const resetRunners = (): Record<string, RunnerRuntime> => ({
      [p1Uid]: { x: -78, y: 0, vx: 0, vy: 0, z: 0, vz: 0, layer: 0, facing: 0, diving: false, diveTimer: 0, eliminated: false },
      [p2Uid]: { x: 78, y: 0, vx: 0, vy: 0, z: 0, vz: 0, layer: 0, facing: Math.PI, diving: false, diveTimer: 0, eliminated: false }
    });

    let runners = resetRunners();

    const triggerJumpOrDive = (uid: string) => {
      const r = runners[uid];
      if (!r || r.eliminated) return;
      if (r.z <= 1.5 && r.vz === 0) {
        r.vz = 158;
        if (uid === playerUid) {
          soundService.playMove();
          setDiveReadyUi(true);
        }
      } else if (!r.diving && r.diveTimer <= 0 && r.z > 8) {
        // Mid-air Stumble Belly-Dive Lunge!
        r.diving = true;
        r.diveTimer = 0.34;
        r.vz = Math.max(r.vz, 58);
        r.vx = Math.cos(r.facing) * 205;
        r.vy = Math.sin(r.facing) * 205;
        if (uid === playerUid) {
          juice.emitSparks(CENTER_X + r.x, CENTER_Y + r.y * ISO_Y, 8, '#fde047', '#ffffff', 3);
          soundService.playClick();
          setDiveReadyUi(false);
        }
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

    const crackTile = (layer: number, hexIdx: number, actorUid: string) => {
      if (layer < 0 || layer >= HEX_LAYERS || hexIdx < 0 || hexIdx >= HEX_COORDS.length) return;
      const tile = board[layer][hexIdx];
      if (tile.status === 'solid') {
        tile.status = 'cracking';
        tile.crackTimer = 0.56;
        if (!isBotPlaying && actorUid === playerUid) {
          onDispatchRef.current('HEXDROP_STEP', { layer, hexIdx });
        }
      }
    };

    const computeBotMove = (dt: number) => {
      const bot = runners[p2Uid];
      const human = runners[p1Uid];
      if (!bot || bot.eliminated) return;

      botDecisionTimer -= dt;
      const diff = botDifficultyRef.current;

      // Immediate jump if standing on an already cracked or empty spot!
      const underIdx = findClosestHexIndex(bot.x, bot.y, HEX_SIZE * 0.85);
      const curTile = underIdx !== -1 ? board[bot.layer]?.[underIdx] : null;
      const dangerUnderFoot = !curTile || curTile.status === 'fallen' || (curTile.status === 'cracking' && curTile.crackTimer < 0.24);

      if (dangerUnderFoot && bot.z <= 2) {
        triggerJumpOrDive(p2Uid);
      }

      if (botDecisionTimer <= 0) {
        botDecisionTimer = diff === 'master' ? 0.08 : diff === 'pro' ? 0.14 : 0.24;
        const layerTiles = board[bot.layer];

        let bestIdx = -1;
        let bestScore = -Infinity;

        for (let i = 0; i < HEX_COORDS.length; i++) {
          const t = layerTiles[i];
          if (t.status === 'fallen') continue;
          const dist = Math.hypot(HEX_COORDS[i].cx - bot.x, HEX_COORDS[i].cy - bot.y);
          if (dist > 145) continue;

          // Count solid adjacent neighbors (cluster health)
          let neighborCount = 0;
          for (let j = 0; j < HEX_COORDS.length; j++) {
            if (j === i || layerTiles[j].status !== 'solid') continue;
            if (Math.hypot(HEX_COORDS[j].cx - HEX_COORDS[i].cx, HEX_COORDS[j].cy - HEX_COORDS[i].cy) < HEX_SIZE * 1.95) {
              neighborCount++;
            }
          }

          let score = neighborCount * 22 - Math.abs(dist - 42) * 0.55;
          if (t.status === 'cracking') score -= 65;

          // On Hard/Master, slightly bias cutting across human's front path
          if (diff === 'master' && human && !human.eliminated && human.layer === bot.layer) {
            const distHuman = Math.hypot(HEX_COORDS[i].cx - human.x, HEX_COORDS[i].cy - human.y);
            if (distHuman < 90 && distHuman > 25) score += 14;
          }
          if (diff === 'casual') score += (Math.random() - 0.5) * 45;

          if (score > bestScore) {
            bestScore = score;
            bestIdx = i;
          }
        }

        if (bestIdx !== -1) {
          const tx = HEX_COORDS[bestIdx].cx;
          const ty = HEX_COORDS[bestIdx].cy;
          const d = Math.hypot(tx - bot.x, ty - bot.y);
          if (d > 4) {
            botTargetVec = { x: (tx - bot.x) / d, y: (ty - bot.y) / d };
            // Dive across gap if tile is far & bot is falling
            if (d > HEX_SIZE * 1.45 && bot.z > 8 && !bot.diving && diff !== 'casual') {
              triggerJumpOrDive(p2Uid);
            }
          }
        } else {
          // Steer back toward center of next layer down
          const d = Math.hypot(bot.x, bot.y) || 1;
          botTargetVec = { x: -bot.x / d, y: -bot.y / d };
        }
      }

      const speed = diff === 'master' ? 142 : diff === 'pro' ? 132 : 114;
      if (!bot.diving) {
        bot.vx += (botTargetVec.x * speed - bot.vx) * Math.min(1, dt * 8);
        bot.vy += (botTargetVec.y * speed - bot.vy) * Math.min(1, dt * 8);
        if (Math.hypot(bot.vx, bot.vy) > 10) {
          bot.facing = Math.atan2(bot.vy, bot.vx);
        }
      }
    };

    const stepRunnerPhysics = (uid: string, r: RunnerRuntime, dt: number) => {
      if (r.eliminated) return;

      if (r.diving) {
        r.diveTimer -= dt;
        if (r.diveTimer <= 0) r.diving = false;
      }

      r.x += r.vx * dt;
      r.y += r.vy * dt;

      // Vertical Jump & Gravity Physics
      const GRAV = 420;
      if (r.z > 0 || r.vz !== 0) {
        r.z += r.vz * dt;
        r.vz -= GRAV * dt;
        if (r.z <= 0) {
          const underIdx = findClosestHexIndex(r.x, r.y, HEX_SIZE * 0.86);
          const hasFloor = underIdx !== -1 && board[r.layer]?.[underIdx]?.status !== 'fallen';
          if (hasFloor) {
            r.z = 0;
            r.vz = 0;
            r.diving = false;
            if (uid === playerUid) setDiveReadyUi(true);
            crackTile(r.layer, underIdx, uid);
          } else {
            // Fell past tile edge! Drop down 1 tier or fall into void
            if (r.layer < HEX_LAYERS - 1) {
              r.layer += 1;
              r.z = 68;
              r.vz = Math.min(-40, r.vz);
              const { sx, sy } = toScreen(r.x, r.y, runners[playerUid]?.layer ?? 0, r.layer);
              juice.emitSparks(sx, sy, 10, '#38bdf8', '#fde047', 4);
              soundService.playImpact(0.75);
            } else if (r.z < -120) {
              r.eliminated = true;
              soundService.playFalseStart();
              juice.addTrauma(0.5);
              juice.triggerFlash('#ef4444', 0.28);
            }
          }
        }
      } else {
        // Walking smoothly on current tier
        const underIdx = findClosestHexIndex(r.x, r.y, HEX_SIZE * 0.86);
        const tile = underIdx !== -1 ? board[r.layer]?.[underIdx] : null;
        if (!tile || tile.status === 'fallen') {
          r.vz = -18;
          r.z = -1;
        } else {
          crackTile(r.layer, underIdx, uid);
        }
      }
    };

    const loop = new GameLoop({
      update: (dt) => {
        const cdt = Math.min(0.04, dt);
        elapsed += cdt;
        juice.update(cdt);

        const gs = gameStateRef.current;
        if (!gs || gs.roundWinner !== null || roomRef.current?.status !== 'playing') {
          if (gs && gs.roundNumber > activeRoundNum) {
            activeRoundNum = gs.roundNumber;
            board = makeBoard();
            runners = resetRunners();
            roundResolvedLocal = false;
            setDiveReadyUi(true);
          }
          return;
        }

        if (gs.roundNumber !== activeRoundNum) {
          activeRoundNum = gs.roundNumber;
          board = makeBoard();
          runners = resetRunners();
          roundResolvedLocal = false;
          setDiveReadyUi(true);
        }

        // Apply incoming remote hex crack event in online multiplayer
        if (gs.latestCracked && gs.latestCracked.ts > lastAppliedCrackTs && gs.latestCracked.actorUid !== playerUid) {
          lastAppliedCrackTs = gs.latestCracked.ts;
          const tile = board[gs.latestCracked.layer]?.[gs.latestCracked.hexIdx];
          if (tile && tile.status === 'solid') {
            tile.status = 'cracking';
            tile.crackTimer = 0.56;
          }
        }

        // Read Local Player Input (Keyboard + Touch Joystick)
        const me = runners[playerUid];
        if (me && !me.eliminated) {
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

          if (!me.diving) {
            const SPEED = 148;
            me.vx += (kx * SPEED - me.vx) * Math.min(1, cdt * 11);
            me.vy += (ky * SPEED - me.vy) * Math.min(1, cdt * 11);
            if (Math.hypot(kx, ky) > 0.15) {
              me.facing = Math.atan2(ky, kx);
            }
          }

          if (inputRef.current.jumpQueued) {
            inputRef.current.jumpQueued = false;
            triggerJumpOrDive(playerUid);
          }

          stepRunnerPhysics(playerUid, me, cdt);
        }

        // Step Rival (CyberBot or Interpolated Network Opponent)
        const rival = runners[oppUid];
        if (rival) {
          if (isBotPlaying) {
            computeBotMove(cdt);
            stepRunnerPhysics(oppUid, rival, cdt);
          } else if (gs.players?.[oppUid]) {
            const netP = gs.players[oppUid];
            rival.x += (netP.x - rival.x) * Math.min(1, cdt * 16);
            rival.y += (netP.y - rival.y) * Math.min(1, cdt * 16);
            rival.z = netP.z;
            rival.layer = netP.layer;
            rival.facing = netP.facing;
            rival.diving = netP.diving;
            rival.eliminated = netP.eliminated;
            if (!rival.eliminated && rival.z <= 2) {
              const idx = findClosestHexIndex(rival.x, rival.y, HEX_SIZE * 0.85);
              if (idx !== -1) crackTile(rival.layer, idx, oppUid);
            }
          }
        }

        // Player-vs-Player Stumble Bump Collision!
        if (me && rival && !me.eliminated && !rival.eliminated && me.layer === rival.layer && Math.abs(me.z - rival.z) < 20) {
          const dx = me.x - rival.x;
          const dy = me.y - rival.y;
          const dist = Math.hypot(dx, dy);
          if (dist < 24 && dist > 0.01) {
            const push = (24 - dist) * 0.5;
            const nx = dx / dist;
            const ny = dy / dist;
            me.x += nx * push;
            me.y += ny * push;
            me.vx += nx * (rival.diving ? 120 : 50);
            me.vy += ny * (rival.diving ? 120 : 50);
            if (isBotPlaying) {
              rival.x -= nx * push;
              rival.y -= ny * push;
              rival.vx -= nx * (me.diving ? 120 : 50);
              rival.vy -= ny * (me.diving ? 120 : 50);
            }
          }
        }

        // Advance Cracked Tiles -> Falling Abyss!
        let remaining = 0;
        for (let l = 0; l < HEX_LAYERS; l++) {
          for (let i = 0; i < HEX_COORDS.length; i++) {
            const t = board[l][i];
            if (t.status === 'solid') {
              remaining++;
            } else if (t.status === 'cracking') {
              remaining++;
              t.crackTimer -= cdt;
              if (t.crackTimer <= 0) {
                t.status = 'fallen';
                soundService.playClick();
              }
            } else if (t.fallY < 180) {
              t.fallY += cdt * 320;
              t.rot += cdt * 3.5;
            }
          }
        }

        setMyLayerUi((me?.layer ?? 0) + 1);
        setOppLayerUi((rival?.layer ?? 0) + 1);
        setTilesLeftUi(remaining);

        // Throttled P2P Sync
        if (!isBotPlaying && me && Date.now() - lastSyncTs > 42) {
          lastSyncTs = Date.now();
          onDispatchRef.current('STUMBLE_SYNC', {
            game: 'hexdrop',
            state: {
              x: Math.round(me.x),
              y: Math.round(me.y),
              layer: me.layer,
              z: Math.round(me.z),
              vz: Math.round(me.vz),
              facing: Number(me.facing.toFixed(2)),
              diving: me.diving,
              eliminated: me.eliminated,
              updatedAt: Date.now()
            }
          });
        }

        // Check Elimination -> Round Award!
        if (!roundResolvedLocal && (isHost || isBotPlaying)) {
          if (me?.eliminated && !rival?.eliminated) {
            roundResolvedLocal = true;
            onDispatchRef.current('STUMBLE_ROUND_WIN', { winnerUid: oppUid });
          } else if (rival?.eliminated && !me?.eliminated) {
            roundResolvedLocal = true;
            soundService.playGoal();
            onDispatchRef.current('STUMBLE_ROUND_WIN', { winnerUid: playerUid });
          }
        }
      },
      render: () => {
        const ctx = cm.ctx;
        const scale = cm.width / W;
        const juiceState = juice;
        const viewerLayer = runners[playerUid]?.layer ?? 0;

        ctx.save();
        ctx.scale(scale, scale);

        // Cosmic Party Sky Gradient
        const sky = ctx.createRadialGradient(W / 2, H * 0.4, 30, W / 2, H * 0.5, 480);
        sky.addColorStop(0, '#2e1065');
        sky.addColorStop(0.55, '#0f172a');
        sky.addColorStop(1, '#020617');
        ctx.fillStyle = sky;
        ctx.fillRect(0, 0, W, H);

        // Drifting Cosmic Nebula Rings
        ctx.strokeStyle = 'rgba(139, 92, 246, 0.14)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(CENTER_X, CENTER_Y + 60, 290, 175, 0, 0, Math.PI * 2);
        ctx.stroke();

        ctx.translate(juiceState.offsetX, juiceState.offsetY);

        // Draw Layers from Bottom-Most -> Top Viewer Layer (Depth Painter's Order!)
        for (let l = HEX_LAYERS - 1; l >= 0; l--) {
          const theme = LAYER_THEMES[l];
          const depthFade = l < viewerLayer ? 0.22 : l === viewerLayer ? 1.0 : 0.48;
          const sc = TIER_SCALE[l] ?? 0.78;
          const rHex = HEX_SIZE * sc * 0.94;
          const depthExtrude = 11 * sc;

          ctx.save();
          ctx.globalAlpha = depthFade;

          // Sort hex rows top-to-bottom so extruded vertical walls stack cleanly
          const sortedHexes = [...HEX_COORDS].sort((a, b) => a.cy - b.cy);

          for (const h of sortedHexes) {
            const tile = board[l][h.index];
            if (tile.status === 'fallen' && tile.fallY >= 175) continue;

            const { sx, sy } = toScreen(h.cx, h.cy, viewerLayer, l);
            const dropY = sy + tile.fallY;
            const shakeX = tile.status === 'cracking' ? Math.sin(elapsed * 55 + h.index) * 2.2 : 0;

            ctx.save();
            ctx.translate(sx + shakeX, dropY);
            if (tile.status === 'fallen') {
              ctx.globalAlpha *= Math.max(0, 1 - tile.fallY / 170);
              ctx.rotate(tile.rot);
            }

            // Compute Pointy-Top Hex Vertices
            const pts: Array<[number, number]> = [];
            for (let v = 0; v < 6; v++) {
              const ang = (Math.PI / 3) * v - Math.PI / 6;
              pts.push([Math.cos(ang) * rHex, Math.sin(ang) * rHex * ISO_Y]);
            }

            // 3D Extruded Bottom Rim Faces
            ctx.fillStyle = theme.side;
            for (const idx of [0, 1, 2]) {
              const next = (idx + 1) % 6;
              ctx.beginPath();
              ctx.moveTo(pts[idx][0], pts[idx][1]);
              ctx.lineTo(pts[next][0], pts[next][1]);
              ctx.lineTo(pts[next][0], pts[next][1] + depthExtrude);
              ctx.lineTo(pts[idx][0], pts[idx][1] + depthExtrude);
              ctx.closePath();
              ctx.fill();
            }

            // Top Hex Surface
            const topGrad = ctx.createLinearGradient(-rHex, -rHex * ISO_Y, rHex, rHex * ISO_Y);
            if (tile.status === 'cracking') {
              topGrad.addColorStop(0, '#ffffff');
              topGrad.addColorStop(0.5, '#fca5a5');
              topGrad.addColorStop(1, '#ef4444');
            } else {
              topGrad.addColorStop(0, theme.light);
              topGrad.addColorStop(0.5, theme.top);
              topGrad.addColorStop(1, theme.dark);
            }
            ctx.fillStyle = topGrad;
            ctx.beginPath();
            ctx.moveTo(pts[0][0], pts[0][1]);
            for (let v = 1; v < 6; v++) ctx.lineTo(pts[v][0], pts[v][1]);
            ctx.closePath();
            ctx.fill();

            ctx.strokeStyle = tile.status === 'cracking' ? '#ffffff' : theme.edge;
            ctx.lineWidth = tile.status === 'cracking' ? 2.2 : 1.3;
            ctx.stroke();

            // Cracking Fracture Lines
            if (tile.status === 'cracking') {
              ctx.strokeStyle = '#7f1d1d';
              ctx.lineWidth = 1.6;
              ctx.beginPath();
              ctx.moveTo(-rHex * 0.4, -4);
              ctx.lineTo(2, 1);
              ctx.lineTo(rHex * 0.45, 5);
              ctx.moveTo(2, 1);
              ctx.lineTo(-4, rHex * 0.35);
              ctx.stroke();
            }

            ctx.restore();
          }

          ctx.restore();

          // Draw Runners belonging to this tier right on top of their hex layer!
          const tierRunners = [
            { uid: p1Uid, r: runners[p1Uid] },
            { uid: p2Uid, r: runners[p2Uid] }
          ]
            .filter((entry) => entry.r && entry.r.layer === l)
            .sort((a, b) => a.r.y - b.r.y);

          tierRunners.forEach(({ uid, r }) => {
            const { sx, sy, sc: rSc } = toScreen(r.x, r.y, viewerLayer, r.layer);
            const isLocal = uid === playerUid;
            const oppLead = (gameStateRef.current?.scores?.[uid] || 0) > (gameStateRef.current?.scores?.[playerUid] || 0);
            const iLead = (gameStateRef.current?.scores?.[uid] || 0) >= (gameStateRef.current?.scores?.[oppUid] || 0) && (gameStateRef.current?.scores?.[uid] || 0) > 0;
            ctx.save();
            ctx.translate(sx, sy);
            ctx.scale(rSc, rSc);
            drawStumbleRunner(ctx, {
              cx: 0,
              cy: 0,
              z: r.z,
              vx: r.vx,
              vy: r.vy,
              facing: r.facing,
              diving: r.diving,
              isLocal,
              colorScheme: isLocal ? 'gold' : 'cyan',
              label: isLocal ? 'YOU' : oppName,
              time: elapsed,
              eliminated: r.eliminated,
              hasCrown: isLocal ? iLead : oppLead
            });
            ctx.restore();
          });
        }

        // Round Winner Banner
        const gs = gameStateRef.current as HexDropState | undefined;
        if (gs?.roundWinner) {
          ctx.fillStyle = 'rgba(2, 6, 23, 0.72)';
          ctx.fillRect(0, H / 2 - 44, W, 88);
          ctx.fillStyle = gs.roundWinner === playerUid ? '#fde047' : '#38bdf8';
          ctx.font = '900 32px "Outfit", sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(
            gs.roundWinner === playerUid ? '🏆 ROUND VICTORY! +1 CROWN' : `🤖 ${oppName.toUpperCase()} SURVIVED!`,
            W / 2,
            H / 2
          );
        }

        juiceState.renderParticles(ctx, 1);
        juiceState.renderFlash(ctx, W, H);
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
      {/* Stumble Crown & Tier Telemetry */}
      <div className="w-full console-bezel rounded-2xl px-4 py-2.5 border border-amber-500/35 flex items-center justify-between gap-2 text-xs font-bold">
        <div className="flex items-center gap-2">
          <span className="w-3.5 h-3.5 rounded-full bg-amber-400 shadow" />
          <span className="text-amber-300 font-black">TIER {myLayerUi}/3</span>
        </div>

        <div className="px-3 py-1 rounded-full bg-violet-500/20 border border-violet-400/50 text-violet-200 font-mono text-[11px]">
          {tilesLeftUi} HEXES LEFT
        </div>

        <div className="flex items-center gap-2">
          <span className="text-cyan-300 font-black">
            {oppName}: T{oppLayerUi}/3
          </span>
          <span className="w-3.5 h-3.5 rounded-full bg-cyan-400 shadow" />
        </div>
      </div>

      {/* Main 3-Tier Isometric Hex Arena + Touch Analog Overlay */}
      <div
        className="relative rounded-3xl overflow-hidden shadow-[0_24px_65px_rgba(0,0,0,0.9)] border-2 border-amber-500/40 bg-[#020617] mx-auto touch-none"
        style={{ width: 'min(100%, calc(66dvh * 680 / 560), 680px)', aspectRatio: '680 / 560' }}
      >
        <canvas ref={canvasRef} className="w-full h-full block select-none" />

        <StumbleTouchControls
          accent="amber"
          actionLabel="JUMP / DIVE"
          actionReady={diveReadyUi}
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
        Drag/WASD to steer &bull; Space or <span className="text-amber-300 font-bold">JUMP / DIVE</span> to hop gaps &bull; Outlast across 3 falling hex floors!
      </p>
    </div>
  );
};
