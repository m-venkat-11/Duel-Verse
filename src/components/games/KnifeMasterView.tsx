import React, { useEffect, useRef, useState } from 'react';
import type { AuthoritativeRoomState } from '../../types/room';
import { type KnifeMasterState, type StuckBlade, normalizeAngle, angleDiff } from '../../engine/knifeMasterEngine';
import { soundService } from '../../services/sound';
import { normalizeBotDifficulty, type BotDifficulty } from '../../engine/cyberBotAi';
import { GameLoop } from '../../engine/core/GameLoop';
import { CanvasManager } from '../../engine/core/CanvasManager';
import { JuiceEngine } from '../../engine/core/JuiceEngine';

interface KnifeMasterViewProps {
  room: AuthoritativeRoomState;
  playerUid: string;
  botDifficulty?: BotDifficulty;
  onDispatchAction: (type: string, payload?: any) => void;
}

interface FlyingKnife {
  x: number;
  y: number;
  vy: number;
  ownerUid: string;
  isP1: boolean;
}

interface RicochetKnife {
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  vAngle: number;
  isP1: boolean;
  alpha: number;
}

const WHEEL_R = 68;
const KNIFE_COLLISION_TOLERANCE = 0.24;
const THROW_COOLDOWN_MS = 220;

export const KnifeMasterView: React.FC<KnifeMasterViewProps> = ({ room, playerUid, botDifficulty, onDispatchAction }) => {
  const gameState = room.gameState as KnifeMasterState;
  const players = Object.keys(room.players);
  const p1Uid = players[0] || playerUid;
  const p2Uid = players[1] || (p1Uid === 'bot_rival' ? 'player' : 'bot_rival');

  const isHost = playerUid === p1Uid;
  const isP1Local = playerUid === p1Uid;
  const isBotPlaying = Boolean(room.players['bot_rival'] || p2Uid === 'bot_rival' || p2Uid.startsWith('bot_') || players.length < 2);

  const p1Nickname = room.players[p1Uid]?.nickname || 'Player 1';
  const p2Nickname = room.players[p2Uid]?.nickname || (isBotPlaying ? 'CyberBot' : 'Player 2');

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const juiceRef = useRef(new JuiceEngine());
  const wheelAngleRef = useRef(0);
  const wheelHitPulseRef = useRef(0);
  const flyingKnivesRef = useRef<FlyingKnife[]>([]);
  const ricochetsRef = useRef<RicochetKnife[]>([]);
  const localLastThrowRef = useRef(0);
  const lastProcessedClashRef = useRef(0);
  const prevBladeCountRef = useRef(0);
  const prevWinnerRef = useRef<string | null>(null);
  const prevRoundRef = useRef(room.currentRound);

  // Ref mirrors to prevent GameLoop/AI restarts on stateVersion changes
  const onDispatchActionRef = useRef(onDispatchAction);
  onDispatchActionRef.current = onDispatchAction;
  const gameStateRef = useRef(gameState);
  gameStateRef.current = gameState;
  const roomStatusRef = useRef(room.status);
  roomStatusRef.current = room.status;
  const botDifficultyRef = useRef<BotDifficulty>(normalizeBotDifficulty(botDifficulty || room.gameConfig?.difficulty));
  botDifficultyRef.current = normalizeBotDifficulty(botDifficulty || room.gameConfig?.difficulty);

  const [throwCooldownActive, setThrowCooldownActive] = useState(false);

  // Sync visual feedback on blade count / clash / round reset
  useEffect(() => {
    const blades = gameState?.stuckBlades || [];
    if (room.currentRound !== prevRoundRef.current) {
      prevRoundRef.current = room.currentRound;
      prevWinnerRef.current = null;
      flyingKnivesRef.current = [];
      ricochetsRef.current = [];
      wheelHitPulseRef.current = 0;
    }

    if (gameState?.roundWinner && !prevWinnerRef.current) {
      prevWinnerRef.current = gameState.roundWinner;
      juiceRef.current.pulseZoom(1.1);
      juiceRef.current.triggerSpeedLines('#fbbf24', 0.65);
      juiceRef.current.triggerFlash('#fef08a', 0.35);
      juiceRef.current.emitFireball(220, 235, 1.45);
      juiceRef.current.emitDebris(220, 235, 22, '#c27128', '#451a03', 260, 360);
    }

    if (blades.length > prevBladeCountRef.current) {
      const added = blades[blades.length - 1];
      wheelHitPulseRef.current = 1;
      const isP1Blade = added?.ownerUid === p1Uid;
      const iy = isP1Blade ? 235 + WHEEL_R : 235 - WHEEL_R;
      juiceRef.current.addTrauma(0.18);
      juiceRef.current.pulseZoom(1.03);
      juiceRef.current.emitSparks(220, iy, 10, isP1Blade ? '#fbbf24' : '#38bdf8');
      juiceRef.current.emitDebris(220, iy, 7, '#c27128', '#451a03', 165, 260);
    }
    prevBladeCountRef.current = blades.length;

    const clash = gameState?.lastClash;
    if (clash && clash.timestamp > lastProcessedClashRef.current) {
      lastProcessedClashRef.current = clash.timestamp;
      const isP1Clash = clash.playerUid === p1Uid;
      const hitY = isP1Clash ? 235 + WHEEL_R + 18 : 235 - WHEEL_R - 18;
      ricochetsRef.current.push({
        x: 220,
        y: hitY,
        vx: (Math.random() > 0.5 ? 1 : -1) * (240 + Math.random() * 140),
        vy: isP1Clash ? 320 : -320,
        angle: isP1Clash ? 0 : Math.PI,
        vAngle: (Math.random() > 0.5 ? 1 : -1) * 14,
        isP1: isP1Clash,
        alpha: 1,
      });
      juiceRef.current.addTrauma(0.55);
      juiceRef.current.triggerHitStop(70);
      juiceRef.current.emitSparks(220, hitY, 18, '#ef4444', '#fca5a5', 5);
      soundService.playFalseStart();
    }
  }, [gameState?.stuckBlades?.length, gameState?.lastClash?.timestamp, room.currentRound, p1Uid]);

  // Ref-stabilized 60 FPS Game Loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const cm = new CanvasManager(canvas);
    const W = 440;
    const H = 470;
    const CX = W / 2;
    const CY = H / 2;

    const drawCyberDagger = (
      ctx: CanvasRenderingContext2D,
      bladeColor: string,
      glowColor: string,
      handleColor: string,
      embeddedDepth = 0
    ) => {
      ctx.save();
      // Dagger drawn pointing UP (-Y) from base, or tip at -embeddedDepth
      ctx.shadowColor = glowColor;
      ctx.shadowBlur = 10;

      // Laser-etched tapered blade
      const bladeGrad = ctx.createLinearGradient(-4, -18 + embeddedDepth, 4, 24);
      bladeGrad.addColorStop(0, '#f8fafc');
      bladeGrad.addColorStop(0.55, bladeColor);
      bladeGrad.addColorStop(1, '#334155');
      ctx.fillStyle = bladeGrad;
      ctx.beginPath();
      ctx.moveTo(0, -14 + embeddedDepth);
      ctx.lineTo(5, 16);
      ctx.lineTo(2, 24);
      ctx.lineTo(-2, 24);
      ctx.lineTo(-5, 16);
      ctx.closePath();
      ctx.fill();

      // Center fuller line
      ctx.strokeStyle = 'rgba(255,255,255,0.65)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, -4 + embeddedDepth);
      ctx.lineTo(0, 18);
      ctx.stroke();

      // Crossguard
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#0f172a';
      ctx.strokeStyle = glowColor;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(-10, 23, 20, 5, 2);
      ctx.fill();
      ctx.stroke();

      // Ergonomic grip
      ctx.fillStyle = handleColor;
      ctx.beginPath();
      ctx.roundRect(-3.5, 28, 7, 20, 2);
      ctx.fill();

      // Pommel core
      ctx.fillStyle = glowColor;
      ctx.beginPath();
      ctx.arc(0, 49, 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    };

    const loop = new GameLoop({
      update: (dt) => {
        const gs = gameStateRef.current;
        const juice = juiceRef.current;
        juice.update(dt);

        if (wheelHitPulseRef.current > 0) {
          wheelHitPulseRef.current = Math.max(0, wheelHitPulseRef.current - dt * 6);
        }

        if (roomStatusRef.current === 'playing' && gs && !gs.roundWinner) {
          // Handle normalized rotation speed (handles >= 0.5 rad/s directly or scales legacy 0.035)
          const rawSpeed = gs.rotationSpeed || 2.15;
          const baseSpeed = rawSpeed < 0.3 ? rawSpeed * 60 : rawSpeed;
          const roundBoost = 1 + Math.min(0.45, ((gs.roundNumber || 1) - 1) * 0.14);
          const wave = (gs.roundNumber || 1) >= 2 ? Math.sin(performance.now() * 0.0018) * 0.38 : 0;
          wheelAngleRef.current += (baseSpeed * roundBoost + wave) * dt;
        }

        // Advance flying knives with dt scaling (1550 px/sec)
        for (let i = flyingKnivesRef.current.length - 1; i >= 0; i--) {
          const fk = flyingKnivesRef.current[i];
          fk.y += fk.vy * dt;

          const hitBottom = fk.isP1 && fk.y <= CY + WHEEL_R + 12;
          const hitTop = !fk.isP1 && fk.y >= CY - WHEEL_R - 12;

          if (hitBottom || hitTop) {
            flyingKnivesRef.current.splice(i, 1);

            const contactAngle = normalizeAngle((fk.isP1 ? 0 : Math.PI) - wheelAngleRef.current);
            const blades = gs?.stuckBlades || [];
            const clash = blades.some((b) => angleDiff(contactAngle, b.angle) < KNIFE_COLLISION_TOLERANCE);

            if (clash) {
              const hitY = fk.isP1 ? CY + WHEEL_R + 14 : CY - WHEEL_R - 14;
              ricochetsRef.current.push({
                x: fk.x,
                y: hitY,
                vx: (Math.random() > 0.5 ? 1 : -1) * (250 + Math.random() * 140),
                vy: fk.isP1 ? 300 : -300,
                angle: fk.isP1 ? 0 : Math.PI,
                vAngle: (Math.random() > 0.5 ? 1 : -1) * 15,
                isP1: fk.isP1,
                alpha: 1,
              });
              juice.addTrauma(0.55);
              juice.pulseZoom(1.06);
              juice.triggerHitStop(65);
              juice.triggerFlash('#ef4444', 0.32);
              juice.triggerSpeedLines('#ef4444', 0.5);
              juice.emitSparks(fk.x, hitY, 24, '#fef08a', '#ef4444', 5.8);
              juice.emitDebris(fk.x, hitY, 12, '#cbd5e1', '#334155', 220, 320);
              juice.emitFloatingText(fk.x, hitY, 'CLASH!!', '#fda4af', 24, '#450a0a');
              soundService.playFalseStart();
            } else {
              wheelHitPulseRef.current = 1;
              juice.addTrauma(0.22);
              juice.pulseZoom(1.035);
              const impactY = fk.isP1 ? CY + WHEEL_R : CY - WHEEL_R;
              juice.emitSparks(fk.x, impactY, 16, fk.isP1 ? '#fde047' : '#7dd3fc', '#f59e0b', 4.2);
              juice.emitDebris(fk.x, impactY, 9, '#c27128', '#451a03', 180, 280);
              juice.emitSmoke(fk.x, impactY, 4, '#fde68a', 22, 5);
              juice.emitFloatingText(fk.x, impactY + (fk.isP1 ? 26 : -26), 'SHINK!', fk.isP1 ? '#fef08a' : '#bae6fd', 15);
              soundService.playBladeHit();
            }

            if (isHost || fk.ownerUid === playerUid) {
              onDispatchActionRef.current('KNIFE_THROW', {
                playerUid: fk.ownerUid,
                actingUid: fk.ownerUid,
                wheelAngle: wheelAngleRef.current,
              });
            }
          }
        }

        // Update ricochet debris
        for (let i = ricochetsRef.current.length - 1; i >= 0; i--) {
          const r = ricochetsRef.current[i];
          r.x += r.vx * dt;
          r.y += r.vy * dt;
          r.vy += (r.isP1 ? 420 : -420) * dt;
          r.angle += r.vAngle * dt;
          r.alpha -= dt * 1.4;
          if (r.alpha <= 0) ricochetsRef.current.splice(i, 1);
        }
      },
      render: () => {
        const gs = gameStateRef.current;
        const ctx = cm.ctx;
        const scale = cm.width / W;
        const juice = juiceRef.current;

        ctx.save();
        ctx.scale(scale, scale);

        // Warm Crimson-Lantern Samurai Dojo Backdrop
        const bgGrad = ctx.createRadialGradient(CX, CY, 34, CX, CY, 340);
        bgGrad.addColorStop(0, '#5a1e24');
        bgGrad.addColorStop(0.52, '#2d1016');
        bgGrad.addColorStop(1, '#120609');
        ctx.fillStyle = bgGrad;
        ctx.fillRect(0, 0, W, H);

        // Warm vertical timber shoji screen slats
        ctx.strokeStyle = 'rgba(251, 191, 36, 0.08)';
        ctx.lineWidth = 2;
        for (let x = 28; x < W; x += 56) {
          ctx.beginPath();
          ctx.moveTo(x, 0);
          ctx.lineTo(x, H);
          ctx.stroke();
        }

        // Drifting warm dojo lantern embers / cherry blossom petals
        const dojoT = performance.now() * 0.001;
        for (let e = 0; e < 18; e++) {
          const ex = ((e * 73 + dojoT * (14 + (e % 5) * 3)) % (W + 40)) - 20;
          const ey = ((e * 119 + Math.sin(dojoT * 1.4 + e) * 18 + dojoT * 12) % H);
          ctx.fillStyle = e % 2 === 0 ? 'rgba(251, 191, 36, 0.32)' : 'rgba(253, 164, 175, 0.36)';
          ctx.beginPath();
          ctx.ellipse(ex, ey, e % 2 === 0 ? 2.4 : 4, e % 2 === 0 ? 2.4 : 2.2, dojoT + e, 0, Math.PI * 2);
          ctx.fill();
        }

        // Warm hanging glowing corner lanterns
        [34, W - 34].forEach((lx) => {
          const lGlow = ctx.createRadialGradient(lx, 76, 4, lx, 76, 54);
          lGlow.addColorStop(0, 'rgba(251, 146, 60, 0.45)');
          lGlow.addColorStop(1, 'rgba(251, 146, 60, 0)');
          ctx.fillStyle = lGlow;
          ctx.beginPath();
          ctx.arc(lx, 76, 54, 0, Math.PI * 2);
          ctx.fill();
        });

        // Center Throw Aim Laser Guide
        ctx.save();
        ctx.setLineDash([4, 6]);
        ctx.strokeStyle = 'rgba(251, 191, 36, 0.18)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(CX, CY + WHEEL_R + 10);
        ctx.lineTo(CX, H - 54);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.18)';
        ctx.beginPath();
        ctx.moveTo(CX, 54);
        ctx.lineTo(CX, CY - WHEEL_R - 10);
        ctx.stroke();
        ctx.restore();

        // Screen shake & punch zoom transform
        ctx.translate(juice.offsetX, juice.offsetY);
        ctx.translate(CX, CY);
        ctx.scale(juice.zoom, juice.zoom);
        ctx.translate(-CX, -CY);

        // Subtle aura rings behind the wheel
        ctx.save();
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.12)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(CX, CY, WHEEL_R + 54, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([8, 10]);
        ctx.strokeStyle = 'rgba(251, 191, 36, 0.15)';
        ctx.beginPath();
        ctx.arc(CX, CY, WHEEL_R + 30, wheelAngleRef.current * 0.5, wheelAngleRef.current * 0.5 + Math.PI * 2);
        ctx.stroke();
        ctx.restore();

        const pulseScale = 1 + wheelHitPulseRef.current * 0.045;

        // 3D Carved Cylindrical Log Side Extrusion & Ambient Drop Shadow (stationary depth)
        ctx.save();
        ctx.translate(CX, CY);
        ctx.scale(pulseScale, pulseScale);
        ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
        ctx.beginPath();
        ctx.ellipse(0, 20, WHEEL_R + 6, WHEEL_R + 2, 0, 0, Math.PI * 2);
        ctx.fill();
        const sideGrad = ctx.createLinearGradient(-WHEEL_R, 0, WHEEL_R, 0);
        sideGrad.addColorStop(0, '#1e0b03');
        sideGrad.addColorStop(0.35, '#431a08');
        sideGrad.addColorStop(0.7, '#291005');
        sideGrad.addColorStop(1, '#120602');
        ctx.fillStyle = sideGrad;
        ctx.beginPath();
        ctx.arc(0, 14, WHEEL_R, 0, Math.PI);
        ctx.lineTo(-WHEEL_R, 0);
        ctx.arc(0, 0, WHEEL_R, Math.PI, 0, true);
        ctx.closePath();
        ctx.fill();
        ctx.restore();

        // Rotating Wheel & Embedded Knives
        ctx.save();
        ctx.translate(CX, CY);
        ctx.scale(pulseScale, pulseScale);
        ctx.rotate(wheelAngleRef.current);

        // Draw stuck blades BEHIND the rim bevel with realistic impact wobble
        const stuckArr = gs?.stuckBlades || [];
        stuckArr.forEach((blade: StuckBlade, idx: number) => {
          ctx.save();
          const wobble =
            idx === stuckArr.length - 1 && wheelHitPulseRef.current > 0
              ? Math.sin(wheelHitPulseRef.current * Math.PI * 5) * wheelHitPulseRef.current * 0.14
              : 0;
          ctx.rotate(blade.angle + wobble);
          ctx.translate(0, WHEEL_R);
          const isObstacle = blade.ownerUid === 'obstacle';
          const isP1 = blade.ownerUid === p1Uid;
          if (isObstacle) {
            drawCyberDagger(ctx, '#94a3b8', '#e2e8f0', '#475569', 8);
          } else if (isP1) {
            drawCyberDagger(ctx, '#fde68a', '#fbbf24', '#92400e', 6);
          } else {
            drawCyberDagger(ctx, '#bae6fd', '#38bdf8', '#075985', 6);
          }
          ctx.restore();
        });

        // Outer Armored Wheel Shadow & Rim
        ctx.save();
        ctx.shadowColor = wheelHitPulseRef.current > 0.2 ? 'rgba(251,191,36,0.55)' : 'rgba(15,23,42,0.9)';
        ctx.shadowBlur = wheelHitPulseRef.current > 0.2 ? 26 : 20;
        const rimGrad = ctx.createRadialGradient(-16, -16, 10, 0, 0, WHEEL_R);
        rimGrad.addColorStop(0, '#475569');
        rimGrad.addColorStop(0.55, '#1e293b');
        rimGrad.addColorStop(0.88, '#0f172a');
        rimGrad.addColorStop(1, '#334155');
        ctx.fillStyle = rimGrad;
        ctx.beginPath();
        ctx.arc(0, 0, WHEEL_R, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        // Neon Rim Bevel
        ctx.strokeStyle = '#64748b';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(0, 0, WHEEL_R - 2, 0, Math.PI * 2);
        ctx.stroke();

        // Inner Carved Timber-Alloy Target Core (Realistic concentric growth rings + iron band rivets)
        const coreGrad = ctx.createRadialGradient(-10, -10, 4, 0, 0, WHEEL_R - 14);
        coreGrad.addColorStop(0, '#c27128');
        coreGrad.addColorStop(0.32, '#8b4513');
        coreGrad.addColorStop(0.68, '#5c260a');
        coreGrad.addColorStop(1, '#2b1205');
        ctx.fillStyle = coreGrad;
        ctx.beginPath();
        ctx.arc(0, 0, WHEEL_R - 14, 0, Math.PI * 2);
        ctx.fill();

        // Subtle organic wood growth rings
        [WHEEL_R - 26, WHEEL_R - 38, WHEEL_R - 50, WHEEL_R - 62].forEach((gr, gi) => {
          if (gr <= 14) return;
          ctx.strokeStyle = gi % 2 === 0 ? 'rgba(253, 224, 71, 0.14)' : 'rgba(0, 0, 0, 0.25)';
          ctx.lineWidth = gi % 2 === 0 ? 1.5 : 2;
          ctx.beginPath();
          ctx.arc(0, 0, gr, 0, Math.PI * 2);
          ctx.stroke();
        });

        // Iron rim rivets around target perimeter
        for (let r = 0; r < 12; r++) {
          const ra = (r * Math.PI * 2) / 12;
          ctx.fillStyle = '#cbd5e1';
          ctx.beginPath();
          ctx.arc(Math.cos(ra) * (WHEEL_R - 8), Math.sin(ra) * (WHEEL_R - 8), 2.3, 0, Math.PI * 2);
          ctx.fill();
        }

        for (let k = 0; k < 6; k++) {
          const a = (k * Math.PI) / 3;
          ctx.strokeStyle = k % 2 === 0 ? 'rgba(251,191,36,0.28)' : 'rgba(56,189,248,0.28)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(Math.cos(a) * 14, Math.sin(a) * 14);
          ctx.lineTo(Math.cos(a) * (WHEEL_R - 8), Math.sin(a) * (WHEEL_R - 8));
          ctx.stroke();
        }

        // Hub Center Reactor
        const hubGrad = ctx.createRadialGradient(-3, -3, 1, 0, 0, 16);
        hubGrad.addColorStop(0, '#fef08a');
        hubGrad.addColorStop(0.5, '#f59e0b');
        hubGrad.addColorStop(1, '#78350f');
        ctx.fillStyle = hubGrad;
        ctx.beginPath();
        ctx.arc(0, 0, 14, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(0, 0, 6, 0, Math.PI * 2);
        ctx.stroke();

        ctx.restore();

        // Flying Knives in Motion
        flyingKnivesRef.current.forEach((fk) => {
          ctx.save();
          ctx.translate(fk.x, fk.y);
          if (!fk.isP1) ctx.rotate(Math.PI);
          // Speed trail
          ctx.fillStyle = fk.isP1 ? 'rgba(251,191,36,0.25)' : 'rgba(56,189,248,0.25)';
          ctx.fillRect(-2.5, 18, 5, 42);
          drawCyberDagger(
            ctx,
            fk.isP1 ? '#fde68a' : '#bae6fd',
            fk.isP1 ? '#fbbf24' : '#38bdf8',
            fk.isP1 ? '#92400e' : '#075985',
            0
          );
          ctx.restore();
        });

        // Ricocheting Clashed Knives
        ricochetsRef.current.forEach((r) => {
          ctx.save();
          ctx.globalAlpha = Math.max(0, r.alpha);
          ctx.translate(r.x, r.y);
          ctx.rotate(r.angle);
          drawCyberDagger(ctx, '#fca5a5', '#ef4444', '#7f1d1d', 0);
          ctx.restore();
        });

        // Ready Docked Dagger Preview at Bottom (P1) & Top (P2)
        if (roomStatusRef.current === 'playing' && gs && !gs.roundWinner) {
          if (gs.p1KnivesLeft > 0) {
            ctx.save();
            ctx.translate(CX, H - 50);
            ctx.globalAlpha = isP1Local ? 1 : 0.72;
            drawCyberDagger(ctx, '#fde68a', '#fbbf24', '#92400e', 0);
            ctx.restore();
          }
          if (gs.p2KnivesLeft > 0) {
            ctx.save();
            ctx.translate(CX, 50);
            ctx.rotate(Math.PI);
            ctx.globalAlpha = !isP1Local ? 1 : 0.72;
            drawCyberDagger(ctx, '#bae6fd', '#38bdf8', '#075985', 0);
            ctx.restore();
          }
        }

        // Particles & Fullscreen Flash
        juice.renderParticles(ctx, 1);
        juice.renderFlash(ctx, W, H);

        // Player Side Labels inside Canvas
        ctx.font = '800 11px Inter, system-ui, sans-serif';
        ctx.textAlign = 'left';
        ctx.fillStyle = 'rgba(56, 189, 248, 0.9)';
        ctx.fillText(`${p2Nickname}: ${gs?.p2KnivesLeft ?? 0} knives left`, 14, 22);
        ctx.fillStyle = 'rgba(251, 191, 36, 0.9)';
        ctx.fillText(`${p1Nickname}: ${gs?.p1KnivesLeft ?? 0} knives left`, 14, H - 14);

        ctx.restore();
      },
    });

    loop.start();
    return () => {
      loop.stop();
      cm.destroy();
    };
  }, [p1Uid, p2Uid, isHost, isP1Local, playerUid, p1Nickname, p2Nickname]);

  // Gap-Finding Computer AI scaled smoothly across Easy / Normal / Hard
  useEffect(() => {
    if (!isBotPlaying || !isHost) return;
    let lastBotThrowMs = 0;

    const timer = window.setInterval(() => {
      const gs = gameStateRef.current;
      if (roomStatusRef.current !== 'playing' || !gs || gs.roundWinner) return;
      if (gs.p2KnivesLeft <= 0) return;

      // Prevent overlapping bot throws in flight and pace throws fairly
      if (flyingKnivesRef.current.some((f) => !f.isP1)) return;

      const diff = botDifficultyRef.current;
      const cooldownMs = diff === 'master' ? 380 : diff === 'pro' ? 520 : 760;
      const nowMs = performance.now();
      if (nowMs - lastBotThrowMs < cooldownMs) return;

      const estimatedFlightTime = 0.088;
      const rawSpeed = gs.rotationSpeed || 2.15;
      const baseSpeed = rawSpeed < 0.3 ? rawSpeed * 60 : rawSpeed;
      const roundBoost = 1 + Math.min(0.45, ((gs.roundNumber || 1) - 1) * 0.14);
      const predictedWheel = wheelAngleRef.current + baseSpeed * roundBoost * estimatedFlightTime;
      const predictedContact = normalizeAngle(Math.PI - predictedWheel);

      const minGap = (gs.stuckBlades || []).reduce(
        (min, b) => Math.min(min, angleDiff(predictedContact, b.angle)),
        Math.PI
      );

      const safeThreshold = diff === 'master' ? 0.34 : diff === 'pro' ? 0.38 : 0.29;
      if (minGap < safeThreshold) {
        if (diff !== 'casual' || Math.random() > 0.32) return;
      }

      const fireChance = diff === 'master' ? 0.9 : diff === 'pro' ? 0.68 : 0.45;
      if (Math.random() < fireChance) {
        lastBotThrowMs = nowMs;
        flyingKnivesRef.current.push({
          x: 220,
          y: 52,
          vy: 1550,
          ownerUid: p2Uid,
          isP1: false,
        });
        soundService.playClick();
      }
    }, 150);

    return () => window.clearInterval(timer);
  }, [isBotPlaying, isHost, p2Uid]);

  const handleThrow = () => {
    const gs = gameStateRef.current;
    if (roomStatusRef.current !== 'playing' || !gs || gs.roundWinner) return;
    const now = performance.now();
    if (now - localLastThrowRef.current < THROW_COOLDOWN_MS) return;

    const myKnivesLeft = isP1Local ? gs.p1KnivesLeft : gs.p2KnivesLeft;
    if (myKnivesLeft <= 0) return;
    if (flyingKnivesRef.current.some((f) => f.ownerUid === playerUid)) return;

    localLastThrowRef.current = now;
    setThrowCooldownActive(true);
    window.setTimeout(() => setThrowCooldownActive(false), THROW_COOLDOWN_MS);

    flyingKnivesRef.current.push({
      x: 220,
      y: isP1Local ? 418 : 52,
      vy: isP1Local ? -1550 : 1550,
      ownerUid: playerUid,
      isP1: isP1Local,
    });
    soundService.playClick();
  };

  // Keyboard support (Space / ArrowUp / Enter)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat) return;
      if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
        e.preventDefault();
        handleThrow();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const myKnives = isP1Local ? gameState?.p1KnivesLeft ?? 0 : gameState?.p2KnivesLeft ?? 0;
  const oppKnives = isP1Local ? gameState?.p2KnivesLeft ?? 0 : gameState?.p1KnivesLeft ?? 0;

  return (
    <div className="w-full max-w-5xl mx-auto flex flex-col lg:flex-row items-center justify-center gap-4 lg:gap-7 select-none relative px-1">
      {/* Main Arena Canvas — HUGE 440x470 on laptop! */}
      <div
        onPointerDown={handleThrow}
        onClick={handleThrow}
        className="relative mx-auto bg-slate-950 rounded-2xl sm:rounded-3xl overflow-hidden border-2 border-amber-500/30 shadow-[0_24px_65px_rgba(0,0,0,0.9)] cursor-pointer active:scale-[0.99] transition-transform touch-none shrink-0"
        style={{ width: 'min(100%, calc(72dvh * 440 / 470), 560px)', aspectRatio: '440 / 470' }}
      >
        <canvas ref={canvasRef} className="w-full h-full block" />

        {gameState?.roundWinner && (
          <div className="absolute inset-0 bg-slate-950/75 backdrop-blur-sm flex flex-col items-center justify-center animate-in fade-in duration-200 pointer-events-none">
            <div className="px-6 py-3 rounded-2xl bg-slate-900 border border-white/15 shadow-2xl text-center">
              <div className="text-[10px] font-black uppercase tracking-[0.25em] text-amber-400">
                Round {room.currentRound} Winner
              </div>
              <div className="text-2xl sm:text-3xl font-black text-white uppercase tracking-tight mt-1">
                {gameState.roundWinner === p1Uid ? p1Nickname : p2Nickname}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Side Control Dock on Laptop / Slim Row on Mobile */}
      <div className="w-full max-w-[440px] lg:w-[290px] flex flex-col gap-3 shrink-0">
        <div className="w-full flex lg:flex-col items-center lg:items-stretch justify-between gap-2.5 console-bezel rounded-2xl p-3.5 shadow-lg">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-1">
            <span className="text-xs font-bold text-amber-300 truncate">
              {p1Uid === playerUid ? 'Your Knives' : p1Nickname}
            </span>
            <div className="flex items-center gap-1">
              {Array.from({ length: 7 }).map((_, i) => (
                <span
                  key={i}
                  className={`w-2.5 h-3.5 rounded-sm transition-all ${
                    i < (gameState?.p1KnivesLeft ?? 0) ? 'bg-amber-400 shadow-[0_0_6px_#fbbf24]' : 'bg-slate-800'
                  }`}
                />
              ))}
            </div>
          </div>

          <span className="text-xs font-black text-slate-200 px-3 py-1 rounded-full bg-slate-800/90 text-center">
            {gameState?.roundWinner
              ? gameState.roundWinner === playerUid
                ? 'Round Won!'
                : 'Rival Cleared!'
              : 'Avoid Blades'}
          </span>

          <div className="flex flex-col items-end lg:flex-row lg:items-center lg:justify-between gap-1">
            <span className="text-xs font-bold text-sky-300 truncate">
              {p2Uid === playerUid ? 'Your Knives' : isBotPlaying ? 'Computer' : p2Nickname}
            </span>
            <div className="flex items-center gap-1">
              {Array.from({ length: 7 }).map((_, i) => (
                <span
                  key={i}
                  className={`w-2.5 h-3.5 rounded-sm transition-all ${
                    i < (gameState?.p2KnivesLeft ?? 0) ? 'bg-sky-400 shadow-[0_0_6px_#38bdf8]' : 'bg-slate-800'
                  }`}
                />
              ))}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={handleThrow}
          disabled={Boolean(gameState?.roundWinner) || myKnives <= 0 || throwCooldownActive}
          className={`w-full py-4 rounded-2xl font-black text-sm transition-all flex items-center justify-between px-5 border cursor-pointer ${
            gameState?.roundWinner || myKnives <= 0
              ? 'bg-slate-800/70 text-slate-500 border-white/5 cursor-not-allowed'
              : throwCooldownActive
              ? 'bg-amber-600/80 text-white border-amber-300/40 scale-[0.98]'
              : 'bg-gradient-to-r from-amber-500 via-orange-500 to-rose-500 hover:brightness-110 active:scale-[0.97] text-slate-950 border-amber-300/60 shadow-[0_8px_30px_rgba(245,158,11,0.35)]'
          }`}
        >
          <span>🗡️ Throw Knife</span>
          <span className="px-2.5 py-0.5 rounded-lg bg-slate-950/30 text-white text-xs">
            {myKnives} Left • Opp {oppKnives}
          </span>
        </button>

        <p className="text-xs text-amber-100/85 font-medium text-center">
          Click board or press Space to throw
        </p>
      </div>
    </div>
  );
};
