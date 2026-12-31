import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import type { AuthoritativeRoomState } from '../../types/room';
import type { TileDashState } from '../../types/game';
import { TIPTOE_COLS, TIPTOE_ROWS, generateTipToeTruthGrid } from '../../engine/tileDashEngine';
import {
  createStumbleCharacterRig,
  createStumbleScene,
  updateStumbleCharacterPose
} from './stumble3d';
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
  z: number;
  vx: number;
  vz: number;
  jumpY: number;
  jumpVy: number;
  facing: number;
  diving: boolean;
  diveTimer: number;
  fallingTimer: number;
}

const TILE_W = 2.25;
const TILE_D = 2.25;
const BRIDGE_W = TIPTOE_COLS * TILE_W; // ~11.25m
const BRIDGE_HALF_W = BRIDGE_W / 2;
const BRIDGE_TOP_Z = -13.5; // Crown podium sits further at -16.5!
const START_DECK_Z = BRIDGE_TOP_Z + TIPTOE_ROWS * TILE_D + 1.5; // +15.0
const CROWN_Z = BRIDGE_TOP_Z - 2.6; // -16.1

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

    const bundle = createStumbleScene(canvas, 'emerald');
    const { scene, camera, renderer, vfx } = bundle;

    // 1. Start Launch Platform & Golden Crown Sanctuary Platform
    const startPad = new THREE.Mesh(
      new THREE.BoxGeometry(BRIDGE_W + 2.4, 1.0, 4.0),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4, metalness: 0.2 })
    );
    startPad.position.set(0, -0.5, START_DECK_Z + 0.5);
    startPad.receiveShadow = true;
    scene.add(startPad);

    const crownPad = new THREE.Mesh(
      new THREE.BoxGeometry(BRIDGE_W + 2.8, 1.1, 4.8),
      new THREE.MeshStandardMaterial({
        color: 0xf59e0b,
        emissive: 0xb45309,
        emissiveIntensity: 0.35,
        roughness: 0.25,
        metalness: 0.5
      })
    );
    crownPad.position.set(0, -0.5, CROWN_Z);
    crownPad.receiveShadow = true;
    scene.add(crownPad);

    // Towering Spinning 3D Golden Crown Trophy above Finish Sanctuary!
    const crownGroup = new THREE.Group();
    crownGroup.position.set(0, 1.65, CROWN_Z);
    const crownGoldMat = new THREE.MeshStandardMaterial({
      color: 0xfde047,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.55,
      metalness: 0.88,
      roughness: 0.16
    });
    const crownBase = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 0.9, 0.65, 8), crownGoldMat);
    crownGroup.add(crownBase);
    for (let pt = 0; pt < 6; pt++) {
      const ang = (pt / 6) * Math.PI * 2;
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.72, 6), crownGoldMat);
      spike.position.set(Math.cos(ang) * 0.82, 0.62, Math.sin(ang) * 0.82);
      crownGroup.add(spike);
    }
    scene.add(crownGroup);

    // 2. Build 5x12 3D Tile Meshes
    const tileGeo = new THREE.BoxGeometry(TILE_W * 0.92, 0.48, TILE_D * 0.92);
    const tileMeshes: THREE.Mesh[] = [];
    const midRow = Math.floor(TIPTOE_ROWS / 2);

    for (let r = 0; r < TIPTOE_ROWS; r++) {
      const isMidIsland = r === midRow;
      for (let c = 0; c < TIPTOE_COLS; c++) {
        const tx = -BRIDGE_HALF_W + c * TILE_W + TILE_W / 2;
        const tz = BRIDGE_TOP_Z + r * TILE_D + TILE_D / 2;
        const mat = new THREE.MeshStandardMaterial({
          color: isMidIsland ? 0x10b981 : 0x334155,
          emissive: isMidIsland ? 0x059669 : 0x0f172a,
          emissiveIntensity: isMidIsland ? 0.45 : 0.15,
          roughness: 0.25,
          metalness: 0.35
        });
        const m = new THREE.Mesh(tileGeo, mat);
        m.position.set(tx, -0.24, tz);
        m.castShadow = true;
        m.receiveShadow = true;
        scene.add(m);
        tileMeshes.push(m);
      }
    }

    // 3. Spinning 3D Mid-Bridge Sweeper Laser Bar on Row 6
    const sweeperZ = BRIDGE_TOP_Z + midRow * TILE_D + TILE_D / 2;
    const sweeperHub = new THREE.Group();
    sweeperHub.position.set(0, 0.55, sweeperZ);
    const hubPost = new THREE.Mesh(
      new THREE.CylinderGeometry(0.45, 0.55, 1.3, 12),
      new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.6, roughness: 0.25 })
    );
    const sweeperBar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16, 0.16, 11.2, 12),
      new THREE.MeshStandardMaterial({ color: 0xf43f5e, emissive: 0xfb7185, emissiveIntensity: 1.25 })
    );
    sweeperBar.rotation.z = Math.PI / 2;
    sweeperHub.add(hubPost, sweeperBar);
    scene.add(sweeperHub);

    // Character Rigs
    const rigMe = createStumbleCharacterRig('YOU', 'gold');
    const rigOpp = createStumbleCharacterRig(oppName, 'cyan');
    scene.add(rigMe.root, rigOpp.root);

    let activeRoundNum = gameStateRef.current?.roundNumber || 1;
    let truthGrid = generateTipToeTruthGrid(gameStateRef.current?.seed || 777, TIPTOE_COLS, TIPTOE_ROWS);
    let revealedTrue = new Set<number>();
    let brokenTimers = Array(TIPTOE_COLS * TIPTOE_ROWS).fill(0);
    let roundResolvedLocal = false;
    let elapsed = 0;
    let lastSyncTs = 0;
    let botDecisionTimer = 0;
    let botTarget = { x: 2.0, z: START_DECK_Z };

    const makeRunner = (offsetX: number): TipRunner => ({
      x: offsetX,
      z: START_DECK_Z,
      vx: 0,
      vz: 0,
      jumpY: 0,
      jumpVy: 0,
      facing: -Math.PI / 2,
      diving: false,
      diveTimer: 0,
      fallingTimer: 0
    });

    let runners: Record<string, TipRunner> = {
      [p1Uid]: makeRunner(-2.0),
      [p2Uid]: makeRunner(2.0)
    };

    const resetLocalRound = (newSeed: number) => {
      truthGrid = generateTipToeTruthGrid(newSeed, TIPTOE_COLS, TIPTOE_ROWS);
      revealedTrue = new Set<number>();
      brokenTimers = Array(TIPTOE_COLS * TIPTOE_ROWS).fill(0);
      roundResolvedLocal = false;
      tileMeshes.forEach((m, idx) => {
        const r = Math.floor(idx / TIPTOE_COLS);
        const isMid = r === midRow;
        m.visible = true;
        const mat = m.material as THREE.MeshStandardMaterial;
        mat.color.setHex(isMid ? 0x10b981 : 0x334155);
        mat.emissive.setHex(isMid ? 0x059669 : 0x0f172a);
        mat.emissiveIntensity = isMid ? 0.45 : 0.15;
      });
      runners = {
        [p1Uid]: makeRunner(-2.0),
        [p2Uid]: makeRunner(2.0)
      };
      setDiscoveredUi(0);
      setMyProgressUi(0);
    };

    const triggerJumpOrDive = (uid: string) => {
      const r = runners[uid];
      if (!r || r.fallingTimer > 0) return;
      if (r.jumpY <= 0.08 && r.jumpVy === 0) {
        r.jumpVy = 9.4;
        if (uid === playerUid) {
          vfx.spawnRing(r.x, 0.1, r.z, 0x34d399, 1.9);
          soundService.playMove();
        }
      } else if (!r.diving && r.jumpY > 0.25) {
        r.diving = true;
        r.diveTimer = 0.28;
        r.jumpVy = Math.max(r.jumpVy, 2.5);
        r.vx = Math.cos(r.facing) * 7.8;
        r.vz = Math.sin(r.facing) * 7.8;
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
    window.addEventListener('resize', bundle.resize);

    const stepRunnerTileChecks = (uid: string, r: TipRunner) => {
      if (r.jumpY > 0.18 || r.fallingTimer > 0) return;

      // Safe Start Deck or Golden Crown Sanctuary!
      if (r.z >= BRIDGE_TOP_Z + TIPTOE_ROWS * TILE_D - 0.15 || r.z <= BRIDGE_TOP_Z - 0.25) {
        return;
      }

      const col = Math.floor((r.x + BRIDGE_HALF_W) / TILE_W);
      const row = Math.floor((r.z - BRIDGE_TOP_Z) / TILE_D);
      if (col < 0 || col >= TIPTOE_COLS || row < 0 || row >= TIPTOE_ROWS) {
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

      if (truthGrid[idx] || row === midRow) {
        if (!revealedTrue.has(idx)) {
          revealedTrue.add(idx);
          const m = tileMeshes[idx];
          const mat = m.material as THREE.MeshStandardMaterial;
          mat.color.setHex(0x34d399);
          mat.emissive.setHex(0x10b981);
          mat.emissiveIntensity = 0.7;
          vfx.spawnBurst(m.position.x, 0.2, m.position.z, 0x34d399, 8, 5);
          if (uid === playerUid) soundService.playClick();
          if (!isBotPlaying && uid === playerUid) {
            onDispatchRef.current('TILEDASH_REVEAL', { tileIdx: idx });
          }
        }
      } else {
        brokenTimers[idx] = 3.8;
        r.fallingTimer = 0.72;
        const m = tileMeshes[idx];
        m.visible = false;
        vfx.spawnBurst(m.position.x, 0.1, m.position.z, 0x38bdf8, 16, 8);
        soundService.playImpact(1.1);
      }
    };

    const stepBotAi = (dt: number) => {
      const bot = runners[oppUid];
      if (!bot || bot.fallingTimer > 0) return;

      botDecisionTimer -= dt;
      const diff = botDifficultyRef.current;

      if (botDecisionTimer <= 0) {
        botDecisionTimer = diff === 'master' ? 0.14 : diff === 'pro' ? 0.22 : 0.34;
        const curRow = Math.min(TIPTOE_ROWS, Math.max(-1, Math.floor((bot.z - BRIDGE_TOP_Z) / TILE_D)));

        if (curRow <= 0) {
          botTarget = { x: 0, z: CROWN_Z };
          if (bot.z < BRIDGE_TOP_Z + 1.1 && bot.jumpY <= 0.1) triggerJumpOrDive(oppUid);
        } else {
          const targetRow = curRow - 1;
          const candidates: Array<{ col: number; score: number }> = [];
          for (let c = 0; c < TIPTOE_COLS; c++) {
            const idx = targetRow * TIPTOE_COLS + c;
            if (brokenTimers[idx] > 0) continue;
            const tileX = -BRIDGE_HALF_W + c * TILE_W + TILE_W / 2;
            let sc = -Math.abs(tileX - bot.x) * 3;
            if (revealedTrue.has(idx)) sc += 120;
            else if (truthGrid[idx] && Math.random() < (diff === 'master' ? 0.48 : diff === 'pro' ? 0.3 : 0.12)) sc += 45;
            candidates.push({ col: c, score: sc + (Math.random() - 0.5) * 18 });
          }
          candidates.sort((a, b) => b.score - a.score);
          const pickCol = candidates[0]?.col ?? Math.floor(TIPTOE_COLS / 2);
          botTarget = {
            x: -BRIDGE_HALF_W + pickCol * TILE_W + TILE_W / 2,
            z: BRIDGE_TOP_Z + targetRow * TILE_D + TILE_D / 2
          };
        }
      }

      const dx = botTarget.x - bot.x;
      const dz = botTarget.z - bot.z;
      const dist = Math.hypot(dx, dz) || 1;
      const spd = diff === 'master' ? 5.2 : diff === 'pro' ? 4.6 : 3.9;
      if (!bot.diving) {
        bot.vx += ((dx / dist) * spd - bot.vx) * Math.min(1, dt * 8);
        bot.vz += ((dz / dist) * spd - bot.vz) * Math.min(1, dt * 8);
        bot.facing = Math.atan2(bot.vz, bot.vx);
      }
    };

    const stepRunnerPhysics = (uid: string, r: TipRunner, dt: number) => {
      if (r.fallingTimer > 0) {
        r.fallingTimer -= dt;
        r.jumpY -= 12 * dt;
        if (r.fallingTimer <= 0) {
          r.x = uid === playerUid ? -2.0 : 2.0;
          r.z = START_DECK_Z;
          r.vx = 0;
          r.vz = 0;
          r.jumpY = 2.4;
          r.jumpVy = 0;
          r.diving = false;
        }
        return;
      }

      if (r.diving) {
        r.diveTimer -= dt;
        if (r.diveTimer <= 0) r.diving = false;
      }

      r.x += r.vx * dt;
      r.z += r.vz * dt;
      r.x = Math.max(-BRIDGE_HALF_W - 0.8, Math.min(BRIDGE_HALF_W + 0.8, r.x));
      r.z = Math.max(CROWN_Z - 0.4, Math.min(START_DECK_Z + 1.2, r.z));

      if (r.jumpY > 0 || r.jumpVy !== 0) {
        r.jumpY += r.jumpVy * dt;
        r.jumpVy -= 24 * dt;
        if (r.jumpY <= 0) {
          r.jumpY = 0;
          r.jumpVy = 0;
          r.diving = false;
          stepRunnerTileChecks(uid, r);
        }
      } else {
        stepRunnerTileChecks(uid, r);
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

      crownGroup.rotation.y = elapsed * 2.1;
      crownGroup.position.y = 1.65 + Math.sin(elapsed * 3.5) * 0.16;
      sweeperHub.rotation.y = elapsed * 1.9;
      bundle.updateBackdrop(dt, elapsed);
      vfx.update(dt);

      const gs = gameStateRef.current as TileDashState | undefined;
      if (gs && gs.roundNumber !== activeRoundNum) {
        activeRoundNum = gs.roundNumber;
        resetLocalRound(gs.seed);
      }

      if (gs && gs.roundWinner === null && roomRef.current?.status === 'playing') {
        if (Array.isArray(gs.revealedTrue)) {
          gs.revealedTrue.forEach((idx: number) => {
            if (!revealedTrue.has(idx)) {
              revealedTrue.add(idx);
              const m = tileMeshes[idx];
              if (m) {
                const mat = m.material as THREE.MeshStandardMaterial;
                mat.color.setHex(0x34d399);
                mat.emissive.setHex(0x10b981);
                mat.emissiveIntensity = 0.7;
              }
            }
          });
        }

        for (let i = 0; i < brokenTimers.length; i++) {
          if (brokenTimers[i] > 0) {
            brokenTimers[i] = Math.max(0, brokenTimers[i] - dt);
            if (brokenTimers[i] === 0 && tileMeshes[i]) {
              tileMeshes[i].visible = true;
            }
          }
        }

        const me = runners[playerUid];
        if (me) {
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

          if (!me.diving && me.fallingTimer <= 0) {
            const SPEED = 5.6;
            me.vx += (kx * SPEED - me.vx) * Math.min(1, dt * 12);
            me.vz += (kz * SPEED - me.vz) * Math.min(1, dt * 12);
            if (Math.hypot(kx, kz) > 0.12) me.facing = Math.atan2(kz, kx);
          }

          if (inputRef.current.jumpQueued) {
            inputRef.current.jumpQueued = false;
            triggerJumpOrDive(playerUid);
          }

          stepRunnerPhysics(playerUid, me, dt);
          const pct = Math.max(0, Math.min(100, Math.round(((START_DECK_Z - me.z) / (START_DECK_Z - CROWN_Z)) * 100)));
          setMyProgressUi(pct);
        }

        const rival = runners[oppUid];
        if (rival) {
          if (isBotPlaying) {
            stepBotAi(dt);
            stepRunnerPhysics(oppUid, rival, dt);
          } else if (gs.players?.[oppUid]) {
            const np = gs.players[oppUid];
            rival.x += (np.x * 0.04 - rival.x) * Math.min(1, dt * 16);
            rival.z += (np.y * 0.04 - rival.z) * Math.min(1, dt * 16);
            rival.jumpY = np.z * 0.04;
            rival.diving = np.diving;
            stepRunnerTileChecks(oppUid, rival);
          }
        }

        // Rotating Mid-Bridge Sweeper Laser Collision Check
        const beamAngle = -sweeperHub.rotation.y;
        const cosB = Math.cos(beamAngle);
        const sinB = Math.sin(beamAngle);
        [
          { uid: playerUid, r: me },
          { uid: oppUid, r: rival }
        ].forEach(({ uid, r }) => {
          if (!r || r.fallingTimer > 0 || r.jumpY > 0.85) return;
          const relX = r.x;
          const relZ = r.z - sweeperZ;
          const projAlong = relX * cosB + relZ * sinB;
          const perpDist = Math.abs(-relX * sinB + relZ * cosB);
          if (Math.abs(projAlong) < 5.6 && perpDist < 0.65) {
            r.vx += -sinB * 6.5;
            r.vz += cosB * 6.5;
            if (uid === playerUid) soundService.playImpact(0.8);
          }
        });

        setDiscoveredUi(revealedTrue.size);

        if (!isBotPlaying && me && Date.now() - lastSyncTs > 42) {
          lastSyncTs = Date.now();
          onDispatchRef.current('STUMBLE_SYNC', {
            game: 'tiledash',
            state: {
              x: Math.round(me.x * 25),
              y: Math.round(me.z * 25),
              z: Math.round(me.jumpY * 25),
              vz: Math.round(me.jumpVy * 25),
              diving: me.diving,
              stunnedUntil: me.fallingTimer > 0 ? Date.now() + 600 : 0,
              updatedAt: Date.now()
            }
          });
        }

        if (!roundResolvedLocal && (isHost || isBotPlaying)) {
          if (me && me.fallingTimer <= 0 && Math.hypot(me.x, me.z - CROWN_Z) < 1.65) {
            roundResolvedLocal = true;
            soundService.playGoal();
            vfx.spawnBurst(0, 1.5, CROWN_Z, 0xfde047, 26, 10);
            onDispatchRef.current('STUMBLE_ROUND_WIN', { winnerUid: playerUid });
          } else if (rival && rival.fallingTimer <= 0 && Math.hypot(rival.x, rival.z - CROWN_Z) < 1.65) {
            roundResolvedLocal = true;
            onDispatchRef.current('STUMBLE_ROUND_WIN', { winnerUid: oppUid });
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
          vz: me.vz,
          facing: me.facing,
          diving: me.diving,
          eliminated: false,
          fallingSpin: me.fallingTimer > 0,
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
          vz: rival.vz,
          facing: rival.facing,
          diving: rival.diving,
          eliminated: false,
          fallingSpin: rival.fallingTimer > 0,
          dt,
          elapsed
        });
      }

      // Dynamic 3rd-Person Chase Camera climbing up the bridge toward the Golden Crown!
      const px = me?.x || 0;
      const pz = me?.z ?? START_DECK_Z;
      camera.position.x += (px * 0.55 - camera.position.x) * Math.min(1, dt * 6);
      camera.position.y += (8.0 - camera.position.y) * Math.min(1, dt * 6);
      camera.position.z += (pz + 11.2 - camera.position.z) * Math.min(1, dt * 6);
      camLook.lerp(new THREE.Vector3(px * 0.3, 1.1, pz - 7.5), Math.min(1, dt * 7));
      camera.lookAt(camLook);

      renderer.render(scene, camera);
    };

    rafId = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('resize', bundle.resize);
      tileGeo.dispose();
      bundle.dispose();
    };
  }, [p1Uid, p2Uid, playerUid, oppUid, oppName, isHost, isBotPlaying]);

  return (
    <div className="w-full max-w-[820px] mx-auto flex-1 min-h-0 flex flex-col items-center justify-center select-none gap-1.5 sm:gap-2 px-0.5 sm:px-1">
      {/* Bridge Progress & Proven Tiles Strip */}
      <div className="w-full console-bezel rounded-2xl px-3 sm:px-4 py-2 border border-emerald-500/35 flex items-center justify-between gap-2 text-xs font-bold shrink-0">
        <div className="text-amber-300 font-black">PROGRESS: {myProgressUi}%</div>

        <div className="px-3 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/50 text-emerald-200 font-mono text-[11px]">
          {discoveredUi} SAFE
        </div>

        <div className="text-cyan-300 font-black">👑 FIRST TO 3</div>
      </div>

      {/* True WebGL 3D Tip-Toe Bridge Arena — fills portrait mobile height cleanly */}
      <div
        className="relative w-full flex-1 min-h-[360px] max-h-[68dvh] sm:flex-none sm:h-auto sm:aspect-[680/540] sm:max-h-[70dvh] sm:max-w-[740px] rounded-2xl sm:rounded-3xl overflow-hidden shadow-[0_24px_65px_rgba(0,0,0,0.92)] border-2 border-emerald-500/45 bg-[#111538] mx-auto touch-none"
      >
        <canvas ref={canvasRef} className="w-full h-full block select-none" />

        {gameState?.roundWinner && (
          <div className="absolute inset-x-0 top-1/2 -translate-y-1/2 z-30 py-4 bg-black/75 backdrop-blur-sm text-center pointer-events-none">
            <span className="font-['Outfit'] font-black text-2xl sm:text-3xl text-emerald-300">
              {gameState.roundWinner === playerUid ? '👑 CROWN CLAIMED! +1 POINT' : `🤖 ${oppName.toUpperCase()} GRABBED CROWN`}
            </span>
          </div>
        )}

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
        3D Sky Bridge &bull; Step carefully to reveal Safe Steel tiles, avoid Trap Glass &amp; dive onto the Golden Crown!
      </p>
    </div>
  );
};
