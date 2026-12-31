import React, { useEffect, useRef, useState } from 'react';
import type { AuthoritativeRoomState } from '../../types/room';
import type { BlockDashState } from '../../types/game';
import { BLOCKDASH_LANES, BLOCKDASH_START_LIVES } from '../../engine/blockDashEngine';
import { GameLoop } from '../../engine/core/GameLoop';
import { CanvasManager } from '../../engine/core/CanvasManager';
import { JuiceEngine } from '../../engine/core/JuiceEngine';
import { drawStumbleRunner } from './stumbleShared';
import { StumbleTouchControls } from './StumbleTouchControls';
import { soundService } from '../../services/sound';
import { normalizeBotDifficulty, type BotDifficulty } from '../../engine/cyberBotAi';

interface BlockDashViewProps {
  room: AuthoritativeRoomState<any>;
  playerUid: string;
  botDifficulty?: BotDifficulty;
  onDispatchAction: (type: string, payload: any) => void;
}

type CellKind = 'empty' | 'solid' | 'cracked' | 'low';

interface WaveRow {
  id: number;
  y: number;
  speed: number;
  cells: CellKind[];
  laserY?: number;
  hasLaser?: boolean;
}

interface DashRunner {
  x: number;
  y: number;
  vx: number;
  vy: number;
  z: number;
  vz: number;
  facing: number;
  diving: boolean;
  diveTimer: number;
  lives: number;
  invulnTimer: number;
  eliminated: boolean;
}

const W = 680;
const H = 560;
const DECK_LEFT = 100;
const DECK_RIGHT = 580;
const DECK_W = DECK_RIGHT - DECK_LEFT; // 480 -> 7 lanes ~ 68.5px each
const LANE_W = DECK_W / BLOCKDASH_LANES;
const DECK_TOP = 64;
const DECK_BOTTOM = 492;

