import React, { useState, useEffect, useRef } from 'react';
import type { LuckyDiceState } from '../../types/game';
import type { AuthoritativeRoomState } from '../../types/room';
import { GameLoop } from '../../engine/core/GameLoop';
import { CanvasManager } from '../../engine/core/CanvasManager';
import { JuiceEngine } from '../../engine/core/JuiceEngine';
import { soundService } from '../../services/sound';
import { Trophy, Dices, RefreshCw, CheckCircle2 } from 'lucide-react';

interface LuckyDiceViewProps {
  room: AuthoritativeRoomState<LuckyDiceState>;
  playerUid: string;
  onDispatchAction: (type: string, payload: any) => void;
}

// -------------------------------------------------------------
// PHYSICAL 3D CASINO DIE OBJECT
// -------------------------------------------------------------
interface PhysicalCasinoDie {
  id: number;
  x: number;
  y: number;
  z: number; // Vertical height above green felt table (0 = resting on felt)

  // Designated landing pedestal coordinates
  homeX: number;
  homeY: number;

  // Cinematic toss trajectory & timing
  isSettled: boolean;
  tossTime: number; // 0.0 to 1.0
  tossDuration: number;
  startX: number;
  startY: number;
  wallX: number;
  wallY: number;

  // 3D Euler rotation angles
  rotX: number;
  rotY: number;
  rotZ: number;

  // Angular tumbling velocities during flight
  vrotX: number;
  vrotY: number;
  vrotZ: number;

  size: number;
  colorType: 'ruby' | 'sapphire' | 'amber' | 'emerald' | 'amethyst';
  targetValue: number;

  // Event triggers during flight
  wallHitTriggered: boolean;
  bounce1Triggered: boolean;
  bounce2Triggered: boolean;
}

// -------------------------------------------------------------
// STANDARD 3D ISOMETRIC PROJECTION & ROTATION LINEAR ALGEBRA
// -------------------------------------------------------------
const CAM_PITCH = Math.asin(Math.tan(Math.PI / 6)); // ~35.264° true isometric elevation
const COS45 = Math.SQRT1_2;
const SIN45 = Math.SQRT1_2;
const SIN_PITCH = Math.sin(CAM_PITCH);
const COS_PITCH = Math.cos(CAM_PITCH);

function projectIso(x: number, y: number, z: number): { sx: number; sy: number; sz: number } {
  const sx = (x - y) * COS45;
  const sy = (x + y) * SIN45 * SIN_PITCH - z * COS_PITCH;
  const sz = (x + y) * SIN45 * COS_PITCH + z * SIN_PITCH;
  return { sx, sy, sz };
}

type Mat3 = [
  number, number, number,
  number, number, number,
  number, number, number
];

function mat3FromEuler(rx: number, ry: number, rz: number): Mat3 {
  const cx = Math.cos(rx), sx = Math.sin(rx);
  const cy = Math.cos(ry), sy = Math.sin(ry);
  const cz = Math.cos(rz), sz = Math.sin(rz);
  return [
    cy * cz, -cy * sz, sy,
    sx * sy * cz + cx * sz, -sx * sy * sz + cx * cz, -sx * cy,
    -cx * sy * cz + sx * sz, cx * sy * sz + sx * cz, cx * cy
  ];
}

function mat3Transform(m: Mat3, x: number, y: number, z: number): [number, number, number] {
  return [
    m[0] * x + m[1] * y + m[2] * z,
    m[3] * x + m[4] * y + m[5] * z,
    m[6] * x + m[7] * y + m[8] * z
  ];
}

// Local Euler rotations guaranteed to place face value `N` squarely on top facing camera!
const FACE_ALIGNMENTS: Record<number, [number, number, number]> = {
  1: [0, 0, 0],
  6: [Math.PI, 0, 0],
  2: [Math.PI / 2, 0, 0],
  5: [-Math.PI / 2, 0, 0],
  3: [0, -Math.PI / 2, 0],
  4: [0, Math.PI / 2, 0]
};

function adjustBrightness(hex: string, factor: number): string {
  const num = parseInt(hex.replace('#', ''), 16);
  const r = Math.min(255, Math.max(0, Math.round(((num >> 16) & 0xff) * factor)));
  const g = Math.min(255, Math.max(0, Math.round(((num >> 8) & 0xff) * factor)));
  const b = Math.min(255, Math.max(0, Math.round((num & 0xff) * factor)));
  return `rgb(${r}, ${g}, ${b})`;
}

function getPipCoords(val: number): Array<[number, number]> {
  if (val === 1) return [[0, 0]];
  if (val === 2) return [[-0.5, -0.5], [0.5, 0.5]];
  if (val === 3) return [[-0.5, -0.5], [0, 0], [0.5, 0.5]];
  if (val === 4) return [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]];
  if (val === 5) return [[-0.5, -0.5], [0.5, -0.5], [0, 0], [-0.5, 0.5], [0.5, 0.5]];
  return [
    [-0.5, -0.55], [0.5, -0.55],
    [-0.5, 0],     [0.5, 0],
    [-0.5, 0.55],  [0.5, 0.55]
  ];
}

