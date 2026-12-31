import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import type { AuthoritativeRoomState } from '../../types/room';
import type { HexDropState } from '../../types/game';
import {
  HEX_COORDS,
  HEX_LAYERS,
  HEX_SIZE,
  findClosestHexIndex
} from '../../engine/hexDropEngine';
import {
  createStumbleCharacterRig,
  createStumbleScene,
  updateStumbleCharacterPose
} from './stumble3d';
import { StumbleTouchControls } from './StumbleTouchControls';
import { soundService } from '../../services/sound';
import { normalizeBotDifficulty, type BotDifficulty } from '../../engine/cyberBotAi';

interface HexDropViewProps {
  room: AuthoritativeRoomState<any>;
  playerUid: string;
  botDifficulty?: BotDifficulty;
  onDispatchAction: (type: string, payload: any) => void;
}

interface HexTile3D {
  status: 'solid' | 'cracking' | 'fallen';
  crackTimer: number;
  fallVelY: number;
  mesh: THREE.Mesh;
  baseY: number;
  baseColor: number;
}

interface RunnerRuntime {
  x: number; // pixel coords in [-120..120] -> mapped to 3D meters via * WORLD_SCALE
  y: number;
  vx: number;
  vy: number;
  z: number; // vertical jump height (pixels -> meters via * WORLD_SCALE)
  vz: number;
  layer: number;
  facing: number;
  diving: boolean;
  diveTimer: number;
  eliminated: boolean;
}

