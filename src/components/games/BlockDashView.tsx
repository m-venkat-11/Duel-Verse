import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import type { AuthoritativeRoomState } from '../../types/room';
import type { BlockDashState } from '../../types/game';
import { BLOCKDASH_LANES, BLOCKDASH_START_LIVES } from '../../engine/blockDashEngine';
import {
  createCrackedIceTexture,
  createNeonGridTexture,
  createStumbleCharacterRig,
  createStumbleScene,
  updateStumbleCharacterPose
} from './stumble3d';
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

interface WaveRow3D {
  id: number;
  z: number; // ranges from -16 (far horizon) -> +14 (behind camera / rear drop)
  speed: number;
  cells: CellKind[];
  meshes: Array<THREE.Mesh | null>;
  laserMesh?: THREE.Mesh | null;
  hasLaser?: boolean;
}

interface DashRunner {
  x: number; // -7..+7 world meters
  z: number; // -7..+10 world meters on deck
  vx: number;
  vz: number;
  jumpY: number;
  jumpVy: number;
  facing: number;
  diving: boolean;
  diveTimer: number;
  lives: number;
  invulnTimer: number;
  eliminated: boolean;
}

const LANE_W = 2.25;
const DECK_W = BLOCKDASH_LANES * LANE_W; // ~15.75m
const HALF_DECK_W = DECK_W / 2;
const DECK_MIN_Z = -9.5;
const DECK_MAX_Z = 10.5;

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

    const bundle = createStumbleScene(canvas, 'neon');
    const { scene, camera, renderer, vfx } = bundle;

    // Animated Conveyor Scrolling 3D Neon Track Surface
    const deckTex = createNeonGridTexture('#0f172a', 'rgba(56, 189, 248, 0.45)', 7);
    deckTex.repeat.set(1, 2.2);
    const deckMesh = new THREE.Mesh(
      new THREE.BoxGeometry(DECK_W + 0.8, 1.2, 26),
      new THREE.MeshStandardMaterial({
        map: deckTex,
        roughness: 0.35,
        metalness: 0.25
      })
    );
    deckMesh.position.set(0, -0.6, 0.5);
    deckMesh.receiveShadow = true;
    scene.add(deckMesh);

    // Side Guard Neon Trim Rails & Rear Plasma Danger Abyss Rail
    const railMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 0.75
    });
    const railL = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.32, 26), railMat);
    railL.position.set(-HALF_DECK_W - 0.3, 0.16, 0.5);
    const railR = railL.clone();
    railR.position.set(HALF_DECK_W + 0.3, 0.16, 0.5);
    scene.add(railL, railR);

    const laserVoidMat = new THREE.MeshBasicMaterial({ color: 0xf43f5e, transparent: true, opacity: 0.75 });
    const backVoid = new THREE.Mesh(new THREE.BoxGeometry(DECK_W + 1, 0.35, 0.6), laserVoidMat);
    backVoid.position.set(0, 0.1, DECK_MAX_Z + 1.2);
    scene.add(backVoid);

    // Shared Block Geometries & Materials
    const solidGeo = new THREE.BoxGeometry(LANE_W * 0.92, 2.4, 1.4);
    const lowGeo = new THREE.BoxGeometry(LANE_W * 0.94, 0.82, 0.85);
    const laserGeo = new THREE.CylinderGeometry(0.14, 0.14, DECK_W, 12);
    laserGeo.rotateZ(Math.PI / 2);

    const solidMat = new THREE.MeshStandardMaterial({
      color: 0xe11d48,
      emissive: 0x9f1239,
      emissiveIntensity: 0.32,
      roughness: 0.25,
      metalness: 0.3
    });
    const iceMat = new THREE.MeshStandardMaterial({
      map: createCrackedIceTexture(),
      emissive: 0x06b6d4,
      emissiveIntensity: 0.25,
      roughness: 0.18,
      metalness: 0.15
    });
    const lowMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xd97706,
      emissiveIntensity: 0.4,
      roughness: 0.3
    });
    const plasmaMat = new THREE.MeshStandardMaterial({
      color: 0xf43f5e,
      emissive: 0xfb7185,
      emissiveIntensity: 1.4
    });

    const rigMe = createStumbleCharacterRig('YOU', 'gold');
    const rigOpp = createStumbleCharacterRig(oppName, 'cyan');
    scene.add(rigMe.root, rigOpp.root);

    let activeRoundNum = gameStateRef.current?.roundNumber || 1;
    let seed = gameStateRef.current?.seed || 12345;
    let roundResolvedLocal = false;
    let elapsed = 0;
    let waveCounter = 0;
    let spawnCooldown = 0.65;
    let lastSyncTs = 0;
    let trackScroll = 0;
    let camShake = 0;

    let rngState = (seed % 2147483647) || 12345;
    const nextRand = () => {
      rngState = (rngState * 16807) % 2147483647;
      return (rngState - 1) / 2147483646;
    };

    const makeRunner = (offsetX: number): DashRunner => ({
      x: offsetX,
      z: 5.5,
      vx: 0,
      vz: 0,
      jumpY: 0,
      jumpVy: 0,
      facing: -Math.PI / 2,
      diving: false,
      diveTimer: 0,
      lives: BLOCKDASH_START_LIVES,
      invulnTimer: 0.85,
      eliminated: false
    });

    let runners: Record<string, DashRunner> = {
      [p1Uid]: makeRunner(-2.5),
      [p2Uid]: makeRunner(2.5)
    };
    let waves: WaveRow3D[] = [];

    const clearWavesMeshes = () => {
      waves.forEach((w) => {
        w.meshes.forEach((m) => m && scene.remove(m));
        if (w.laserMesh) scene.remove(w.laserMesh);
      });
      waves = [];
    };

    const resetLocalRound = (newSeed: number) => {
      seed = newSeed;
      rngState = (newSeed % 2147483647) || 12345;
      clearWavesMeshes();
      waveCounter = 0;
      spawnCooldown = 0.6;
      roundResolvedLocal = false;
      runners = {
        [p1Uid]: makeRunner(-2.5),
        [p2Uid]: makeRunner(2.5)
      };
      setMyLivesUi(BLOCKDASH_START_LIVES);
      setOppLivesUi(BLOCKDASH_START_LIVES);
      setWaveUi(1);
    };

    const spawnWaveRow = () => {
      waveCounter += 1;
      setWaveUi(Math.floor(waveCounter / 2) + 1);
      const speed = 5.4 + Math.min(6.4, waveCounter * 0.25);
      const cells: CellKind[] = Array(BLOCKDASH_LANES).fill('empty');

      const pattern = Math.floor(nextRand() * 4);
      const openLane = Math.floor(nextRand() * BLOCKDASH_LANES);
      const crackedLane = (openLane + 2 + Math.floor(nextRand() * 3)) % BLOCKDASH_LANES;

      if (pattern === 0) {
        for (let l = 0; l < BLOCKDASH_LANES; l++) {
          if (l === openLane) cells[l] = 'empty';
          else if (l === crackedLane) cells[l] = 'cracked';
          else cells[l] = 'solid';
        }
      } else if (pattern === 1) {
        for (let l = 0; l < BLOCKDASH_LANES; l++) {
          const roll = nextRand();
          if (l === openLane) cells[l] = 'low';
          else if (roll < 0.45) cells[l] = 'low';
          else if (roll < 0.72) cells[l] = 'solid';
          else cells[l] = 'cracked';
        }
      } else if (pattern === 2) {
        for (let l = 0; l < BLOCKDASH_LANES; l++) {
          if (l === openLane || l === (openLane + 3) % BLOCKDASH_LANES) {
            cells[l] = 'cracked';
          } else {
            cells[l] = nextRand() < 0.65 ? 'solid' : 'low';
          }
        }
      } else {
        for (let l = 0; l < BLOCKDASH_LANES; l++) {
          cells[l] = l === openLane || l === (openLane + 1) % BLOCKDASH_LANES ? 'empty' : 'solid';
        }
      }

      const spawnZ = -14.5;
      const meshes: Array<THREE.Mesh | null> = cells.map((kind, l) => {
        if (kind === 'empty') return null;
        const bx = -HALF_DECK_W + l * LANE_W + LANE_W / 2;
        const m = new THREE.Mesh(
          kind === 'low' ? lowGeo : solidGeo,
          kind === 'cracked' ? iceMat : kind === 'low' ? lowMat : solidMat
        );
        m.position.set(bx, kind === 'low' ? 0.42 : 1.2, spawnZ);
        m.castShadow = true;
        m.receiveShadow = true;
        scene.add(m);
        return m;
      });

      const hasLaser = waveCounter >= 3 && nextRand() < 0.44;
      let laserMesh: THREE.Mesh | null = null;
      if (hasLaser) {
        laserMesh = new THREE.Mesh(laserGeo, plasmaMat);
        laserMesh.position.set(0, 0.78, spawnZ + 1.9);
        scene.add(laserMesh);
      }

      waves.push({
        id: waveCounter,
        z: spawnZ,
        speed,
        cells,
        meshes,
        laserMesh,
        hasLaser
      });
    };

    const smashCrackedBlock = (w: WaveRow3D, laneIdx: number, uid: string) => {
      w.cells[laneIdx] = 'empty';
      const m = w.meshes[laneIdx];
      if (m) {
        vfx.spawnBurst(m.position.x, 1.3, m.position.z, 0x38bdf8, 18, 9.5);
        vfx.spawnRing(m.position.x, 0.2, m.position.z, 0xbae6fd, 3.0);
        scene.remove(m);
        w.meshes[laneIdx] = null;
      }
      if (uid === playerUid) {
        camShake = 0.26;
        soundService.playImpact(1.1);
      }
    };

    const triggerJumpOrSmash = (uid: string) => {
      const r = runners[uid];
      if (!r || r.eliminated) return;

      // Also smash any cracked ice block cleanly in front of runner!
      let smashed = false;
      waves.forEach((w) => {
        if (Math.abs(w.z - (r.z - 1.35)) < 1.85) {
          const lane = Math.floor((r.x + HALF_DECK_W) / LANE_W);
          for (let dl = -1; dl <= 1; dl++) {
            const cl = lane + dl;
            if (cl >= 0 && cl < BLOCKDASH_LANES && w.cells[cl] === 'cracked') {
              const bx = -HALF_DECK_W + cl * LANE_W + LANE_W / 2;
              if (Math.abs(bx - r.x) < LANE_W * 0.92) {
                smashCrackedBlock(w, cl, uid);
                smashed = true;
              }
            }
          }
        }
      });

      if (r.jumpY <= 0.08 && r.jumpVy === 0) {
        r.jumpVy = smashed ? 7.2 : 10.6;
        r.diving = true;
        r.diveTimer = 0.26;
        if (uid === playerUid) {
          vfx.spawnRing(r.x, 0.1, r.z, 0xfde047, 2.0);
          if (!smashed) soundService.playMove();
        }
      } else if (!r.diving && r.jumpY > 0.25) {
        r.diving = true;
        r.diveTimer = 0.3;
        r.jumpVy = Math.max(r.jumpVy, 2.6);
        r.vz = Math.min(r.vz, -4.5);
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
    window.addEventListener('resize', bundle.resize);

    const stepBotAi = (dt: number) => {
      const bot = runners[oppUid];
      if (!bot || bot.eliminated) return;
      const diff = botDifficultyRef.current;

      let targetX = bot.x;
      const targetZ = 5.2;
      const upcoming = waves
        .filter((w) => w.z < bot.z + 1.0 && w.z > bot.z - 12.0)
        .sort((a, b) => b.z - a.z);

      if (upcoming.length > 0) {
        const w = upcoming[0];
        const botLane = Math.max(0, Math.min(BLOCKDASH_LANES - 1, Math.floor((bot.x + HALF_DECK_W) / LANE_W)));
        let bestLane = botLane;
        let bestScore = -999;

        for (let l = 0; l < BLOCKDASH_LANES; l++) {
          const kind = w.cells[l];
          let sc = -Math.abs(l - botLane) * 14;
          if (kind === 'empty') sc += 92;
          else if (kind === 'cracked') sc += 64;
          else if (kind === 'low') sc += 45;
          else sc -= 120;
          if (diff === 'casual') sc += (Math.random() - 0.5) * 35;
          if (sc > bestScore) {
            bestScore = sc;
            bestLane = l;
          }
        }
        targetX = -HALF_DECK_W + bestLane * LANE_W + LANE_W / 2;

        const distZ = bot.z - w.z;
        const aheadKind = w.cells[botLane];
        if (distZ > 0 && distZ < 2.6 && (aheadKind === 'low' || aheadKind === 'cracked' || w.hasLaser)) {
          if (bot.jumpY <= 0.1) triggerJumpOrSmash(oppUid);
        }
      }

      const dx = targetX - bot.x;
      const dz = targetZ - bot.z;
      const spd = diff === 'master' ? 8.2 : diff === 'pro' ? 7.2 : 5.8;
      bot.vx += (Math.max(-1, Math.min(1, dx / 1.1)) * spd - bot.vx) * Math.min(1, dt * 10);
      bot.vz += (Math.max(-1, Math.min(1, dz / 1.8)) * spd * 0.7 - bot.vz) * Math.min(1, dt * 8);
      if (Math.hypot(bot.vx, bot.vz) > 0.35) bot.facing = Math.atan2(bot.vz, bot.vx);
    };

    const stepRunner = (uid: string, r: DashRunner, dt: number) => {
      if (r.eliminated) return;
      if (r.invulnTimer > 0) r.invulnTimer -= dt;
      if (r.diveTimer > 0) {
        r.diveTimer -= dt;
        if (r.diveTimer <= 0) r.diving = false;
      }

      r.x += r.vx * dt;
      r.z += r.vz * dt;
      r.x = Math.max(-HALF_DECK_W + 0.5, Math.min(HALF_DECK_W - 0.5, r.x));
      r.z = Math.max(DECK_MIN_Z, r.z);

      if (r.jumpY > 0 || r.jumpVy !== 0) {
        r.jumpY += r.jumpVy * dt;
        r.jumpVy -= 26 * dt;
        if (r.jumpY <= 0) {
          r.jumpY = 0;
          r.jumpVy = 0;
          r.diving = false;
        }
      }

      for (const w of waves) {
        if (Math.abs(r.z - w.z) < 0.96) {
          const lane = Math.max(0, Math.min(BLOCKDASH_LANES - 1, Math.floor((r.x + HALF_DECK_W) / LANE_W)));
          const kind = w.cells[lane];

          if (kind === 'solid') {
            r.z = Math.max(r.z, w.z + 1.0);
            r.vz = Math.max(0, w.speed);
          } else if (kind === 'cracked') {
            if (r.diving || r.jumpY > 0.55) {
              smashCrackedBlock(w, lane, uid);
            } else {
              r.z = Math.max(r.z, w.z + 1.0);
              r.vz = Math.max(0, w.speed);
            }
          } else if (kind === 'low' && r.jumpY < 0.85) {
            r.z = Math.max(r.z, w.z + 0.82);
            r.vz = Math.max(0, w.speed);
          }
        }

        if (w.hasLaser && Math.abs(r.z - (w.z + 1.9)) < 0.5 && r.jumpY < 0.85 && r.invulnTimer <= 0) {
          r.vz = 9.8;
          vfx.spawnBurst(r.x, 0.9, r.z, 0xf43f5e, 10, 7);
          if (uid === playerUid) {
            camShake = 0.35;
            soundService.playFalseStart();
          }
        }
      }

      if (r.z > DECK_MAX_Z + 0.8) {
        if (r.invulnTimer <= 0) {
          r.lives = Math.max(0, r.lives - 1);
          vfx.spawnBurst(r.x, 0.5, DECK_MAX_Z, 0xf43f5e, 20, 10);
          soundService.playImpact(1.35);
          if (r.lives <= 0) {
            r.eliminated = true;
          } else {
            r.x = uid === playerUid ? -2.2 : 2.2;
            r.z = 2.0;
            r.vx = 0;
            r.vz = 0;
            r.jumpY = 3.2;
            r.invulnTimer = 1.45;
          }
        } else {
          r.z = DECK_MAX_Z;
        }
      }
    };

    const camLook = new THREE.Vector3(0, 1.0, 0);
    let rafId = 0;
    let lastTime = performance.now();

    const frame = (now: number) => {
      rafId = requestAnimationFrame(frame);
      const dt = Math.min(0.04, (now - lastTime) / 1000);
      lastTime = now;
      elapsed += dt;

      trackScroll += dt;
      deckTex.offset.y -= dt * 1.45;
      bundle.updateBackdrop(dt, elapsed, trackScroll);
      vfx.update(dt);
      if (camShake > 0) camShake = Math.max(0, camShake - dt * 1.4);

      const gs = gameStateRef.current as BlockDashState | undefined;
      if (gs && gs.roundNumber !== activeRoundNum) {
        activeRoundNum = gs.roundNumber;
        resetLocalRound(gs.seed);
      }

      if (gs && gs.roundWinner === null && roomRef.current?.status === 'playing') {
        spawnCooldown -= dt;
        if (spawnCooldown <= 0) {
          spawnWaveRow();
          spawnCooldown = Math.max(1.25, 2.25 - waveCounter * 0.045);
        }

        for (let i = waves.length - 1; i >= 0; i--) {
          const w = waves[i];
          w.z += w.speed * dt;
          w.meshes.forEach((m) => {
            if (m) m.position.z = w.z;
          });
          if (w.laserMesh) w.laserMesh.position.z = w.z + 1.9;
          if (w.z > DECK_MAX_Z + 4.5) {
            w.meshes.forEach((m) => m && scene.remove(m));
            if (w.laserMesh) scene.remove(w.laserMesh);
            waves.splice(i, 1);
          }
        }

        const me = runners[playerUid];
        if (me && !me.eliminated) {
          let kx = 0;
          let kz = 0;
          if (keysDown.has('a') || keysDown.has('arrowleft')) kx -= 1;
          if (keysDown.has('d') || keysDown.has('arrowright')) kx += 1;
          if (keysDown.has('w') || keysDown.has('arrowup')) kz -= 1;
          if (keysDown.has('s') || keysDown.has('arrowdown')) kz += 1;
          if (Math.abs(inputRef.current.dx) > 0.05 || Math.abs(inputRef.current.dy) > 0.05) {
            kx = inputRef.current.dx;
            kz = inputRef.current.dy;
          }
          const mag = Math.hypot(kx, kz);
          if (mag > 1) {
            kx /= mag;
            kz /= mag;
          }

          const SPEED = 8.4;
          me.vx += (kx * SPEED - me.vx) * Math.min(1, dt * 12);
          me.vz += (kz * SPEED - me.vz) * Math.min(1, dt * 12);
          if (Math.hypot(kx, kz) > 0.12) me.facing = Math.atan2(kz, kx);

          if (inputRef.current.actionQueued) {
            inputRef.current.actionQueued = false;
            triggerJumpOrSmash(playerUid);
          }
          stepRunner(playerUid, me, dt);
        }

        const rival = runners[oppUid];
        if (rival) {
          if (isBotPlaying) {
            stepBotAi(dt);
            stepRunner(oppUid, rival, dt);
          } else if (gs.players?.[oppUid]) {
            const np = gs.players[oppUid];
            rival.x += (np.x * 0.04 - rival.x) * Math.min(1, dt * 16);
            rival.z += (np.y * 0.04 - rival.z) * Math.min(1, dt * 16);
            rival.jumpY = np.z * 0.04;
            rival.diving = np.diving;
            rival.lives = np.lives;
            rival.eliminated = np.lives <= 0;
          }
        }

        // Player-vs-Player Stumble Shove
        if (me && rival && !me.eliminated && !rival.eliminated && Math.abs(me.jumpY - rival.jumpY) < 1.1) {
          const dx = me.x - rival.x;
          const dz = me.z - rival.z;
          const d = Math.hypot(dx, dz);
          if (d < 1.15 && d > 0.01) {
            const nx = dx / d;
            const nz = dz / d;
            me.vx += nx * 4.0;
            me.vz += nz * 4.0;
            if (isBotPlaying) {
              rival.vx -= nx * (me.diving ? 6.5 : 4.0);
              rival.vz -= nz * (me.diving ? 6.5 : 4.0);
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
              x: Math.round(me.x * 25),
              y: Math.round(me.z * 25),
              z: Math.round(me.jumpY * 25),
              vz: Math.round(me.jumpVy * 25),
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
      }

      const me = runners[playerUid];
      const rival = runners[oppUid];
      if (me) {
        updateStumbleCharacterPose(rigMe, {
          x: me.x,
          floorY: 0,
          jumpY: me.jumpY,
          z: me.z,
          vx: me.vx,
          vz: -4.2 + me.vz, // Always sprinting forward relative to moving conveyor track!
          facing: Math.hypot(me.vx, me.vz) > 0.35 ? me.facing : -Math.PI / 2,
          diving: me.diving,
          eliminated: me.eliminated,
          invuln: me.invulnTimer > 0,
          dt,
          elapsed,
          vfx
        });
      }
      if (rival) {
        updateStumbleCharacterPose(rigOpp, {
          x: rival.x,
          floorY: 0,
          jumpY: rival.jumpY,
          z: rival.z,
          vx: rival.vx,
          vz: -4.2 + rival.vz,
          facing: Math.hypot(rival.vx, rival.vz) > 0.35 ? rival.facing : -Math.PI / 2,
          diving: rival.diving,
          eliminated: rival.eliminated,
          invuln: rival.invulnTimer > 0,
          dt,
          elapsed
        });
      }

      // Dynamic 3D Chase Camera behind runners looking straight into incoming wave tunnel
      const cx = (me?.x || 0) * 0.45 + (Math.random() - 0.5) * camShake;
      const cz = 17.5 + (me?.z || 4) * 0.25;
      camera.position.x += (cx - camera.position.x) * Math.min(1, dt * 6);
      camera.position.y += (8.6 - camera.position.y) * Math.min(1, dt * 6) + (Math.random() - 0.5) * camShake;
      camera.position.z += (cz - camera.position.z) * Math.min(1, dt * 6);
      camLook.lerp(new THREE.Vector3((me?.x || 0) * 0.25, 1.3, -2.5), Math.min(1, dt * 7));
      camera.lookAt(camLook);

      renderer.render(scene, camera);
    };

    rafId = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('resize', bundle.resize);
      clearWavesMeshes();
      solidGeo.dispose();
      lowGeo.dispose();
      laserGeo.dispose();
      bundle.dispose();
    };
  }, [p1Uid, p2Uid, playerUid, oppUid, oppName, isHost, isBotPlaying]);

  return (
    <div className="w-full max-w-[820px] mx-auto flex-1 min-h-0 flex flex-col items-center justify-center select-none gap-1.5 sm:gap-2 px-0.5 sm:px-1">
      {/* Shield Hearts & Escalating Wave HUD */}
      <div className="w-full console-bezel rounded-2xl px-3 sm:px-4 py-2 border border-cyan-500/35 flex items-center justify-between gap-2 text-xs font-bold shrink-0">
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

      {/* True WebGL 3D Block Dash Viewport — fills portrait mobile height cleanly */}
      <div
        className="relative w-full flex-1 min-h-[360px] max-h-[68dvh] sm:flex-none sm:h-auto sm:aspect-[680/540] sm:max-h-[70dvh] sm:max-w-[740px] rounded-2xl sm:rounded-3xl overflow-hidden shadow-[0_24px_65px_rgba(0,0,0,0.92)] border-2 border-cyan-500/45 bg-[#0f1733] mx-auto touch-none"
      >
        <canvas ref={canvasRef} className="w-full h-full block select-none" />

        {gameState?.roundWinner && (
          <div className="absolute inset-x-0 top-1/2 -translate-y-1/2 z-30 py-4 bg-black/75 backdrop-blur-sm text-center pointer-events-none">
            <span className="font-['Outfit'] font-black text-2xl sm:text-3xl text-cyan-300">
              {gameState.roundWinner === playerUid ? '🏆 BLOCK MASTER! +1 CROWN' : `🤖 ${oppName.toUpperCase()} WINS ROUND`}
            </span>
          </div>
        )}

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
        3D Sky-Track &bull; Dodge walls &amp; plasma lasers &bull; Press Space or <span className="text-cyan-300 font-bold">JUMP / SMASH</span> to shatter cracked cyan blocks!
      </p>
    </div>
  );
};
