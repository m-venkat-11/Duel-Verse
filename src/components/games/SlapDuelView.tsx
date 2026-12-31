import React, { useState, useEffect, useRef } from 'react';
import type { AuthoritativeRoomState } from '../../types/room';
import type { SlapDuelState } from '../../engine/slapDuelEngine';
import { GameLoop } from '../../engine/core/GameLoop';
import { CanvasManager } from '../../engine/core/CanvasManager';
import { JuiceEngine } from '../../engine/core/JuiceEngine';
import { soundService } from '../../services/sound';
import { normalizeBotDifficulty, type BotDifficulty } from '../../engine/cyberBotAi';
import { Swords, Shield, Lock } from 'lucide-react';

interface SlapDuelViewProps {
  room: AuthoritativeRoomState<SlapDuelState>;
  playerUid: string;
  botDifficulty?: BotDifficulty;
  onDispatchAction: (type: string, payload: any) => void;
}

type HandPose = 'idle' | 'windup' | 'slap' | 'feint' | 'dodge' | 'hit';

interface HandAnimState {
  pose: HandPose;
  timer: number;
  offsetY: number;
  scale: number;
  rot: number;
}

export const SlapDuelView: React.FC<SlapDuelViewProps> = ({ room, playerUid, botDifficulty, onDispatchAction }) => {
  const effectiveDiff = normalizeBotDifficulty(botDifficulty || room.gameConfig?.difficulty);
  const botDiffRef = useRef<BotDifficulty>(effectiveDiff);
  botDiffRef.current = effectiveDiff;
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const gameState = room.gameState;
  const players = Object.keys(room.players);
  const p1Uid = players[0] || 'p1';
  const p2Uid = players[1] || (p1Uid === 'bot_rival' ? 'player' : 'bot_rival');
  const isP1 = playerUid === p1Uid;
  const oppUid = isP1 ? p2Uid : p1Uid;
  const isHost = room.hostUid === playerUid;
  const isBotPlaying = Boolean(
    room.players['bot_rival'] || p2Uid === 'bot_rival' || p2Uid.startsWith('bot_') || players.length < 2
  );

  const p1Nickname = room.players[p1Uid]?.nickname || 'Player 1';
  const p2Nickname = room.players[p2Uid]?.nickname || 'CyberBot';

  const onDispatchActionRef = useRef(onDispatchAction);
  onDispatchActionRef.current = onDispatchAction;
  const gameStateRef = useRef(gameState);
  gameStateRef.current = gameState;

  const isAttacker = gameState.attackerUid === playerUid;
  const isAttackerRef = useRef(isAttacker);
  isAttackerRef.current = isAttacker;

  const [nowTs, setNowTs] = useState(() => Date.now());
  const [roundMessage, setRoundMessage] = useState<string | null>(null);
  const roundMsgRef = useRef<string | null>(null);
  const setStatusMsg = (msg: string | null, duration = 950) => {
    roundMsgRef.current = msg;
    setRoundMessage(msg);
    if (msg && duration > 0) {
      setTimeout(() => {
        if (roundMsgRef.current === msg) {
          roundMsgRef.current = null;
          setRoundMessage(null);
        }
      }, duration);
    }
  };

  // Live frozen ticker so UI unfreezes automatically when 2.4s expires
  const myFrozenUntil = gameState.frozenUntil?.[playerUid] || 0;
  const opFrozenUntil = gameState.frozenUntil?.[oppUid] || 0;
  const myFrozen = myFrozenUntil > nowTs;
  const opFrozen = opFrozenUntil > nowTs;

  useEffect(() => {
    if (myFrozenUntil <= Date.now() && opFrozenUntil <= Date.now()) return;
    const id = setInterval(() => {
      const t = Date.now();
      setNowTs(t);
      if (t >= myFrozenUntil && t >= opFrozenUntil) clearInterval(id);
    }, 80);
    return () => clearInterval(id);
  }, [myFrozenUntil, opFrozenUntil]);

  // Separate animation & active-window refs (never share ref between attacker and defender!)
  const myHandRef = useRef<HandAnimState>({ pose: 'idle', timer: 0, offsetY: 0, scale: 1, rot: 0 });
  const opHandRef = useRef<HandAnimState>({ pose: 'idle', timer: 0, offsetY: 0, scale: 1, rot: 0 });
  const myDodgingWindowUntilRef = useRef<number>(0);
  const opDodgingWindowUntilRef = useRef<number>(0);
  const activeAttackBusyRef = useRef<boolean>(false);
  const juiceRef = useRef<JuiceEngine | null>(null);
  const flashAlphaRef = useRef<number>(0);
  const ringEffectRef = useRef<{ x: number; y: number; r: number; alpha: number; color: string } | null>(null);

  const showBannerEvent = (ev?: SlapDuelState['lastEvent']) => {
    if (!ev) return;
    if (ev.type === 'slap_hit') {
      flashAlphaRef.current = 0.65;
      juiceRef.current?.addTrauma(0.55);
      juiceRef.current?.emitExplosion(240, isAttackerRef.current ? 160 : 320, 32);
    }
  };

  // Sync remote 2P events if playing PvP across phones/tabs
  const lastEventTsRef = useRef<number>(0);
  useEffect(() => {
    const ev = gameState.lastEvent;
    if (!ev || ev.timestamp <= lastEventTsRef.current) return;
    lastEventTsRef.current = ev.timestamp;
    if (ev.actorUid !== playerUid) {
      if (ev.type === 'telegraph') {
        opHandRef.current = { pose: 'windup', timer: 0.34, offsetY: 0, scale: 1, rot: 0 };
        setStatusMsg('⚡ INCOMING SLAP — DODGE!', 380);
        soundService.playClick();
      } else if (ev.type === 'feint') {
        opHandRef.current = { pose: 'feint', timer: 0.25, offsetY: 0, scale: 1, rot: 0 };
        soundService.playClick();
        ringEffectRef.current = { x: 240, y: 185, r: 12, alpha: 0.75, color: '#22d3ee' };
      } else if (ev.type === 'slap_hit') {
        opHandRef.current = { pose: 'slap', timer: 0.35, offsetY: 0, scale: 1, rot: 0 };
        myHandRef.current = { pose: 'hit', timer: 0.45, offsetY: 0, scale: 1, rot: 0 };
        setStatusMsg('💥 YOU GOT SLAPPED!', 900);
        soundService.playImpact(1.2);
        showBannerEvent(ev);
      } else if (ev.type === 'dodged') {
        opHandRef.current = { pose: 'dodge', timer: 0.42, offsetY: 0, scale: 1, rot: 0 };
        setStatusMsg('💨 RIVAL DODGED!', 900);
      } else if (ev.type === 'frozen') {
        setStatusMsg('❄️ RIVAL FROZEN!', 900);
      }
    }
  }, [gameState.lastEvent, playerUid]);

  // Trigger slap (Human Attacker)
  const handleAttackerSlap = () => {
    if (!isAttackerRef.current || activeAttackBusyRef.current) return;
    activeAttackBusyRef.current = true;

    if (!isBotPlaying) {
      // Broadcast wind-up telegraph to opponent's phone so defender can react in real time!
      myHandRef.current = { pose: 'windup', timer: 0.28, offsetY: 0, scale: 1, rot: 0 };
      onDispatchActionRef.current('SLAP_TELEGRAPH', { attackerUid: playerUid, actingUid: playerUid });
    } else {
      myHandRef.current = { pose: 'slap', timer: 0.38, offsetY: 0, scale: 1, rot: 0 };
      soundService.playImpact(1.2);
      const botFrozenNow = (gameStateRef.current.frozenUntil?.[p2Uid] || 0) > Date.now();
      const dodgeChance = botDiffRef.current === 'master' ? 0.72 : botDiffRef.current === 'pro' ? 0.54 : 0.32;
      if (!botFrozenNow && Math.random() < dodgeChance) {
        opDodgingWindowUntilRef.current = Date.now() + 420;
        opHandRef.current = { pose: 'dodge', timer: 0.42, offsetY: 0, scale: 1, rot: 0 };
      }
    }

    const resolveDelay = isBotPlaying ? 170 : 340;
    setTimeout(() => {
      if (!isBotPlaying) {
        myHandRef.current = { pose: 'slap', timer: 0.36, offsetY: 0, scale: 1, rot: 0 };
        soundService.playImpact(1.2);
      }
      activeAttackBusyRef.current = false;
      const gs = gameStateRef.current;
      const opFrozenNow = (gs.frozenUntil?.[oppUid] || 0) > Date.now();
      const dodged =
        !opFrozenNow &&
        (isBotPlaying ? opDodgingWindowUntilRef.current > Date.now() : (gs.defenderDodgeUntil || 0) > Date.now());

      if (dodged) {
        soundService.playMove();
        setStatusMsg('Missed! Roles swap!', 1000);
        juiceRef.current?.emitFloatingText(240, 150, 'DODGED!', '#38bdf8', 28, '#0c4a6e');
        ringEffectRef.current = { x: 240, y: 155, r: 15, alpha: 0.9, color: '#22d3ee' };
        onDispatchActionRef.current('SLAP_STRIKE', {
          attackerUid: playerUid,
          actingUid: playerUid,
          isDodging: true
        });
      } else {
        soundService.playSlap();
        soundService.triggerHaptic([40, 20, 60]);
        flashAlphaRef.current = 0.7;
        opHandRef.current = { pose: 'hit', timer: 0.5, offsetY: 0, scale: 1, rot: 0 };
        ringEffectRef.current = { x: 240, y: 170, r: 20, alpha: 1.0, color: '#fbbf24' };
        juiceRef.current?.addTrauma(0.68);
        juiceRef.current?.pulseZoom(1.08);
        juiceRef.current?.triggerFlash('#fbbf24', 0.3);
        juiceRef.current?.triggerSpeedLines('#fbbf24', 0.6);
        juiceRef.current?.emitFloatingText(240, 200, 'SLAP!! +1', '#fef08a', 34, '#7c2d12');
        juiceRef.current?.emitFireball(240, 165, 0.85);
        juiceRef.current?.emitDebris(240, 165, 14, '#fbbf24', '#92400e', 250, 220);
        juiceRef.current?.emitExplosion(240, 165, 36);
        setStatusMsg('Clean slap! +1 point!', 900);
        onDispatchActionRef.current('SLAP_STRIKE', {
          attackerUid: playerUid,
          actingUid: playerUid,
          isDodging: false
        });
      }
    }, resolveDelay);
  };

  // Trigger feint (Human Attacker)
  const handleFeint = () => {
    if (!isAttackerRef.current || activeAttackBusyRef.current) return;
    myHandRef.current = { pose: 'feint', timer: 0.25, offsetY: 0, scale: 1, rot: 0 };
    soundService.playClick();
    ringEffectRef.current = { x: 240, y: 290, r: 12, alpha: 0.75, color: '#f59e0b' };

    if (!isBotPlaying) {
      onDispatchActionRef.current('SLAP_FEINT', { attackerUid: playerUid, actingUid: playerUid });
      return;
    }

    // Bot might flinch on a feint (much more disciplined on Master!)
    const botFrozenNow = (gameStateRef.current.frozenUntil?.[p2Uid] || 0) > Date.now();
    const flinchChance = botDiffRef.current === 'master' ? 0.18 : botDiffRef.current === 'pro' ? 0.38 : 0.55;
    if (isBotPlaying && !botFrozenNow && Math.random() < flinchChance) {
      opHandRef.current = { pose: 'dodge', timer: 0.38, offsetY: 0, scale: 1, rot: 0 };
      setTimeout(() => {
        soundService.playFalseStart();
        juiceRef.current?.emitFloatingText(240, 145, 'BAITED!', '#fbbf24', 26, '#451a03');
        setStatusMsg('Rival flinched! Early strike!', 900);
        onDispatchActionRef.current('SLAP_FALSE_DODGE', {
          defenderUid: p2Uid,
          actingUid: p2Uid
        });
      }, 100);
    }
  };

  // Trigger dodge (Human Defender)
  const handleDefenderDodge = () => {
    if (isAttackerRef.current) return;
    const myFrozenNow = (gameStateRef.current.frozenUntil?.[playerUid] || 0) > Date.now();
    if (myFrozenNow) {
      soundService.playFalseStart();
      setStatusMsg('🔒 STUNNED! CANNOT DODGE!', 800);
      return;
    }
    if (myHandRef.current.pose === 'dodge') return;

    myHandRef.current = { pose: 'dodge', timer: 0.38, offsetY: 0, scale: 1, rot: 0 };
    soundService.playMove();

    if (!isBotPlaying) {
      onDispatchActionRef.current('SLAP_DODGE', { defenderUid: playerUid, actingUid: playerUid });
      return;
    }

    if (activeAttackBusyRef.current) {
      // Timed right during attacker's swing!
      myDodgingWindowUntilRef.current = Date.now() + 360;
    } else {
      // Flinched too early!
      soundService.playFalseStart();
      setStatusMsg('⚠️ FALSE DODGE STRIKE!', 900);
      onDispatchActionRef.current('SLAP_FALSE_DODGE', {
        defenderUid: playerUid,
        actingUid: playerUid
      });
    }
  };

  // Keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat) return;
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        if (isAttackerRef.current) handleAttackerSlap();
        else handleDefenderDodge();
      } else if (e.key.toLowerCase() === 'f' && isAttackerRef.current) {
        handleFeint();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Rock-solid CyberBot Attacker AI (NEVER cancelled by player dodges/re-renders!)
  useEffect(() => {
    if (!isHost || !isBotPlaying) return;

    let cancelled = false;
    let actionTimeout: ReturnType<typeof setTimeout> | null = null;

    const scheduleBotTurn = () => {
      if (cancelled) return;
      const gs = gameStateRef.current;
      if (gs.attackerUid !== p2Uid || room.status !== 'playing') return;

      const d = botDiffRef.current;
      const waitMs =
        d === 'master'
          ? 650 + Math.random() * 850
          : d === 'pro'
          ? 900 + Math.random() * 1100
          : 1200 + Math.random() * 1300;
      const feintProb = d === 'master' ? 0.48 : d === 'pro' ? 0.35 : 0.2;

      actionTimeout = setTimeout(() => {
        if (cancelled || gameStateRef.current.attackerUid !== p2Uid) return;

        if (Math.random() < feintProb) {
          opHandRef.current = { pose: 'feint', timer: 0.24, offsetY: 0, scale: 1, rot: 0 };
          soundService.playClick();
          ringEffectRef.current = { x: 240, y: 185, r: 12, alpha: 0.75, color: '#22d3ee' };

          actionTimeout = setTimeout(() => {
            if (!cancelled && gameStateRef.current.attackerUid === p2Uid) {
              // Master occasionally chains a double-feint to bait jumpy defenders!
              if (d === 'master' && Math.random() < 0.3) {
                opHandRef.current = { pose: 'feint', timer: 0.22, offsetY: 0, scale: 1, rot: 0 };
                soundService.playClick();
                actionTimeout = setTimeout(() => {
                  if (!cancelled && gameStateRef.current.attackerUid === p2Uid) {
                    executeBotSlap();
                  }
                }, 360 + Math.random() * 340);
              } else {
                executeBotSlap();
              }
            }
          }, 380 + Math.random() * 440);
        } else {
          executeBotSlap();
        }
      }, waitMs);
    };

    const executeBotSlap = () => {
        if (activeAttackBusyRef.current) return;
      activeAttackBusyRef.current = true;
      opHandRef.current = { pose: 'windup', timer: 0.32, offsetY: 0, scale: 1, rot: 0 };
      soundService.playCountdown(1);
      ringEffectRef.current = { x: 240, y: 155, r: 10, alpha: 0.9, color: '#f59e0b' };
      setStatusMsg('⚡ WATCH OUT — DODGE!', 580);

      // 300ms visual telegraph before strike so defender can react fairly
      actionTimeout = setTimeout(() => {
        if (cancelled) {
          activeAttackBusyRef.current = false;
          return;
        }
        opHandRef.current = { pose: 'slap', timer: 0.38, offsetY: 0, scale: 1, rot: 0 };
        soundService.playSlap();

        // Fair 280ms reflex reaction window during swing
        setTimeout(() => {
          activeAttackBusyRef.current = false;
          if (cancelled) return;
          const gs = gameStateRef.current;
          const humanFrozenNow = (gs.frozenUntil?.[playerUid] || 0) > Date.now();
          const dodged = myDodgingWindowUntilRef.current > Date.now() && !humanFrozenNow;

          if (dodged) {
            soundService.playMove();
            ringEffectRef.current = { x: 240, y: 315, r: 15, alpha: 0.9, color: '#fbbf24' };
            juiceRef.current?.emitFloatingText(240, 290, 'DODGE!!', '#38bdf8', 28, '#0c4a6e');
            setStatusMsg('Nice dodge! Your turn to slap!', 1000);
            onDispatchActionRef.current('SLAP_STRIKE', {
              attackerUid: p2Uid,
              actingUid: p2Uid,
              isDodging: true
            });
          } else {
            soundService.playSlap();
            soundService.triggerHaptic([50, 30, 80]);
            flashAlphaRef.current = 0.7;
            myHandRef.current = { pose: 'hit', timer: 0.5, offsetY: 0, scale: 1, rot: 0 };
            ringEffectRef.current = { x: 240, y: 310, r: 20, alpha: 1.0, color: '#f43f5e' };
            juiceRef.current?.addTrauma(0.68);
            juiceRef.current?.pulseZoom(1.08);
            juiceRef.current?.triggerFlash('#f43f5e', 0.32);
            juiceRef.current?.triggerSpeedLines('#f43f5e', 0.6);
            juiceRef.current?.emitFloatingText(240, 240, 'SMACK!!', '#fef08a', 34, '#7f1d1d');
            juiceRef.current?.emitFireball(240, 315, 0.85);
            juiceRef.current?.emitDebris(240, 315, 14, '#fda4af', '#7f1d1d', 250, 220);
            juiceRef.current?.emitExplosion(240, 315, 36);
            setStatusMsg(`${isBotPlaying ? 'Computer' : p2Nickname} slapped your hand!`, 900);
            onDispatchActionRef.current('SLAP_STRIKE', {
              attackerUid: p2Uid,
              actingUid: p2Uid,
              isDodging: false
            });
            // Schedule next bot attack if still attacker and match continues
            setTimeout(() => {
              if (!cancelled && gameStateRef.current.attackerUid === p2Uid) {
                scheduleBotTurn();
              }
            }, 950);
          }
        }, 280);
      }, 300);
    };

    if (gameState.attackerUid === p2Uid) {
      scheduleBotTurn();
    }

    return () => {
      cancelled = true;
      if (actionTimeout) clearTimeout(actionTimeout);
    };
  }, [isHost, isBotPlaying, gameState.attackerUid, p2Uid, playerUid, room.status]);

  // 60 FPS Articulated Cyber-Hand Duel Canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const canvasMgr = new CanvasManager(canvas);
    const juice = new JuiceEngine(300);
    juiceRef.current = juice;

    const W = 480;
    const H = 460;
    let timeAcc = 0;

    const stepHand = (h: HandAnimState, isBottom: boolean, dt: number) => {
      h.timer = Math.max(0, h.timer - dt);
      if (h.timer === 0 && h.pose !== 'idle') h.pose = 'idle';

      const dir = isBottom ? -1 : 1;
      let targetY = 0;
      let targetScale = 1.0;
      let targetRot = 0;

      if (h.pose === 'windup') {
        targetY = -dir * 34;
        targetScale = 1.14;
        targetRot = -dir * 0.16;
      } else if (h.pose === 'slap') {
        targetY = dir * 105;
        targetScale = 1.18;
        targetRot = dir * 0.14;
      } else if (h.pose === 'feint') {
        targetY = dir * 34;
        targetScale = 1.06;
        targetRot = dir * 0.08;
      } else if (h.pose === 'dodge') {
        targetY = -dir * 52;
        targetScale = 0.88;
        targetRot = -dir * 0.1;
      } else if (h.pose === 'hit') {
        targetY = -dir * 12;
        targetScale = 1.05;
        targetRot = Math.sin(timeAcc * 50) * 0.22;
      } else {
        targetY = Math.sin(timeAcc * 4 + (isBottom ? 0 : 1.5)) * 3;
      }

      const k = Math.min(1, 24 * dt);
      h.offsetY += (targetY - h.offsetY) * k;
      h.scale += (targetScale - h.scale) * k;
      h.rot += (targetRot - h.rot) * k;
    };

    const drawCyberHand = (
      ctx: CanvasRenderingContext2D,
      cx: number,
      cy: number,
      isBottom: boolean,
      anim: HandAnimState,
      primary: string,
      glow: string,
      isFrozen: boolean,
      frozenFrac: number,
      isAtk: boolean
    ) => {
      ctx.save();
      ctx.translate(cx, cy + anim.offsetY);
      if (!isBottom) ctx.scale(1, -1); // Top hand points down toward center
      ctx.rotate(anim.rot);
      const sx = anim.pose === 'slap' ? 1.16 : anim.pose === 'windup' ? 0.9 : anim.pose === 'hit' ? 1.2 : 1;
      const sy = anim.pose === 'slap' ? 0.86 : anim.pose === 'windup' ? 1.14 : anim.pose === 'hit' ? 0.82 : 1;
      ctx.scale(anim.scale * sx, anim.scale * sy);

      const isHit = anim.pose === 'hit';
      const isWindup = anim.pose === 'windup';
      const darkTrim = isBottom ? '#78350f' : '#164e63';
      const skinHi = isHit ? '#fecaca' : isWindup ? '#fef08a' : isBottom ? '#fde68a' : '#cffafe';
      const mainTone = isHit ? '#ef4444' : glow;

      // Grounded multi-layer contact shadow
      const heightShadow = anim.pose === 'slap' ? 18 : anim.pose === 'windup' ? 22 : 9;
      ctx.save();
      const shadowGrad = ctx.createRadialGradient(0, heightShadow + 8, 8, 0, heightShadow + 8, 66);
      shadowGrad.addColorStop(0, 'rgba(0, 0, 0, 0.65)');
      shadowGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = shadowGrad;
      ctx.beginPath();
      ctx.ellipse(0, heightShadow + 8, 62, 74, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Telegraph Danger Halo during Windup!
      if (isWindup) {
        ctx.save();
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 3.5;
        ctx.shadowColor = '#f59e0b';
        ctx.shadowBlur = 22;
        ctx.beginPath();
        ctx.arc(0, -10, 66 + Math.sin(timeAcc * 28) * 5, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Dramatic Speed Streaks during Slap / Dodge
      if (anim.pose === 'slap' || anim.pose === 'dodge') {
        ctx.save();
        const stGrad = ctx.createLinearGradient(0, -40, 0, 90);
        stGrad.addColorStop(0, 'rgba(255,255,255,0)');
        stGrad.addColorStop(0.5, glow);
        stGrad.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.strokeStyle = stGrad;
        ctx.lineWidth = 3;
        for (let sx = -40; sx <= 40; sx += 16) {
          ctx.beginPath();
          ctx.moveTo(sx, -20);
          ctx.lineTo(sx, 86);
          ctx.stroke();
        }
        ctx.restore();
      }

      // Armored Forearm Sleeve & Metallic Wrist Cuff
      const cuffGrad = ctx.createLinearGradient(-32, 34, 32, 74);
      cuffGrad.addColorStop(0, '#0f172a');
      cuffGrad.addColorStop(0.35, '#334155');
      cuffGrad.addColorStop(0.7, '#1e293b');
      cuffGrad.addColorStop(1, '#020617');
      ctx.fillStyle = cuffGrad;
      ctx.strokeStyle = primary;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.roundRect(-30, 34, 60, 42, 12);
      ctx.fill();
      ctx.stroke();

      // Wrist energy band
      ctx.fillStyle = mainTone;
      ctx.shadowColor = mainTone;
      ctx.shadowBlur = 12;
      ctx.fillRect(-26, 44, 52, 5);
      ctx.shadowBlur = 0;

      // Sculpted 3D Anatomical Palm Base (tapered wrist -> wide knuckles)
      const palmGrad = ctx.createRadialGradient(-10, -4, 6, 0, 10, 52);
      palmGrad.addColorStop(0, skinHi);
      palmGrad.addColorStop(0.42, mainTone);
      palmGrad.addColorStop(0.85, primary);
      palmGrad.addColorStop(1, darkTrim);
      ctx.fillStyle = palmGrad;
      ctx.shadowColor = isHit ? '#ef4444' : mainTone;
      ctx.shadowBlur = isAtk || isWindup ? 22 : 12;
      ctx.beginPath();
      ctx.moveTo(-27, 36);
      ctx.quadraticCurveTo(-42, 16, -39, -12);
      ctx.quadraticCurveTo(-36, -28, -22, -28);
      ctx.lineTo(22, -28);
      ctx.quadraticCurveTo(37, -28, 39, -10);
      ctx.quadraticCurveTo(40, 16, 27, 36);
      ctx.closePath();
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = 'rgba(255,255,255,0.45)';
      ctx.lineWidth = 1.6;
      ctx.stroke();

      // 4 Sculpted Fingers with Joint Segments, Specular Highlight & Knuckle Ridge
      const fingerSpecs = [
        { x: -27, w: 14, h: 48, lean: -0.09 },
        { x: -9, w: 15, h: 58, lean: -0.02 },
        { x: 10, w: 14.5, h: 53, lean: 0.03 },
        { x: 27, w: 12.5, h: 42, lean: 0.1 }
      ];
      for (const f of fingerSpecs) {
        ctx.save();
        ctx.translate(f.x, -22);
        ctx.rotate(f.lean);
        const fGrad = ctx.createLinearGradient(-f.w / 2, -f.h, f.w / 2, 0);
        fGrad.addColorStop(0, skinHi);
        fGrad.addColorStop(0.45, mainTone);
        fGrad.addColorStop(1, primary);
        ctx.fillStyle = fGrad;
        ctx.strokeStyle = darkTrim;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.roundRect(-f.w / 2, -f.h, f.w, f.h + 10, f.w / 2);
        ctx.fill();
        ctx.stroke();

        // Joint crease lines
        ctx.strokeStyle = 'rgba(0,0,0,0.28)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(-f.w * 0.32, -f.h * 0.38);
        ctx.lineTo(f.w * 0.32, -f.h * 0.38);
        ctx.moveTo(-f.w * 0.3, -f.h * 0.68);
        ctx.lineTo(f.w * 0.3, -f.h * 0.68);
        ctx.stroke();

        // Glossy top knuckle plate / fingertip gleam
        ctx.fillStyle = 'rgba(255,255,255,0.45)';
        ctx.beginPath();
        ctx.ellipse(-f.w * 0.12, -f.h + 8, f.w * 0.22, 4, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Anatomical Sculpted Thumb
      ctx.save();
      ctx.translate(-34, 14);
      ctx.rotate(-0.62);
      const tGrad = ctx.createLinearGradient(-8, -38, 8, 0);
      tGrad.addColorStop(0, skinHi);
      tGrad.addColorStop(0.5, mainTone);
      tGrad.addColorStop(1, primary);
      ctx.fillStyle = tGrad;
      ctx.strokeStyle = darkTrim;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-8, -38, 16, 42, 8);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.4)';
      ctx.beginPath();
      ctx.ellipse(-1.5, -29, 3.5, 4.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Glowing Cyber Armor Palm Emblem & Knuckle Plates
      ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
      ctx.strokeStyle = 'rgba(255,255,255,0.45)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(0, 7, 15, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      const coreGrad = ctx.createRadialGradient(-2, 5, 1, 0, 7, 9);
      coreGrad.addColorStop(0, '#ffffff');
      coreGrad.addColorStop(0.5, isHit ? '#ef4444' : glow);
      coreGrad.addColorStop(1, isHit ? '#7f1d1d' : primary);
      ctx.fillStyle = coreGrad;
      ctx.beginPath();
      ctx.arc(0, 7, 9, 0, Math.PI * 2);
      ctx.fill();

      // Frozen Ice Ring Overlay
      if (isFrozen) {
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 5;
        ctx.shadowColor = '#38bdf8';
        ctx.shadowBlur = 16;
        ctx.beginPath();
        ctx.arc(0, -8, 62, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * frozenFrac);
        ctx.stroke();
        ctx.shadowBlur = 0;

        ctx.fillStyle = 'rgba(56, 189, 248, 0.22)';
        ctx.beginPath();
        ctx.arc(0, -8, 56, 0, Math.PI * 2);
        ctx.fill();
      }

      // Cartoon Orbiting Stun Stars when Hit or Frozen
      if (isHit || isFrozen) {
        for (let s = 0; s < 3; s++) {
          const sa = timeAcc * 5.2 + (s * Math.PI * 2) / 3;
          const stx = Math.cos(sa) * 44;
          const sty = -44 + Math.sin(sa) * 14;
          ctx.fillStyle = isFrozen ? '#7dd3fc' : '#fef08a';
          ctx.font = '900 14px "Outfit", sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('★', stx, sty);
        }
      }

      ctx.restore();
    };

    const update = (dt: number) => {
      const cdt = Math.min(0.04, dt);
      timeAcc += cdt;
      juice.update(cdt);

      stepHand(myHandRef.current, true, cdt);
      stepHand(opHandRef.current, false, cdt);

      flashAlphaRef.current = Math.max(0, flashAlphaRef.current - cdt * 2.5);
      if (ringEffectRef.current) {
        ringEffectRef.current.r += cdt * 220;
        ringEffectRef.current.alpha -= cdt * 2.5;
        if (ringEffectRef.current.alpha <= 0) ringEffectRef.current = null;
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

      // 1. Warm Championship Mahogany & Brass Boxing Duel Table
      const bg = ctx.createRadialGradient(W / 2, H / 2, 24, W / 2, H / 2, 340);
      bg.addColorStop(0, '#5a3220');
      bg.addColorStop(0.55, '#331c12');
      bg.addColorStop(1, '#160b07');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);

      // Varnished wood tabletop plank bands
      ctx.fillStyle = 'rgba(255, 224, 178, 0.035)';
      for (let py = 0; py < H; py += 28) {
        ctx.fillRect(0, py, W, 14);
      }

      // Outer Brass & Neon Side Rails
      ctx.strokeStyle = 'rgba(245, 158, 11, 0.45)';
      ctx.lineWidth = 3;
      ctx.strokeRect(10, 10, W - 20, H - 20);
      ctx.strokeStyle = 'rgba(6, 182, 212, 0.35)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(16, 16, W - 32, H - 32);

      // Dual Overhead Spotlight Cones
      const topSpot = ctx.createRadialGradient(W / 2, 130, 14, W / 2, 130, 150);
      topSpot.addColorStop(0, 'rgba(34, 211, 238, 0.2)');
      topSpot.addColorStop(1, 'rgba(34, 211, 238, 0)');
      ctx.fillStyle = topSpot;
      ctx.fillRect(0, 0, W, H / 2);

      const botSpot = ctx.createRadialGradient(W / 2, 330, 14, W / 2, 330, 150);
      botSpot.addColorStop(0, 'rgba(251, 191, 36, 0.2)');
      botSpot.addColorStop(1, 'rgba(251, 191, 36, 0)');
      ctx.fillStyle = botSpot;
      ctx.fillRect(0, H / 2, W, H / 2);

      // Layered Center Duel Ring & Brass Strike Line
      ctx.strokeStyle = 'rgba(139, 92, 246, 0.45)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(W / 2, H / 2, 116, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(W / 2, H / 2, 92, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
      ctx.setLineDash([8, 8]);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(30, H / 2);
      ctx.lineTo(W - 30, H / 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // Defender Target Spotlight Ring
      const gs = gameStateRef.current;
      const atkIsMe = gs.attackerUid === playerUid;
      const spotY = atkIsMe ? 135 : 325;
      const spotCol = atkIsMe ? 'rgba(6, 182, 212, 0.18)' : 'rgba(245, 158, 11, 0.18)';
      ctx.fillStyle = spotCol;
      ctx.beginPath();
      ctx.arc(W / 2, spotY, 72 + Math.sin(timeAcc * 6) * 4, 0, Math.PI * 2);
      ctx.fill();

      // Shockwave ring
      if (ringEffectRef.current) {
        const rg = ringEffectRef.current;
        ctx.save();
        ctx.strokeStyle = rg.color;
        ctx.globalAlpha = rg.alpha;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(rg.x, rg.y, rg.r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Draw Hands (Opponent Top, Player Bottom)
      const now = Date.now();
      const opFreezeFrac = Math.max(0, ((gs.frozenUntil?.[oppUid] || 0) - now) / 2400);
      const myFreezeFrac = Math.max(0, ((gs.frozenUntil?.[playerUid] || 0) - now) / 2400);

      drawCyberHand(
        ctx,
        W / 2,
        135,
        false,
        opHandRef.current,
        '#0891b2',
        '#22d3ee',
        opFreezeFrac > 0,
        opFreezeFrac,
        !atkIsMe
      );

      drawCyberHand(
        ctx,
        W / 2,
        325,
        true,
        myHandRef.current,
        '#d97706',
        '#fbbf24',
        myFreezeFrac > 0,
        myFreezeFrac,
        atkIsMe
      );

      // Slap flash
      if (flashAlphaRef.current > 0) {
        ctx.fillStyle = `rgba(244, 63, 94, ${flashAlphaRef.current * 0.45})`;
        ctx.fillRect(0, 0, W, H);
      }

      // Role indicators directly on table
      ctx.font = '900 11px "Outfit", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#22d3ee';
      ctx.fillText(
        `${p2Nickname.slice(0, 12).toUpperCase()} • ${atkIsMe ? '🛡️ DEFENDING' : '⚔️ ATTACKING'}`,
        W / 2,
        24
      );
      ctx.fillStyle = '#fbbf24';
      ctx.fillText(
        `${isP1 ? p1Nickname : p2Nickname} (YOU) • ${atkIsMe ? '⚔️ ATTACKING' : '🛡️ DEFENDING'}`,
        W / 2,
        H - 22
      );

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
  }, [playerUid, oppUid, p1Nickname, p2Nickname, isP1]);

  const myStrikes = gameState.falseDodges?.[playerUid] || 0;

  return (
    <div className="w-full max-w-5xl mx-auto flex flex-col lg:flex-row items-center lg:items-center justify-center select-none gap-4 lg:gap-7 px-1">
      {/* LEFT / MAIN STAGE: HUGE Sculpted Red-Hands Arena */}
      <div
        className="rounded-2xl sm:rounded-3xl overflow-hidden shadow-[0_24px_65px_rgba(0,0,0,0.85)] border-2 border-violet-500/45 relative bg-[#020617] mx-auto shrink-0"
        style={{ width: 'min(100%, calc(72dvh * 480 / 460), 580px)', aspectRatio: '480 / 460' }}
      >
        <canvas ref={canvasRef} className="w-full h-full block" />
        {roundMessage && (
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-20 px-5 py-2.5 rounded-2xl bg-slate-950/95 border-2 border-amber-400/80 text-white font-['Outfit'] font-black text-xs sm:text-sm text-center shadow-2xl pointer-events-none whitespace-nowrap">
            {roundMessage}
          </div>
        )}
      </div>

      {/* RIGHT / MOBILE BOTTOM: Fight Control Deck */}
      <div className="w-full max-w-md lg:w-[320px] flex flex-col gap-3 shrink-0">
        <div
          className={`w-full py-3 px-4 rounded-2xl text-center font-black font-['Outfit'] text-sm sm:text-base border-2 shadow-lg flex items-center justify-center gap-2 ${
            isAttacker
              ? 'bg-amber-500/20 border-amber-400 text-amber-300'
              : 'bg-cyan-500/20 border-cyan-400 text-cyan-300'
          }`}
        >
          {isAttacker ? (
            <>
              <Swords className="w-5 h-5" />
              <span>Your Turn to Slap!</span>
            </>
          ) : (
            <>
              <Shield className="w-5 h-5" />
              <span>Defend! Watch for Swing</span>
            </>
          )}
        </div>

        {!isAttacker && (
          <div className="w-full flex items-center justify-between px-4 py-2.5 rounded-2xl console-bezel text-xs font-semibold">
            <span className="text-slate-300">Early Flinches (3 = Stun):</span>
            <div className="flex items-center gap-1.5">
              {[1, 2, 3].map((s) => (
                <span
                  key={s}
                  className={`w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-bold ${
                    s <= myStrikes ? 'bg-rose-500 text-white shadow-[0_0_10px_#f43f5e]' : 'bg-slate-800 text-slate-500'
                  }`}
                >
                  {s}
                </span>
              ))}
            </div>
          </div>
        )}

        <div className="w-full">
          {isAttacker ? (
            <div className="grid grid-cols-3 lg:grid-cols-1 gap-2.5">
              <button
                onPointerDown={handleAttackerSlap}
                className="col-span-2 lg:col-span-1 lg:order-1 h-16 lg:h-20 rounded-2xl bg-gradient-to-r from-amber-500 via-orange-500 to-rose-500 border-2 border-amber-300 text-slate-950 font-black font-['Outfit'] text-xl lg:text-2xl active:scale-95 shadow-2xl shadow-amber-500/30 flex items-center justify-center gap-2 cursor-pointer"
              >
                <Swords className="w-6 h-6 fill-current" />
                <span>SLAP!</span>
              </button>
              <button
                onPointerDown={handleFeint}
                className="lg:order-2 h-16 lg:h-14 rounded-2xl bg-slate-900 border-2 border-amber-500/50 hover:border-amber-400 text-amber-300 font-black font-['Outfit'] active:scale-95 shadow-md flex items-center justify-center gap-1 text-sm lg:text-base cursor-pointer"
              >
                <span>Fake Out (F)</span>
              </button>
            </div>
          ) : (
            <button
              onPointerDown={handleDefenderDodge}
              disabled={myFrozen}
              className={`w-full h-16 lg:h-20 rounded-2xl border-2 font-black font-['Outfit'] text-xl lg:text-2xl active:scale-95 shadow-2xl flex items-center justify-center gap-2 transition cursor-pointer ${
                myFrozen
                  ? 'bg-slate-800 border-rose-500/50 text-rose-300 cursor-not-allowed opacity-80'
                  : 'bg-gradient-to-r from-cyan-500 to-blue-600 border-cyan-300 text-slate-950 shadow-cyan-500/30'
              }`}
            >
              {myFrozen ? (
                <>
                  <Lock className="w-5 h-5 animate-pulse" />
                  <span>Stunned! ({Math.max(0, ((myFrozenUntil - nowTs) / 1000)).toFixed(1)}s)</span>
                </>
              ) : (
                <>
                  <Shield className="w-6 h-6 fill-current" />
                  <span>DODGE!</span>
                </>
              )}
            </button>
          )}
        </div>

        <p className="text-xs text-amber-100/85 font-medium text-center">
          Spacebar: Slap or Dodge • F key: Fake Out
        </p>
      </div>
    </div>
  );
};