const WORLD_SCALE = 0.056; // 32px hex -> ~1.79m in 3D space
const LAYER_GAP_Y = 5.6;
const LAYER_COLORS = [0xf59e0b, 0x06b6d4, 0xec4899];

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

    const bundle = createStumbleScene(canvas, 'cosmic');
    const { scene, camera, renderer, vfx } = bundle;

    // 3D Faceted Hexagonal Prism Geometry (pointed vertex alignment to match HEX_COORDS cleanly)
    const hexGeo = new THREE.CylinderGeometry(HEX_SIZE * WORLD_SCALE * 0.94, HEX_SIZE * WORLD_SCALE * 0.98, 0.56, 6);
    const hexTiles3D: HexTile3D[][] = [];

    for (let l = 0; l < HEX_LAYERS; l++) {
      const layerY = -l * LAYER_GAP_Y;
      const baseColor = LAYER_COLORS[l];
      const layerArr: HexTile3D[] = [];

      HEX_COORDS.forEach((h) => {
        const mat = new THREE.MeshStandardMaterial({
          color: baseColor,
          emissive: baseColor,
          emissiveIntensity: 0.16,
          roughness: 0.28,
          metalness: 0.22
        });
        const mesh = new THREE.Mesh(hexGeo, mat);
        mesh.position.set(h.cx * WORLD_SCALE, layerY - 0.28, h.cy * WORLD_SCALE);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        scene.add(mesh);

        layerArr.push({
          status: 'solid',
          crackTimer: 0,
          fallVelY: 0,
          mesh,
          baseY: layerY - 0.28,
          baseColor
        });
      });

      hexTiles3D.push(layerArr);
    }

    // Create Articulated 3D Stumble Character Rigs
    const rigMe = createStumbleCharacterRig('YOU', 'gold');
    const rigOpp = createStumbleCharacterRig(oppName, 'cyan');
    scene.add(rigMe.root, rigOpp.root);

    let activeRoundNum = gameStateRef.current?.roundNumber || 1;
    let roundResolvedLocal = false;
    let elapsed = 0;
    let lastSyncTs = 0;
    let lastAppliedCrackTs = 0;
    let botDecisionTimer = 0;
    let botTargetVec = { x: 0, y: 0 };
    let camShake = 0;

    const resetRunners = (): Record<string, RunnerRuntime> => ({
      [p1Uid]: { x: -78, y: 0, vx: 0, vy: 0, z: 0, vz: 0, layer: 0, facing: 0, diving: false, diveTimer: 0, eliminated: false },
      [p2Uid]: { x: 78, y: 0, vx: 0, vy: 0, z: 0, vz: 0, layer: 0, facing: Math.PI, diving: false, diveTimer: 0, eliminated: false }
    });
    let runners = resetRunners();

    const resetBoardVisuals = () => {
      for (let l = 0; l < HEX_LAYERS; l++) {
        HEX_COORDS.forEach((h, i) => {
          const t = hexTiles3D[l][i];
          t.status = 'solid';
          t.crackTimer = 0;
          t.fallVelY = 0;
          t.mesh.visible = true;
          t.mesh.position.set(h.cx * WORLD_SCALE, t.baseY, h.cy * WORLD_SCALE);
          t.mesh.rotation.set(0, 0, 0);
          const mat = t.mesh.material as THREE.MeshStandardMaterial;
          mat.color.setHex(t.baseColor);
          mat.emissive.setHex(t.baseColor);
          mat.emissiveIntensity = 0.16;
          mat.opacity = 1;
          mat.transparent = false;
        });
      }
      runners = resetRunners();
      roundResolvedLocal = false;
      setDiveReadyUi(true);
    };

    const crackTile = (layer: number, hexIdx: number, actorUid: string) => {
      if (layer < 0 || layer >= HEX_LAYERS || hexIdx < 0 || hexIdx >= HEX_COORDS.length) return;
      const tile = hexTiles3D[layer][hexIdx];
      if (tile.status === 'solid') {
        tile.status = 'cracking';
        tile.crackTimer = 0.56;
        const mat = tile.mesh.material as THREE.MeshStandardMaterial;
        mat.color.setHex(0xffffff);
        mat.emissive.setHex(0xf43f5e);
        mat.emissiveIntensity = 0.9;
        if (!isBotPlaying && actorUid === playerUid) {
          onDispatchRef.current('HEXDROP_STEP', { layer, hexIdx });
        }
      }
    };

    const triggerJumpOrDive = (uid: string) => {
      const r = runners[uid];
      if (!r || r.eliminated) return;
      if (r.z <= 1.5 && r.vz === 0) {
        r.vz = 158;
        if (uid === playerUid) {
          vfx.spawnRing(r.x * WORLD_SCALE, -r.layer * LAYER_GAP_Y, r.y * WORLD_SCALE, 0xfde047, 2.2);
          soundService.playMove();
          setDiveReadyUi(true);
        }
      } else if (!r.diving && r.diveTimer <= 0 && r.z > 8) {
        r.diving = true;
        r.diveTimer = 0.34;
        r.vz = Math.max(r.vz, 58);
        r.vx = Math.cos(r.facing) * 205;
        r.vy = Math.sin(r.facing) * 205;
        if (uid === playerUid) {
          vfx.spawnBurst(r.x * WORLD_SCALE, -r.layer * LAYER_GAP_Y + r.z * WORLD_SCALE, r.y * WORLD_SCALE, 0xfde047, 10, 6);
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
    window.addEventListener('resize', bundle.resize);

    const computeBotMove = (dt: number) => {
      const bot = runners[oppUid];
      const human = runners[playerUid];
      if (!bot || bot.eliminated) return;

      botDecisionTimer -= dt;
      const diff = botDifficultyRef.current;

      const underIdx = findClosestHexIndex(bot.x, bot.y, HEX_SIZE * 0.85);
      const curTile = underIdx !== -1 ? hexTiles3D[bot.layer]?.[underIdx] : null;
      const dangerUnderFoot = !curTile || curTile.status === 'fallen' || (curTile.status === 'cracking' && curTile.crackTimer < 0.24);
      if (dangerUnderFoot && bot.z <= 2) {
        triggerJumpOrDive(oppUid);
      }

      if (botDecisionTimer <= 0) {
        botDecisionTimer = diff === 'master' ? 0.08 : diff === 'pro' ? 0.14 : 0.24;
        const layerTiles = hexTiles3D[bot.layer];

        let bestIdx = -1;
        let bestScore = -Infinity;

        for (let i = 0; i < HEX_COORDS.length; i++) {
          const t = layerTiles[i];
          if (t.status === 'fallen') continue;
          const dist = Math.hypot(HEX_COORDS[i].cx - bot.x, HEX_COORDS[i].cy - bot.y);
          if (dist > 145) continue;

          let neighborCount = 0;
          for (let j = 0; j < HEX_COORDS.length; j++) {
            if (j === i || layerTiles[j].status !== 'solid') continue;
            if (Math.hypot(HEX_COORDS[j].cx - HEX_COORDS[i].cx, HEX_COORDS[j].cy - HEX_COORDS[i].cy) < HEX_SIZE * 1.95) {
              neighborCount++;
            }
          }

          let score = neighborCount * 22 - Math.abs(dist - 42) * 0.55;
          if (t.status === 'cracking') score -= 65;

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
            if (d > HEX_SIZE * 1.45 && bot.z > 8 && !bot.diving && diff !== 'casual') {
              triggerJumpOrDive(oppUid);
            }
          }
        } else {
          const d = Math.hypot(bot.x, bot.y) || 1;
          botTargetVec = { x: -bot.x / d, y: -bot.y / d };
        }
      }

      const speed = diff === 'master' ? 142 : diff === 'pro' ? 132 : 114;
      if (!bot.diving) {
        bot.vx += (botTargetVec.x * speed - bot.vx) * Math.min(1, dt * 8);
        bot.vy += (botTargetVec.y * speed - bot.vy) * Math.min(1, dt * 8);
        if (Math.hypot(bot.vx, bot.vy) > 10) bot.facing = Math.atan2(bot.vy, bot.vx);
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

      const GRAV = 420;
      if (r.z > 0 || r.vz !== 0) {
        r.z += r.vz * dt;
        r.vz -= GRAV * dt;
        if (r.z <= 0) {
          const underIdx = findClosestHexIndex(r.x, r.y, HEX_SIZE * 0.86);
          const hasFloor = underIdx !== -1 && hexTiles3D[r.layer]?.[underIdx]?.status !== 'fallen';
          if (hasFloor) {
            r.z = 0;
            r.vz = 0;
            r.diving = false;
            if (uid === playerUid) {
              setDiveReadyUi(true);
              vfx.spawnRing(r.x * WORLD_SCALE, -r.layer * LAYER_GAP_Y, r.y * WORLD_SCALE, 0xfef08a, 1.8);
            }
            crackTile(r.layer, underIdx, uid);
          } else {
            if (r.layer < HEX_LAYERS - 1) {
              r.layer += 1;
              r.z = 72;
              r.vz = Math.min(-40, r.vz);
              vfx.spawnBurst(r.x * WORLD_SCALE, -r.layer * LAYER_GAP_Y + 2, r.y * WORLD_SCALE, 0x38bdf8, 12, 7);
              if (uid === playerUid) {
                camShake = 0.25;
                soundService.playImpact(0.75);
              }
            } else if (r.z < -120) {
              r.eliminated = true;
              vfx.spawnBurst(r.x * WORLD_SCALE, -r.layer * LAYER_GAP_Y, r.y * WORLD_SCALE, 0xf43f5e, 18, 10);
              soundService.playFalseStart();
            }
          }
        }
      } else {
        const underIdx = findClosestHexIndex(r.x, r.y, HEX_SIZE * 0.86);
        const tile = underIdx !== -1 ? hexTiles3D[r.layer]?.[underIdx] : null;
        if (!tile || tile.status === 'fallen') {
          r.vz = -18;
          r.z = -1;
        } else {
          crackTile(r.layer, underIdx, uid);
        }
      }
    };

    const camLookAt = new THREE.Vector3(0, 0, 0);
    let rafId = 0;
    let lastTime = performance.now();

    const frame = (now: number) => {
      rafId = requestAnimationFrame(frame);
      const dt = Math.min(0.04, (now - lastTime) / 1000);
      lastTime = now;
      elapsed += dt;

      bundle.updateBackdrop(dt, elapsed);
      vfx.update(dt);
      if (camShake > 0) camShake = Math.max(0, camShake - dt * 1.4);

      const gs = gameStateRef.current as HexDropState | undefined;
      if (gs && gs.roundNumber !== activeRoundNum) {
        activeRoundNum = gs.roundNumber;
        resetBoardVisuals();
      }

      if (gs && gs.roundWinner === null && roomRef.current?.status === 'playing') {
        if (gs.latestCracked && gs.latestCracked.ts > lastAppliedCrackTs && gs.latestCracked.actorUid !== playerUid) {
          lastAppliedCrackTs = gs.latestCracked.ts;
          crackTile(gs.latestCracked.layer, gs.latestCracked.hexIdx, oppUid);
        }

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
            me.vx += (kx * SPEED - me.vx) * Math.min(1, dt * 11);
            me.vy += (ky * SPEED - me.vy) * Math.min(1, dt * 11);
            if (Math.hypot(kx, ky) > 0.15) me.facing = Math.atan2(ky, kx);
          }

          if (inputRef.current.jumpQueued) {
            inputRef.current.jumpQueued = false;
            triggerJumpOrDive(playerUid);
          }
          stepRunnerPhysics(playerUid, me, dt);
        }

        const rival = runners[oppUid];
        if (rival) {
          if (isBotPlaying) {
            computeBotMove(dt);
            stepRunnerPhysics(oppUid, rival, dt);
          } else if (gs.players?.[oppUid]) {
            const netP = gs.players[oppUid];
            rival.x += (netP.x - rival.x) * Math.min(1, dt * 16);
            rival.y += (netP.y - rival.y) * Math.min(1, dt * 16);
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

        // Player-vs-Player 3D Knockback Bump
        if (me && rival && !me.eliminated && !rival.eliminated && me.layer === rival.layer && Math.abs(me.z - rival.z) < 20) {
          const dx = me.x - rival.x;
          const dy = me.y - rival.y;
          const d = Math.hypot(dx, dy);
          if (d < 24 && d > 0.01) {
            const nx = dx / d;
            const ny = dy / d;
            me.vx += nx * (rival.diving ? 120 : 55);
            me.vy += ny * (rival.diving ? 120 : 55);
            vfx.spawnBurst((me.x + rival.x) * 0.5 * WORLD_SCALE, -me.layer * LAYER_GAP_Y + 1, (me.y + rival.y) * 0.5 * WORLD_SCALE, 0xfef08a, 8, 5);
            if (isBotPlaying) {
              rival.vx -= nx * (me.diving ? 120 : 55);
              rival.vy -= ny * (me.diving ? 120 : 55);
            }
          }
        }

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

      // Animate 3D Hex Prisms (Vibration on crack + 3D Spin Tumbling Fall!)
      let remaining = 0;
      for (let l = 0; l < HEX_LAYERS; l++) {
        for (let i = 0; i < HEX_COORDS.length; i++) {
          const t = hexTiles3D[l][i];
          if (t.status === 'solid') {
            remaining++;
          } else if (t.status === 'cracking') {
            remaining++;
            t.crackTimer -= dt;
            t.mesh.position.x = HEX_COORDS[i].cx * WORLD_SCALE + Math.sin(elapsed * 65 + i) * 0.06;
            t.mesh.position.y = t.baseY + Math.cos(elapsed * 55 + i) * 0.04;
            if (t.crackTimer <= 0) {
              t.status = 'fallen';
              t.fallVelY = -2.5;
              const mat = t.mesh.material as THREE.MeshStandardMaterial;
              mat.transparent = true;
              vfx.spawnBurst(HEX_COORDS[i].cx * WORLD_SCALE, t.baseY + 0.2, HEX_COORDS[i].cy * WORLD_SCALE, t.baseColor, 6, 4);
            }
          } else if (t.mesh.visible) {
            t.fallVelY -= 19 * dt;
            t.mesh.position.y += t.fallVelY * dt;
            t.mesh.rotation.x += dt * 3.8;
            t.mesh.rotation.z += dt * 2.4;
            const mat = t.mesh.material as THREE.MeshStandardMaterial;
            mat.opacity = Math.max(0, mat.opacity - dt * 1.4);
            if (mat.opacity <= 0.02) t.mesh.visible = false;
          }
        }
      }

      const me = runners[playerUid];
      const rival = runners[oppUid];
      setMyLayerUi((me?.layer ?? 0) + 1);
      setOppLayerUi((rival?.layer ?? 0) + 1);
      setTilesLeftUi(remaining);

      // Update Articulated 3D Characters
      if (me) {
        const myScore = gs?.scores?.[playerUid] || 0;
        const oppScore = gs?.scores?.[oppUid] || 0;
        updateStumbleCharacterPose(rigMe, {
          x: me.x * WORLD_SCALE,
          floorY: -me.layer * LAYER_GAP_Y,
          jumpY: me.z * WORLD_SCALE,
          z: me.y * WORLD_SCALE,
          vx: me.vx * WORLD_SCALE,
          vz: me.vy * WORLD_SCALE,
          facing: me.facing,
          diving: me.diving,
          eliminated: me.eliminated,
          hasCrown: myScore > 0 && myScore >= oppScore,
          dt,
          elapsed,
          vfx
        });
      }
      if (rival) {
        const myScore = gs?.scores?.[playerUid] || 0;
        const oppScore = gs?.scores?.[oppUid] || 0;
        updateStumbleCharacterPose(rigOpp, {
          x: rival.x * WORLD_SCALE,
          floorY: -rival.layer * LAYER_GAP_Y,
          jumpY: rival.z * WORLD_SCALE,
          z: rival.y * WORLD_SCALE,
          vx: rival.vx * WORLD_SCALE,
          vz: rival.vy * WORLD_SCALE,
          facing: rival.facing,
          diving: rival.diving,
          eliminated: rival.eliminated,
          hasCrown: oppScore > myScore,
          dt,
          elapsed
        });
      }

      // Dynamic 3rd-Person Chase Camera tracking active runner!
      const px = (me?.x || 0) * WORLD_SCALE;
      const py = -(me?.layer || 0) * LAYER_GAP_Y + Math.max(0, (me?.z || 0) * WORLD_SCALE * 0.45);
      const pz = (me?.y || 0) * WORLD_SCALE;
      const shakeX = (Math.random() - 0.5) * camShake;
      const shakeY = (Math.random() - 0.5) * camShake;

      camera.position.x += (px * 0.72 - camera.position.x) * Math.min(1, dt * 6) + shakeX;
      camera.position.y += (py + 10.2 - camera.position.y) * Math.min(1, dt * 5) + shakeY;
      camera.position.z += (pz * 0.72 + 12.6 - camera.position.z) * Math.min(1, dt * 6);
      camLookAt.lerp(new THREE.Vector3(px * 0.52, py - 1.1, pz * 0.48), Math.min(1, dt * 7));
      camera.lookAt(camLookAt);

      renderer.render(scene, camera);
    };

    rafId = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('resize', bundle.resize);
      hexGeo.dispose();
      bundle.dispose();
    };
  }, [p1Uid, p2Uid, playerUid, oppUid, oppName, isHost, isBotPlaying]);

  return (
    <div className="w-full max-w-[820px] mx-auto flex-1 min-h-0 flex flex-col items-center justify-center select-none gap-1.5 sm:gap-2 px-0.5 sm:px-1">
      {/* 3D Stumble HUD Strip */}
      <div className="w-full console-bezel rounded-2xl px-3 sm:px-4 py-2 border border-amber-500/35 flex items-center justify-between gap-2 text-xs font-bold shrink-0">
        <div className="flex items-center gap-2">
          <span className="w-3.5 h-3.5 rounded-full bg-amber-400 shadow" />
          <span className="text-amber-300 font-black">TIER {myLayerUi}/3</span>
        </div>

        <div className="px-3 py-1 rounded-full bg-violet-500/20 border border-violet-400/50 text-violet-200 font-mono text-[11px]">
          {tilesLeftUi} 3D HEXES LEFT
        </div>

        <div className="flex items-center gap-2">
          <span className="text-cyan-300 font-black">
            {oppName}: T{oppLayerUi}/3
          </span>
          <span className="w-3.5 h-3.5 rounded-full bg-cyan-400 shadow" />
        </div>
      </div>

      {/* True WebGL 3D Hex-A-Drop Viewport — expands cleanly on mobile portrait & widescreen desktop */}
      <div
        className="relative w-full flex-1 min-h-[360px] max-h-[68dvh] sm:flex-none sm:h-auto sm:aspect-[680/540] sm:max-h-[70dvh] sm:max-w-[740px] rounded-2xl sm:rounded-3xl overflow-hidden shadow-[0_24px_65px_rgba(0,0,0,0.92)] border-2 border-amber-500/45 bg-[#160d30] mx-auto touch-none"
      >
        <canvas ref={canvasRef} className="w-full h-full block select-none" />

        {gameState?.roundWinner && (
          <div className="absolute inset-x-0 top-1/2 -translate-y-1/2 z-30 py-4 bg-black/75 backdrop-blur-sm text-center pointer-events-none">
            <span className="font-['Outfit'] font-black text-2xl sm:text-3xl text-amber-300">
              {gameState.roundWinner === playerUid ? '🏆 ROUND VICTORY! +1 CROWN' : `🤖 ${oppName.toUpperCase()} SURVIVED!`}
            </span>
          </div>
        )}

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
        3D Chase Arena &bull; WASD / Virtual Stick to sprint &bull; Space or <span className="text-amber-300 font-bold">JUMP / DIVE</span> to leap gaps across 3 floors!
      </p>
    </div>
  );
};
