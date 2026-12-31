import React, { useEffect, useRef, useState } from 'react';
import type { NeonCheckersState } from '../../types/game';
import type { AuthoritativeRoomState } from '../../types/room';
import { getLegalCheckersMoves } from '../../engine/neonCheckersEngine';
import { CanvasManager, GameLoop, JuiceEngine } from '../../engine/core';
import { soundService } from '../../services/sound';

interface NeonCheckersViewProps {
  room: AuthoritativeRoomState<NeonCheckersState>;
  playerUid: string;
  onDispatchAction: (type: string, payload: any) => void;
}

const COL_LABELS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];

interface HopAnim {
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  color: 'amber' | 'cyan';
  king: boolean;
  progress: number;
  toCell: number;
  captured: number | null;
  wasPromoted: boolean;
}

export const NeonCheckersView: React.FC<NeonCheckersViewProps> = ({
  room,
  playerUid,
  onDispatchAction
}) => {
  const gameState = room.gameState;
  const players = Object.values(room.players);
  const opponent = players.find((p) => p.uid !== playerUid);

  const isMyTurn = gameState?.currentTurn === playerUid && !gameState?.isGameOver;
  const isP1Local = playerUid === gameState?.p1Uid;
  const myColor = gameState?.colors?.[playerUid] || (isP1Local ? 'amber' : 'cyan');

  const { moves: legalMoves, isForcedCapture } = getLegalCheckersMoves(
    gameState?.board || [],
    playerUid,
    gameState?.p1Uid || playerUid,
    gameState?.mustContinueFrom ?? null
  );

  const [selectedFrom, setSelectedFrom] = useState<number | null>(gameState?.mustContinueFrom ?? null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const juiceRef = useRef(new JuiceEngine(320));
  const hopAnimRef = useRef<HopAnim | null>(null);
  const hoveredCellRef = useRef<number | null>(null);
  const prevMoveTsRef = useRef<number>(gameState?.lastMove?.ts || 0);
  const crownBurstRef = useRef<{ x: number; y: number; life: number } | null>(null);

  const gameStateRef = useRef(gameState);
  gameStateRef.current = gameState;
  const selectedFromRef = useRef<number | null>(selectedFrom);
  selectedFromRef.current = selectedFrom;
  const legalMovesRef = useRef(legalMoves);
  legalMovesRef.current = legalMoves;
  const playerUidRef = useRef(playerUid);
  playerUidRef.current = playerUid;
  const isMyTurnRef = useRef(isMyTurn);
  isMyTurnRef.current = isMyTurn;
  const isP1LocalRef = useRef(isP1Local);
  isP1LocalRef.current = isP1Local;
  const onDispatchRef = useRef(onDispatchAction);
  onDispatchRef.current = onDispatchAction;

  const W = 540;
  const H = 540;
  const PAD = 34;
  const AREA = 472;
  const CELL = AREA / 8;

  // Auto-select forced multi-jump piece cleanly
  useEffect(() => {
    if (isMyTurn && gameState?.mustContinueFrom !== null && gameState?.mustContinueFrom !== undefined) {
      setSelectedFrom(gameState.mustContinueFrom);
    } else if (!isMyTurn) {
      setSelectedFrom(null);
    }
  }, [isMyTurn, gameState?.mustContinueFrom]);

  // Animate piece arc hop, capture explosions & king promotion blast
  useEffect(() => {
    const lm = gameState?.lastMove;
    if (lm && lm.ts > prevMoveTsRef.current) {
      prevMoveTsRef.current = lm.ts;
      const toViewRow = (r: number) => (isP1Local ? r : 7 - r);
      const toViewCol = (c: number) => (isP1Local ? c : 7 - c);

      const fR = toViewRow(Math.floor(lm.from / 8));
      const fC = toViewCol(lm.from % 8);
      const tR = toViewRow(Math.floor(lm.to / 8));
      const tC = toViewCol(lm.to % 8);

      const fX = PAD + fC * CELL + CELL / 2;
      const fY = PAD + fR * CELL + CELL / 2;
      const tX = PAD + tC * CELL + CELL / 2;
      const tY = PAD + tR * CELL + CELL / 2;

      const movedPiece = gameState.board[lm.to];
      const movedColor = movedPiece ? gameState.colors?.[movedPiece.owner] || 'amber' : 'amber';
      const destRow = Math.floor(lm.to / 8);
      const wasPromoted = Boolean(
        movedPiece?.king &&
          ((movedPiece.owner === gameState.p1Uid && destRow === 0 && Math.floor(lm.from / 8) !== 0) ||
            (movedPiece.owner === gameState.p2Uid && destRow === 7 && Math.floor(lm.from / 8) !== 7))
      );

      hopAnimRef.current = {
        fromX: fX,
        fromY: fY,
        toX: tX,
        toY: tY,
        color: movedColor,
        king: Boolean(movedPiece?.king),
        progress: 0,
        toCell: lm.to,
        captured: lm.captured,
        wasPromoted
      };

      const juice = juiceRef.current;
      if (lm.captured !== null) {
        const capR = toViewRow(Math.floor(lm.captured / 8));
        const capC = toViewCol(lm.captured % 8);
        const cx = PAD + capC * CELL + CELL / 2;
        const cy = PAD + capR * CELL + CELL / 2;
        juice.addTrauma(0.42);
        juice.pulseZoom(1.045);
        juice.emitFireball(cx, cy, 1.05);
        juice.emitRing(cx, cy, 44, movedColor === 'amber' ? '#fbbf24' : '#22d3ee', 3);
        juice.emitDebris(cx, cy, 16, movedColor === 'amber' ? '#22d3ee' : '#fbbf24', '#0f172a', 230, 280);
        juice.emitFloatingText(cx, cy - 14, 'CAPTURE!', '#fde047', 18, '#0f172a', 0.9);
        soundService.playImpact(1.35);
      } else {
        soundService.playMove();
      }

      if (wasPromoted) {
        crownBurstRef.current = { x: tX, y: tY, life: 1.0 };
        juice.addTrauma(0.32);
        juice.triggerFlash('#fde047', 0.22);
        juice.emitSparks(tX, tY, 22, '#fef08a', '#f59e0b', 5);
        juice.emitFloatingText(tX, tY - 22, 'CROWNED KING! ♛', '#fef08a', 20, '#78350f', 1.15);
        soundService.playGoal();
      }
    }
  }, [gameState?.lastMove, gameState?.board, gameState?.colors, gameState?.p1Uid, gameState?.p2Uid, isP1Local, CELL]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const cm = new CanvasManager(canvas);
    let clock = 0;

    const toBoardIdx = (viewR: number, viewC: number): number => {
      const r = isP1LocalRef.current ? viewR : 7 - viewR;
      const c = isP1LocalRef.current ? viewC : 7 - viewC;
      return r * 8 + c;
    };

    const getCellFromPointer = (e: PointerEvent): number | null => {
      const rect = canvas.getBoundingClientRect();
      const x = ((e.clientX - rect.left) / rect.width) * W;
      const y = ((e.clientY - rect.top) / rect.height) * H;
      const vc = Math.floor((x - PAD) / CELL);
      const vr = Math.floor((y - PAD) / CELL);
      if (vr < 0 || vr >= 8 || vc < 0 || vc >= 8) return null;
      return toBoardIdx(vr, vc);
    };

    const handleMove = (e: PointerEvent) => {
      hoveredCellRef.current = getCellFromPointer(e);
    };
    const handleLeave = () => {
      hoveredCellRef.current = null;
    };
    const handleDown = (e: PointerEvent) => {
      if (!isMyTurnRef.current) return;
      const idx = getCellFromPointer(e);
      if (idx === null) return;

      const moves = legalMovesRef.current;
      const curSel = selectedFromRef.current;

      if (curSel !== null) {
        const matchedMove = moves.find((m) => m.from === curSel && m.to === idx);
        if (matchedMove) {
          setSelectedFrom(null);
          onDispatchRef.current('CHECKERS_MOVE', { fromIdx: curSel, toIdx: idx });
          return;
        }
      }

      if (moves.some((m) => m.from === idx)) {
        soundService.playClick();
        setSelectedFrom(idx);
      } else {
        setSelectedFrom(null);
      }
    };

    canvas.addEventListener('pointermove', handleMove);
    canvas.addEventListener('pointerleave', handleLeave);
    canvas.addEventListener('pointerdown', handleDown);

    // Milled Tournament Metallic Checker Disc Renderer (Amber Gold vs Cyber Titanium Cyan)
    const drawMilledChecker = (
      ctx: CanvasRenderingContext2D,
      cx: number,
      cy: number,
      r: number,
      color: 'amber' | 'cyan',
      king: boolean,
      scale: number = 1,
      lifted: boolean = false,
      selectableGlow: boolean = false
    ) => {
      ctx.save();
      ctx.translate(cx, cy - (lifted ? 4 : 0));
      ctx.scale(scale, scale);

      const isAmber = color === 'amber';
      const glowHex = isAmber ? '#f59e0b' : '#22d3ee';

      // Active Hover / Selectable Neon Under-Glow
      if (selectableGlow || lifted) {
        ctx.save();
        ctx.fillStyle = isAmber ? 'rgba(251, 191, 36, 0.24)' : 'rgba(34, 211, 238, 0.24)';
        ctx.shadowColor = glowHex;
        ctx.shadowBlur = lifted ? 18 : 10;
        ctx.beginPath();
        ctx.arc(0, 2, r + (lifted ? 5 : 3), 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Ground Contact Shadow
      ctx.fillStyle = 'rgba(0, 0, 0, 0.72)';
      ctx.beginPath();
      ctx.arc(0, lifted ? 9.5 : 5.5, r * 1.02, 0, Math.PI * 2);
      ctx.fill();

      // Draw 2nd bottom disc thickness when Kinged (Stacked 3D Crowned Piece!)
      const tiers = king ? 2 : 1;
      for (let tier = 0; tier < tiers; tier++) {
        const yOff = -tier * 4.5;

        // 3D Extruded Milled Side Wall
        const sideGrad = ctx.createLinearGradient(-r, yOff, r, yOff + 4);
        if (isAmber) {
          sideGrad.addColorStop(0, '#78350f');
          sideGrad.addColorStop(0.5, '#d97706');
          sideGrad.addColorStop(1, '#451a03');
        } else {
          sideGrad.addColorStop(0, '#083344');
          sideGrad.addColorStop(0.5, '#0891b2');
          sideGrad.addColorStop(1, '#042f2e');
        }
        ctx.fillStyle = sideGrad;
        ctx.beginPath();
        ctx.arc(0, yOff + 3.2, r, 0, Math.PI * 2);
        ctx.fill();

        // Main Top Disc Face (Brushed Radial Metal)
        const faceGrad = ctx.createRadialGradient(-r * 0.34, yOff - r * 0.38, r * 0.08, 0, yOff, r);
        if (isAmber) {
          faceGrad.addColorStop(0, '#fef9c3');
          faceGrad.addColorStop(0.35, '#fbbf24');
          faceGrad.addColorStop(0.75, '#d97706');
          faceGrad.addColorStop(1, '#78350f');
        } else {
          faceGrad.addColorStop(0, '#f0f9ff');
          faceGrad.addColorStop(0.35, '#38bdf8');
          faceGrad.addColorStop(0.75, '#0284c7');
          faceGrad.addColorStop(1, '#164e63');
        }
        ctx.fillStyle = faceGrad;
        ctx.beginPath();
        ctx.arc(0, yOff, r, 0, Math.PI * 2);
        ctx.fill();

        // Outer Neon Rim Highlight
        ctx.strokeStyle = isAmber ? 'rgba(254, 240, 138, 0.72)' : 'rgba(186, 230, 253, 0.78)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(0, yOff, r - 0.8, 0, Math.PI * 2);
        ctx.stroke();

        // 12 Tournament Poker-Chip Grip Notches on top tier
        if (tier === tiers - 1) {
          ctx.strokeStyle = isAmber ? 'rgba(120, 53, 15, 0.55)' : 'rgba(12, 74, 110, 0.55)';
          ctx.lineWidth = 2.1;
          for (let n = 0; n < 12; n++) {
            const a = (n * Math.PI * 2) / 12;
            ctx.beginPath();
            ctx.moveTo(Math.cos(a) * (r * 0.8), yOff + Math.sin(a) * (r * 0.8));
            ctx.lineTo(Math.cos(a) * (r * 0.96), yOff + Math.sin(a) * (r * 0.96));
            ctx.stroke();
          }

          // Sunken Recessed Inner Dish
          const dishGrad = ctx.createRadialGradient(r * 0.2, yOff + r * 0.2, r * 0.05, 0, yOff, r * 0.65);
          if (isAmber) {
            dishGrad.addColorStop(0, '#f59e0b');
            dishGrad.addColorStop(0.75, '#b45309');
            dishGrad.addColorStop(1, '#fef08a');
          } else {
            dishGrad.addColorStop(0, '#06b6d4');
            dishGrad.addColorStop(0.75, '#0e7490');
            dishGrad.addColorStop(1, '#bae6fd');
          }
          ctx.fillStyle = dishGrad;
          ctx.beginPath();
          ctx.arc(0, yOff, r * 0.64, 0, Math.PI * 2);
          ctx.fill();

          // Glossy Crisp Specular Crescent on Top-Left
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.arc(0, yOff, r * 0.56, Math.PI * 1.1, Math.PI * 1.65);
          ctx.stroke();
        }
      }

      // Holographic Floating King Crown Emblem
      if (king) {
        const crownY = -7 - Math.sin(clock * 4) * 1.5;
        ctx.save();
        ctx.translate(0, crownY);
        ctx.fillStyle = '#fef08a';
        ctx.strokeStyle = isAmber ? '#78350f' : '#082f49';
        ctx.lineWidth = 2.2;
        ctx.shadowColor = isAmber ? '#fde047' : '#67e8f9';
        ctx.shadowBlur = 12;

        // Sharp geometric esports crown vector
        ctx.beginPath();
        ctx.moveTo(-9, 5);
        ctx.lineTo(-10.5, -5);
        ctx.lineTo(-4.5, 0);
        ctx.lineTo(0, -8);
        ctx.lineTo(4.5, 0);
        ctx.lineTo(10.5, -5);
        ctx.lineTo(9, 5);
        ctx.closePath();
        ctx.stroke();
        ctx.fill();
        ctx.restore();
      }

      ctx.restore();
    };

    const loop = new GameLoop({
      update: (dt) => {
        const cdt = Math.min(0.04, dt);
        clock += cdt;
        juiceRef.current.update(cdt);
        if (hopAnimRef.current) {
          hopAnimRef.current.progress += cdt * 5.0;
          if (hopAnimRef.current.progress >= 1) {
            hopAnimRef.current = null;
          }
        }
        if (crownBurstRef.current) {
          crownBurstRef.current.life -= cdt * 1.4;
          if (crownBurstRef.current.life <= 0) crownBurstRef.current = null;
        }
      },
      render: () => {
        const gs = gameStateRef.current;
        if (!gs) return;
        const ctx = cm.ctx;
        const scale = cm.width / W;
        const juice = juiceRef.current;

        ctx.save();
        ctx.scale(scale, scale);

        // Ambient Stadium Backdrop reflecting active turn
        const turnColor = gs.colors?.[gs.currentTurn] || 'amber';
        const bg = ctx.createRadialGradient(W / 2, H / 2, 24, W / 2, H / 2, 390);
        bg.addColorStop(0, turnColor === 'amber' ? '#24180d' : '#0b2231');
        bg.addColorStop(0.65, '#0b0e19');
        bg.addColorStop(1, '#04060d');
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, W, H);

        ctx.translate(juice.offsetX, juice.offsetY);
        ctx.translate(W / 2, H / 2);
        ctx.scale(juice.zoom, juice.zoom);
        ctx.translate(-W / 2, -H / 2);

        // Heavy Brushed Titanium & Brass Outer Chassis
        const frameGrad = ctx.createLinearGradient(PAD - 18, PAD - 18, PAD + AREA + 18, PAD + AREA + 18);
        frameGrad.addColorStop(0, '#332818');
        frameGrad.addColorStop(0.5, '#171c28');
        frameGrad.addColorStop(1, '#102430');
        ctx.fillStyle = frameGrad;
        ctx.beginPath();
        ctx.roundRect(PAD - 16, PAD - 16, AREA + 32, AREA + 32, 16);
        ctx.fill();

        // Rim Edge Lighting
        ctx.strokeStyle = turnColor === 'amber' ? 'rgba(251, 191, 36, 0.58)' : 'rgba(34, 211, 238, 0.58)';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.roundRect(PAD - 15, PAD - 15, AREA + 30, AREA + 30, 15);
        ctx.stroke();

        // Corner Brass Hex Bolts
        const bolts = [
          [PAD - 8, PAD - 8],
          [PAD + AREA + 8, PAD - 8],
          [PAD - 8, PAD + AREA + 8],
          [PAD + AREA + 8, PAD + AREA + 8]
        ];
        bolts.forEach(([bx, by]) => {
          ctx.fillStyle = '#fbbf24';
          ctx.beginPath();
          ctx.arc(bx, by, 3, 0, Math.PI * 2);
          ctx.fill();
        });

        // Engraved Metallic Coordinate Labels
        ctx.fillStyle = 'rgba(226, 232, 240, 0.72)';
        ctx.font = '800 10px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        for (let i = 0; i < 8; i++) {
          const colLabel = COL_LABELS[isP1LocalRef.current ? i : 7 - i];
          const rowLabel = String(isP1LocalRef.current ? 8 - i : i + 1);
          ctx.fillText(colLabel, PAD + i * CELL + CELL / 2, 11);
          ctx.fillText(rowLabel, 11, PAD + i * CELL + CELL / 2);
        }

        // Inner Recessed Board Bezel
        ctx.fillStyle = '#050811';
        ctx.fillRect(PAD - 3, PAD - 3, AREA + 6, AREA + 6);

        const curSel = selectedFromRef.current;
        const moves = legalMovesRef.current;
        const playableFromSet = new Set(moves.map((m) => m.from));
        const destMap = new Map(moves.filter((m) => m.from === curSel).map((m) => [m.to, m]));

        // 8x8 Luxury Brushed-Brass vs Obsidian Carbon Grid
        for (let vr = 0; vr < 8; vr++) {
          for (let vc = 0; vc < 8; vc++) {
            const bIdx = toBoardIdx(vr, vc);
            const br = Math.floor(bIdx / 8);
            const bc = bIdx % 8;
            const isDarkSquare = (br + bc) % 2 === 1;
            const x = PAD + vc * CELL;
            const y = PAD + vr * CELL;

            if (isDarkSquare) {
              // Deep Obsidian Carbon Playable Tile
              const sqGrad = ctx.createLinearGradient(x, y, x + CELL, y + CELL);
              sqGrad.addColorStop(0, '#0f1626');
              sqGrad.addColorStop(1, '#080c16');
              ctx.fillStyle = sqGrad;
              ctx.fillRect(x, y, CELL, CELL);

              // Subtle Neon Corner Ticks on Playable Dark Squares
              ctx.strokeStyle = 'rgba(56, 189, 248, 0.14)';
              ctx.lineWidth = 1;
              ctx.strokeRect(x + 2.5, y + 2.5, CELL - 5, CELL - 5);
            } else {
              // Brushed Gold-Titanium Light Square (matching Cover Art!)
              const lightGrad = ctx.createLinearGradient(x, y, x + CELL, y + CELL);
              lightGrad.addColorStop(0, '#473c2a');
              lightGrad.addColorStop(0.55, '#2b241b');
              lightGrad.addColorStop(1, '#1c1814');
              ctx.fillStyle = lightGrad;
              ctx.fillRect(x, y, CELL, CELL);

              // Crisp top-left metallic highlight edge
              ctx.strokeStyle = 'rgba(253, 224, 71, 0.18)';
              ctx.lineWidth = 1;
              ctx.beginPath();
              ctx.moveTo(x + 1, y + CELL - 1);
              ctx.lineTo(x + 1, y + 1);
              ctx.lineTo(x + CELL - 1, y + 1);
              ctx.stroke();
            }

            // Last Move Ghost Highlight
            if (gs.lastMove && (gs.lastMove.from === bIdx || gs.lastMove.to === bIdx)) {
              ctx.fillStyle = gs.lastMove.to === bIdx ? 'rgba(56, 189, 248, 0.14)' : 'rgba(148, 163, 184, 0.1)';
              ctx.fillRect(x, y, CELL, CELL);
            }

            // Selected / Ready Piece Highlight
            if (curSel === bIdx) {
              ctx.fillStyle = 'rgba(251, 191, 36, 0.24)';
              ctx.fillRect(x, y, CELL, CELL);
              ctx.strokeStyle = '#fde047';
              ctx.lineWidth = 2.6;
              ctx.strokeRect(x + 2, y + 2, CELL - 4, CELL - 4);
            } else if (isMyTurnRef.current && playableFromSet.has(bIdx) && curSel === null) {
              const pulseAlpha = 0.4 + Math.sin(clock * 5) * 0.2;
              ctx.strokeStyle =
                myColor === 'amber'
                  ? `rgba(251, 191, 36, ${pulseAlpha})`
                  : `rgba(34, 211, 238, ${pulseAlpha})`;
              ctx.lineWidth = 2;
              ctx.strokeRect(x + 3, y + 3, CELL - 6, CELL - 6);
            }

            // Hover Ring on Dark Squares
            if (isMyTurnRef.current && hoveredCellRef.current === bIdx && (playableFromSet.has(bIdx) || destMap.has(bIdx))) {
              ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
              ctx.lineWidth = 1.6;
              ctx.strokeRect(x + 1.5, y + 1.5, CELL - 3, CELL - 3);
            }

            // Destination Beacon (Step vs Jump Capture!)
            const destMove = destMap.get(bIdx);
            if (isMyTurnRef.current && destMove) {
              const isJump = destMove.capturedIdx !== null;
              const pulse = 13 + Math.sin(clock * 6.5) * 2.2;
              ctx.save();
              ctx.fillStyle = isJump ? 'rgba(244, 63, 94, 0.28)' : 'rgba(16, 185, 129, 0.24)';
              ctx.strokeStyle = isJump ? '#fb7185' : '#34d399';
              ctx.shadowColor = isJump ? '#f43f5e' : '#10b981';
              ctx.shadowBlur = 10;
              ctx.lineWidth = 2.4;
              ctx.beginPath();
              ctx.arc(x + CELL / 2, y + CELL / 2, pulse, 0, Math.PI * 2);
              ctx.fill();
              ctx.stroke();

              if (isJump) {
                ctx.fillStyle = '#fef08a';
                ctx.font = '900 9px "Outfit", sans-serif';
                ctx.fillText('JUMP!', x + CELL / 2, y + CELL / 2);
              } else {
                ctx.fillStyle = '#6ee7b7';
                ctx.beginPath();
                ctx.arc(x + CELL / 2, y + CELL / 2, 4, 0, Math.PI * 2);
                ctx.fill();
              }
              ctx.restore();
            }
          }
        }

        // Trajectory Preview Arc from Selected Piece -> Legal Destinations
        if (isMyTurnRef.current && curSel !== null) {
          const sBr = Math.floor(curSel / 8);
          const sBc = curSel % 8;
          const sVr = isP1LocalRef.current ? sBr : 7 - sBr;
          const sVc = isP1LocalRef.current ? sBc : 7 - sBc;
          const sx = PAD + sVc * CELL + CELL / 2;
          const sy = PAD + sVr * CELL + CELL / 2;

          destMap.forEach((m) => {
            const dBr = Math.floor(m.to / 8);
            const dBc = m.to % 8;
            const dVr = isP1LocalRef.current ? dBr : 7 - dBr;
            const dVc = isP1LocalRef.current ? dBc : 7 - dBc;
            const dx = PAD + dVc * CELL + CELL / 2;
            const dy = PAD + dVr * CELL + CELL / 2;

            ctx.save();
            ctx.setLineDash([5, 4]);
            ctx.lineDashOffset = -clock * 28;
            ctx.strokeStyle = m.capturedIdx !== null ? 'rgba(251, 113, 133, 0.85)' : 'rgba(52, 211, 153, 0.65)';
            ctx.lineWidth = 2.2;
            ctx.beginPath();
            ctx.moveTo(sx, sy);
            ctx.lineTo(dx, dy);
            ctx.stroke();
            ctx.restore();

            // Target reticle over piece about to be jumped!
            if (m.capturedIdx !== null) {
              const cBr = Math.floor(m.capturedIdx / 8);
              const cBc = m.capturedIdx % 8;
              const cVr = isP1LocalRef.current ? cBr : 7 - cBr;
              const cVc = isP1LocalRef.current ? cBc : 7 - cBc;
              const tx = PAD + cVc * CELL + CELL / 2;
              const ty = PAD + cVr * CELL + CELL / 2;
              ctx.save();
              ctx.strokeStyle = '#fb7185';
              ctx.lineWidth = 2;
              ctx.beginPath();
              ctx.arc(tx, ty, CELL * 0.44, 0, Math.PI * 2);
              ctx.stroke();
              ctx.restore();
            }
          });
        }

        // Render Checkers
        for (let bIdx = 0; bIdx < 64; bIdx++) {
          const piece = gs.board[bIdx];
          if (!piece) continue;
          if (hopAnimRef.current && hopAnimRef.current.toCell === bIdx) continue;

          const br = Math.floor(bIdx / 8);
          const bc = bIdx % 8;
          const vr = isP1LocalRef.current ? br : 7 - br;
          const vc = isP1LocalRef.current ? bc : 7 - bc;
          const cx = PAD + vc * CELL + CELL / 2;
          const cy = PAD + vr * CELL + CELL / 2;
          const pColor = gs.colors?.[piece.owner] || 'amber';
          const isSel = curSel === bIdx;
          const isHovered = hoveredCellRef.current === bIdx && isMyTurnRef.current && playableFromSet.has(bIdx);
          const isSelectable = isMyTurnRef.current && playableFromSet.has(bIdx);

          drawMilledChecker(
            ctx,
            cx,
            cy,
            CELL * 0.37,
            pColor,
            piece.king,
            isSel ? 1.12 : isHovered ? 1.07 : 1,
            isSel || isHovered,
            isSelectable
          );
        }

        // In-Flight Parabolic Jump Animation with Ground Shadow Scaling
        if (hopAnimRef.current) {
          const h = hopAnimRef.current;
          const p = Math.min(1, h.progress);
          const cx = h.fromX + (h.toX - h.fromX) * p;
          const arcHeight = Math.sin(p * Math.PI) * 32;
          const cy = h.fromY + (h.toY - h.fromY) * p - arcHeight;

          // Cast shadow on board plane underneath arc
          ctx.fillStyle = 'rgba(0,0,0,0.42)';
          ctx.beginPath();
          ctx.ellipse(
            cx,
            h.fromY + (h.toY - h.fromY) * p + 6,
            CELL * 0.32 * (1 - arcHeight * 0.008),
            CELL * 0.16 * (1 - arcHeight * 0.008),
            0,
            0,
            Math.PI * 2
          );
          ctx.fill();

          drawMilledChecker(ctx, cx, cy, CELL * 0.37, h.color, h.king, 1 + Math.sin(p * Math.PI) * 0.22, true, true);
        }

        // King Promotion Halo Burst
        if (crownBurstRef.current) {
          const cb = crownBurstRef.current;
          const prog = 1 - cb.life;
          ctx.save();
          ctx.strokeStyle = `rgba(253, 224, 71, ${cb.life})`;
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.arc(cb.x, cb.y, 16 + prog * 48, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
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
      canvas.removeEventListener('pointermove', handleMove);
      canvas.removeEventListener('pointerleave', handleLeave);
      canvas.removeEventListener('pointerdown', handleDown);
    };
  }, [CELL, myColor]);

  const myPieces = gameState?.board?.filter((p) => p?.owner === playerUid).length ?? 0;
  const oppPieces = gameState?.board?.filter((p) => p && p.owner !== playerUid).length ?? 0;
  const myCaptured = gameState?.capturedCounts?.[playerUid] ?? 12 - oppPieces;
  const oppCaptured = gameState?.capturedCounts?.[opponent?.uid || 'bot_rival'] ?? 12 - myPieces;

  return (
    <div className="w-full max-w-[660px] mx-auto flex flex-col items-center select-none gap-2 px-0.5">
      {/* Checkers Tactical Status Strip */}
      <div className="w-full console-bezel rounded-2xl p-2.5 sm:p-3 border border-amber-500/35 flex items-center justify-between gap-2 text-xs sm:text-sm font-bold shadow-lg">
        <div className="flex flex-col gap-0.5">
          <div className="flex items-center gap-2">
            <span
              className={`w-4 h-4 rounded-full border border-white/70 shadow ${
                myColor === 'amber'
                  ? 'bg-gradient-to-br from-yellow-300 to-amber-600'
                  : 'bg-gradient-to-br from-sky-200 to-cyan-600'
              }`}
            />
            <span className="text-white">You:</span>
            <span className="font-['Outfit'] font-black text-lg text-amber-300 tabular-nums">{myPieces}</span>
          </div>
          <div className="flex items-center gap-0.5 pl-6 h-2.5">
            {Array.from({ length: Math.min(12, myCaptured) }).map((_, i) => (
              <span
                key={i}
                className={`w-2 h-2 rounded-full ${
                  myColor === 'amber' ? 'bg-cyan-400/80' : 'bg-amber-400/80'
                }`}
              />
            ))}
          </div>
        </div>

        <div
          className={`px-3 py-1 rounded-full text-[11px] font-black uppercase tracking-wide border ${
            gameState?.isGameOver
              ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-300'
              : isMyTurn && isForcedCapture
              ? 'bg-rose-500/25 border-rose-400 text-rose-200 animate-pulse'
              : isMyTurn
              ? 'bg-amber-500/20 border-amber-400/60 text-amber-300'
              : 'bg-cyan-500/20 border-cyan-400/50 text-cyan-300'
          }`}
        >
          {gameState?.isGameOver
            ? 'MATCH COMPLETE'
            : isMyTurn && isForcedCapture
            ? '⚡ MANDATORY JUMP!'
            : isMyTurn
            ? gameState?.mustContinueFrom !== null
              ? 'DOUBLE JUMP CONTINUES!'
              : 'YOUR MOVE'
            : `${opponent?.nickname?.split(' ')[0] || 'CyberBot'} THINKING...`}
        </div>

        <div className="flex flex-col items-end gap-0.5">
          <div className="flex items-center gap-2">
            <span className="font-['Outfit'] font-black text-lg text-cyan-300 tabular-nums">{oppPieces}</span>
            <span className="text-white truncate max-w-[85px]">{opponent?.nickname?.split(' ')[0] || 'CyberBot'}</span>
            <span
              className={`w-4 h-4 rounded-full border border-white/70 shadow ${
                myColor === 'amber'
                  ? 'bg-gradient-to-br from-sky-200 to-cyan-600'
                  : 'bg-gradient-to-br from-yellow-300 to-amber-600'
              }`}
            />
          </div>
          <div className="flex items-center gap-0.5 pr-6 h-2.5">
            {Array.from({ length: Math.min(12, oppCaptured) }).map((_, i) => (
              <span
                key={i}
                className={`w-2 h-2 rounded-full ${
                  myColor === 'amber' ? 'bg-amber-400/80' : 'bg-cyan-400/80'
                }`}
              />
            ))}
          </div>
        </div>
      </div>

      {/* 8x8 Luxury Milled Canvas Arena */}
      <div
        className="rounded-2xl sm:rounded-3xl overflow-hidden shadow-[0_24px_65px_rgba(0,0,0,0.92)] border-2 border-amber-500/40 bg-[#04060d] mx-auto cursor-pointer"
        style={{ width: 'min(98vw, 76dvh, 620px)', aspectRatio: '1 / 1' }}
      >
        <canvas ref={canvasRef} style={{ touchAction: 'manipulation' }} className="w-full h-full block select-none" />
      </div>

      <p className="text-[11px] font-mono text-slate-400 text-center">
        Tap a glowing piece &rarr; follow the trajectory beam to jump &amp; capture! Reach the far row to crown a King (♛).
      </p>
    </div>
  );
};
