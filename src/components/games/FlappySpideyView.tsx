import React, { useEffect, useRef, useState } from 'react';
import type { AuthoritativeRoomState } from '../../types/room';
import type { FlappySpideyState, SpideyObstacle } from '../../engine/flappySpideyEngine';
import { GameLoop } from '../../engine/core/GameLoop';
import { CanvasManager } from '../../engine/core/CanvasManager';
import { JuiceEngine } from '../../engine/core/JuiceEngine';
import { soundService } from '../../services/sound';
import { Trophy, RotateCcw } from 'lucide-react';

interface FlappySpideyViewProps {
  room: AuthoritativeRoomState<FlappySpideyState>;
  playerUid: string;
  onDispatchAction: (type: string, payload: any) => void;
}

/**
 * Multi-joint Skeletal Animated Marvel Spider-Man Vector Renderer
 * Features articulated shoulder/elbow/wrist joints, bent/extending knee kinematics,
 * anatomical crimson/midnight-blue suit paneling, front/back spider emblems,
 * concentric facial webbing, and dynamic comic eye lenses.
 */
function drawRealisticAnimatedSpiderMan(
  ctx: CanvasRenderingContext2D,
  vy: number,
  isSwinging: boolean,
  swingTimer: number,
  time: number,
  threatNear: boolean
): { handWorldOffsetX: number; handWorldOffsetY: number } {
  // Smooth kinematic posture blend from upward web-swing -> somersault -> aerodynamic dive
  const climbFactor = Math.max(-1, Math.min(1, -vy / 5.5));
  const kneeTuck = isSwinging ? 0.85 : Math.max(0.1, 0.35 + climbFactor * 0.4);
  const runCycle = Math.sin(time * 7) * 0.16;

  ctx.save();
  ctx.scale(1.18, 1.18);

  // Back-shoulder & back-hip shadow silhouettes first
  // 1. BACK LEG (Dark Cobalt Thigh + Crimson Calf Boot)
  ctx.save();
  ctx.translate(-9, 6);
  ctx.rotate(0.45 - kneeTuck * 0.45 + runCycle * 0.5);
  // Thigh
  const backThighGrad = ctx.createLinearGradient(0, -4, 0, 6);
  backThighGrad.addColorStop(0, '#1e3a8a');
  backThighGrad.addColorStop(1, '#0f172a');
  ctx.fillStyle = backThighGrad;
  ctx.beginPath();
  ctx.roundRect(-17, -4, 19, 8, 4);
  ctx.fill();
  // Knee hinge -> Lower Calf & Red Boot
  ctx.save();
  ctx.translate(-15, 0);
  ctx.rotate(-0.65 - kneeTuck * 0.65);
  ctx.fillStyle = '#dc2626';
  ctx.beginPath();
  ctx.roundRect(-16, -3.5, 17, 7, 3.5);
  ctx.fill();
  // Boot Foot
  ctx.beginPath();
  ctx.ellipse(-16, 1.5, 5, 3, -0.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.restore();

  // 2. BACK ARM (Swept heroically behind during web-swing)
  ctx.save();
  ctx.translate(-2, -6);
  ctx.rotate(isSwinging ? 2.45 : 2.85 + runCycle * 0.3);
  ctx.fillStyle = '#1e3a8a';
  ctx.beginPath();
  ctx.roundRect(0, -3.5, 15, 7, 3.5);
  ctx.fill();
  ctx.fillStyle = '#be123c';
  ctx.beginPath();
  ctx.roundRect(13, -3, 13, 6, 3);
  ctx.fill();
  ctx.restore();

  // 3. ANATOMICAL ATHLETIC TORSO (Deep crimson chest + sculpted navy sides)
  ctx.save();
  ctx.rotate(-0.18 + climbFactor * 0.14);

  const torsoGrad = ctx.createLinearGradient(-12, -14, 14, 12);
  torsoGrad.addColorStop(0, '#ff3b5c');
  torsoGrad.addColorStop(0.5, '#e11d48');
  torsoGrad.addColorStop(1, '#881337');
  ctx.fillStyle = torsoGrad;
  ctx.beginPath();
  ctx.moveTo(-14, 8);
  ctx.quadraticCurveTo(-15, -6, 2, -12);
  ctx.quadraticCurveTo(16, -11, 15, 2);
  ctx.quadraticCurveTo(9, 12, -10, 10);
  ctx.closePath();
  ctx.fill();

  // Sculpted Navy Suit Side & Waist Armor Panels
  const navyGrad = ctx.createLinearGradient(-14, -4, 4, 10);
  navyGrad.addColorStop(0, '#2563eb');
  navyGrad.addColorStop(1, '#1e3a8a');
  ctx.fillStyle = navyGrad;
  ctx.beginPath();
  ctx.moveTo(-13, 7);
  ctx.quadraticCurveTo(-5, 1, 5, 4);
  ctx.lineTo(-9, 10);
  ctx.closePath();
  ctx.fill();

  // Fine Black Chest Webbing Grid
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.42)';
  ctx.lineWidth = 0.85;
  ctx.beginPath();
  ctx.moveTo(-10, -2); ctx.lineTo(13, -4);
  ctx.moveTo(-8, 3); ctx.lineTo(11, 2);
  ctx.moveTo(-1, -11); ctx.lineTo(-2, 8);
  ctx.moveTo(6, -10); ctx.lineTo(5, 8);
  ctx.stroke();

  // Iconic Crisp Black Chest Spider Emblem
  ctx.fillStyle = '#090d16';
  ctx.beginPath();
  ctx.ellipse(4, -2, 3, 4.2, 0.15, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#090d16';
  ctx.lineWidth = 1.25;
  ctx.beginPath();
  ctx.moveTo(4, -4); ctx.lineTo(-1, -9); ctx.lineTo(-4, -7);
  ctx.moveTo(4, -3); ctx.lineTo(0, -6);
  ctx.moveTo(5, -4); ctx.lineTo(10, -8); ctx.lineTo(13, -6);
  ctx.moveTo(4, 0); ctx.lineTo(-1, 5); ctx.lineTo(-4, 4);
  ctx.moveTo(5, 0); ctx.lineTo(10, 5); ctx.lineTo(13, 3);
  ctx.stroke();

  ctx.restore();

  // 4. FRONT LEG (Bent dynamic parkour swing stride!)
  ctx.save();
  ctx.translate(-5, 8);
  ctx.rotate(-0.18 - kneeTuck * 0.55 - runCycle * 0.45);
  // Sculpted Cobalt Thigh
  const fThighGrad = ctx.createLinearGradient(0, -5, 0, 5);
  fThighGrad.addColorStop(0, '#3b82f6');
  fThighGrad.addColorStop(1, '#1d4ed8');
  ctx.fillStyle = fThighGrad;
  ctx.beginPath();
  ctx.roundRect(-14, -4.5, 18, 9, 4.5);
  ctx.fill();
  // Bent Knee -> Scarlet Shin & Winged Red Boot
  ctx.save();
  ctx.translate(-12, 0.5);
  ctx.rotate(-0.95 - kneeTuck * 0.72);
  const bootGrad = ctx.createLinearGradient(-15, -4, 0, 4);
  bootGrad.addColorStop(0, '#ff334b');
  bootGrad.addColorStop(1, '#b91c1c');
  ctx.fillStyle = bootGrad;
  ctx.beginPath();
  ctx.roundRect(-17, -4, 18, 8, 4);
  ctx.fill();
  // Boot highlight webbing
  ctx.strokeStyle = 'rgba(0,0,0,0.4)';
  ctx.lineWidth = 0.8;
  ctx.strokeRect(-14, -2, 8, 4);
  ctx.fillStyle = '#e11d48';
  ctx.beginPath();
  ctx.ellipse(-18, 1.5, 5.5, 3.2, -0.35, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.restore();

  // 5. LEAD WEB-SHOOTING ARM (Reaches straight up toward anchor during swing!)
  const shoulderRot = isSwinging ? -0.95 + (1 - swingTimer) * 0.2 : -0.32 + climbFactor * 0.25;
  const elbowBend = isSwinging ? -0.18 : 0.35;

  // Compute approximate world hand coords relative to center for crisp web attachment!
  const shX = 6;
  const shY = -6;
  const upperLen = 15;
  const foreLen = 14;
  const elbX = shX + Math.cos(shoulderRot) * upperLen;
  const elbY = shY + Math.sin(shoulderRot) * upperLen;
  const wriAngle = shoulderRot + elbowBend;
  const handLocalX = elbX + Math.cos(wriAngle) * foreLen;
  const handLocalY = elbY + Math.sin(wriAngle) * foreLen;

  ctx.save();
  ctx.translate(shX, shY);
  ctx.rotate(shoulderRot);
  // Bicep
  ctx.fillStyle = '#e11d48';
  ctx.beginPath();
  ctx.roundRect(-2, -4, upperLen + 2, 8, 4);
  ctx.fill();
  // Forearm
  ctx.translate(upperLen - 2, 0);
  ctx.rotate(elbowBend);
  const armGrad = ctx.createLinearGradient(0, -4, foreLen, 4);
  armGrad.addColorStop(0, '#ff334b');
  armGrad.addColorStop(1, '#dc2626');
  ctx.fillStyle = armGrad;
  ctx.beginPath();
  ctx.roundRect(0, -3.5, foreLen, 7, 3.5);
  ctx.fill();
  // Chrome Wrist Web-Shooter Cuff
  ctx.fillStyle = '#e2e8f0';
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 1;
  ctx.fillRect(foreLen - 4, -4.2, 3.5, 8.4);
  // "THWIP" Hand Gesture
  ctx.fillStyle = '#ff334b';
  ctx.beginPath();
  ctx.arc(foreLen + 2, 0, 3.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // 6. ICONIC SPIDER-MAN MASK & EXPRESSIVE COMIC EYES
  ctx.save();
  ctx.translate(14, -9);
  ctx.rotate(-0.1 + climbFactor * 0.12);

  // Subtle Crimson Glow Halo
  const headGrad = ctx.createRadialGradient(4, -3, 2, 0, 0, 15);
  headGrad.addColorStop(0, '#ff4d6d');
  headGrad.addColorStop(0.65, '#e11d48');
  headGrad.addColorStop(1, '#881337');
  ctx.fillStyle = headGrad;
  ctx.beginPath();
  ctx.ellipse(0, 0, 13.5, 11.5, 0.12, 0, Math.PI * 2);
  ctx.fill();

  // Fine Concentric & Radial Facial Webbing
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.52)';
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  const webCenterX = 3;
  const webCenterY = 0;
  for (let spoke = 0; spoke < 8; spoke++) {
    const a = (spoke * Math.PI) / 4;
    ctx.moveTo(webCenterX, webCenterY);
    ctx.lineTo(webCenterX + Math.cos(a) * 12, webCenterY + Math.sin(a) * 10);
  }
  ctx.stroke();
  [5.5, 9.5].forEach((wr) => {
    ctx.beginPath();
    ctx.ellipse(webCenterX, webCenterY, wr, wr * 0.84, 0, 0, Math.PI * 2);
    ctx.stroke();
  });

  // Dynamic Comic White Eye Lenses (Widen on Spider-Sense threat!)
  const eyeScale = threatNear ? 1.2 : vy > 3 ? 0.88 : 1.0;
  ctx.save();
  ctx.scale(eyeScale, eyeScale);

  // Fore (Right) White Lens
  ctx.fillStyle = '#090d16';
  ctx.beginPath();
  ctx.moveTo(1, -6.5);
  ctx.quadraticCurveTo(9, -8.5, 12.5, -2);
  ctx.lineTo(10, 2);
  ctx.quadraticCurveTo(4, 1, 1, -6.5);
  ctx.closePath();
  ctx.fill();

  const lensGrad = ctx.createLinearGradient(2, -6, 12, 2);
  lensGrad.addColorStop(0, '#ffffff');
  lensGrad.addColorStop(0.8, '#f1f5f9');
  lensGrad.addColorStop(1, '#7dd3fc');
  ctx.fillStyle = lensGrad;
  ctx.beginPath();
  ctx.moveTo(2.4, -5.2);
  ctx.quadraticCurveTo(8, -6.8, 10.8, -2);
  ctx.lineTo(8.8, 0.9);
  ctx.quadraticCurveTo(4.8, 0.2, 2.4, -5.2);
  ctx.closePath();
  ctx.fill();

  // Rear (Left) White Lens
  ctx.fillStyle = '#090d16';
  ctx.beginPath();
  ctx.moveTo(-4.5, -7);
  ctx.quadraticCurveTo(-1.5, -9, 0.8, -7);
  ctx.lineTo(-1.5, -4);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#f8fafc';
  ctx.beginPath();
  ctx.moveTo(-3.6, -6.5);
  ctx.quadraticCurveTo(-1.5, -8, 0, -6.5);
  ctx.lineTo(-1.6, -4.6);
  ctx.closePath();
  ctx.fill();

  ctx.restore();
  ctx.restore(); // exit head

  ctx.restore(); // exit scale(1.18)

  return {
    handWorldOffsetX: handLocalX * 1.18,
    handWorldOffsetY: handLocalY * 1.18
  };
}

export const FlappySpideyView: React.FC<FlappySpideyViewProps> = ({
  room: _room,
  playerUid: _playerUid,
  onDispatchAction: _onDispatchAction
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const [gameStatePhase, setGameStatePhase] = useState<'ready' | 'playing' | 'gameover'>('ready');
  const [score, setScore] = useState(0);
  const [highScore, setHighScore] = useState(() => {
    return typeof window !== 'undefined'
      ? parseInt(localStorage.getItem('duelverse_spidey_high') || '0', 10)
      : 0;
  });
  const highScoreRef = useRef(highScore);
  highScoreRef.current = highScore;

  const handleFlapRef = useRef<() => void>(() => {});

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const canvasMgr = new CanvasManager(canvas);
    const juice = new JuiceEngine(320);

    // Ultrawide Cinematic NYC Skyline Coordinate Space!
    const W = 800;
    const H = 520;
    const SPIDEY_X = 180;
    const HITBOX_RADIUS = 10;
    const GRAVITY = 0.23;
    const FLAP_FORCE = -5.6;
    const OBSTACLE_SPEED = 2.45;
    const OBSTACLE_GAP = 186;

    let phase: 'ready' | 'playing' | 'gameover' = 'ready';
    let spideyY = 255;
    let spideyVy = 0;
    let spideyAngle = 0;
    let webAnchor: { x: number; y: number; life: number; maxLife: number } | null = null;
    let currentScore = 0;

    let obstacles: SpideyObstacle[] = [];
    let skylineOffset = 0;
    let timeElapsed = 0;
    const afterimageTrail: Array<{ x: number; y: number; angle: number; alpha: number }> = [];

    const spawnObstacle = (xPos: number) => {
      const minTop = 62;
      const maxTop = H - OBSTACLE_GAP - 84;
      const topHeight = Math.floor(minTop + Math.random() * (maxTop - minTop));
      const hasReactor = Math.random() < 0.72;
      const reactorY = topHeight + OBSTACLE_GAP / 2;

      obstacles.push({
        id: Math.random().toString(),
        x: xPos,
        width: 64,
        topHeight,
        gap: OBSTACLE_GAP,
        passed: false,
        hasReactor,
        reactorY,
        reactorCollected: false
      });
    };

    const resetGame = () => {
      phase = 'playing';
      spideyY = 255;
      spideyVy = FLAP_FORCE * 0.8;
      spideyAngle = -0.35;
      webAnchor = { x: SPIDEY_X + 125, y: 36, life: 0.26, maxLife: 0.26 };
      currentScore = 0;
      setScore(0);
      obstacles = [];
      afterimageTrail.length = 0;
      setGameStatePhase('playing');
      spawnObstacle(640);
      spawnObstacle(970);
      spawnObstacle(1300);
      soundService.playCountdown(0);
    };

    const triggerFlap = () => {
      if (phase === 'ready' || phase === 'gameover') {
        resetGame();
        return;
      }

      spideyVy = FLAP_FORCE;
      spideyAngle = -0.45;
      webAnchor = {
        x: SPIDEY_X + 135,
        y: Math.max(12, spideyY - 220),
        life: 0.28,
        maxLife: 0.28
      };

      juice.pulseZoom(1.022);
      juice.emitSparks(SPIDEY_X + 14, spideyY - 8, 9, '#ffffff', '#38bdf8', 2.8);
      juice.emitFloatingText(SPIDEY_X - 6, spideyY - 30, 'THWIP!', '#e0f2fe', 14, '#1e1b4b', 0.45);
      soundService.playMove();
      if (navigator.vibrate) navigator.vibrate(16);
    };

    handleFlapRef.current = triggerFlap;

    const update = (dt: number) => {
      const cdt = Math.min(0.04, dt);
      juice.update(cdt);
      timeElapsed += cdt;
      skylineOffset += phase === 'playing' ? 1.15 : 0.45;

      // Update motion afterimages
      for (let i = afterimageTrail.length - 1; i >= 0; i--) {
        afterimageTrail[i].x -= phase === 'playing' ? OBSTACLE_SPEED : 0.6;
        afterimageTrail[i].alpha -= cdt * 3.8;
        if (afterimageTrail[i].alpha <= 0) afterimageTrail.splice(i, 1);
      }

      if (phase === 'ready') {
        spideyY = 250 + Math.sin(timeElapsed * 3.6) * 14;
        spideyAngle = Math.sin(timeElapsed * 3.6) * 0.12 - 0.1;
        spideyVy = Math.cos(timeElapsed * 3.6) * 2.2;
        return;
      }

      if (phase === 'playing') {
        spideyVy += GRAVITY;
        spideyY += spideyVy;
        spideyAngle = Math.max(-0.55, Math.min(1.05, spideyVy * 0.11));

        if (Math.abs(spideyVy) > 2.2 && Math.random() < 0.42) {
          afterimageTrail.push({ x: SPIDEY_X, y: spideyY, angle: spideyAngle, alpha: 0.35 });
        }

        if (webAnchor) {
          webAnchor.x -= OBSTACLE_SPEED;
          webAnchor.life -= cdt;
          if (webAnchor.life <= 0) webAnchor = null;
        }

        if (spideyY < 22) {
          spideyY = 22;
          spideyVy = 0;
        }
        if (spideyY > H - 42) {
          handleCrash();
          return;
        }

        for (const obs of obstacles) {
          obs.x -= OBSTACLE_SPEED;

          if (!obs.passed && obs.x + obs.width < SPIDEY_X) {
            obs.passed = true;
            currentScore += 1;
            setScore(currentScore);
            soundService.playScore();
            juice.addTrauma(0.1);
            juice.emitFloatingText(SPIDEY_X + 34, spideyY - 30, '+1', '#ffffff', 20, '#1e1b4b', 0.65);

            if (currentScore > highScoreRef.current) {
              highScoreRef.current = currentScore;
              setHighScore(currentScore);
              localStorage.setItem('duelverse_spidey_high', currentScore.toString());
            }
          }

          if (obs.hasReactor && !obs.reactorCollected && obs.reactorY) {
            const rx = obs.x + obs.width / 2;
            const ry = obs.reactorY;
            if (Math.hypot(SPIDEY_X - rx, spideyY - ry) < 38) {
              obs.reactorCollected = true;
              currentScore += 3;
              setScore(currentScore);
              soundService.playGoal();
              juice.addTrauma(0.2);
              juice.pulseZoom(1.05);
              juice.triggerFlash('#fde047', 0.16);
              juice.emitSparks(rx, ry, 20, '#facc15', '#fbbf24', 5);
              juice.emitDebris(rx, ry, 10, '#facc15', '#92400e', 190, 140);
              juice.emitRing(rx, ry, 46, '#fde047', 3);
              juice.emitFloatingText(rx, ry - 20, '+3!', '#fef08a', 24, '#78350f', 0.85);
            }
          }

          const inXWindow = SPIDEY_X + HITBOX_RADIUS > obs.x && SPIDEY_X - HITBOX_RADIUS < obs.x + obs.width;
          if (inXWindow) {
            const hitTop = spideyY - HITBOX_RADIUS < obs.topHeight;
            const hitBottom = spideyY + HITBOX_RADIUS > obs.topHeight + obs.gap;
            if (hitTop || hitBottom) {
              handleCrash();
              return;
            }
          }
        }

        obstacles = obstacles.filter((obs) => obs.x + obs.width > -80);
        const lastObs = obstacles[obstacles.length - 1];
        if (lastObs && lastObs.x < W - 260) {
          spawnObstacle(lastObs.x + 330);
        }
      }
    };

    const handleCrash = () => {
      phase = 'gameover';
      setGameStatePhase('gameover');
      juice.addTrauma(0.68);
      juice.pulseZoom(1.1);
      juice.triggerFlash('#ef4444', 0.36);
      juice.triggerSpeedLines('#ef4444', 0.7);
      juice.emitFireball(SPIDEY_X, spideyY, 1.35);
      juice.emitDebris(SPIDEY_X, spideyY, 18, '#ef4444', '#1e293b', 250, 320);
      juice.emitSparks(SPIDEY_X, spideyY, 26, '#ef4444', '#f59e0b', 6.0);
      soundService.playFalseStart();
      if (navigator.vibrate) navigator.vibrate([60, 30, 80]);
    };

    const render = () => {
      const ctx = canvasMgr.ctx;
      ctx.clearRect(0, 0, canvasMgr.width, canvasMgr.height);

      ctx.save();
      ctx.translate(juice.offsetX, juice.offsetY);

      const scaleX = canvasMgr.width / W;
      const scaleY = canvasMgr.height / H;
      ctx.scale(scaleX, scaleY);
      ctx.translate(W / 2, H / 2);
      ctx.scale(juice.zoom, juice.zoom);
      ctx.translate(-W / 2, -H / 2);

      // 1. Vivid Manhattan Golden-Hour Sunset Sky
      const skyGrad = ctx.createLinearGradient(0, 0, 0, H);
      skyGrad.addColorStop(0, '#17113b');
      skyGrad.addColorStop(0.28, '#4c1d95');
      skyGrad.addColorStop(0.58, '#c2410c');
      skyGrad.addColorStop(0.84, '#f59e0b');
      skyGrad.addColorStop(1, '#fde68a');
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 0, W, H);

      // Glowing Sun Disk + Sunbeam Rays
      const sunX = W * 0.76;
      const sunY = H * 0.52;
      const sunGrad = ctx.createRadialGradient(sunX, sunY, 14, sunX, sunY, 115);
      sunGrad.addColorStop(0, 'rgba(255, 251, 235, 0.96)');
      sunGrad.addColorStop(0.38, 'rgba(253, 224, 71, 0.52)');
      sunGrad.addColorStop(1, 'rgba(251, 146, 60, 0)');
      ctx.fillStyle = sunGrad;
      ctx.beginPath();
      ctx.arc(sunX, sunY, 115, 0, Math.PI * 2);
      ctx.fill();

      // Twinkling Twilight Stars
      ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
      for (let st = 0; st < 26; st++) {
        const sx = (st * 89 + 29) % W;
        const sy = (st * 43 + 18) % 150;
        ctx.globalAlpha = 0.6 + Math.sin(timeElapsed * 3 + st) * 0.35;
        ctx.beginPath();
        ctx.arc(sx, sy, st % 3 === 0 ? 1.8 : 1.1, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // Drifting Warm Sunset Clouds
      ctx.fillStyle = 'rgba(254, 215, 170, 0.22)';
      for (let c = 0; c < 6; c++) {
        const cx = ((c * 175 - skylineOffset * 0.22) % (W + 200)) - 70;
        const cy = 58 + (c % 3) * 34;
        ctx.beginPath();
        ctx.ellipse(cx, cy, 48, 14, 0, 0, Math.PI * 2);
        ctx.ellipse(cx + 28, cy + 4, 34, 11, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      // 2A. Distant Iconic Skyscraper Layer (Chrysler/Empire spires + lit gold glass windows)
      for (let i = 0; i < 12; i++) {
        const bx = ((i * 86 - skylineOffset * 0.35) % (W + 180)) - 70;
        const bh = 140 + ((i * 53) % 175);
        ctx.fillStyle = '#251338';
        ctx.fillRect(bx, H - bh - 26, 62, bh);
        // Roof Spire on every 3rd skyscraper
        if (i % 3 === 0) {
          ctx.beginPath();
          ctx.moveTo(bx + 20, H - bh - 26);
          ctx.lineTo(bx + 31, H - bh - 56);
          ctx.lineTo(bx + 42, H - bh - 26);
          ctx.closePath();
          ctx.fill();
        }
        ctx.fillStyle = i % 2 === 0 ? 'rgba(253, 224, 71, 0.48)' : 'rgba(251, 146, 60, 0.34)';
        for (let wy = H - bh - 12; wy < H - 40; wy += 20) {
          ctx.fillRect(bx + 10, wy, 10, 9);
          ctx.fillRect(bx + 26, wy, 10, 9);
          ctx.fillRect(bx + 42, wy, 10, 9);
        }
      }

      // 2B. Midground Dark Indigo Towers
      ctx.fillStyle = '#130c29';
      for (let i = 0; i < 10; i++) {
        const bx = ((i * 104 - skylineOffset * 0.72) % (W + 200)) - 80;
        const bh = 90 + ((i * 47) % 120);
        ctx.fillRect(bx, H - bh - 26, 78, bh);
      }

      // 3. Detailed Oscorp High-Voltage Arc Pylons (Obstacles)
      for (const obs of obstacles) {
        const topGrad = ctx.createLinearGradient(obs.x, 0, obs.x + obs.width, 0);
        topGrad.addColorStop(0, '#0f172a');
        topGrad.addColorStop(0.5, '#1e293b');
        topGrad.addColorStop(1, '#090d16');
        ctx.fillStyle = topGrad;
        ctx.fillRect(obs.x, 0, obs.width, obs.topHeight);

        // Internal Metallic Girder Trusses
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.16)';
        ctx.lineWidth = 1.4;
        for (let ty = 12; ty < obs.topHeight - 16; ty += 28) {
          ctx.beginPath();
          ctx.moveTo(obs.x + 8, ty);
          ctx.lineTo(obs.x + obs.width - 8, ty + 20);
          ctx.moveTo(obs.x + obs.width - 8, ty);
          ctx.lineTo(obs.x + 8, ty + 20);
          ctx.stroke();
        }

        // Top Conduit Emitter Cap
        ctx.fillStyle = '#38bdf8';
        ctx.shadowColor = '#38bdf8';
        ctx.shadowBlur = 14;
        ctx.fillRect(obs.x - 4, obs.topHeight - 14, obs.width + 8, 14);

        const botY = obs.topHeight + obs.gap;
        ctx.shadowBlur = 0;
        ctx.fillStyle = topGrad;
        ctx.fillRect(obs.x, botY, obs.width, H - botY);
        for (let ty = botY + 20; ty < H - 30; ty += 28) {
          ctx.strokeStyle = 'rgba(56, 189, 248, 0.16)';
          ctx.beginPath();
          ctx.moveTo(obs.x + 8, ty);
          ctx.lineTo(obs.x + obs.width - 8, ty + 20);
          ctx.moveTo(obs.x + obs.width - 8, ty);
          ctx.lineTo(obs.x + 8, ty + 20);
          ctx.stroke();
        }

        ctx.fillStyle = '#38bdf8';
        ctx.shadowColor = '#38bdf8';
        ctx.shadowBlur = 14;
        ctx.fillRect(obs.x - 4, botY, obs.width + 8, 14);
        ctx.shadowBlur = 0;

        // Animated Jagged High-Voltage Lightning Arc
        const midX = obs.x + obs.width / 2;
        ctx.save();
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.85)';
        ctx.shadowColor = '#38bdf8';
        ctx.shadowBlur = 12;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(midX, obs.topHeight);
        const segs = 5;
        for (let s = 1; s < segs; s++) {
          const sy = obs.topHeight + ((botY - obs.topHeight) * s) / segs;
          const sx = midX + Math.sin(timeElapsed * 28 + s * 3.1 + obs.x) * 8;
          ctx.lineTo(sx, sy);
        }
        ctx.lineTo(midX, botY);
        ctx.stroke();
        ctx.restore();

        // Collectible Stark Arc Reactor
        if (obs.hasReactor && !obs.reactorCollected && obs.reactorY) {
          const rx = obs.x + obs.width / 2;
          const ry = obs.reactorY;
          ctx.save();
          ctx.translate(rx, ry);
          ctx.rotate(timeElapsed * 3.4);

          ctx.strokeStyle = '#facc15';
          ctx.shadowColor = '#facc15';
          ctx.shadowBlur = 16;
          ctx.lineWidth = 3.2;
          ctx.beginPath();
          ctx.arc(0, 0, 14, 0, Math.PI * 2);
          ctx.stroke();

          ctx.fillStyle = '#38bdf8';
          ctx.beginPath();
          ctx.arc(0, 0, 6.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }

      // Check Spider-Sense Threat Proximity
      let isThreatNear = false;
      for (const obs of obstacles) {
        if (obs.x - SPIDEY_X < 130 && obs.x + obs.width > SPIDEY_X - 24) {
          if (spideyY - obs.topHeight < 52 || obs.topHeight + obs.gap - spideyY < 52) {
            isThreatNear = true;
          }
        }
      }

      // Motion Afterimage Silhouettes during Fast Web-Sling / Dive
      afterimageTrail.forEach((tr) => {
        ctx.save();
        ctx.globalAlpha = tr.alpha * 0.45;
        ctx.translate(tr.x, tr.y);
        ctx.rotate(tr.angle);
        ctx.fillStyle = '#e11d48';
        ctx.beginPath();
        ctx.ellipse(0, 0, 18, 10, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      });

      // Spider-Sense Warning Aura
      if (isThreatNear && phase === 'playing') {
        ctx.save();
        ctx.translate(SPIDEY_X, spideyY);
        ctx.strokeStyle = 'rgba(245, 158, 11, 0.9)';
        ctx.lineWidth = 2.4;
        ctx.shadowColor = '#f59e0b';
        ctx.shadowBlur = 14;
        for (let a = -0.85; a <= 0.85; a += 0.42) {
          ctx.beginPath();
          ctx.arc(4, -22, 24, -Math.PI / 2 + a - 0.16, -Math.PI / 2 + a + 0.16);
          ctx.stroke();
        }
        ctx.restore();
      }

      // 4. Multi-Joint Procedural Animated Marvel Spider-Man!
      ctx.save();
      ctx.translate(SPIDEY_X, spideyY);
      ctx.rotate(spideyAngle);
      const handOffsets = drawRealisticAnimatedSpiderMan(
        ctx,
        spideyVy,
        Boolean(webAnchor),
        webAnchor ? webAnchor.life / webAnchor.maxLife : 0,
        timeElapsed,
        isThreatNear
      );
      ctx.restore();

      // 5. Overhead Steel Anchor + Curved Braided Silk Web Tether connected accurately to Spider-Man's Wrist!
      if (webAnchor) {
        const cosA = Math.cos(spideyAngle);
        const sinA = Math.sin(spideyAngle);
        const handWorldX = SPIDEY_X + (cosA * handOffsets.handWorldOffsetX - sinA * handOffsets.handWorldOffsetY);
        const handWorldY = spideyY + (sinA * handOffsets.handWorldOffsetX + cosA * handOffsets.handWorldOffsetY);

        ctx.save();
        // Overhead Skyline Crane Hook / Silk Anchor Node
        ctx.fillStyle = '#e0f2fe';
        ctx.shadowColor = '#38bdf8';
        ctx.shadowBlur = 12;
        ctx.beginPath();
        ctx.arc(webAnchor.x, webAnchor.y, 4.5, 0, Math.PI * 2);
        ctx.fill();

        // Twin braided taut silk web lines
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.96)';
        ctx.lineWidth = 2.6;
        const midWebX = (handWorldX + webAnchor.x) / 2 + 8;
        const midWebY = (handWorldY + webAnchor.y) / 2;
        ctx.beginPath();
        ctx.moveTo(handWorldX, handWorldY);
        ctx.quadraticCurveTo(midWebX, midWebY, webAnchor.x, webAnchor.y);
        ctx.stroke();

        ctx.strokeStyle = 'rgba(186, 230, 253, 0.55)';
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(handWorldX, handWorldY);
        ctx.quadraticCurveTo(midWebX - 10, midWebY + 5, webAnchor.x, webAnchor.y);
        ctx.stroke();
        ctx.restore();
      }

      // 6. Elevated Rooftop Highway / Street Edge
      ctx.fillStyle = '#050711';
      ctx.fillRect(0, H - 26, W, 26);
      ctx.strokeStyle = '#06b6d4';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(0, H - 26);
      ctx.lineTo(W, H - 26);
      ctx.stroke();

      // 7. Juice Particles & Flash
      juice.renderParticles(ctx, 1.0);
      juice.renderFlash(ctx, W, H);

      ctx.restore();
    };

    const loop = new GameLoop({ update, render });
    loop.start();

    return () => {
      loop.stop();
      canvasMgr.destroy();
    };
  }, []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.key === ' ' || e.key === 'ArrowUp' || e.key.toLowerCase() === 'w') {
        e.preventDefault();
        handleFlapRef.current();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  return (
    <div ref={containerRef} className="w-full max-w-5xl mx-auto flex flex-col items-center select-none gap-2.5 px-1 sm:px-3">
      {/* Top Score Strip */}
      <div className="w-full max-w-[920px] flex items-center justify-between px-4 py-2 rounded-2xl console-bezel text-xs font-black">
        <span className="text-rose-400 font-bold flex items-center gap-1.5">
          <span className="text-base">🕷️</span>
          <span>FLAPPY SPIDEY</span>
        </span>

        <div className="flex items-center gap-4">
          <div className="flex items-center gap-1.5 text-amber-400">
            <Trophy className="w-4 h-4 fill-current" />
            <span className="text-xs sm:text-sm font-['Outfit'] font-black tabular-nums">{highScore}</span>
          </div>
          <div className="flex items-center gap-1 text-cyan-400">
            <span className="text-[10px] sm:text-xs text-slate-400">SCORE</span>
            <span className="text-lg sm:text-xl font-['Outfit'] font-black tabular-nums text-white">{score}</span>
          </div>
        </div>
      </div>

      {/* Widescreen Manhattan Sunset Skyline Stage */}
      <div
        onPointerDown={() => handleFlapRef.current()}
        className="rounded-3xl overflow-hidden shadow-[0_24px_65px_rgba(0,0,0,0.9)] border-2 border-rose-500/45 cursor-pointer touch-none select-none relative bg-slate-950 mx-auto"
        style={{
          width: 'min(100%, calc(72dvh * 800 / 520), 920px)',
          aspectRatio: '800 / 520',
          boxShadow: '0 0 55px rgba(225, 29, 72, 0.25), 0 25px 70px rgba(0, 0, 0, 0.85)'
        }}
      >
        <canvas ref={canvasRef} className="w-full h-full block" />

        {gameStatePhase === 'ready' && (
          <div className="absolute inset-0 bg-black/55 backdrop-blur-[2px] flex flex-col items-center justify-center p-6 text-center pointer-events-none">
            <span className="text-5xl animate-bounce mb-2">🕷️</span>
            <h2 className="text-3xl sm:text-4xl font-black font-['Outfit'] text-white drop-shadow-lg">
              FLAPPY SPIDEY
            </h2>
            <p className="text-xs sm:text-sm text-cyan-300 font-mono mt-1 max-w-md">
              Tap or press Space to swing on braided silk webs across Manhattan &bull; Collect Stark Reactors!
            </p>
            <div className="mt-5 px-6 py-2.5 rounded-full bg-rose-600 text-white font-black font-['Outfit'] text-sm tracking-wider shadow-lg shadow-rose-600/40 animate-pulse">
              TAP OR SPACE TO SWING!
            </div>
          </div>
        )}

        {gameStatePhase === 'gameover' && (
          <div className="absolute inset-0 bg-black/75 backdrop-blur-md flex flex-col items-center justify-center p-6 text-center animate-pop-in">
            <span className="text-5xl mb-1">💥</span>
            <h3 className="text-3xl font-black font-['Outfit'] text-rose-400 tracking-tight">
              SPIDEY CRASHED!
            </h3>

            <div className="flex items-center gap-6 my-4 p-4 rounded-2xl bg-slate-900/90 border border-white/10 shadow-xl">
              <div className="text-center">
                <div className="text-[10px] text-slate-400 font-mono font-bold">SCORE</div>
                <div className="text-3xl font-black font-['Outfit'] text-white tabular-nums">{score}</div>
              </div>
              <div className="h-8 w-px bg-white/10" />
              <div className="text-center">
                <div className="text-[10px] text-amber-400 font-mono font-bold flex items-center gap-1">
                  <Trophy className="w-3 h-3 fill-current" />
                  <span>BEST</span>
                </div>
                <div className="text-3xl font-black font-['Outfit'] text-amber-300 tabular-nums">{highScore}</div>
              </div>
            </div>

            <button
              onPointerDown={(e) => {
                e.stopPropagation();
                handleFlapRef.current();
              }}
              className="px-7 py-3 rounded-2xl bg-gradient-to-r from-rose-500 to-amber-500 text-slate-950 font-black font-['Outfit'] text-base flex items-center gap-2 shadow-2xl active:scale-95 transition touch-manipulation select-none cursor-pointer"
            >
              <RotateCcw className="w-5 h-5" />
              <span>SWING AGAIN</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