export const BlockDashView: React.FC<BlockDashViewProps> = ({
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

  const [myLivesUi, setMyLivesUi] = useState(BLOCKDASH_START_LIVES);
  const [oppLivesUi, setOppLivesUi] = useState(BLOCKDASH_START_LIVES);
  const [waveUi, setWaveUi] = useState(1);

  const gameStateRef = useRef(gameState);
  gameStateRef.current = gameState;
  const roomRef = useRef(room);
  roomRef.current = room;
  const onDispatchRef = useRef(onDispatchAction);
  onDispatchRef.current = onDispatchAction;
  const botDifficultyRef = useRef<BotDifficulty>(normalizeBotDifficulty(botDifficulty || room.gameConfig?.difficulty));
  botDifficultyRef.current = normalizeBotDifficulty(botDifficulty || room.gameConfig?.difficulty);

  const inputRef = useRef<{ dx: number; dy: number; actionQueued: boolean }>({
    dx: 0,
    dy: 0,
    actionQueued: false
  });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const cm = new CanvasManager(canvas);
    const juice = new JuiceEngine(340);

    let activeRoundNum = gameStateRef.current?.roundNumber || 1;
    let seed = gameStateRef.current?.seed || 12345;
    let roundResolvedLocal = false;
    let elapsed = 0;
    let waveCounter = 0;
    let spawnCooldown = 0.6;
    let lastSyncTs = 0;

    let rngState = (seed % 2147483647) || 12345;
    const nextRand = () => {
      rngState = (rngState * 16807) % 2147483647;
      return (rngState - 1) / 2147483646;
    };

    const makeRunner = (offsetX: number): DashRunner => ({
      x: W / 2 + offsetX,
      y: 350,
      vx: 0,
      vy: 0,
      z: 0,
      vz: 0,
      facing: -Math.PI / 2,
      diving: false,
      diveTimer: 0,
      lives: BLOCKDASH_START_LIVES,
      invulnTimer: 0.8,
      eliminated: false
    });

    let runners: Record<string, DashRunner> = {
      [p1Uid]: makeRunner(-65),
      [p2Uid]: makeRunner(65)
    };
    let waves: WaveRow[] = [];

    const resetLocalRound = (newSeed: number) => {
      seed = newSeed;
      rngState = (newSeed % 2147483647) || 12345;
      waves = [];
      waveCounter = 0;
      spawnCooldown = 0.55;
      roundResolvedLocal = false;
      runners = {
        [p1Uid]: makeRunner(-65),
        [p2Uid]: makeRunner(65)
      };
      setMyLivesUi(BLOCKDASH_START_LIVES);
      setOppLivesUi(BLOCKDASH_START_LIVES);
      setWaveUi(1);
    };

    const spawnWaveRow = () => {
      waveCounter += 1;
      setWaveUi(Math.floor(waveCounter / 2) + 1);
      const speed = 104 + Math.min(135, waveCounter * 5.2);
      const cells: CellKind[] = Array(BLOCKDASH_LANES).fill('empty');

      const pattern = Math.floor(nextRand() * 4);
      const openLane = Math.floor(nextRand() * BLOCKDASH_LANES);
      const crackedLane = (openLane + 2 + Math.floor(nextRand() * 3)) % BLOCKDASH_LANES;

      if (pattern === 0) {
        // Tall Fortress Wall with 1 open gap + 1 smashable cyan crystal block!
        for (let l = 0; l < BLOCKDASH_LANES; l++) {
          if (l === openLane) cells[l] = 'empty';
          else if (l === crackedLane) cells[l] = 'cracked';
          else cells[l] = 'solid';
        }
      } else if (pattern === 1) {
        // Hurdle Track (jumpable low neon bars mixed with solid pillars)
        for (let l = 0; l < BLOCKDASH_LANES; l++) {
          const roll = nextRand();
          if (l === openLane) cells[l] = 'low';
          else if (roll < 0.45) cells[l] = 'low';
          else if (roll < 0.72) cells[l] = 'solid';
          else cells[l] = 'cracked';
        }
      } else if (pattern === 2) {
        // Crystal Breakaway Wall across all lanes except 1 hidden corridor!
        for (let l = 0; l < BLOCKDASH_LANES; l++) {
          if (l === openLane || l === (openLane + 3) % BLOCKDASH_LANES) {
            cells[l] = 'cracked';
          } else {
            cells[l] = nextRand() < 0.65 ? 'solid' : 'low';
          }
        }
      } else {
        // Slalom Zig-Zag Pillars + Moving Plasma Laser!
        for (let l = 0; l < BLOCKDASH_LANES; l++) {
          cells[l] = l === openLane || l === (openLane + 1) % BLOCKDASH_LANES ? 'empty' : 'solid';
        }
      }

      waves.push({
        id: waveCounter,
        y: DECK_TOP - 28,
        speed,
        cells,
        hasLaser: waveCounter >= 3 && nextRand() < 0.42
      });
    };

    const triggerJumpOrSmash = (uid: string) => {
      const r = runners[uid];
      if (!r || r.eliminated) return;

      // Also allow punching cracked block immediately in front even on ground!
      let smashed = false;
      waves.forEach((w) => {
        if (Math.abs(w.y - (r.y - 26)) < 44) {
          const lane = Math.floor((r.x - DECK_LEFT) / LANE_W);
          for (let dl = -1; dl <= 1; dl++) {
            const cl = lane + dl;
            if (cl >= 0 && cl < BLOCKDASH_LANES && w.cells[cl] === 'cracked') {
              const cx = DECK_LEFT + cl * LANE_W + LANE_W / 2;
              if (Math.abs(cx - r.x) < LANE_W * 0.9) {
                w.cells[cl] = 'empty';
                smashed = true;
                juice.emitDebris(cx, w.y, 12, '#38bdf8', '#0f172a', 220, 220);
                juice.emitFloatingText(cx, w.y - 12, 'SMASH!', '#bae6fd', 15, '#082f49', 0.5);
                if (uid === playerUid) soundService.playImpact(1.1);
              }
            }
          }
        }
      });

      if (r.z <= 1.5 && r.vz === 0) {
        r.vz = smashed ? 120 : 184;
        r.diving = true;
        r.diveTimer = 0.25;
        if (uid === playerUid && !smashed) soundService.playMove();
      } else if (!r.diving && r.z > 6) {
        r.diving = true;
        r.diveTimer = 0.28;
        r.vz = Math.max(r.vz, 50);
        r.vy = Math.min(r.vy, -110);
        if (uid === playerUid) soundService.playClick();
      }
    };

    const keysDown = new Set<string>();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.key === 'Shift' || e.key === 'Enter') {
        e.preventDefault();
        inputRef.current.actionQueued = true;
        return;
      }
      keysDown.add(e.key.toLowerCase());
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keysDown.delete(e.key.toLowerCase());
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    const stepBotAi = (dt: number) => {
      const bot = runners[p2Uid];
      if (!bot || bot.eliminated) return;
      const diff = botDifficultyRef.current;

      // Scan nearest approaching wave in front of bot
      let targetX = bot.x;
      let targetY = 340;
      const upcoming = waves
        .filter((w) => w.y < bot.y + 18 && w.y > bot.y - 230)
        .sort((a, b) => b.y - a.y);

      if (upcoming.length > 0) {
        const w = upcoming[0];
        const botLane = Math.max(0, Math.min(BLOCKDASH_LANES - 1, Math.floor((bot.x - DECK_LEFT) / LANE_W)));
        let bestLane = botLane;
        let bestScore = -999;

        for (let l = 0; l < BLOCKDASH_LANES; l++) {
          const kind = w.cells[l];
          let sc = -Math.abs(l - botLane) * 14;
          if (kind === 'empty') sc += 90;
          else if (kind === 'cracked') sc += 62;
          else if (kind === 'low') sc += 44;
          else sc -= 120;
          if (diff === 'casual') sc += (Math.random() - 0.5) * 35;
          if (sc > bestScore) {
            bestScore = sc;
            bestLane = l;
          }
        }
        targetX = DECK_LEFT + bestLane * LANE_W + LANE_W / 2;

        // Jump over low hurdle or smash cracked block right in front!
        const distY = bot.y - w.y;
        const aheadKind = w.cells[botLane];
        if (distY > 0 && distY < 48 && (aheadKind === 'low' || aheadKind === 'cracked' || w.hasLaser)) {
          if (bot.z <= 2) triggerJumpOrSmash(p2Uid);
        }
      }

      const dx = targetX - bot.x;
      const dy = targetY - bot.y;
      const spd = diff === 'master' ? 195 : diff === 'pro' ? 170 : 140;
      bot.vx += (Math.max(-1, Math.min(1, dx / 22)) * spd - bot.vx) * Math.min(1, dt * 10);
      bot.vy += (Math.max(-1, Math.min(1, dy / 35)) * spd * 0.7 - bot.vy) * Math.min(1, dt * 8);
      if (Math.hypot(bot.vx, bot.vy) > 12) bot.facing = Math.atan2(bot.vy, bot.vx);
    };

    const stepRunner = (uid: string, r: DashRunner, dt: number) => {
      if (r.eliminated) return;
      if (r.invulnTimer > 0) r.invulnTimer -= dt;
      if (r.diving) {
        r.diveTimer -= dt;
        if (r.diveTimer <= 0) r.diving = false;
      }

      r.x += r.vx * dt;
      r.y += r.vy * dt;
      r.x = Math.max(DECK_LEFT + 14, Math.min(DECK_RIGHT - 14, r.x));
      r.y = Math.max(DECK_TOP + 26, r.y);

      if (r.z > 0 || r.vz !== 0) {
        r.z += r.vz * dt;
        r.vz -= 470 * dt;
        if (r.z <= 0) {
          r.z = 0;
          r.vz = 0;
          r.diving = false;
        }
      }

      // Wall & Obstacle Collisions!
      for (const w of waves) {
        const halfH = 19;
        if (Math.abs(r.y - w.y) < halfH) {
          const lane = Math.max(0, Math.min(BLOCKDASH_LANES - 1, Math.floor((r.x - DECK_LEFT) / LANE_W)));
          const kind = w.cells[lane];

          if (kind === 'solid') {
            r.y = Math.max(r.y, w.y + halfH + 1);
            r.vy = Math.max(0, w.speed);
          } else if (kind === 'cracked') {
            if (r.diving || r.z > 12) {
              w.cells[lane] = 'empty';
              const cx = DECK_LEFT + lane * LANE_W + LANE_W / 2;
              juice.emitDebris(cx, w.y, 12, '#38bdf8', '#0f172a', 220, 220);
              soundService.playImpact(1.0);
            } else {
              r.y = Math.max(r.y, w.y + halfH + 1);
            }
          } else if (kind === 'low' && r.z < 18) {
            r.y = Math.max(r.y, w.y + halfH + 1);
            r.vy = Math.max(0, w.speed);
          }
        }

        // Red Plasma Sweeping Laser Hitbox (jumps cleanly over if z > 16!)
        if (w.hasLaser && Math.abs(r.y - (w.y + 38)) < 11 && r.z < 16 && r.invulnTimer <= 0) {
          r.vy = 230;
          if (uid === playerUid) {
            juice.addTrauma(0.32);
            soundService.playFalseStart();
          }
        }
      }

      // Pushed off back Plasma Chasm!
      if (r.y > DECK_BOTTOM + 8) {
        if (r.invulnTimer <= 0) {
          r.lives = Math.max(0, r.lives - 1);
          juice.emitFireball(r.x, DECK_BOTTOM, 1.0);
          soundService.playImpact(1.4);
          if (r.lives <= 0) {
            r.eliminated = true;
          } else {
            r.x = W / 2 + (uid === playerUid ? -50 : 50);
            r.y = 260;
            r.vx = 0;
            r.vy = 0;
            r.z = 55;
            r.invulnTimer = 1.45;
            juice.emitFloatingText(r.x, r.y - 25, `${r.lives} HEARTS LEFT!`, '#fb7185', 16, '#090d16', 0.85);
          }
        } else {
          r.y = DECK_BOTTOM;
        }
      }
    };

    const loop = new GameLoop({
      update: (dt) => {
        const cdt = Math.min(0.04, dt);
        elapsed += cdt;
        juice.update(cdt);

        const gs = gameStateRef.current as BlockDashState | undefined;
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

        spawnCooldown -= cdt;
        if (spawnCooldown <= 0) {
          spawnWaveRow();
          spawnCooldown = Math.max(1.25, 2.3 - waveCounter * 0.045);
        }

        waves.forEach((w) => {
          w.y += w.speed * cdt;
        });
        waves = waves.filter((w) => w.y < DECK_BOTTOM + 60);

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

          const SPEED = 185;
          me.vx += (kx * SPEED - me.vx) * Math.min(1, cdt * 12);
          me.vy += (ky * SPEED - me.vy) * Math.min(1, cdt * 12);
          if (Math.hypot(kx, ky) > 0.12) me.facing = Math.atan2(ky, kx);

          if (inputRef.current.actionQueued) {
            inputRef.current.actionQueued = false;
            triggerJumpOrSmash(playerUid);
          }
          stepRunner(playerUid, me, cdt);
        }

        const rival = runners[oppUid];
        if (rival) {
          if (isBotPlaying) {
            stepBotAi(cdt);
            stepRunner(oppUid, rival, cdt);
          } else if (gs.players?.[oppUid]) {
            const np = gs.players[oppUid];
            rival.x += (np.x - rival.x) * Math.min(1, cdt * 16);
            rival.y += (np.y - rival.y) * Math.min(1, cdt * 16);
            rival.z = np.z;
            rival.diving = np.diving;
            rival.lives = np.lives;
            rival.eliminated = np.lives <= 0;
          }
        }

        // Player-to-Player Stumble Shove!
        if (me && rival && !me.eliminated && !rival.eliminated && Math.abs(me.z - rival.z) < 22) {
          const dx = me.x - rival.x;
          const dy = me.y - rival.y;
          const d = Math.hypot(dx, dy);
          if (d < 24 && d > 0.01) {
            const nx = dx / d;
            const ny = dy / d;
            me.vx += nx * 85;
            me.vy += ny * 85;
            if (isBotPlaying) {
              rival.vx -= nx * (me.diving ? 140 : 85);
              rival.vy -= ny * (me.diving ? 140 : 85);
            }
          }
        }

        setMyLivesUi(me?.lives ?? 0);
        setOppLivesUi(rival?.lives ?? 0);

        if (!isBotPlaying && me && Date.now() - lastSyncTs > 42) {
          lastSyncTs = Date.now();
          onDispatchRef.current('STUMBLE_SYNC', {
            game: 'blockdash',
            state: {
              x: Math.round(me.x),
              y: Math.round(me.y),
              z: Math.round(me.z),
              vz: Math.round(me.vz),
              diving: me.diving,
              lives: me.lives,
              updatedAt: Date.now()
            }
          });
        }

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

        ctx.save();
        ctx.scale(scale, scale);

        // Twilight Neon Cloud Abyss
        const sky = ctx.createLinearGradient(0, 0, 0, H);
        sky.addColorStop(0, '#1e1b4b');
        sky.addColorStop(0.55, '#312e81');
        sky.addColorStop(1, '#090d16');
        ctx.fillStyle = sky;
        ctx.fillRect(0, 0, W, H);

        ctx.translate(juice.offsetX, juice.offsetY);

        // Floating Stumble Sky-Track Platform
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(DECK_LEFT - 8, DECK_BOTTOM, DECK_W + 16, 22);
        const deckGrad = ctx.createLinearGradient(0, DECK_TOP, 0, DECK_BOTTOM);
        deckGrad.addColorStop(0, '#1e293b');
        deckGrad.addColorStop(1, '#0f172a');
        ctx.fillStyle = deckGrad;
        ctx.fillRect(DECK_LEFT, DECK_TOP, DECK_W, DECK_BOTTOM - DECK_TOP);

        // Scrolling Conveyor Speed Strips
        const scrollShift = (elapsed * 120) % 48;
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.14)';
        ctx.lineWidth = 1.5;
        for (let l = 1; l < BLOCKDASH_LANES; l++) {
          const lx = DECK_LEFT + l * LANE_W;
          ctx.beginPath();
          ctx.moveTo(lx, DECK_TOP);
          ctx.lineTo(lx, DECK_BOTTOM);
          ctx.stroke();
        }
        ctx.fillStyle = 'rgba(56, 189, 248, 0.08)';
        for (let ry = DECK_TOP + scrollShift; ry < DECK_BOTTOM - 8; ry += 48) {
          ctx.fillRect(DECK_LEFT + 6, ry, DECK_W - 12, 3);
        }

        // Lethal Back Plasma Laser Drop-Off Warning Rail
        const dangerGrad = ctx.createLinearGradient(0, DECK_BOTTOM - 16, 0, DECK_BOTTOM + 14);
        dangerGrad.addColorStop(0, 'rgba(244, 63, 94, 0)');
        dangerGrad.addColorStop(0.6, 'rgba(244, 63, 94, 0.72)');
        dangerGrad.addColorStop(1, '#be123c');
        ctx.fillStyle = dangerGrad;
        ctx.fillRect(DECK_LEFT, DECK_BOTTOM - 14, DECK_W, 24);

        // Render Incoming 3D Extruded Block Waves!
        waves.forEach((w) => {
          w.cells.forEach((kind, laneIdx) => {
            if (kind === 'empty') return;
            const bx = DECK_LEFT + laneIdx * LANE_W + 3;
            const bw = LANE_W - 6;
            const by = w.y - 14;

            if (kind === 'solid') {
              // 3D Neon Magenta-Obsidian Tall Block
              ctx.fillStyle = '#4c0519';
              ctx.fillRect(bx, by + 16, bw, 16);
              const faceG = ctx.createLinearGradient(bx, by, bx, by + 22);
              faceG.addColorStop(0, '#f43f5e');
              faceG.addColorStop(1, '#9f1239');
              ctx.fillStyle = faceG;
              ctx.beginPath();
              ctx.roundRect(bx, by - 8, bw, 28, 6);
              ctx.fill();
              ctx.strokeStyle = '#fda4af';
              ctx.lineWidth = 1.6;
              ctx.stroke();
            } else if (kind === 'cracked') {
              // Smashable Cracked Cyan Ice Block
              ctx.fillStyle = '#0e7490';
              ctx.fillRect(bx, by + 16, bw, 14);
              const iceG = ctx.createLinearGradient(bx, by - 6, bx, by + 20);
              iceG.addColorStop(0, '#e0f2fe');
              iceG.addColorStop(0.5, '#22d3ee');
              iceG.addColorStop(1, '#0284c7');
              ctx.fillStyle = iceG;
              ctx.beginPath();
              ctx.roundRect(bx, by - 6, bw, 26, 6);
              ctx.fill();
              // Glowing Fracture Cracks
              ctx.strokeStyle = '#082f49';
              ctx.lineWidth = 2;
              ctx.beginPath();
              ctx.moveTo(bx + 12, by);
              ctx.lineTo(bx + bw * 0.5, by + 9);
              ctx.lineTo(bx + bw - 12, by + 14);
              ctx.moveTo(bx + bw * 0.5, by + 9);
              ctx.lineTo(bx + bw * 0.42, by + 18);
              ctx.stroke();
            } else if (kind === 'low') {
              // Jumpable Low Amber Hurdle Bar
              ctx.fillStyle = '#d97706';
              ctx.beginPath();
              ctx.roundRect(bx, by + 8, bw, 12, 4);
              ctx.fill();
              ctx.fillStyle = '#fde047';
              ctx.fillRect(bx + 6, by + 10, bw - 12, 4);
            }
          });

          // Sweeping Red Plasma Laser Bar
          if (w.hasLaser) {
            ctx.save();
            ctx.strokeStyle = '#f43f5e';
            ctx.shadowColor = '#f43f5e';
            ctx.shadowBlur = 16;
            ctx.lineWidth = 5;
            ctx.beginPath();
            ctx.moveTo(DECK_LEFT, w.y + 38);
            ctx.lineTo(DECK_RIGHT, w.y + 38);
            ctx.stroke();
            ctx.strokeStyle = '#ffe4e6';
            ctx.lineWidth = 1.6;
            ctx.stroke();
            ctx.restore();
          }
        });

        // Draw Runners Depth-Sorted by Y
        const list = [
          { uid: p1Uid, r: runners[p1Uid] },
          { uid: p2Uid, r: runners[p2Uid] }
        ]
          .filter((e) => e.r)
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
            time: elapsed,
            invuln: r.invulnTimer > 0,
            eliminated: r.eliminated
          });
        });

        const gs = gameStateRef.current as BlockDashState | undefined;
        if (gs?.roundWinner) {
          ctx.fillStyle = 'rgba(2, 6, 23, 0.72)';
          ctx.fillRect(0, H / 2 - 44, W, 88);
          ctx.fillStyle = gs.roundWinner === playerUid ? '#fde047' : '#38bdf8';
          ctx.font = '900 32px "Outfit", sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(
            gs.roundWinner === playerUid ? '🏆 BLOCK MASTER! +1 CROWN' : `🤖 ${oppName.toUpperCase()} WINS ROUND`,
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
      {/* Shield Hearts & Wave Escalation Bar */}
      <div className="w-full console-bezel rounded-2xl px-4 py-2.5 border border-cyan-500/35 flex items-center justify-between gap-2 text-xs font-bold">
        <div className="flex items-center gap-1.5">
          <span className="text-amber-300 font-black">YOU</span>
          <span className="text-base tracking-tight">{'❤️'.repeat(myLivesUi)}{'🖤'.repeat(Math.max(0, 3 - myLivesUi))}</span>
        </div>

        <div className="px-3 py-1 rounded-full bg-rose-500/20 border border-rose-400/50 text-rose-200 font-mono text-[11px] font-black">
          WAVE {waveUi}
        </div>

        <div className="flex items-center gap-1.5">
          <span className="text-base tracking-tight">{'❤️'.repeat(oppLivesUi)}{'🖤'.repeat(Math.max(0, 3 - oppLivesUi))}</span>
          <span className="text-cyan-300 font-black truncate max-w-[80px]">{oppName}</span>
        </div>
      </div>

      {/* Block Dash Canvas Stage */}
      <div
        className="relative rounded-3xl overflow-hidden shadow-[0_24px_65px_rgba(0,0,0,0.9)] border-2 border-cyan-500/40 bg-[#090d16] mx-auto touch-none"
        style={{ width: 'min(100%, calc(66dvh * 680 / 560), 680px)', aspectRatio: '680 / 560' }}
      >
        <canvas ref={canvasRef} className="w-full h-full block select-none" />

        <StumbleTouchControls
          accent="cyan"
          actionLabel="JUMP / SMASH"
          onVectorChange={(dx, dy) => {
            inputRef.current.dx = dx;
            inputRef.current.dy = dy;
          }}
          onActionPress={() => {
            inputRef.current.actionQueued = true;
          }}
        />
      </div>

      <p className="text-[11px] font-mono text-slate-400 text-center">
        Dodge red walls &amp; lasers &bull; Press Space or <span className="text-cyan-300 font-bold">JUMP / SMASH</span> to vault hurdles &amp; shatter cracked cyan blocks!
      </p>
    </div>
  );
};
