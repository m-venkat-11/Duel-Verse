import React, { useEffect, useRef, useState } from 'react';
import type { AuthoritativeRoomState } from '../../types/room';
import type { FlappySpideyState, SpideyObstacle } from '../../engine/flappySpideyEngine';
import { GameLoop } from '../../engine/core/GameLoop';
import { CanvasManager } from '../../engine/core/CanvasManager';
import { JuiceEngine } from '../../engine/core/JuiceEngine';
import { soundService } from '../../services/sound';
import { Trophy, RotateCcw, Zap } from 'lucide-react';

interface FlappySpideyViewProps {
  room: AuthoritativeRoomState<FlappySpideyState>;
  playerUid: string;
  onDispatchAction: (type: string, payload: any) => void;
}

/**
 * Processes the raw high-res Spider-Man sprite into a 3D cinematic cinema-grade
 * offscreen canvas:
 *  - Strips the frozen static web line protruding past the wrist/hand so live
 *    physics-simulated silk webs shoot straight from his gauntlet fingers.
 *  - Eliminates bright white cutout edge fringes on anti-aliased edges.
 *  - Bakes a micro-honeycomb movie-suit fabric weave & directional sunset rim/shadow lighting pass.
 */
function buildCinemaSpideySprite(img: HTMLImageElement): {
  canvas: HTMLCanvasElement;
  wristNormX: number;
  wristNormY: number;
} {
  const cropW = 995;
  const cropH = img.naturalHeight || 590;
  const off = document.createElement('canvas');
  off.width = cropW;
  off.height = cropH;
  const octx = off.getContext('2d');
  if (!octx) return { canvas: off, wristNormX: 0.86, wristNormY: 0.27 };

  octx.drawImage(img, 0, 0, cropW, cropH, 0, 0, cropW, cropH);
  const imgData = octx.getImageData(0, 0, cropW, cropH);
  const d = imgData.data;

  for (let y = 0; y < cropH; y++) {
    const ny = y / cropH;
    for (let x = 0; x < cropW; x++) {
      const i = (y * cropW + x) * 4;
      const a = d[i + 3];
      if (a < 8) continue;

      let r = d[i];
      let g = d[i + 1];
      let b = d[i + 2];

      // Strip the frozen original PNG web line extending past/above the palm
      if (x > 852 && y < 185) {
        const isSuitRed = r > 125 && r > g * 1.45 && r > b * 1.45;
        const isDarkOutline = r < 95 && g < 95 && b < 95;
        if (!isSuitRed && !isDarkOutline) {
          d[i + 3] = 0;
          continue;
        }
      }

      // Trim white paper outline halo on silhouette edges
      const isNearWhite = r > 228 && g > 228 && b > 228;
      if (isNearWhite && x < 540) {
        d[i + 3] = 0;
        continue;
      }
      if (isNearWhite && a < 245) {
        d[i + 3] = 0;
        continue;
      }

      // Identify white eye lenses (upper head zone x: 590..665, y: 40..135) to keep them glowing crisp
      const isEyeZone = x >= 590 && x <= 675 && y >= 35 && y <= 145 && r > 180 && g > 180 && b > 180;

      if (!isEyeZone) {
        // Directional 3D volumetric cinema key-light (upper-right golden dusk light, cool underside depth)
        const nx = x / cropW;
        const lightFactor = 0.78 + nx * 0.24 + (1 - ny) * 0.22;

        // Subtle micro-weave fabric relief texture across suit segments
        const weave = ((x >> 1) + (y >> 1)) % 3 === 0 ? 0.94 : 1.03;

        // Boost crimson & cobalt saturation with dramatic contrast
        r = Math.min(255, Math.round(r * lightFactor * weave));
        g = Math.min(255, Math.round(g * (lightFactor * 0.92) * weave));
        b = Math.min(255, Math.round(b * (0.9 + (1 - nx) * 0.22) * weave));

        // Sunset warm rim glow on upper-front edge
        if (ny < 0.38 && nx > 0.45 && r > 140) {
          r = Math.min(255, r + 18);
          g = Math.min(255, g + 10);
        }

        d[i] = r;
        d[i + 1] = g;
        d[i + 2] = b;
      } else {
        // Expressive icy specular sheen on mask lenses
        d[i] = Math.min(255, r + 12);
        d[i + 1] = Math.min(255, g + 14);
        d[i + 2] = 255;
      }
    }
  }

  octx.putImageData(imgData, 0, 0);
  return {
    canvas: off,
    wristNormX: 858 / cropW,
    wristNormY: 158 / cropH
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
  const [comboUi, setComboUi] = useState(0);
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
    const juice = new JuiceEngine(340);

    // Load photorealistic Manhattan backdrop & high-res cinema Spider-Man sprite
    let spideySprite: { canvas: HTMLCanvasElement; wristNormX: number; wristNormY: number } | null = null;
    const rawSpideyImg = new Image();
    rawSpideyImg.src = '/assets/spidey_real.png';
    rawSpideyImg.onload = () => {
      spideySprite = buildCinemaSpideySprite(rawSpideyImg);
    };

    let nycBackdrop: HTMLCanvasElement | null = null;
    const rawNycImg = new Image();
    rawNycImg.src = '/assets/spidey_nyc_backdrop.jpg';
    rawNycImg.onload = () => {
      // Build a seamless horizontal wrap-around panorama tile by cross-fading the right overlap slice onto the left edge
      const tileW = Math.round(((rawNycImg.naturalWidth || 1280) / (rawNycImg.naturalHeight || 720)) * H);
      const blendW = 140;
      const panW = Math.max(320, tileW - blendW);
      const temp = document.createElement('canvas');
      temp.width = tileW;
      temp.height = H;
      const tctx = temp.getContext('2d');
      const off = document.createElement('canvas');
      off.width = panW;
      off.height = H;
      const octx = off.getContext('2d');
      if (tctx && octx) {
        tctx.drawImage(rawNycImg, 0, 0, tileW, H);
        octx.drawImage(temp, 0, 0, panW, H, 0, 0, panW, H);
        for (let sx = 0; sx < blendW; sx++) {
          octx.globalAlpha = 1 - sx / blendW;
          octx.drawImage(temp, panW + sx, 0, 1, H, sx, 0, 1, H);
        }
        octx.globalAlpha = 1;
      }
      nycBackdrop = off;
    };

    const H = 520;
    const HITBOX_RADIUS = 11;
    const GRAVITY = 0.22;
    const FLAP_FORCE = -5.5;
    const BASE_SPEED = 2.55;
    const OBSTACLE_GAP = 184;

    const getViewWorld = () => {
      const cw = canvasMgr.width || 800;
      const ch = canvasMgr.height || 520;
      const viewW = Math.max(260, (H * cw) / Math.max(1, ch));
      const spideyX = Math.round(Math.min(185, viewW * 0.27));
      return { viewW, spideyX };
    };

    let phase: 'ready' | 'playing' | 'gameover' = 'ready';
    let spideyY = 250;
    let spideyVy = 0;
    let spideyAngle = 0;
    let webAnchor: { x: number; y: number; life: number; maxLife: number } | null = null;
    let currentScore = 0;
    let reactorStreak = 0;
    let threatSenseLevel = 0;

    interface TowerObstacle extends SpideyObstacle {
      seed: number;
      grazed?: boolean;
    }

    let obstacles: TowerObstacle[] = [];
    let skylineOffset = 0;
    let timeElapsed = 0;
    const speedRibbons: Array<{ x: number; y: number; len: number; alpha: number }> = [];
    const choppers = [
      { x: 520, y: 88, speed: 0.55, phase: 0 },
      { x: 190, y: 128, speed: 0.42, phase: 2.1 }
    ];

    const getScrollSpeed = () => BASE_SPEED + Math.min(1.6, currentScore * 0.025);

    const spawnObstacle = (xPos: number) => {
      const minTop = 64;
      const dynamicGap = Math.max(154, OBSTACLE_GAP - Math.min(26, currentScore * 0.45));
      const maxTop = H - dynamicGap - 88;
      const topHeight = Math.floor(minTop + Math.random() * (maxTop - minTop));
      const hasReactor = Math.random() < 0.78;
      const reactorY = topHeight + dynamicGap * (0.38 + Math.random() * 0.24);

      obstacles.push({
        id: Math.random().toString(),
        x: xPos,
        width: 72,
        topHeight,
        gap: dynamicGap,
        passed: false,
        hasReactor,
        reactorY,
        reactorCollected: false,
        seed: Math.floor(Math.random() * 1000)
      });
    };

    const resetGame = () => {
      const { viewW, spideyX } = getViewWorld();
      phase = 'playing';
      spideyY = 250;
      spideyVy = FLAP_FORCE * 0.85;
      spideyAngle = -0.25;
      webAnchor = { x: spideyX + 165, y: 24, life: 0.56, maxLife: 0.56 };
      currentScore = 0;
      reactorStreak = 0;
      threatSenseLevel = 0;
      setScore(0);
      setComboUi(0);
      obstacles = [];
      speedRibbons.length = 0;
      setGameStatePhase('playing');
      spawnObstacle(Math.max(viewW + 80, spideyX + 340));
      spawnObstacle(Math.max(viewW + 415, spideyX + 675));
      spawnObstacle(Math.max(viewW + 750, spideyX + 1010));
      soundService.playCountdown(0);
    };

    const triggerFlap = () => {
      if (phase === 'ready' || phase === 'gameover') {
        resetGame();
        return;
      }
      const { spideyX } = getViewWorld();

      spideyVy = FLAP_FORCE;
      spideyAngle = -0.28;
      webAnchor = {
        x: spideyX + 185,
        y: Math.max(14, spideyY - 240),
        life: 0.56,
        maxLife: 0.56
      };

      // Emit velocity slipstream wind ribbons from Spider-Man
      for (let r = 0; r < 4; r++) {
        speedRibbons.push({
          x: spideyX - 24 + (Math.random() - 0.5) * 18,
          y: spideyY + (Math.random() - 0.5) * 28,
          len: 28 + Math.random() * 34,
          alpha: 0.65
        });
      }

      juice.pulseZoom(1.018);
      juice.emitSparks(spideyX + 26, spideyY - 14, 7, '#ffffff', '#bae6fd', 2.6);
      juice.emitFloatingText(spideyX + 6, spideyY - 34, 'THWIP!', '#f8fafc', 13, '#090d16', 0.42);
      soundService.playMove();
      if (navigator.vibrate) navigator.vibrate(14);
    };

    handleFlapRef.current = triggerFlap;

    const handleCrash = () => {
      const { spideyX } = getViewWorld();
      phase = 'gameover';
      setGameStatePhase('gameover');
      juice.addTrauma(0.72);
      juice.pulseZoom(1.1);
      juice.triggerFlash('#ef4444', 0.38);
      juice.triggerSpeedLines('#ef4444', 0.7);
      juice.emitFireball(spideyX, spideyY, 1.4);
      juice.emitDebris(spideyX, spideyY, 20, '#ef4444', '#1e293b', 260, 340);
      juice.emitSparks(spideyX, spideyY, 28, '#facc15', '#ef4444', 6.5);
      soundService.playFalseStart();
      if (navigator.vibrate) navigator.vibrate([60, 30, 80]);
    };

    const update = (dt: number) => {
      const cdt = Math.min(0.04, dt);
      const { viewW, spideyX } = getViewWorld();
      juice.update(cdt);
      timeElapsed += cdt;

      const curSpeed = getScrollSpeed();
      skylineOffset += phase === 'playing' ? curSpeed * 0.42 : 0.38;

      choppers.forEach((ch) => {
        ch.x -= (phase === 'playing' ? curSpeed * 0.32 : 0.25) + ch.speed;
        if (ch.x < -80) ch.x = viewW + 90;
      });

      for (let i = speedRibbons.length - 1; i >= 0; i--) {
        speedRibbons[i].x -= curSpeed * 1.9;
        speedRibbons[i].alpha -= cdt * 2.4;
        if (speedRibbons[i].alpha <= 0) speedRibbons.splice(i, 1);
      }

      if (phase === 'ready') {
        spideyY = 248 + Math.sin(timeElapsed * 3.1) * 14;
        spideyAngle = Math.sin(timeElapsed * 3.1) * 0.08 - 0.04;
        spideyVy = Math.cos(timeElapsed * 3.1) * 2.0;
        return;
      }

      if (phase === 'playing') {
        spideyVy += GRAVITY;
        spideyY += spideyVy;
        spideyAngle = Math.max(-0.34, Math.min(0.55, spideyVy * 0.072));

        if (webAnchor) {
          webAnchor.x -= curSpeed;
          webAnchor.life -= cdt;
          if (webAnchor.life <= 0) webAnchor = null;
        }

        if (spideyY < 24) {
          spideyY = 24;
          spideyVy = 0;
        }
        if (spideyY > H - 38) {
          handleCrash();
          return;
        }

        let nearAlert = 0;

        for (const obs of obstacles) {
          obs.x -= curSpeed;

          // Spider-Sense proximity & near-miss bonus
          const nearX = obs.x - spideyX < 130 && obs.x + obs.width > spideyX - 24;
          if (nearX) {
            const topClear = spideyY - obs.topHeight;
            const botClear = obs.topHeight + obs.gap - spideyY;
            const minClear = Math.min(topClear, botClear);
            if (minClear < 46 && minClear > 0) {
              nearAlert = Math.max(nearAlert, 1 - minClear / 46);
            }
          }

          if (!obs.passed && obs.x + obs.width < spideyX) {
            obs.passed = true;
            const topGapDist = Math.abs(spideyY - obs.topHeight);
            const botGapDist = Math.abs(spideyY - (obs.topHeight + obs.gap));
            const wasCloseCall = Math.min(topGapDist, botGapDist) < 28;
            const pts = wasCloseCall ? 2 : 1;
            currentScore += pts;
            setScore(currentScore);
            soundService.playScore();
            juice.addTrauma(wasCloseCall ? 0.16 : 0.08);
            juice.emitFloatingText(
              spideyX + 34,
              spideyY - 34,
              wasCloseCall ? 'CLOSE CALL +2!' : '+1',
              wasCloseCall ? '#fde047' : '#ffffff',
              wasCloseCall ? 21 : 18,
              '#0f172a',
              0.72
            );

            if (obs.hasReactor && !obs.reactorCollected) {
              reactorStreak = 0;
              setComboUi(0);
            }

            if (currentScore > highScoreRef.current) {
              highScoreRef.current = currentScore;
              setHighScore(currentScore);
              localStorage.setItem('duelverse_spidey_high', currentScore.toString());
            }
          }

          if (obs.hasReactor && !obs.reactorCollected && obs.reactorY) {
            const rx = obs.x + obs.width / 2;
            const ry = obs.reactorY;
            if (Math.hypot(spideyX - rx, spideyY - ry) < 42) {
              obs.reactorCollected = true;
              reactorStreak += 1;
              setComboUi(reactorStreak);
              const bonus = 2 + Math.min(4, reactorStreak);
              currentScore += bonus;
              setScore(currentScore);
              if (currentScore > highScoreRef.current) {
                highScoreRef.current = currentScore;
                setHighScore(currentScore);
                localStorage.setItem('duelverse_spidey_high', currentScore.toString());
              }
              soundService.playGoal();
              juice.addTrauma(0.22);
              juice.pulseZoom(1.045);
              juice.triggerFlash('#fde047', 0.15);
              juice.emitSparks(rx, ry, 22, '#facc15', '#38bdf8', 5.5);
              juice.emitRing(rx, ry, 52, '#fde047', 3);
              juice.emitFloatingText(
                rx,
                ry - 24,
                reactorStreak > 1 ? `+${bonus} (${reactorStreak}x)!` : `+${bonus}!`,
                '#fef08a',
                22,
                '#78350f',
                0.88
              );
            }
          }

          const inXWindow = spideyX + HITBOX_RADIUS > obs.x + 4 && spideyX - HITBOX_RADIUS < obs.x + obs.width - 4;
          if (inXWindow) {
            const hitTop = spideyY - HITBOX_RADIUS < obs.topHeight;
            const hitBottom = spideyY + HITBOX_RADIUS > obs.topHeight + obs.gap;
            if (hitTop || hitBottom) {
              handleCrash();
              return;
            }
          }
        }

        threatSenseLevel += (nearAlert - threatSenseLevel) * Math.min(1, cdt * 12);

        obstacles = obstacles.filter((obs) => obs.x + obs.width > -90);
        const lastObs = obstacles[obstacles.length - 1];
        if (lastObs && lastObs.x < viewW - 60) {
          spawnObstacle(lastObs.x + 335);
        }
      }
    };

    const drawSkyscraperTowerPylon = (
      ctx: CanvasRenderingContext2D,
      obs: TowerObstacle,
      botY: number
    ) => {
      const renderBuildingSegment = (yStart: number, segH: number, isTop: boolean) => {
        if (segH <= 0) return;
        ctx.save();

        // 3D Glass & Steel Facade Gradient
        const faceGrad = ctx.createLinearGradient(obs.x, 0, obs.x + obs.width, 0);
        faceGrad.addColorStop(0, '#070b14');
        faceGrad.addColorStop(0.22, '#172338');
        faceGrad.addColorStop(0.55, '#24344f');
        faceGrad.addColorStop(0.85, '#111a2b');
        faceGrad.addColorStop(1, '#05080f');
        ctx.fillStyle = faceGrad;
        ctx.fillRect(obs.x, yStart, obs.width, segH);

        // Right-edge Sunset Golden Specular Rim Light on Building Corners
        const rimGrad = ctx.createLinearGradient(obs.x, 0, obs.x + obs.width, 0);
        rimGrad.addColorStop(0, 'rgba(251, 146, 60, 0.35)');
        rimGrad.addColorStop(0.14, 'rgba(251, 146, 60, 0)');
        rimGrad.addColorStop(0.88, 'rgba(56, 189, 248, 0)');
        rimGrad.addColorStop(1, 'rgba(56, 189, 248, 0.28)');
        ctx.fillStyle = rimGrad;
        ctx.fillRect(obs.x, yStart, obs.width, segH);

        // Lit High-Rise Architectural Windows Grid (Deterministic warm + cool rooms)
        const cols = 4;
        const winW = 10;
        const winH = 12;
        const startWinY = isTop ? Math.max(8, yStart + 6) : yStart + 24;
        const endWinY = isTop ? yStart + segH - 28 : yStart + segH - 12;
        for (let wy = startWinY; wy < endWinY; wy += 20) {
          for (let c = 0; c < cols; c++) {
            const hash = ((obs.seed * 31 + Math.floor(wy) * 7 + c * 13) % 17);
            if (hash < 5) continue; // dark office room
            const wx = obs.x + 9 + c * 14.5;
            if (hash % 3 === 0) {
              ctx.fillStyle = 'rgba(253, 224, 71, 0.62)';
            } else if (hash % 2 === 0) {
              ctx.fillStyle = 'rgba(251, 146, 60, 0.42)';
            } else {
              ctx.fillStyle = 'rgba(125, 211, 252, 0.38)';
            }
            ctx.fillRect(wx, wy, winW, winH);
          }
        }

        // Steel Horizontal Curtain Mullion Bars
        ctx.fillStyle = 'rgba(2, 6, 14, 0.72)';
        for (let sy = yStart + 18; sy < yStart + segH; sy += 20) {
          ctx.fillRect(obs.x, sy, obs.width, 2);
        }

        // Heavy Armored Conduit Rooftop / Overhang Cap with Hazard Stripes
        const capY = isTop ? yStart + segH - 20 : yStart;
        const capGrad = ctx.createLinearGradient(obs.x - 5, capY, obs.x + obs.width + 5, capY + 20);
        capGrad.addColorStop(0, '#334155');
        capGrad.addColorStop(0.5, '#1e293b');
        capGrad.addColorStop(1, '#0f172a');
        ctx.fillStyle = capGrad;
        ctx.fillRect(obs.x - 5, capY, obs.width + 10, 20);

        // Aviation Red Strobe Beacon Light on Corner of Tower Cap
        const blink = Math.sin(timeElapsed * 5 + obs.seed) > 0.2;
        ctx.fillStyle = blink ? '#ef4444' : '#7f1d1d';
        ctx.shadowColor = '#ef4444';
        ctx.shadowBlur = blink ? 12 : 0;
        ctx.beginPath();
        ctx.arc(obs.x + 6, isTop ? capY + 10 : capY + 10, 3.2, 0, Math.PI * 2);
        ctx.fill();

        // Cyan Oscorp Arc Coil Emitter Strip on Gap Edge
        const coilY = isTop ? yStart + segH - 5 : yStart;
        ctx.fillStyle = '#38bdf8';
        ctx.shadowColor = '#38bdf8';
        ctx.shadowBlur = 16;
        ctx.fillRect(obs.x - 4, coilY, obs.width + 8, 5);
        ctx.restore();
      };

      renderBuildingSegment(0, obs.topHeight, true);
      renderBuildingSegment(botY, H - botY, false);

      // Animated High-Voltage Plasma Lightning Filament Between Skyscraper Coils
      const midX = obs.x + obs.width / 2;
      ctx.save();
      ctx.strokeStyle = 'rgba(125, 211, 252, 0.72)';
      ctx.shadowColor = '#38bdf8';
      ctx.shadowBlur = 14;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(midX, obs.topHeight);
      const segs = 7;
      for (let s = 1; s < segs; s++) {
        const sy = obs.topHeight + ((botY - obs.topHeight) * s) / segs;
        const sx = midX + Math.sin(timeElapsed * 26 + s * 4.3 + obs.seed) * 9;
        ctx.lineTo(sx, sy);
      }
      ctx.lineTo(midX, botY);
      ctx.stroke();

      // Thin Bright Core Plasma Filament
      ctx.strokeStyle = 'rgba(240, 249, 255, 0.85)';
      ctx.lineWidth = 0.9;
      ctx.stroke();
      ctx.restore();
    };

    const render = () => {
      const ctx = canvasMgr.ctx;
      const { viewW, spideyX } = getViewWorld();
      ctx.clearRect(0, 0, canvasMgr.width, canvasMgr.height);

      ctx.save();
      ctx.translate(juice.offsetX, juice.offsetY);

      const uniformScale = canvasMgr.height / H;
      ctx.scale(uniformScale, uniformScale);
      ctx.translate(viewW / 2, H / 2);
      ctx.scale(juice.zoom, juice.zoom);
      ctx.translate(-viewW / 2, -H / 2);

      // 1. Photorealistic Seamless Looping Parallax NYC Golden-Hour Dusk Skyline Backdrop!
      if (nycBackdrop && nycBackdrop.width > 0) {
        const tileW = nycBackdrop.width;
        const scrollX = (skylineOffset * 0.65) % tileW;
        for (let tile = 0; tile <= 2; tile++) {
          const drawX = tile * tileW - scrollX;
          if (drawX > viewW + 4 || drawX + tileW < -4) continue;
          ctx.drawImage(nycBackdrop, drawX, 0, tileW, H);
        }
        // Soft Cinema Atmosphere Fog Veil so foreground towers & Spider-Man pop in crisp 3D depth!
        const fogGrad = ctx.createLinearGradient(0, 0, 0, H);
        fogGrad.addColorStop(0, 'rgba(11, 15, 34, 0.34)');
        fogGrad.addColorStop(0.55, 'rgba(24, 18, 42, 0.16)');
        fogGrad.addColorStop(1, 'rgba(7, 10, 22, 0.56)');
        ctx.fillStyle = fogGrad;
        ctx.fillRect(0, 0, viewW, H);
      } else {
        const skyGrad = ctx.createLinearGradient(0, 0, 0, H);
        skyGrad.addColorStop(0, '#0f172a');
        skyGrad.addColorStop(0.55, '#431407');
        skyGrad.addColorStop(1, '#f59e0b');
        ctx.fillStyle = skyGrad;
        ctx.fillRect(0, 0, viewW, H);
      }

      // 2. Patrolling NYPD / Oscorp Searchlight Helicopters in mid-air distance
      choppers.forEach((ch) => {
        ctx.save();
        ctx.translate(ch.x, ch.y + Math.sin(timeElapsed * 2.5 + ch.phase) * 4);
        // Volumetric Searchlight Cone
        const beamGrad = ctx.createLinearGradient(0, 0, -40, 120);
        beamGrad.addColorStop(0, 'rgba(224, 242, 254, 0.28)');
        beamGrad.addColorStop(1, 'rgba(224, 242, 254, 0)');
        ctx.fillStyle = beamGrad;
        ctx.beginPath();
        ctx.moveTo(-4, 4);
        ctx.lineTo(-55, 130);
        ctx.lineTo(15, 130);
        ctx.closePath();
        ctx.fill();

        // Dark Helicopter Silhouette + Rotor + Beacon
        ctx.fillStyle = '#090d16';
        ctx.beginPath();
        ctx.ellipse(0, 0, 13, 5.5, -0.08, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillRect(8, -2, 16, 2.5);
        ctx.strokeStyle = 'rgba(226, 232, 240, 0.65)';
        ctx.lineWidth = 1.6;
        const rotorSpin = Math.cos(timeElapsed * 38) * 18;
        ctx.beginPath();
        ctx.moveTo(-rotorSpin, -7);
        ctx.lineTo(rotorSpin, -7);
        ctx.stroke();
        ctx.fillStyle = Math.sin(timeElapsed * 8 + ch.phase) > 0 ? '#ef4444' : '#334155';
        ctx.beginPath();
        ctx.arc(22, -3, 1.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      });

      // 3. Textured 3D Skyscraper Crane Pylons & Collectible Stark Reactors
      for (const obs of obstacles) {
        const botY = obs.topHeight + obs.gap;
        drawSkyscraperTowerPylon(ctx, obs, botY);

        if (obs.hasReactor && !obs.reactorCollected && obs.reactorY) {
          const rx = obs.x + obs.width / 2;
          const ry = obs.reactorY;
          ctx.save();
          ctx.translate(rx, ry);

          // Radial Warm Aura
          const orbGlow = ctx.createRadialGradient(0, 0, 2, 0, 0, 26);
          orbGlow.addColorStop(0, 'rgba(254, 240, 138, 0.92)');
          orbGlow.addColorStop(0.5, 'rgba(56, 189, 248, 0.35)');
          orbGlow.addColorStop(1, 'rgba(56, 189, 248, 0)');
          ctx.fillStyle = orbGlow;
          ctx.beginPath();
          ctx.arc(0, 0, 26, 0, Math.PI * 2);
          ctx.fill();

          ctx.rotate(timeElapsed * 3.4);
          ctx.strokeStyle = '#fde047';
          ctx.shadowColor = '#facc15';
          ctx.shadowBlur = 14;
          ctx.lineWidth = 3;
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

      // 4. Aerodynamic Wind Slipstream Ribbons Behind Spider-Man
      speedRibbons.forEach((rb) => {
        ctx.save();
        ctx.strokeStyle = `rgba(226, 232, 240, ${rb.alpha * 0.55})`;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(rb.x, rb.y);
        ctx.lineTo(rb.x - rb.len, rb.y + 4);
        ctx.stroke();
        ctx.restore();
      });

      // 5. Real Shaded High-Res Spider-Man + Precision Wrist Silk Web Anchoring!
      const drawW = Math.min(122, viewW * 0.32);
      const drawH = (drawW * (spideySprite ? spideySprite.canvas.height : 590)) / (spideySprite ? spideySprite.canvas.width : 995);

      // Compute exact world position of Spider-Man's web-shooting gauntlet relative to spideyX, spideyY
      const wristLocalX = ((spideySprite?.wristNormX ?? 0.86) - 0.52) * drawW;
      const wristLocalY = ((spideySprite?.wristNormY ?? 0.27) - 0.48) * drawH;
      const cosA = Math.cos(spideyAngle);
      const sinA = Math.sin(spideyAngle);
      const handWorldX = spideyX + (cosA * wristLocalX - sinA * wristLocalY);
      const handWorldY = spideyY + (sinA * wristLocalX + cosA * wristLocalY);

      // Overhead Taut Silk Web Line anchored directly from his outstretched hand to skyline point
      if (webAnchor) {
        const webAlpha = Math.min(1, webAnchor.life / (webAnchor.maxLife * 0.35));
        ctx.save();
        ctx.globalAlpha = webAlpha;

        // Overhead Steel Anchor Spark Node
        ctx.fillStyle = '#f8fafc';
        ctx.shadowColor = '#bae6fd';
        ctx.shadowBlur = 12;
        ctx.beginPath();
        ctx.arc(webAnchor.x, webAnchor.y, 4, 0, Math.PI * 2);
        ctx.fill();

        const midWebX = (handWorldX + webAnchor.x) / 2 + 6;
        const midWebY = (handWorldY + webAnchor.y) / 2 - 4;

        // Main Taut Braided Silk Strand
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.96)';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(handWorldX, handWorldY);
        ctx.quadraticCurveTo(midWebX, midWebY, webAnchor.x, webAnchor.y);
        ctx.stroke();

        // Secondary Woven Spiral Thread
        ctx.strokeStyle = 'rgba(186, 230, 253, 0.6)';
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(handWorldX, handWorldY);
        ctx.quadraticCurveTo(midWebX - 8, midWebY + 5, webAnchor.x, webAnchor.y);
        ctx.stroke();
        ctx.restore();
      }

      // Draw Spider-Sense Crimson Halo When Close To Hazard
      if (threatSenseLevel > 0.12 && phase === 'playing') {
        ctx.save();
        ctx.translate(spideyX + 6, spideyY - 12);
        ctx.strokeStyle = `rgba(251, 146, 60, ${Math.min(0.95, threatSenseLevel)})`;
        ctx.lineWidth = 2.5;
        ctx.shadowColor = '#f97316';
        ctx.shadowBlur = 14;
        for (let a = -0.8; a <= 0.8; a += 0.4) {
          ctx.beginPath();
          ctx.arc(0, 0, 32 + Math.sin(timeElapsed * 22) * 3, -Math.PI / 2 + a - 0.14, -Math.PI / 2 + a + 0.14);
          ctx.stroke();
        }
        ctx.restore();
      }

      // Draw Shaded Spider-Man Character
      ctx.save();
      ctx.translate(spideyX, spideyY);
      ctx.rotate(spideyAngle);

      // Dynamic Squash/Stretch during Swing Thrust vs Dive
      const stretchX = webAnchor ? 1.04 : 1 + Math.min(0.08, Math.abs(spideyVy) * 0.012);
      const stretchY = 2 - stretchX;
      ctx.scale(stretchX, stretchY);

      if (spideySprite) {
        ctx.shadowColor = 'rgba(0, 0, 0, 0.65)';
        ctx.shadowBlur = 14;
        ctx.shadowOffsetY = 6;
        ctx.drawImage(spideySprite.canvas, -drawW * 0.52, -drawH * 0.48, drawW, drawH);
      } else {
        // Fallback crisp silhouette until bitmap finishes async decode (~1 frame)
        ctx.fillStyle = '#dc2626';
        ctx.beginPath();
        ctx.arc(0, 0, 14, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // 6. Elevated Rooftop Bridge Guardrail Foreground
      const bridgeGrad = ctx.createLinearGradient(0, H - 28, 0, H);
      bridgeGrad.addColorStop(0, '#0f172a');
      bridgeGrad.addColorStop(1, '#020617');
      ctx.fillStyle = bridgeGrad;
      ctx.fillRect(0, H - 26, viewW, 26);

      ctx.strokeStyle = 'rgba(251, 146, 60, 0.72)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(0, H - 26);
      ctx.lineTo(viewW, H - 26);
      ctx.stroke();

      // Moving Streetlight Glow Nodes along the foreground ledge
      ctx.fillStyle = '#fde047';
      for (let lx = 0; lx < viewW + 120; lx += 120) {
        const px = ((lx - skylineOffset * 3) % (viewW + 120) + viewW + 120) % (viewW + 120) - 60;
        ctx.beginPath();
        ctx.arc(px, H - 18, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }

      // Spider-Sense Red Screen Vignette on Extreme Danger
      if (threatSenseLevel > 0.35 && phase === 'playing') {
        const vig = ctx.createRadialGradient(viewW / 2, H / 2, viewW * 0.25, viewW / 2, H / 2, viewW * 0.65);
        vig.addColorStop(0, 'rgba(239, 68, 68, 0)');
        vig.addColorStop(1, `rgba(239, 68, 68, ${threatSenseLevel * 0.28})`);
        ctx.fillStyle = vig;
        ctx.fillRect(0, 0, viewW, H);
      }

      // 7. Juice Particles & Flash
      juice.renderParticles(ctx, 1.0);
      juice.renderFlash(ctx, viewW, H);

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
    <div ref={containerRef} className="w-full max-w-5xl mx-auto flex-1 min-h-0 flex flex-col items-center justify-center select-none gap-2 px-0.5 sm:px-3">
      {/* Top Score Strip */}
      <div className="w-full max-w-[920px] flex items-center justify-between px-3 sm:px-4 py-2 rounded-2xl console-bezel border border-rose-500/30 text-xs font-black shrink-0">
        <span className="text-rose-400 font-bold flex items-center gap-1.5">
          <span className="text-base">🕷️</span>
          <span>MANHATTAN WEB-SWING</span>
        </span>

        <div className="flex items-center gap-3 sm:gap-5">
          {comboUi > 1 && (
            <div className="flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/50 text-amber-300 text-[11px] animate-pulse">
              <Zap className="w-3.5 h-3.5 fill-current" />
              <span>{comboUi}x STREAK</span>
            </div>
          )}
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

      {/* Responsive Manhattan Sunset Skyline Stage (Fills Portrait Mobile & Widescreen Desktop!) */}
      <div
        onPointerDown={() => handleFlapRef.current()}
        className="w-full max-w-[920px] flex-1 min-h-[380px] max-h-[74dvh] sm:flex-none sm:h-auto sm:aspect-[800/520] sm:max-h-[72dvh] rounded-2xl sm:rounded-3xl overflow-hidden shadow-[0_24px_65px_rgba(0,0,0,0.9)] border-2 border-rose-500/45 cursor-pointer touch-none select-none relative bg-slate-950 mx-auto"
        style={{
          boxShadow: '0 0 55px rgba(225, 29, 72, 0.25), 0 25px 70px rgba(0, 0, 0, 0.85)'
        }}
      >
        <canvas ref={canvasRef} className="w-full h-full block" />

        {gameStatePhase === 'ready' && (
          <div className="absolute inset-0 bg-black/45 backdrop-blur-[1.5px] flex flex-col items-center justify-center p-6 text-center pointer-events-none">
            <span className="text-4xl animate-bounce mb-2">🕷️</span>
            <h2 className="text-3xl sm:text-4xl font-black font-['Outfit'] text-white drop-shadow-lg">
              FLAPPY SPIDEY
            </h2>
            <p className="text-xs sm:text-sm text-amber-200 font-mono mt-1 max-w-md">
              Swing across dusk Manhattan skyscrapers, skim plasma towers for Close-Call bonuses &amp; chain Stark Reactors!
            </p>
            <div className="mt-5 px-6 py-2.5 rounded-full bg-gradient-to-r from-rose-600 to-amber-500 text-white font-black font-['Outfit'] text-sm tracking-wider shadow-lg shadow-rose-600/40 animate-pulse">
              TAP OR SPACE TO WEB-SWING!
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
