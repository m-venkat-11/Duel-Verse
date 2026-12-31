import React, { useEffect, useRef, useState } from 'react';
import type { AuthoritativeRoomState } from '../../types/room';
import { GameLoop } from '../../engine/core/GameLoop';
import { CanvasManager } from '../../engine/core/CanvasManager';
import { JuiceEngine } from '../../engine/core/JuiceEngine';
import { soundService } from '../../services/sound';
import { normalizeBotDifficulty, type BotDifficulty } from '../../engine/cyberBotAi';
import { ChevronLeft, ChevronRight, Zap } from 'lucide-react';

interface PongViewProps {
  room: AuthoritativeRoomState<any>;
  playerUid: string;
  botDifficulty?: BotDifficulty;
  onDispatchAction: (type: string, payload: any) => void;
}

export const PongView: React.FC<PongViewProps> = ({ room, playerUid, botDifficulty, onDispatchAction }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const effectiveBotDiff = normalizeBotDifficulty(botDifficulty || room.gameConfig?.difficulty);
  const botDiffRef = useRef<BotDifficulty>(effectiveBotDiff);
  botDiffRef.current = effectiveBotDiff;

  const players = Object.keys(room.players);
  const bottomUid = players[0] || playerUid;
  const topUid = players[1] || (bottomUid === 'bot_rival' ? 'player' : 'bot_rival');
  const isHost = room.hostUid === playerUid || playerUid === bottomUid;
  const isBotPlaying = Boolean(room.players['bot_rival'] || topUid === 'bot_rival' || topUid.startsWith('bot_') || players.length < 2);

  const oppUid = bottomUid === playerUid ? topUid : bottomUid;
  const myNickname = room.players[playerUid]?.nickname || 'You';
  const oppNickname = room.players[oppUid]?.nickname || (isBotPlaying ? 'CyberBot' : 'Rival');

  const onDispatchActionRef = useRef(onDispatchAction);
  onDispatchActionRef.current = onDispatchAction;
  const roomRef = useRef(room);
  roomRef.current = room;

  const [scorerBanner, setScorerBanner] = useState<{ name: string; isP1: boolean } | null>(null);
  const scorerBannerRef = useRef<{ name: string; isP1: boolean } | null>(null);

  // Arena Dimensions
  const W = 460;
  const H = 640;
  const PADDLE_R = 34; // Circular tactile mallet radius
  const BALL_R = 11;

  // Full 2D Mallet Positions (Not locked to 1D horizontal line!)
  const myPaddle = useRef({
    x: W / 2,
    y: H - 90,
    vx: 0,
    vy: 0,
    targetX: W / 2,
    targetY: H - 90
  });

  const oppPaddle = useRef({
    x: W / 2,
    y: 90,
    vx: 0,
    vy: 0,
    targetX: W / 2,
    targetY: 90
  });

  // Ball Physics
  const ball = useRef({
    x: W / 2,
    y: H / 2,
    vx: (Math.random() > 0.5 ? 1 : -1) * 3.5,
    vy: 5.2,
    speed: 1.0
  });

  const goalCooldown = useRef(0);
  const lastNetworkDispatch = useRef(0);
  const keysDown = useRef<{ [key: string]: boolean }>({});
  const mobileButtons = useRef({ left: false, right: false, smash: false });

  // Keyboard navigation
  useEffect(() => {
    const handleDown = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      keysDown.current[k] = true;
      if (['arrowleft', 'arrowright', 'arrowup', 'arrowdown', 'a', 'd', 'w', 's', ' '].includes(k)) {
        e.preventDefault();
      }
    };
    const handleUp = (e: KeyboardEvent) => {
      keysDown.current[e.key.toLowerCase()] = false;
    };
    window.addEventListener('keydown', handleDown);
    window.addEventListener('keyup', handleUp);
    return () => {
      window.removeEventListener('keydown', handleDown);
      window.removeEventListener('keyup', handleUp);
    };
  }, []);

  // Sync opponent paddle & authoritative ball in 2P network rooms (mirrored cleanly per phone!)
  useEffect(() => {
    if (!isBotPlaying && room.gameState?.paddles) {
      const remote = room.gameState.paddles[oppUid];
      if (typeof remote === 'number') {
        const rawX = isHost ? remote : 100 - remote;
        oppPaddle.current.targetX = (rawX / 100) * W;
      } else if (remote && typeof remote.x === 'number') {
        const rawX = isHost ? remote.x : 100 - remote.x;
        const rawY = typeof remote.y === 'number' ? (isHost ? remote.y : 100 - remote.y) : 15;
        oppPaddle.current.targetX = (rawX / 100) * W;
        oppPaddle.current.targetY = (rawY / 100) * H;
      }
    }

    if (!isBotPlaying && !isHost && room.gameState?.ball) {
      const rb = room.gameState.ball;
      // Mirror host coordinates so guest sees themselves at bottom and opponent at top
      const targetBx = ((100 - rb.x) / 100) * W;
      const targetBy = ((100 - rb.y) / 100) * H;
      ball.current.x += (targetBx - ball.current.x) * 0.6;
      ball.current.y += (targetBy - ball.current.y) * 0.6;
      ball.current.vx = -((rb.vx / 100) * W);
      ball.current.vy = -((rb.vy / 100) * H);
    }
  }, [room.gameState?.paddles, room.gameState?.ball, isBotPlaying, isHost, oppUid]);

  // Main 60 FPS Game Loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const canvasMgr = new CanvasManager(canvas);
    const juice = new JuiceEngine(350);

    const serve = (toBottom: boolean) => {
      ball.current.x = W / 2;
      ball.current.y = H / 2;
      ball.current.vx = (Math.random() > 0.5 ? 1 : -1) * (2.8 + Math.random() * 1.8);
      ball.current.vy = toBottom ? 5.2 : -5.2;
      ball.current.speed = 1.0;
      soundService.playCountdown(0);
    };

    // Full 2D Touch Drag: Follows finger anywhere in player's half of the court!
    const updatePointer = (clientX: number, clientY: number) => {
      const rect = canvas.getBoundingClientRect();
      const px = ((clientX - rect.left) / rect.width) * W;
      const py = ((clientY - rect.top) / rect.height) * H;

      // Local 2-Player on same device:
      // Touching top half controls top mallet!
      if (!isBotPlaying && !room.gameState?.paddles && py < H * 0.45) {
        oppPaddle.current.targetX = Math.max(PADDLE_R + 10, Math.min(W - PADDLE_R - 10, px));
        oppPaddle.current.targetY = Math.max(PADDLE_R + 10, Math.min(H / 2 - 30, py));
      } else {
        // Bottom player: full 2D movement in bottom half!
        myPaddle.current.targetX = Math.max(PADDLE_R + 10, Math.min(W - PADDLE_R - 10, px));
        myPaddle.current.targetY = Math.max(H / 2 + 30, Math.min(H - PADDLE_R - 10, py));
      }
    };

    const handlePointerMove = (e: PointerEvent) => {
      e.preventDefault();
      updatePointer(e.clientX, e.clientY);
    };

    const handlePointerDown = (e: PointerEvent) => {
      e.preventDefault();
      try { canvas.setPointerCapture(e.pointerId); } catch {}
      updatePointer(e.clientX, e.clientY);
    };

    canvas.addEventListener('pointerdown', handlePointerDown);
    canvas.addEventListener('pointermove', handlePointerMove);

    const update = (dt: number) => {
      juice.update(dt);
      const now = Date.now();

      // Keyboard & Mobile Button movement (2D Controls)
      const isLeft = keysDown.current['arrowleft'] || keysDown.current['a'] || mobileButtons.current.left;
      const isRight = keysDown.current['arrowright'] || keysDown.current['d'] || mobileButtons.current.right;
      const isUp = keysDown.current['arrowup'] || keysDown.current['w'] || mobileButtons.current.smash;
      const isDown = keysDown.current['arrowdown'] || keysDown.current['s'];
      const keySpeed = 440 * dt;

      if (isLeft) myPaddle.current.targetX = Math.max(PADDLE_R + 10, myPaddle.current.targetX - keySpeed);
      if (isRight) myPaddle.current.targetX = Math.min(W - PADDLE_R - 10, myPaddle.current.targetX + keySpeed);
      if (isUp) myPaddle.current.targetY = Math.max(H / 2 + 30, myPaddle.current.targetY - keySpeed);
      if (isDown) myPaddle.current.targetY = Math.min(H - PADDLE_R - 10, myPaddle.current.targetY + keySpeed);

      // Instantaneous 2D tracking with velocity computation
      const prevMyX = myPaddle.current.x;
      const prevMyY = myPaddle.current.y;
      myPaddle.current.x = myPaddle.current.targetX;
      myPaddle.current.y = myPaddle.current.targetY;
      myPaddle.current.vx = (myPaddle.current.x - prevMyX);
      myPaddle.current.vy = (myPaddle.current.y - prevMyY);

      // Smoothly interpolate opponent mallet in 2P network mode
      if (!isBotPlaying) {
        const prevOpX = oppPaddle.current.x;
        const prevOpY = oppPaddle.current.y;
        oppPaddle.current.x += (oppPaddle.current.targetX - oppPaddle.current.x) * Math.min(1, dt * 18);
        oppPaddle.current.y += (oppPaddle.current.targetY - oppPaddle.current.y) * Math.min(1, dt * 18);
        oppPaddle.current.vx = oppPaddle.current.x - prevOpX;
        oppPaddle.current.vy = oppPaddle.current.y - prevOpY;
      }

      // Throttled network broadcast (~20 Hz)
      if (!isBotPlaying && now - lastNetworkDispatch.current > 48) {
        lastNetworkDispatch.current = now;
        const xPct = (myPaddle.current.x / W) * 100;
        const yPct = (myPaddle.current.y / H) * 100;
        onDispatchActionRef.current('PONG_PADDLE', {
          xPos: Math.round(isHost ? xPct : 100 - xPct),
          yPos: Math.round(isHost ? yPct : 100 - yPct)
        });

        if (isHost && goalCooldown.current <= 0) {
          onDispatchActionRef.current('PONG_BALL', {
            x: (ball.current.x / W) * 100,
            y: (ball.current.y / H) * 100,
            vx: (ball.current.vx / W) * 100,
            vy: (ball.current.vy / H) * 100,
            speed: ball.current.speed
          });
        }
      }

      // Goal Cooldown Pause
      if (goalCooldown.current > 0) {
        goalCooldown.current -= dt;
        if (goalCooldown.current <= 0) {
          scorerBannerRef.current = null;
          setScorerBanner(null);
        }
        return;
      }

      // CyberBot AI: Wall-bounce trajectory predictor & angled counter-smash
      if (isBotPlaying) {
        const b = ball.current;
        const diff = botDiffRef.current;
        const prevOppX = oppPaddle.current.x;
        const prevOppY = oppPaddle.current.y;

        if (b.vy < 0) {
          // Predict puck X at interception line (Y ~ 96) including wall reflections
          const interceptY = Math.min(H / 2 - 42, Math.max(PADDLE_R + 18, b.y < 140 ? b.y : 102));
          let simX = b.x;
          let simVx = b.vx;
          const timeToIntercept = Math.max(0, (b.y - interceptY) / Math.max(1, -b.vy * 60));
          const steps = Math.min(35, Math.ceil(timeToIntercept * 60));
          for (let s = 0; s < steps; s++) {
            simX += simVx;
            if (simX <= BALL_R + 8) {
              simX = BALL_R + 8;
              simVx = Math.abs(simVx);
            } else if (simX >= W - BALL_R - 8) {
              simX = W - BALL_R - 8;
              simVx = -Math.abs(simVx);
            }
          }

          // Offset slightly so bot angles shot AWAY from human's current X position!
          const aimOpenCornerOffset =
            diff === 'casual' ? 0 : (myPaddle.current.x > W / 2 ? 12 : -12) * (diff === 'master' ? 1 : 0.6);
          const targetX = Math.max(PADDLE_R + 10, Math.min(W - PADDLE_R - 10, simX + aimOpenCornerOffset));

          const maxBotSpeed = (diff === 'master' ? 470 : diff === 'pro' ? 375 : 275) * dt;
          const dx = targetX - oppPaddle.current.x;
          if (Math.abs(dx) <= maxBotSpeed) oppPaddle.current.x = targetX;
          else oppPaddle.current.x += Math.sign(dx) * maxBotSpeed;

          // Step forward aggressively when ball enters defensive half to deliver high-speed counter-smash
          const lungeY = b.y < H * 0.45 ? Math.min(H / 2 - 38, Math.max(PADDLE_R + 14, b.y - 14)) : 82;
          oppPaddle.current.y += (lungeY - oppPaddle.current.y) * Math.min(1, (diff === 'master' ? 14 : 9) * dt);
        } else {
          // Ball moving away: hold center defense ready stance
          const targetX = W / 2 + (myPaddle.current.x - W / 2) * 0.25;
          const targetY = 78;
          oppPaddle.current.x += (targetX - oppPaddle.current.x) * Math.min(1, 5 * dt);
          oppPaddle.current.y += (targetY - oppPaddle.current.y) * Math.min(1, 5 * dt);
        }

        oppPaddle.current.vx = oppPaddle.current.x - prevOppX;
        oppPaddle.current.vy = oppPaddle.current.y - prevOppY;
      } else if (!room.gameState?.paddles) {
        // Local 2-Player
        const prevOppX = oppPaddle.current.x;
        const prevOppY = oppPaddle.current.y;
        oppPaddle.current.x = oppPaddle.current.targetX;
        oppPaddle.current.y = oppPaddle.current.targetY;
        oppPaddle.current.vx = oppPaddle.current.x - prevOppX;
        oppPaddle.current.vy = oppPaddle.current.y - prevOppY;
      }

      // Ball Physics
      const b = ball.current;
      b.x += b.vx * dt * 60;
      b.y += b.vy * dt * 60;

      // Side Table Bounce Rails
      if (b.x <= BALL_R + 8) {
        b.x = BALL_R + 8;
        b.vx = Math.abs(b.vx);
        soundService.playImpact(0.8);
        juice.pulseZoom(1.015);
        juice.emitSparks(b.x, b.y, 7, '#38bdf8', '#0ea5e9', 2.4);
        juice.emitDebris(b.x, b.y, 6, '#e0f2fe', '#0284c7', 160, 60);
      } else if (b.x >= W - BALL_R - 8) {
        b.x = W - BALL_R - 8;
        b.vx = -Math.abs(b.vx);
        soundService.playImpact(0.8);
        juice.pulseZoom(1.015);
        juice.emitSparks(b.x, b.y, 7, '#38bdf8', '#0ea5e9', 2.4);
        juice.emitDebris(b.x, b.y, 6, '#e0f2fe', '#0284c7', 160, 60);
      }

      // 2D Circular Mallet Collision Engine: Bottom Mallet (YOU)
      const myPad = myPaddle.current;
      const distMy = Math.hypot(b.x - myPad.x, b.y - myPad.y);
      const minHitDist = PADDLE_R + BALL_R;

      if (distMy <= minHitDist && b.vy > 0) {
        // Circle collision normal vector
        const nx = (b.x - myPad.x) / (distMy || 1);
        const ny = (b.y - myPad.y) / (distMy || 1);

        // Separate bodies
        b.x = myPad.x + nx * (minHitDist + 1);
        b.y = myPad.y + ny * (minHitDist + 1);

        // Elastic momentum transfer: striking with mallet adds massive smash speed!
        const smashBonus = Math.max(0, -myPad.vy * 0.55);
        b.vx = nx * (5.5 + smashBonus) + (myPad.vx * 0.4);
        b.vy = -Math.abs(ny * (5.8 + smashBonus));

        // Speed limit
        const spd = Math.hypot(b.vx, b.vy);
        if (spd > 18) {
          b.vx = (b.vx / spd) * 18;
          b.vy = (b.vy / spd) * 18;
        }

        soundService.playImpact(1.35);
        juice.addTrauma(0.26);
        juice.pulseZoom(smashBonus > 2.2 ? 1.045 : 1.022);
        juice.emitRing(b.x, b.y, 38, '#38bdf8', 3);
        juice.emitSparks(b.x, b.y, 16, '#e0f2fe', '#38bdf8', 4.5);
        if (smashBonus > 2.2) {
          juice.triggerSpeedLines('#38bdf8', 0.45);
          juice.emitFloatingText(b.x, b.y - 20, 'SMASH!', '#fef08a', 20, '#0369a1');
        }
        soundService.triggerHaptic(18);
      }

      // 2D Circular Mallet Collision Engine: Top Mallet (OPPONENT / BOT)
      const opPad = oppPaddle.current;
      const distOp = Math.hypot(b.x - opPad.x, b.y - opPad.y);

      if (distOp <= minHitDist && b.vy < 0) {
        const nx = (b.x - opPad.x) / (distOp || 1);
        const ny = (b.y - opPad.y) / (distOp || 1);

        b.x = opPad.x + nx * (minHitDist + 1);
        b.y = opPad.y + ny * (minHitDist + 1);

        const smashBonus = Math.max(0, opPad.vy * 0.55);
        b.vx = nx * (5.5 + smashBonus) + (opPad.vx * 0.4);
        b.vy = Math.abs(ny * (5.8 + smashBonus));

        const spd = Math.hypot(b.vx, b.vy);
        if (spd > 18) {
          b.vx = (b.vx / spd) * 18;
          b.vy = (b.vy / spd) * 18;
        }

        soundService.playImpact(1.3);
        juice.addTrauma(0.25);
        juice.pulseZoom(1.025);
        juice.emitRing(b.x, b.y, 34, '#f43f5e', 2.5);
        juice.emitSparks(b.x, b.y, 14, '#f43f5e', '#be123c', 4);
      }

      // Goal Scored Detection (Authoritative on Host or vs Bot!)
      // Top Goal: YOU (Bottom) Scored!
      if (b.y < -8) {
        if (isHost || isBotPlaying) {
          goalCooldown.current = 1.0;
          const banner = { name: myNickname, isP1: true };
          scorerBannerRef.current = banner;
          setScorerBanner(banner);
          soundService.playGoal();
          juice.addTrauma(0.55);
          juice.pulseZoom(1.09);
          juice.triggerFlash('#38bdf8', 0.3);
          juice.triggerSpeedLines('#38bdf8', 0.7);
          juice.emitFloatingText(W / 2, H * 0.36, 'GOAL!!', '#fde047', 42, '#0c4a6e');
          juice.emitFireball(b.x, 18, 1.15);
          juice.emitDebris(b.x, 20, 14, '#e0f2fe', '#0284c7', 220, 160);
          juice.emitExplosion(b.x, 20, 42);

          onDispatchActionRef.current('PONG_GOAL', { scorerUid: playerUid, actingUid: playerUid });
          serve(false);
        }
      }

      // Bottom Goal: OPPONENT (Top) Scored!
      if (b.y > H + 8) {
        if (isHost || isBotPlaying) {
          goalCooldown.current = 1.0;
          const banner = { name: oppNickname, isP1: false };
          scorerBannerRef.current = banner;
          setScorerBanner(banner);
          soundService.playGoal();
          juice.addTrauma(0.55);
          juice.pulseZoom(1.09);
          juice.triggerFlash('#f43f5e', 0.3);
          juice.triggerSpeedLines('#f43f5e', 0.7);
          juice.emitFloatingText(W / 2, H * 0.64, 'GOAL!!', '#fda4af', 42, '#4c0519');
          juice.emitFireball(b.x, H - 18, 1.15);
          juice.emitDebris(b.x, H - 20, 14, '#fda4af', '#be123c', 220, 160);
          juice.emitExplosion(b.x, H - 20, 42);

          onDispatchActionRef.current('PONG_GOAL', { scorerUid: oppUid, actingUid: playerUid });
          serve(true);
        }
      }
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

      // 1. Bright Championship Frosted Olympic Ice-Hockey Rink
      const tableGrad = ctx.createRadialGradient(W / 2, H / 2, 24, W / 2, H / 2, H * 0.68);
      tableGrad.addColorStop(0, '#e0f2fe');
      tableGrad.addColorStop(0.52, '#bae6fd');
      tableGrad.addColorStop(1, '#7dd3fc');
      ctx.fillStyle = tableGrad;
      ctx.fillRect(0, 0, W, H);

      // Subtle glossy arena lighting streak sweeping diagonally across ice
      ctx.save();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
      ctx.beginPath();
      ctx.moveTo(0, H * 0.22);
      ctx.lineTo(W, H * 0.08);
      ctx.lineTo(W, H * 0.2);
      ctx.lineTo(0, H * 0.34);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // Subtle air-hockey table vent micro-dots
      ctx.fillStyle = 'rgba(2, 132, 199, 0.16)';
      for (let gx = 32; gx < W - 20; gx += 28) {
        for (let gy = 48; gy < H - 40; gy += 28) {
          ctx.fillRect(gx, gy, 1.8, 1.8);
        }
      }

      // Metallic Dark Brushed Outer Frame
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 16;
      ctx.strokeRect(8, 8, W - 16, H - 16);

      // Painted Hockey Red / Royal Blue Rink Lines
      ctx.strokeStyle = 'rgba(225, 29, 72, 0.65)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(16, H * 0.25);
      ctx.lineTo(W - 16, H * 0.25);
      ctx.moveTo(16, H * 0.75);
      ctx.lineTo(W - 16, H * 0.75);
      ctx.stroke();

      // Neon Perimeter Trim (Crimson top / Royal Blue bottom)
      ctx.strokeStyle = '#e11d48';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(16, H / 2);
      ctx.lineTo(16, 16);
      ctx.lineTo(W - 16, 16);
      ctx.lineTo(W - 16, H / 2);
      ctx.stroke();

      ctx.strokeStyle = '#0284c7';
      ctx.beginPath();
      ctx.moveTo(16, H / 2);
      ctx.lineTo(16, H - 16);
      ctx.lineTo(W - 16, H - 16);
      ctx.lineTo(W - 16, H / 2);
      ctx.stroke();

      // Center Faceoff Circle
      ctx.strokeStyle = 'rgba(2, 132, 199, 0.45)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(W / 2, H / 2, 54, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = 'rgba(225, 29, 72, 0.45)';
      ctx.beginPath();
      ctx.arc(W / 2, H / 2, 7, 0, Math.PI * 2);
      ctx.fill();

      // Goal Creases & Dynamic Flexing Hockey Nets
      const netFlex = goalCooldown.current > 0 ? Math.sin(goalCooldown.current * Math.PI * 6) * goalCooldown.current * 14 : 0;

      ctx.fillStyle = 'rgba(225, 29, 72, 0.22)';
      ctx.beginPath();
      ctx.arc(W / 2, 16, 62, 0, Math.PI);
      ctx.fill();
      ctx.strokeStyle = '#e11d48';
      ctx.lineWidth = 2.5;
      ctx.stroke();

      // Top Elastic Net Mesh
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(W / 2 - 58, 14);
      ctx.quadraticCurveTo(W / 2, 4 - Math.abs(netFlex), W / 2 + 58, 14);
      ctx.stroke();
      ctx.restore();

      ctx.fillStyle = 'rgba(2, 132, 199, 0.22)';
      ctx.beginPath();
      ctx.arc(W / 2, H - 16, 62, Math.PI, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#0284c7';
      ctx.stroke();

      // Bottom Elastic Net Mesh
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(W / 2 - 58, H - 14);
      ctx.quadraticCurveTo(W / 2, H - 4 + Math.abs(netFlex), W / 2 + 58, H - 14);
      ctx.stroke();
      ctx.restore();

      // Center Red Line
      ctx.fillStyle = 'rgba(225, 29, 72, 0.8)';
      ctx.fillRect(10, H / 2 - 2, W - 20, 4);

      // Chrome Edge Posts
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(6, H / 2 - 8, 8, 16);
      ctx.fillRect(W - 14, H / 2 - 8, 8, 16);

      // 2. Large Minimalist Floor Scores (High contrast on bright ice)
      const p1Score = room.scores[bottomUid] || 0;
      const p2Score = room.scores[topUid] || 0;
      ctx.font = '900 88px "Outfit", sans-serif';
      ctx.textAlign = 'center';

      ctx.fillStyle = 'rgba(15, 23, 42, 0.24)';
      ctx.fillText(String(p2Score), W / 2, H / 2 - 60);
      ctx.fillText(String(p1Score), W / 2, H / 2 + 120);

      // 3. Render High-Contrast Pro Air-Hockey Puck (Obsidian core + fiery gold rim!)
      const bx = ball.current.x;
      const by = ball.current.y;

      // Velocity speed streak on ice
      ctx.strokeStyle = 'rgba(245, 158, 11, 0.45)';
      ctx.lineWidth = BALL_R * 1.1;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.lineTo(bx - ball.current.vx * 3.2, by - ball.current.vy * 3.2);
      ctx.stroke();

      // Contact shadow
      ctx.fillStyle = 'rgba(15, 23, 42, 0.28)';
      ctx.beginPath();
      ctx.ellipse(bx, by + 4, BALL_R * 1.15, BALL_R * 0.65, 0, 0, Math.PI * 2);
      ctx.fill();

      // Puck body
      const puckShade = ctx.createRadialGradient(bx - 3, by - 3, 2, bx, by, BALL_R);
      puckShade.addColorStop(0, '#334155');
      puckShade.addColorStop(0.65, '#0f172a');
      puckShade.addColorStop(1, '#020617');
      ctx.fillStyle = puckShade;
      ctx.beginPath();
      ctx.arc(bx, by, BALL_R, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 2.5;
      ctx.stroke();

      // 4. Render Modern 2D Mallets (Move freely in 2D anywhere in court!)
      // Top Mallet (Opponent / Crimson)
      const op = oppPaddle.current;
      // Drop shadow
      ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
      ctx.beginPath();
      ctx.arc(op.x, op.y + 6, PADDLE_R, 0, Math.PI * 2);
      ctx.fill();

      // Outer Crimson Ring
      ctx.fillStyle = '#be123c';
      ctx.beginPath();
      ctx.arc(op.x, op.y, PADDLE_R, 0, Math.PI * 2);
      ctx.fill();

      // Inner Core
      ctx.fillStyle = '#f43f5e';
      ctx.beginPath();
      ctx.arc(op.x, op.y, PADDLE_R - 7, 0, Math.PI * 2);
      ctx.fill();

      // Center Grip Handle Knob
      ctx.fillStyle = '#881337';
      ctx.beginPath();
      ctx.arc(op.x, op.y, 11, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.5;
      ctx.stroke();

      // Top Name (High contrast pill halo on ice crease)
      ctx.font = '900 11px "Outfit", sans-serif';
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
      ctx.strokeText(oppNickname.substring(0, 10).toUpperCase(), op.x, op.y - PADDLE_R - 8);
      ctx.fillStyle = '#881337';
      ctx.fillText(oppNickname.substring(0, 10).toUpperCase(), op.x, op.y - PADDLE_R - 8);

      // Bottom Mallet (YOU / Electric Cyan & Royal Blue)
      const my = myPaddle.current;
      // Drop shadow
      ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
      ctx.beginPath();
      ctx.arc(my.x, my.y + 6, PADDLE_R, 0, Math.PI * 2);
      ctx.fill();

      // Outer Royal Blue Ring
      ctx.fillStyle = '#0284c7';
      ctx.beginPath();
      ctx.arc(my.x, my.y, PADDLE_R, 0, Math.PI * 2);
      ctx.fill();

      // Inner Cyan Core
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.arc(my.x, my.y, PADDLE_R - 7, 0, Math.PI * 2);
      ctx.fill();

      // Center Grip Handle Knob
      ctx.fillStyle = '#0369a1';
      ctx.beginPath();
      ctx.arc(my.x, my.y, 11, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.5;
      ctx.stroke();

      // "YOU" Label (High contrast pill halo on ice crease)
      ctx.font = '900 11px "Outfit", sans-serif';
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
      ctx.strokeText('▼ YOU', my.x, my.y + PADDLE_R + 18);
      ctx.fillStyle = '#0c4a6e';
      ctx.fillText('▼ YOU', my.x, my.y + PADDLE_R + 18);

      // 5. Goal Celebration Overlay
      const banner = scorerBannerRef.current || scorerBanner;
      if (goalCooldown.current > 0 && banner) {
        ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
        ctx.fillRect(0, 0, W, H);

        ctx.fillStyle = banner.isP1 ? '#38bdf8' : '#f43f5e';
        ctx.shadowColor = banner.isP1 ? '#0284c7' : '#be123c';
        ctx.shadowBlur = 18;
        ctx.font = '900 48px "Outfit", sans-serif';
        ctx.fillText('POINT!', W / 2, H / 2 - 10);
        ctx.shadowBlur = 0;

        ctx.fillStyle = '#ffffff';
        ctx.font = '700 18px "Outfit", sans-serif';
        ctx.fillText(`${banner.name.toUpperCase()} +1`, W / 2, H / 2 + 26);
      }

      ctx.restore();
      juice.renderParticles(canvasMgr.ctx, canvasMgr.width / W);
      juice.renderFlash(canvasMgr.ctx, canvasMgr.width, canvasMgr.height);
    };

    const loop = new GameLoop({ update, render });
    loop.start();

    return () => {
      loop.stop();
      canvasMgr.destroy();
      canvas.removeEventListener('pointerdown', handlePointerDown);
      canvas.removeEventListener('pointermove', handlePointerMove);
    };
  }, [bottomUid, topUid, oppUid, isBotPlaying, isHost, myNickname, oppNickname, playerUid]);

  return (
    <div className="w-full max-w-4xl mx-auto flex flex-col items-center select-none gap-2.5">
      {/* 2D Free Movement Air Mallet Court — HUGE neon ice rink on laptop! */}
      <div
        className="rounded-2xl sm:rounded-3xl overflow-hidden shadow-[0_24px_65px_rgba(0,0,0,0.9)] border-2 border-cyan-500/35 relative bg-[#04121b] cursor-pointer mx-auto"
        style={{ width: 'min(100%, calc(78dvh * 460 / 640), 520px)', aspectRatio: '460 / 640' }}
      >
        <canvas
          ref={canvasRef}
          style={{ touchAction: 'none' }}
          className="w-full h-full block select-none"
        />
      </div>

      {/* Quick Mobile Controls (hidden on desktop md+ so rink stays giant!) */}
      <div className="w-full grid md:hidden grid-cols-3 gap-2 max-w-sm pt-0.5">
        <button
          onPointerDown={(e) => { e.preventDefault(); mobileButtons.current.left = true; }}
          onPointerUp={() => { mobileButtons.current.left = false; }}
          onPointerLeave={() => { mobileButtons.current.left = false; }}
          onPointerCancel={() => { mobileButtons.current.left = false; }}
          className="h-11 rounded-xl bg-slate-900 border-2 border-cyan-500/40 active:bg-cyan-600/30 active:scale-95 text-xs font-black font-mono text-cyan-300 flex items-center justify-center gap-1 shadow-md touch-manipulation cursor-pointer"
        >
          <ChevronLeft className="w-4 h-4 text-cyan-400" />
          <span>LEFT</span>
        </button>

        <button
          onPointerDown={(e) => { e.preventDefault(); mobileButtons.current.smash = true; }}
          onPointerUp={() => { mobileButtons.current.smash = false; }}
          onPointerLeave={() => { mobileButtons.current.smash = false; }}
          onPointerCancel={() => { mobileButtons.current.smash = false; }}
          className="h-11 rounded-xl bg-gradient-to-r from-amber-600 to-yellow-500 border border-amber-400 active:scale-95 text-xs font-black font-mono text-slate-950 flex items-center justify-center gap-1 shadow-md touch-manipulation cursor-pointer"
        >
          <Zap className="w-3.5 h-3.5 fill-current" />
          <span>SMASH</span>
        </button>

        <button
          onPointerDown={(e) => { e.preventDefault(); mobileButtons.current.right = true; }}
          onPointerUp={() => { mobileButtons.current.right = false; }}
          onPointerLeave={() => { mobileButtons.current.right = false; }}
          onPointerCancel={() => { mobileButtons.current.right = false; }}
          className="h-11 rounded-xl bg-slate-900 border-2 border-cyan-500/40 active:bg-cyan-600/30 active:scale-95 text-xs font-black font-mono text-cyan-300 flex items-center justify-center gap-1 shadow-md touch-manipulation cursor-pointer"
        >
          <span>RIGHT</span>
          <ChevronRight className="w-4 h-4 text-cyan-400" />
        </button>
      </div>

      <p className="text-xs text-sky-100/85 font-medium text-center">
        Drag anywhere on the table (or use arrows) to hit the puck!
      </p>
    </div>
  );
};