export const LuckyDiceView: React.FC<LuckyDiceViewProps> = ({ room, playerUid, onDispatchAction }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const gameState = room.gameState;

  const players = Object.keys(room.players);
  const p1Uid = players[0] || playerUid;
  const p2Uid = players[1] || (p1Uid === 'bot_rival' ? 'player' : 'bot_rival');
  const oppUid = p1Uid === playerUid ? p2Uid : p1Uid;
  const isBotPlaying = Boolean(room.players['bot_rival'] || p2Uid === 'bot_rival' || p2Uid.startsWith('bot_') || players.length < 2);

  const oppNickname = isBotPlaying ? 'Computer' : room.players[oppUid]?.nickname || 'Friend';

  const diceCount = gameState?.diceCount || 3;
  const [selectedDieIdx, setSelectedDieIdx] = useState<number>(0);
  const diceCountRef = useRef(diceCount);
  diceCountRef.current = diceCount;
  const oppUidRef = useRef(oppUid);
  oppUidRef.current = oppUid;
  const onDispatchActionRef = useRef(onDispatchAction);
  useEffect(() => {
    onDispatchActionRef.current = onDispatchAction;
  }, [onDispatchAction]);

  // Dice simulation state
  const diceRef = useRef<PhysicalCasinoDie[]>([]);
  const isRollingRef = useRef<boolean>(false);
  const [isRolling, setIsRolling] = useState<boolean>(false);

  // PREVENT PREMATURE REVEAL:
  // Results (rolled numbers, cleared checks, round winner) are strictly revealed ONLY AFTER the dice land!
  const [displayedCleared, setDisplayedCleared] = useState<Record<string, boolean[]>>(() => gameState?.cleared || {});
  const [displayedWinner, setDisplayedWinner] = useState<string | null>(null);
  const [rollAnnouncement, setRollAnnouncement] = useState<string | null>(null);

  const latestGameStateRef = useRef(gameState);
  useEffect(() => {
    latestGameStateRef.current = gameState;
  }, [gameState]);

  // Sync displayedCleared on clean state reset (e.g. next round or dice count change)
  useEffect(() => {
    if (!isRollingRef.current && gameState?.cleared) {
      setDisplayedCleared(gameState.cleared);
      setDisplayedWinner(gameState.roundWinnerUid || null);
    }
  }, [gameState?.cleared, gameState?.diceCount, gameState?.phase]);

  const W = 460;
  const H = 380;
  const TABLE_LEFT = 36;
  const TABLE_RIGHT = 424;
  const TABLE_TOP = 38;
  const TABLE_BOTTOM = 342;

  // Calculate clean, symmetrical landing pedestals aligned horizontally with the player's prediction chips
  const getHomePositions = (count: number): Array<{ x: number; y: number }> => {
    if (count === 1) return [{ x: 230, y: 195 }];
    if (count === 2) return [{ x: 165, y: 195 }, { x: 295, y: 195 }];
    if (count === 3) {
      return [
        { x: 120, y: 195 },
        { x: 230, y: 195 },
        { x: 340, y: 195 }
      ];
    }
    if (count === 4) {
      return [
        { x: 95, y: 195 },
        { x: 185, y: 195 },
        { x: 275, y: 195 },
        { x: 365, y: 195 }
      ];
    }
    // 5 dice
    return [
      { x: 75, y: 195 },
      { x: 152, y: 195 },
      { x: 230, y: 195 },
      { x: 308, y: 195 },
      { x: 385, y: 195 }
    ];
  };

  // Initialize 3D Casino Dice (Seated squarely in designated pedestals)
  const initDice = (count: number, values: number[]) => {
    const colors: Array<'ruby' | 'sapphire' | 'amber' | 'emerald' | 'amethyst'> = [
      'ruby',
      'sapphire',
      'amber',
      'emerald',
      'amethyst'
    ];
    const homes = getHomePositions(count);
    const newList: PhysicalCasinoDie[] = [];

    for (let i = 0; i < count; i++) {
      const val = values[i] || Math.floor(Math.random() * 6) + 1;
      const angles = FACE_ALIGNMENTS[val] || [0, 0, 0];
      const home = homes[i] || { x: 230, y: 195 };

      newList.push({
        id: i,
        x: home.x,
        y: home.y,
        z: 0,
        homeX: home.x,
        homeY: home.y,
        isSettled: true,
        tossTime: 1.0,
        tossDuration: 1.0,
        startX: home.x,
        startY: TABLE_BOTTOM - 15,
        wallX: home.x,
        wallY: TABLE_TOP + 12,
        rotX: angles[0],
        rotY: angles[1],
        rotZ: angles[2],
        vrotX: 0,
        vrotY: 0,
        vrotZ: 0,
        size: count <= 3 ? 54 : count === 4 ? 46 : 40,
        colorType: colors[i % colors.length],
        targetValue: val,
        wallHitTriggered: true,
        bounce1Triggered: true,
        bounce2Triggered: true
      });
    }
    diceRef.current = newList;
  };

  useEffect(() => {
    if (gameState?.currentRoll) {
      initDice(diceCount, gameState.currentRoll);
    }
  }, [diceCount]);

  // Launch explosive, cinematic 3D Craps Toss: Launches from player toward back wall, rebounds with sparks, and settles squarely into home pedestals!
  const trigger3DCrapsToss = (targetRoll: number[]) => {
    const activeCount = diceCountRef.current;
    isRollingRef.current = true;
    setIsRolling(true);
    soundService.playCountdown(1);

    const homes = getHomePositions(activeCount);

    diceRef.current.forEach((die, idx) => {
      die.targetValue = targetRoll[idx] || Math.floor(Math.random() * 6) + 1;
      die.isSettled = false;
      die.homeX = homes[idx]?.x || die.x;
      die.homeY = homes[idx]?.y || die.y;

      // Staggered duration creates thrilling sequential landing
      die.tossDuration = 1.05 + idx * 0.14;
      die.tossTime = 0.0;

      // Start toss spread across the bottom of table (shooter's hands)
      die.startX = W / 2 + (idx - (activeCount - 1) / 2) * 50;
      die.startY = TABLE_BOTTOM - 15;
      die.x = die.startX;
      die.y = die.startY;
      die.z = 0;

      // Wall hit coordinates along back rubber pyramid bumper
      const wallSpread = (TABLE_RIGHT - TABLE_LEFT - 80) / (activeCount + 1);
      die.wallX = TABLE_LEFT + 40 + wallSpread * (idx + 1) + (Math.random() - 0.5) * 16;
      die.wallY = TABLE_TOP + 12;

      // Wild 3D angular tumbling in the air (Zero hint of target value until final settle!)
      die.vrotX = (Math.random() > 0.5 ? 1 : -1) * (18 + Math.random() * 12);
      die.vrotY = (Math.random() > 0.5 ? 1 : -1) * (18 + Math.random() * 12);
      die.vrotZ = (Math.random() > 0.5 ? 1 : -1) * (18 + Math.random() * 12);

      die.wallHitTriggered = false;
      die.bounce1Triggered = false;
      die.bounce2Triggered = false;
    });
  };

  // Called when all dice have physically settled on their pedestals
  const handleRollSettled = useRef(() => {
    isRollingRef.current = false;
    setIsRolling(false);

    const state = latestGameStateRef.current;
    if (state) {
      // 1. Reveal authoritative cleared checkmarks NOW upon landing
      if (state.cleared) {
        setDisplayedCleared(state.cleared);
      }
      // 2. Reveal authoritative rolled values banner
      if (state.currentRoll) {
        const roller = state.lastRolledBy === playerUid ? 'You' : oppNickname;
        setRollAnnouncement(`${roller} rolled: ${state.currentRoll.join(' - ')}`);
      }
      // 3. Reveal round winner celebration if round ended
      if (state.roundWinnerUid) {
        setDisplayedWinner(state.roundWinnerUid);
        soundService.playVictory();
      }
    }
  });

  // Listen to roll updates from authoritative room state (handles round resets properly!)
  const prevRollCount = useRef<number>(gameState?.rollCount || 0);
  const prevRoundRef = useRef<number>(room.currentRound || 1);
  useEffect(() => {
    const curRound = room.currentRound || 1;
    const curRoll = gameState?.rollCount || 0;
    if (curRound !== prevRoundRef.current || curRoll < prevRollCount.current) {
      prevRoundRef.current = curRound;
      prevRollCount.current = 0;
      setRollAnnouncement(null);
      if (gameState?.currentRoll) {
        initDice(diceCountRef.current, gameState.currentRoll);
      }
    }
    if (curRoll > prevRollCount.current) {
      prevRollCount.current = curRoll;
      if (gameState?.currentRoll) {
        const roller = gameState.lastRolledBy === playerUid ? 'Rolling' : `${oppNickname} rolling`;
        setRollAnnouncement(`🎲 ${roller}...`);
        trigger3DCrapsToss(gameState.currentRoll);
      }
    }
  }, [room.currentRound, gameState?.rollCount, gameState?.currentRoll, gameState?.lastRolledBy, playerUid, oppNickname]);

  // Automated CyberBot roll trigger (Guarantees bot ALWAYS takes turn without stalling!)
  useEffect(() => {
    if (
      gameState?.phase === 'rolling' &&
      gameState.currentTurn === p2Uid &&
      isBotPlaying &&
      !gameState.roundWinnerUid &&
      !isRolling
    ) {
      const timer = setTimeout(() => {
        onDispatchActionRef.current('LUCKY_DICE_ROLL', { actingUid: p2Uid });
      }, 950);
      return () => clearTimeout(timer);
    }
  }, [gameState?.phase, gameState?.currentTurn, p2Uid, isBotPlaying, gameState?.roundWinnerUid, isRolling]);

  // 60 FPS GameLoop for 3D Physics & Matrix-Projected Isometric Rendering
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const canvasMgr = new CanvasManager(canvas);
    const juice = new JuiceEngine(300);

    const update = (dt: number) => {
      const clampedDt = Math.min(0.04, dt);
      juice.update(clampedDt);

      let allSettled = true;

      diceRef.current.forEach((die) => {
        if (!die.isSettled) {
          allSettled = false;
          die.tossTime += clampedDt / die.tossDuration;

          const t = die.tossTime;

          if (t < 0.42) {
            // PHASE 1: Launch upward from player toward back rubber wall
            const p = t / 0.42;
            const cx = (die.startX + die.wallX) / 2 + Math.sin(p * Math.PI) * 14;
            const cy = Math.min(die.startY, die.wallY) - 26;

            die.x = (1 - p) * (1 - p) * die.startX + 2 * (1 - p) * p * cx + p * p * die.wallX;
            die.y = (1 - p) * (1 - p) * die.startY + 2 * (1 - p) * p * cy + p * p * die.wallY;
            die.z = Math.sin(p * Math.PI) * 125;

            // Fast, unpredictable 3D spin (numbers completely obscured!)
            die.rotX += die.vrotX * clampedDt;
            die.rotY += die.vrotY * clampedDt;
            die.rotZ += die.vrotZ * clampedDt;

            // Golden flight spark trail
            if (Math.random() < 0.4) {
              juice.emitSparks(die.x, die.y - die.z * 0.45, 2, '#fbbf24', '#ffffff', 1.8);
            }
          } else {
            // BACK WALL RUBBER PYRAMID BUMPER IMPACT!
            if (!die.wallHitTriggered) {
              die.wallHitTriggered = true;
              soundService.playImpact(0.85);
              juice.addTrauma(0.14);
              juice.pulseZoom(1.02);
              juice.emitRing(die.wallX, die.wallY, 22, '#fbbf24', 2);
              juice.emitSparks(die.wallX, die.wallY, 12, '#ef4444', '#fbbf24', 2.8);
              juice.emitDebris(die.wallX, die.wallY, 7, '#ef4444', '#7f1d1d', 150, 120);
              die.vrotY *= -0.7; // Rebound reverse spin
            }

            if (t < 1.0) {
              // PHASE 2: Rebound off wall and roll into designated home pedestal!
              const p = (t - 0.42) / 0.58; // 0.0 to 1.0
              const ease = 1 - Math.pow(1 - p, 2.6); // Smooth cubic ease-out to pedestal

              die.x = die.wallX + (die.homeX - die.wallX) * ease;
              die.y = die.wallY + (die.homeY - die.wallY) * ease;

              // Felt bounces (2 diminishing half-sine bounces)
              const bouncePhase = p * Math.PI * 3;
              const bounceDecay = Math.max(0, 1 - p);
              die.z = Math.max(0, Math.sin(bouncePhase) * 42 * bounceDecay * bounceDecay);

              // Sound & sparks on felt bounces
              if (p >= 0.33 && !die.bounce1Triggered) {
                die.bounce1Triggered = true;
                soundService.playDiceClatter();
                juice.emitSparks(die.x, die.y, 7, '#fde047', '#ffffff', 2.1);
              }
              if (p >= 0.66 && !die.bounce2Triggered) {
                die.bounce2Triggered = true;
                soundService.playImpact(0.55);
                juice.emitSparks(die.x, die.y, 5, '#f59e0b', '#ffffff', 1.6);
              }

              // ONLY in the very final settle fraction (p >= 0.85, z < 8px) does it align to target face!
              if (p >= 0.85) {
                const targetEuler = FACE_ALIGNMENTS[die.targetValue] || [0, 0, 0];
                die.rotX += (targetEuler[0] - die.rotX) * Math.min(1, 18 * clampedDt);
                die.rotY += (targetEuler[1] - die.rotY) * Math.min(1, 18 * clampedDt);
                die.rotZ += (targetEuler[2] - die.rotZ) * Math.min(1, 18 * clampedDt);
              } else {
                // Keep tumbling during bounces!
                die.rotX += die.vrotX * clampedDt * (1 - p);
                die.rotY += die.vrotY * clampedDt * (1 - p);
                die.rotZ += die.vrotZ * clampedDt * (1 - p);
              }
            } else {
              // PHASE 3: PERFECT PEDESTAL LANDING!
              die.isSettled = true;
              die.x = die.homeX;
              die.y = die.homeY;
              die.z = 0;
              const targetEuler = FACE_ALIGNMENTS[die.targetValue] || [0, 0, 0];
              die.rotX = targetEuler[0];
              die.rotY = targetEuler[1];
              die.rotZ = targetEuler[2];

              const myTgt = latestGameStateRef.current?.guesses?.[playerUid]?.[die.id];
              const oppTgt = latestGameStateRef.current?.guesses?.[oppUidRef.current]?.[die.id];
              const hitMe = myTgt === die.targetValue;
              const hitOpp = oppTgt === die.targetValue;
              if (hitMe) {
                soundService.playGoal();
                juice.pulseZoom(1.06);
                juice.triggerFlash('#10b981', 0.22);
                juice.triggerSpeedLines('#10b981', 0.55);
                juice.emitFloatingText(die.homeX, die.homeY - 34, 'MATCH!!', '#6ee7b7', 22, '#022c22');
                juice.emitFireball(die.homeX, die.homeY, 0.85);
                juice.emitDebris(die.homeX, die.homeY, 16, '#fbbf24', '#92400e', 230, 260);
                juice.emitExplosion(die.homeX, die.homeY, 26);
              } else if (hitOpp) {
                soundService.playScore();
                juice.pulseZoom(1.03);
                juice.emitFloatingText(die.homeX, die.homeY - 34, 'RIVAL HIT', '#7dd3fc', 16, '#082f49');
                juice.emitDebris(die.homeX, die.homeY, 10, '#38bdf8', '#075985', 180, 220);
                juice.emitExplosion(die.homeX, die.homeY, 16);
              } else {
                soundService.playImpact(0.8);
                juice.emitSmoke(die.homeX, die.homeY + 12, 4, '#cbd5e1', 18, 4);
                juice.emitFloatingText(die.homeX, die.homeY - 30, `${die.targetValue}`, '#fef08a', 18, '#1e293b');
              }
              juice.addTrauma(hitMe ? 0.28 : 0.12);
            }
          }
        }
      });

      if (allSettled && isRollingRef.current) {
        handleRollSettled.current();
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

      // 1. Luxury Vegas VIP Casino Felt Table (Warm chandelier lighting + weave texture)
      const feltGrad = ctx.createRadialGradient(W / 2, H / 2 - 20, 28, W / 2, H / 2, 290);
      feltGrad.addColorStop(0, '#096342');
      feltGrad.addColorStop(0.45, '#05412c');
      feltGrad.addColorStop(0.82, '#022417');
      feltGrad.addColorStop(1, '#01120b');
      ctx.fillStyle = feltGrad;
      ctx.fillRect(0, 0, W, H);

      // Subtle diamond felt baize texture lines
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.025)';
      ctx.lineWidth = 1;
      for (let d = -H; d < W + H; d += 18) {
        ctx.beginPath();
        ctx.moveTo(d, TABLE_TOP);
        ctx.lineTo(d + H, TABLE_BOTTOM);
        ctx.stroke();
      }
      ctx.restore();

      // Rich Beveled Mahogany Table Rim with Wood-Grain Gradient & Brass Corner Caps
      const railGrad = ctx.createLinearGradient(0, 0, W, H);
      railGrad.addColorStop(0, '#3b180b');
      railGrad.addColorStop(0.35, '#250e06');
      railGrad.addColorStop(0.7, '#341409');
      railGrad.addColorStop(1, '#1a0903');
      ctx.fillStyle = railGrad;
      ctx.fillRect(0, 0, W, TABLE_TOP - 12);
      ctx.fillRect(0, TABLE_BOTTOM + 12, W, H - (TABLE_BOTTOM + 12));
      ctx.fillRect(0, 0, TABLE_LEFT - 10, H);
      ctx.fillRect(TABLE_RIGHT + 10, 0, W - (TABLE_RIGHT + 10), H);

      // Inner leather bumper shadow
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.75)';
      ctx.lineWidth = 6;
      ctx.strokeRect(TABLE_LEFT - 7, TABLE_TOP - 9, TABLE_RIGHT - TABLE_LEFT + 14, TABLE_BOTTOM - TABLE_TOP + 18);

      // Double Polished Brass Trim Inlay
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 2.5;
      ctx.strokeRect(TABLE_LEFT - 11, TABLE_TOP - 13, TABLE_RIGHT - TABLE_LEFT + 22, TABLE_BOTTOM - TABLE_TOP + 26);
      ctx.strokeStyle = 'rgba(253, 224, 71, 0.35)';
      ctx.lineWidth = 1;
      ctx.strokeRect(TABLE_LEFT - 15, TABLE_TOP - 17, TABLE_RIGHT - TABLE_LEFT + 30, TABLE_BOTTOM - TABLE_TOP + 34);

      // Brass Corner Rivet Studs
      ctx.fillStyle = '#fbbf24';
      [
        [TABLE_LEFT - 18, TABLE_TOP - 19],
        [TABLE_RIGHT + 18, TABLE_TOP - 19],
        [TABLE_LEFT - 18, TABLE_BOTTOM + 19],
        [TABLE_RIGHT + 18, TABLE_BOTTOM + 19]
      ].forEach(([rx, ry]) => {
        ctx.beginPath();
        ctx.arc(rx, ry, 4.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fef08a';
        ctx.beginPath();
        ctx.arc(rx - 1.2, ry - 1.2, 1.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fbbf24';
      });

      // Real 3D Faceted Craps Diamond Rubber Pyramid Bumpers on Back Wall
      ctx.fillStyle = '#0b1120';
      ctx.fillRect(TABLE_LEFT - 8, TABLE_TOP - 12, TABLE_RIGHT - TABLE_LEFT + 16, 13);

      const pyrW = 12;
      for (let px = TABLE_LEFT - 8; px < TABLE_RIGHT + 8; px += pyrW) {
        // Left lit facet
        ctx.fillStyle = '#ef4444';
        ctx.beginPath();
        ctx.moveTo(px, TABLE_TOP - 12);
        ctx.lineTo(px + pyrW / 2, TABLE_TOP + 1);
        ctx.lineTo(px + pyrW / 2, TABLE_TOP - 12);
        ctx.closePath();
        ctx.fill();
        // Right shaded facet
        ctx.fillStyle = '#991b1b';
        ctx.beginPath();
        ctx.moveTo(px + pyrW / 2, TABLE_TOP - 12);
        ctx.lineTo(px + pyrW / 2, TABLE_TOP + 1);
        ctx.lineTo(px + pyrW, TABLE_TOP - 12);
        ctx.closePath();
        ctx.fill();
      }

      // Craps Table Markings (Gold Silkscreen Lines + Decorative Center Arc)
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.24)';
      ctx.lineWidth = 1.6;
      ctx.strokeRect(TABLE_LEFT + 14, TABLE_TOP + 18, TABLE_RIGHT - TABLE_LEFT - 28, TABLE_BOTTOM - TABLE_TOP - 36);
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.14)';
      ctx.lineWidth = 1;
      ctx.strokeRect(TABLE_LEFT + 20, TABLE_TOP + 24, TABLE_RIGHT - TABLE_LEFT - 40, TABLE_BOTTOM - TABLE_TOP - 48);

      // Center Chandelier Glow Ring
      const spotGrad = ctx.createRadialGradient(W / 2, 195, 18, W / 2, 195, 150);
      spotGrad.addColorStop(0, 'rgba(254, 240, 138, 0.14)');
      spotGrad.addColorStop(1, 'rgba(254, 240, 138, 0)');
      ctx.fillStyle = spotGrad;
      ctx.beginPath();
      ctx.arc(W / 2, 195, 150, 0, Math.PI * 2);
      ctx.fill();

      // Floating VIP Casino Gold Dust Shimmer
      const luxT = performance.now() * 0.001;
      for (let g = 0; g < 14; g++) {
        const gx = TABLE_LEFT + 28 + ((g * 67 + Math.sin(luxT * 0.9 + g) * 24) % (TABLE_RIGHT - TABLE_LEFT - 56));
        const gy = TABLE_TOP + 28 + ((g * 43 + luxT * 14 + Math.cos(luxT + g) * 16) % (TABLE_BOTTOM - TABLE_TOP - 56));
        ctx.fillStyle = `rgba(254, 240, 138, ${0.14 + 0.14 * Math.sin(luxT * 3 + g)})`;
        ctx.beginPath();
        ctx.arc(gx, gy, 1.8, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.fillStyle = 'rgba(251, 191, 36, 0.42)';
      ctx.font = '900 12px "Outfit", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('★ HIGH ROLLER LUCKY DICE ★', W / 2, TABLE_TOP + 42);

      ctx.fillStyle = 'rgba(251, 191, 36, 0.16)';
      ctx.font = '700 10px "Outfit", sans-serif';
      ctx.fillText('MATCH ALL YOUR NUMBERS FIRST TO WIN', W / 2, TABLE_BOTTOM - 28);

      // Dedicated Symmetrical Felt Landing Pedestals (Golden Rings on Table)
      const activeCount = diceCountRef.current;
      const homes = getHomePositions(activeCount);
      const myTargets = latestGameStateRef.current?.guesses?.[playerUid] || [];
      const oppTargets = latestGameStateRef.current?.guesses?.[oppUidRef.current] || [];

      homes.forEach((home, idx) => {
        ctx.save();
        const die = diceRef.current[idx];
        const isMatchedPlayer = die?.isSettled && myTargets[idx] === die.targetValue;
        const isMatchedBot = die?.isSettled && oppTargets[idx] === die.targetValue;

        // Glow ring if matched upon settling
        if (isMatchedPlayer) {
          const ringPulse = 36 + Math.sin(luxT * 6 + idx) * 3.5;
          const halo = ctx.createRadialGradient(home.x, home.y + 12, 8, home.x, home.y + 12, 46);
          halo.addColorStop(0, 'rgba(16, 185, 129, 0.32)');
          halo.addColorStop(1, 'rgba(16, 185, 129, 0)');
          ctx.fillStyle = halo;
          ctx.beginPath();
          ctx.arc(home.x, home.y + 12, 46, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = 'rgba(16, 185, 129, 0.85)';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(home.x, home.y + 12, ringPulse, 0, Math.PI * 2);
          ctx.stroke();
        } else if (isMatchedBot) {
          const ringPulse = 36 + Math.sin(luxT * 6 + idx) * 3;
          ctx.strokeStyle = 'rgba(6, 182, 212, 0.78)';
          ctx.lineWidth = 2.8;
          ctx.beginPath();
          ctx.arc(home.x, home.y + 12, ringPulse, 0, Math.PI * 2);
          ctx.stroke();
        } else {
          ctx.strokeStyle = 'rgba(245, 158, 11, 0.25)';
          ctx.lineWidth = 1.5;
          ctx.setLineDash([4, 3]);
          ctx.beginPath();
          ctx.arc(home.x, home.y + 12, 34, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
        }

        ctx.fillStyle = isMatchedPlayer
          ? '#10b981'
          : isMatchedBot
          ? '#06b6d4'
          : 'rgba(245, 158, 11, 0.72)';
        ctx.font = '800 11px "Outfit", sans-serif';
        ctx.fillText(
          isMatchedPlayer ? '★ MATCH! ★' : isMatchedBot ? 'RIVAL MATCH' : `DIE #${idx + 1}`,
          home.x,
          home.y + 68
        );
        ctx.restore();
      });

      // 2. Render TRUE 3D Isometric Acrylic Casino Dice
      // Sort dice by screen depth (Y) so foreground dice render cleanly in front of background dice
      const sortedDice = [...diceRef.current].sort((a, b) => a.y - b.y);

      sortedDice.forEach((die) => {
        const s = die.size / 2;
        const zAlt = Math.max(0, die.z);

        // A. Dynamic Ground Shadow on Felt
        ctx.save();
        const shadowScale = Math.max(0.35, 1 - zAlt / 280);
        const shadowAlpha = Math.max(0.12, 0.62 * shadowScale);
        ctx.fillStyle = `rgba(0, 0, 0, ${shadowAlpha})`;
        ctx.beginPath();
        ctx.ellipse(
          die.x,
          die.y + 14 + zAlt * 0.05,
          die.size * 0.72 * shadowScale,
          die.size * 0.36 * shadowScale,
          0,
          0,
          Math.PI * 2
        );
        ctx.fill();
        ctx.restore();

        // B. 3D Isometric Faces
        const mat = mat3FromEuler(die.rotX, die.rotY, die.rotZ);

        // 6 Cube Faces (Local 3D vertices, normals, and pip axes)
        const cubeFaces = [
          {
            val: 1,
            norm: [0, 0, 1],
            u: [1, 0, 0],
            v: [0, 1, 0],
            verts: [[-s, -s, s], [s, -s, s], [s, s, s], [-s, s, s]]
          },
          {
            val: 6,
            norm: [0, 0, -1],
            u: [-1, 0, 0],
            v: [0, 1, 0],
            verts: [[s, -s, -s], [-s, -s, -s], [-s, s, -s], [s, s, -s]]
          },
          {
            val: 2,
            norm: [0, 1, 0],
            u: [1, 0, 0],
            v: [0, 0, -1],
            verts: [[-s, s, s], [s, s, s], [s, s, -s], [-s, s, -s]]
          },
          {
            val: 5,
            norm: [0, -1, 0],
            u: [-1, 0, 0],
            v: [0, 0, -1],
            verts: [[s, -s, s], [-s, -s, s], [-s, -s, -s], [s, -s, -s]]
          },
          {
            val: 3,
            norm: [1, 0, 0],
            u: [0, 1, 0],
            v: [0, 0, -1],
            verts: [[s, -s, s], [s, s, s], [s, s, -s], [s, -s, -s]]
          },
          {
            val: 4,
            norm: [-1, 0, 0],
            u: [0, -1, 0],
            v: [0, 0, -1],
            verts: [[-s, s, s], [-s, -s, s], [-s, -s, -s], [-s, s, -s]]
          }
        ];

        // Transform faces and filter visible (camera facing)
        const visibleFaces = cubeFaces
          .map((f) => {
            const wn = mat3Transform(mat, f.norm[0], f.norm[1], f.norm[2]);
            const cn = projectIso(wn[0], wn[1], wn[2]);

            // Transform 4 vertices
            const screenVerts = f.verts.map((v) => {
              const rotV = mat3Transform(mat, v[0], v[1], v[2]);
              const projV = projectIso(rotV[0], rotV[1], rotV[2]);
              return {
                x: die.x + projV.sx,
                y: die.y - zAlt + projV.sy,
                z: projV.sz
              };
            });

            const avgZ = (screenVerts[0].z + screenVerts[1].z + screenVerts[2].z + screenVerts[3].z) / 4;

            return {
              ...f,
              worldNorm: wn,
              camNorm: cn,
              screenVerts,
              avgZ,
              isVisible: cn.sz > 0.05
            };
          })
          .filter((f) => f.isVisible)
          .sort((a, b) => a.avgZ - b.avgZ);

        // Render each visible 3D acrylic face with authentic casino lighting
        visibleFaces.forEach((f) => {
          const v = f.screenVerts;

          // Directional lighting from top-left chandelier
          const lightDir = [-0.25, -0.45, 0.85];
          const dot = f.worldNorm[0] * lightDir[0] + f.worldNorm[1] * lightDir[1] + f.worldNorm[2] * lightDir[2];
          const shade = Math.max(0.48, Math.min(1.0, 0.74 + dot * 0.38));

          // Base acrylic gemstone color
          let baseHex = '#e11d48'; // High Roller Ruby
          if (die.colorType === 'sapphire') baseHex = '#2563eb';
          else if (die.colorType === 'amber') baseHex = '#d97706';
          else if (die.colorType === 'emerald') baseHex = '#059669';
          else if (die.colorType === 'amethyst') baseHex = '#9333ea';

          ctx.save();
          ctx.beginPath();
          ctx.moveTo(v[0].x, v[0].y);
          ctx.lineTo(v[1].x, v[1].y);
          ctx.lineTo(v[2].x, v[2].y);
          ctx.lineTo(v[3].x, v[3].y);
          ctx.closePath();

          // Acrylic gradient
          const faceGrad = ctx.createLinearGradient(v[0].x, v[0].y, v[2].x, v[2].y);
          faceGrad.addColorStop(0, adjustBrightness(baseHex, shade * 1.18));
          faceGrad.addColorStop(1, adjustBrightness(baseHex, shade * 0.85));
          ctx.fillStyle = faceGrad;
          ctx.fill();

          // Bevelled specular silver rim
          ctx.strokeStyle = `rgba(255, 255, 255, ${0.48 * shade})`;
          ctx.lineWidth = 1.8;
          ctx.lineJoin = 'round';
          ctx.stroke();

          // Specular Glare on top-facing surfaces
          if (f.worldNorm[2] > 0.5) {
            const glareGrad = ctx.createLinearGradient(v[0].x, v[0].y, v[1].x, v[3].y);
            glareGrad.addColorStop(0, 'rgba(255, 255, 255, 0.28)');
            glareGrad.addColorStop(0.5, 'rgba(255, 255, 255, 0.08)');
            glareGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
            ctx.fillStyle = glareGrad;
            ctx.fill();
          }
          ctx.restore();

          // Inset Porcelain White & Gold Casino Pips
          const pips = getPipCoords(f.val);
          pips.forEach(([pu, pv]) => {
            const px = f.u[0] * (pu * s * 0.55) + f.v[0] * (pv * s * 0.55) + f.norm[0] * s * 1.02;
            const py = f.u[1] * (pu * s * 0.55) + f.v[1] * (pv * s * 0.55) + f.norm[1] * s * 1.02;
            const pz = f.u[2] * (pu * s * 0.55) + f.v[2] * (pv * s * 0.55) + f.norm[2] * s * 1.02;

            const rotP = mat3Transform(mat, px, py, pz);
            const projP = projectIso(rotP[0], rotP[1], rotP[2]);

            const pipX = die.x + projP.sx;
            const pipY = die.y - zAlt + projP.sy;
            const pipR = Math.max(2.4, (s / 7.2) * shade);

            ctx.save();
            // Dark inset shadow ring
            ctx.beginPath();
            ctx.arc(pipX, pipY, pipR + 0.6, 0, Math.PI * 2);
            ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
            ctx.fill();

            // Pip body
            ctx.beginPath();
            ctx.arc(pipX, pipY, pipR, 0, Math.PI * 2);
            if (f.val === 1 && die.colorType === 'ruby') {
              ctx.fillStyle = '#fbbf24'; // Vegas Golden Ace pip!
            } else {
              ctx.fillStyle = '#ffffff';
            }
            ctx.fill();

            // Specular pip highlight
            ctx.beginPath();
            ctx.arc(pipX - pipR * 0.3, pipY - pipR * 0.3, pipR * 0.35, 0, Math.PI * 2);
            ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
            ctx.fill();
            ctx.restore();
          });
        });

        // Pedestal label is rendered cleanly below the pedestal ring so it never overlaps the 3D cube!
      });

      ctx.restore();
      juice.renderParticles(canvasMgr.ctx, canvasMgr.width / W);
      juice.renderFlash(canvasMgr.ctx, canvasMgr.width, canvasMgr.height);
    };

    const loop = new GameLoop({ update, render });
    loop.start();

    return () => {
      loop.stop();
      canvasMgr.destroy();
    };
  }, []);

  // Handlers
  const handleSelectDiceCount = (cnt: number) => {
    if (isRolling || cnt === diceCount) return;
    soundService.playCountdown(1);
    setSelectedDieIdx(0);
    onDispatchActionRef.current('LUCKY_DICE_SET_COUNT', { diceCount: cnt });
  };

  const handleSetDieNumber = (dieIndex: number, num: number) => {
    if (isRolling || myCleared[dieIndex]) return;
    soundService.playImpact(0.8);
    onDispatchActionRef.current('LUCKY_DICE_CHANGE_BET', { dieIndex, newBet: num });

    // Preview rotation on 3D die
    const die = diceRef.current[dieIndex];
    if (die) {
      die.targetValue = num;
      const targetAngle = FACE_ALIGNMENTS[num] || [0, 0, 0];
      die.rotX = targetAngle[0];
      die.rotY = targetAngle[1];
      die.rotZ = targetAngle[2];
    }

    // Move focus to next uncleared die for effortless setup
    for (let step = 1; step < diceCount; step++) {
      const candidate = (dieIndex + step) % diceCount;
      if (!myCleared[candidate]) {
        setSelectedDieIdx(candidate);
        break;
      }
    }
  };

  const handleRandomizeAllBets = () => {
    if (isRolling) return;
    soundService.playCountdown(1);
    for (let i = 0; i < diceCount; i++) {
      if (myCleared[i]) continue;
      const rand = Math.floor(Math.random() * 6) + 1;
      onDispatchActionRef.current('LUCKY_DICE_CHANGE_BET', { dieIndex: i, newBet: rand });

      const die = diceRef.current[i];
      if (die) {
        die.targetValue = rand;
        const targetAngle = FACE_ALIGNMENTS[rand] || [0, 0, 0];
        die.rotX = targetAngle[0];
        die.rotY = targetAngle[1];
        die.rotZ = targetAngle[2];
      }
    }
  };

  const handleRollDice = () => {
    if (isRolling || gameState?.phase !== 'rolling' || gameState.currentTurn !== playerUid) return;
    onDispatchActionRef.current('LUCKY_DICE_ROLL', { actingUid: playerUid });
  };

  const myGuesses = gameState?.guesses?.[playerUid] || Array.from({ length: diceCount }, (_, i) => ((i * 2 + 1) % 6) + 1);
  const myCleared = displayedCleared[playerUid] || new Array(diceCount).fill(false);
  const oppGuesses = gameState?.guesses?.[oppUid] || Array.from({ length: diceCount }, (_, i) => ((i * 2 + 2) % 6) + 1);
  const oppCleared = displayedCleared[oppUid] || new Array(diceCount).fill(false);

  const activeDieIdx =
    selectedDieIdx < diceCount && !myCleared[selectedDieIdx]
      ? selectedDieIdx
      : Math.max(0, myCleared.findIndex((c) => !c));

  const isMyTurn = gameState?.currentTurn === playerUid;

  return (
    <div className="w-full max-w-6xl mx-auto flex flex-col lg:flex-row items-center lg:items-stretch justify-center select-none gap-4 lg:gap-6 px-1 sm:px-2">
      {/* LEFT / MAIN STAGE: HUGE 3D Vegas Casino Felt Table */}
      <div className="flex flex-col items-center justify-center gap-2.5 flex-1 w-full">
        <div
          className="w-full rounded-2xl sm:rounded-3xl overflow-hidden shadow-[0_24px_65px_rgba(0,0,0,0.85)] border-2 sm:border-4 border-amber-900/80 relative bg-[#01120b] mx-auto"
          style={{ width: 'min(100%, calc(72dvh * 460 / 380), 660px)', aspectRatio: '460 / 380' }}
        >
          <canvas ref={canvasRef} className="w-full h-full block select-none" />
        </div>

        {/* Roll Result Pill — cleanly positioned below table rim */}
        {rollAnnouncement && (
          <div
            className={`px-5 py-2 rounded-full text-xs sm:text-sm font-bold shadow-lg whitespace-nowrap border transition-all ${
              isRolling
                ? 'bg-slate-900 border-amber-400/50 text-amber-300 animate-pulse'
                : 'bg-amber-950/95 border-amber-400/80 text-amber-200'
            }`}
          >
            {rollAnnouncement}
          </div>
        )}
      </div>

      {/* RIGHT / MOBILE BOTTOM: Sleek Casino Control Deck */}
      <div className="w-full max-w-md lg:max-w-[360px] lg:w-[360px] flex flex-col justify-center gap-3 shrink-0">
        {/* 1. Turn Status + Dice Count */}
        <div className="w-full flex flex-wrap items-center justify-between gap-2 console-bezel rounded-2xl px-3.5 py-2.5">
          <div className="flex items-center gap-2">
            <Dices className={`w-4 h-4 ${isMyTurn ? 'text-amber-400' : 'text-cyan-400'}`} />
            <span className={`font-black font-['Outfit'] text-sm ${isMyTurn ? 'text-amber-300' : 'text-cyan-300'}`}>
              {isMyTurn ? 'Your Turn to Roll' : `${oppNickname}'s Turn`}
            </span>
          </div>

          <div className="flex items-center gap-1">
            <span className="text-xs font-semibold text-slate-300 mr-1">Dice:</span>
            {[1, 2, 3, 4, 5].map((cnt) => (
              <button
                key={cnt}
                onClick={() => handleSelectDiceCount(cnt)}
                disabled={isRolling}
                title={`Play with ${cnt} ${cnt === 1 ? 'die' : 'dice'}`}
                className={`w-7 h-7 rounded-lg font-black font-['Outfit'] text-xs flex items-center justify-center transition cursor-pointer ${
                  diceCount === cnt
                    ? 'bg-amber-400 text-slate-950 shadow'
                    : 'bg-slate-800 text-slate-300 hover:bg-slate-700 border border-slate-700'
                } ${isRolling ? 'opacity-40 cursor-not-allowed' : 'active:scale-95'}`}
              >
                {cnt}
              </button>
            ))}
          </div>
        </div>

        {/* 2. Opponent's Numbers */}
        <div className="w-full console-bezel rounded-2xl px-3.5 py-2.5 flex items-center justify-between gap-2">
          <span className="text-xs font-bold text-cyan-400">
            {oppNickname} ({oppCleared.filter(Boolean).length}/{diceCount}):
          </span>
          <div className="flex items-center gap-1.5 flex-wrap justify-end">
            {Array.from({ length: diceCount }).map((_, idx) => (
              <div
                key={idx}
                className={`px-2 py-0.5 rounded-lg border flex items-center gap-1 font-mono text-xs ${
                  oppCleared[idx]
                    ? 'bg-emerald-950 border-emerald-400 text-emerald-300'
                    : 'bg-slate-900 border-slate-700 text-slate-300'
                }`}
              >
                <span className="text-[10px] text-slate-400">#{idx + 1}</span>
                <span className="font-black text-cyan-300">{oppGuesses[idx]}</span>
                {oppCleared[idx] && <CheckCircle2 className="w-3 h-3 text-emerald-400 stroke-[3]" />}
              </div>
            ))}
          </div>
        </div>

        {/* 3. Your Numbers & Direct 1-6 Number Picker */}
        <div className="w-full console-bezel border border-amber-500/35 rounded-2xl p-3.5 flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold text-amber-300">
              Your Numbers ({myCleared.filter(Boolean).length}/{diceCount}):
            </span>
            <button
              onClick={handleRandomizeAllBets}
              disabled={isRolling}
              className="px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-700 hover:border-amber-400 text-xs font-semibold text-cyan-300 hover:text-white flex items-center gap-1.5 active:scale-95 transition cursor-pointer"
              title="Pick random numbers"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Random</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {Array.from({ length: diceCount }).map((_, idx) => {
              const isCleared = Boolean(myCleared[idx]);
              const isSelected = !isCleared && idx === activeDieIdx;
              return (
                <button
                  key={idx}
                  onClick={() => !isCleared && setSelectedDieIdx(idx)}
                  disabled={isRolling || isCleared}
                  className={`px-2.5 py-1.5 rounded-xl border-2 flex items-center gap-1.5 font-['Outfit'] transition cursor-pointer ${
                    isCleared
                      ? 'bg-emerald-950 border-emerald-400 text-emerald-300'
                      : isSelected
                      ? 'bg-amber-500/20 border-amber-400 text-white shadow-md shadow-amber-500/20 scale-105'
                      : 'bg-slate-900 border-slate-700 text-slate-200 hover:border-amber-400/60'
                  }`}
                >
                  <span className="text-[10px] font-bold text-slate-400">#{idx + 1}</span>
                  <span className="text-base font-black text-amber-300">{myGuesses[idx]}</span>
                  {isCleared && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 stroke-[3]" />}
                </button>
              );
            })}
          </div>

          {!myCleared.every(Boolean) && (
            <div className="flex flex-col gap-1.5 pt-2 border-t border-white/10">
              <span className="text-xs font-semibold text-slate-300">
                Set Die #{activeDieIdx + 1}:
              </span>
              <div className="grid grid-cols-6 gap-1.5">
                {[1, 2, 3, 4, 5, 6].map((num) => {
                  const chosen = myGuesses[activeDieIdx] === num;
                  return (
                    <button
                      key={num}
                      onClick={() => handleSetDieNumber(activeDieIdx, num)}
                      disabled={isRolling}
                      className={`h-10 rounded-xl font-['Outfit'] font-black text-sm transition cursor-pointer ${
                        chosen
                          ? 'bg-amber-400 text-slate-950 shadow-md shadow-amber-500/30'
                          : 'bg-slate-800 hover:bg-slate-700 text-white border border-slate-700'
                      } ${isRolling ? 'opacity-40 cursor-not-allowed' : 'active:scale-95'}`}
                    >
                      {num}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* 4. Big Unmistakable Roll Button */}
        <div>
          {isRolling ? (
            <div className="w-full h-14 rounded-2xl bg-amber-500/20 border-2 border-amber-400/60 flex items-center justify-center gap-2.5 text-amber-300 font-['Outfit'] font-bold text-base animate-pulse">
              <RefreshCw className="w-5 h-5 animate-spin text-amber-400" />
              <span>Rolling dice...</span>
            </div>
          ) : isMyTurn ? (
            <button
              onClick={handleRollDice}
              className="w-full h-14 rounded-2xl btn-arcade btn-arcade-amber text-slate-950 font-black font-['Outfit'] text-lg flex items-center justify-center gap-2.5 shadow-xl cursor-pointer"
            >
              <Dices className="w-6 h-6" />
              <span>Roll Dice</span>
            </button>
          ) : (
            <div className="w-full h-14 rounded-2xl bg-slate-900/90 border border-slate-700 flex items-center justify-center gap-2 text-cyan-300 font-['Outfit'] text-sm font-bold">
              <RefreshCw className="w-4 h-4 animate-spin text-cyan-400" />
              <span>{isBotPlaying ? 'Computer is rolling...' : `Waiting for ${oppNickname}...`}</span>
            </div>
          )}
        </div>

        {/* 5. Round Winner Banner */}
        {!isRolling && displayedWinner && (
          <div className="w-full p-3.5 rounded-2xl bg-gradient-to-r from-amber-600 via-yellow-500 to-amber-600 border-2 border-amber-300 text-slate-950 flex flex-col items-center justify-center gap-1 shadow-2xl text-center">
            <Trophy className="w-7 h-7 text-slate-950 animate-bounce" />
            <h3 className="text-lg font-black font-['Outfit']">
              {displayedWinner === playerUid
                ? 'You Won This Round!'
                : `${oppNickname} Won This Round!`}
            </h3>
            <p className="text-xs font-bold text-slate-900">
              All numbers matched! Next round starting...
            </p>
          </div>
        )}
      </div>
    </div>
  );
};
