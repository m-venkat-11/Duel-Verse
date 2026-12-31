import React, { useState, useEffect, useRef } from 'react';
import { Crosshair, RotateCw, Shuffle, Anchor, Shield, Rocket } from 'lucide-react';
import type { NavalShip, NavalShot, NavalStrikeState } from '../../types/game';
import type { AuthoritativeRoomState } from '../../types/room';
import { canPlaceShipAt, clampShipStartCell } from '../../engine/navalStrikeEngine';
import { CanvasManager, GameLoop, JuiceEngine } from '../../engine/core';
import { soundService } from '../../services/sound';

interface NavalStrikeViewProps {
  room: AuthoritativeRoomState<NavalStrikeState>;
  playerUid: string;
  onDispatchAction: (type: string, payload: any) => void;
}

const COLS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J'];

interface MissileFlight {
  startX: number;
  startY: number;
  targetX: number;
  targetY: number;
  cell: number;
  result: 'hit' | 'miss' | 'sunk';
  shipName?: string;
  progress: number;
  impacted: boolean;
}

export const NavalStrikeView: React.FC<NavalStrikeViewProps> = ({
  room,
  playerUid,
  onDispatchAction
}) => {
  const gameState = room.gameState;
  const N = gameState?.gridSize || 10;

  const players = Object.values(room.players);
  const opponent = players.find((p) => p.uid !== playerUid);
  const oppUid = opponent?.uid || 'bot_rival';

  const myFleet = gameState?.fleets?.[playerUid] || [];
  const oppFleet = gameState?.fleets?.[oppUid] || [];
  const myShots = gameState?.shots?.[playerUid] || [];

  const [selectedShipId, setSelectedShipId] = useState<string>(() => myFleet[0]?.id || 'carrier');
  const [isHorizontal, setIsHorizontal] = useState<boolean>(true);
  const [mobileTab, setMobileTab] = useState<'radar' | 'fleet'>('fleet');
  const [salvoAlert, setSalvoAlert] = useState<{ text: string; tone: 'hit' | 'sunk' | 'miss' } | null>(null);

  const radarCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const fleetCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const radarJuiceRef = useRef(new JuiceEngine(380));
  const fleetJuiceRef = useRef(new JuiceEngine(380));
  const radarMissilesRef = useRef<MissileFlight[]>([]);
  const fleetMissilesRef = useRef<MissileFlight[]>([]);
  const hiddenCellsRef = useRef<{ radar: Set<number>; fleet: Set<number> }>({
    radar: new Set(),
    fleet: new Set()
  });

  const hoverRadarCellRef = useRef<number | null>(null);
  const hoverFleetCellRef = useRef<number | null>(null);
  const prevShotTsRef = useRef<number>(0);

  const gameStateRef = useRef(gameState);
  gameStateRef.current = gameState;
  const playerUidRef = useRef(playerUid);
  playerUidRef.current = playerUid;
  const oppUidRef = useRef(oppUid);
  oppUidRef.current = oppUid;
  const gridSizeRef = useRef(N);
  gridSizeRef.current = N;
  const selectedShipIdRef = useRef(selectedShipId);
  selectedShipIdRef.current = selectedShipId;
  const isHorizontalRef = useRef(isHorizontal);
  isHorizontalRef.current = isHorizontal;
  const onDispatchRef = useRef(onDispatchAction);
  onDispatchRef.current = onDispatchAction;

  const isDeploy = gameState?.phase === 'deploy';
  const amIReady = Boolean(gameState?.ready?.[playerUid]);
  const isMyTurn = gameState?.phase === 'combat' && gameState?.currentTurn === playerUid;

  // High-resolution spacious 10x10 tactical canvas coordinate system (500x500 internal)
  const GRID_PX = 500;
  const PAD_L = 30;
  const PAD_T = 30;
  const AREA = 450;
  const CELL = AREA / N;

  // Keep mobile tab in sync with combat entry automatically
  useEffect(() => {
    if (gameState?.phase === 'combat' && !isDeploy) {
      setMobileTab('radar');
    } else if (gameState?.phase === 'deploy') {
      setMobileTab('fleet');
      radarMissilesRef.current = [];
      fleetMissilesRef.current = [];
      hiddenCellsRef.current.radar.clear();
      hiddenCellsRef.current.fleet.clear();
    }
  }, [gameState?.phase, isDeploy, room.currentRound]);

  // Launch animated ballistic missile arc whenever a shot occurs
  useEffect(() => {
    const info = gameState?.lastShotInfo;
    if (info && info.timestamp > prevShotTsRef.current) {
      prevShotTsRef.current = info.timestamp;
      const isPlayerShot = info.shooterUid === playerUid;
      const shooterLabel = isPlayerShot ? 'YOU' : opponent?.nickname?.split(' ')[0] || 'CyberBot';

      const r = Math.floor(info.cell / N);
      const c = info.cell % N;
      const tx = PAD_L + c * CELL + CELL / 2;
      const ty = PAD_T + r * CELL + CELL / 2;

      const flight: MissileFlight = {
        startX: isPlayerShot ? GRID_PX * 0.25 + tx * 0.3 : GRID_PX * 0.75 - tx * 0.2,
        startY: isPlayerShot ? GRID_PX + 12 : -12,
        targetX: tx,
        targetY: ty,
        cell: info.cell,
        result: info.result,
        shipName: info.shipName,
        progress: 0,
        impacted: false
      };

      if (isPlayerShot) {
        hiddenCellsRef.current.radar.add(info.cell);
        radarMissilesRef.current.push(flight);
      } else {
        hiddenCellsRef.current.fleet.add(info.cell);
        fleetMissilesRef.current.push(flight);
      }

      if (info.result === 'sunk') {
        setSalvoAlert({
          text: `${shooterLabel} SUNK ENEMY VESSEL!`,
          tone: 'sunk'
        });
      } else if (info.result === 'hit') {
        setSalvoAlert({
          text: isPlayerShot ? 'DIRECT HIT! FIRE BONUS SALVO!' : `${shooterLabel} STRUCK YOUR HULL!`,
          tone: 'hit'
        });
      } else {
        setSalvoAlert({
          text: `${shooterLabel} SPLASH — TURN PASSES`,
          tone: 'miss'
        });
      }

      const timer = window.setTimeout(() => setSalvoAlert(null), 1900);
      return () => window.clearTimeout(timer);
    }
  }, [gameState?.lastShotInfo, opponent?.nickname, playerUid, N, CELL]);

  const handleRotateSelected = () => {
    soundService.playClick();
    const nextHoriz = !isHorizontal;
    setIsHorizontal(nextHoriz);

    if (isDeploy && !amIReady) {
      const target = myFleet.find((s) => s.id === selectedShipId);
      if (target && target.cells.length > 0) {
        const clamped = clampShipStartCell(target.cells[0], target.length, nextHoriz, N);
        if (canPlaceShipAt(myFleet, target.id, clamped, target.length, nextHoriz, N)) {
          onDispatchAction('NAVAL_PLACE_SHIP', {
            shipId: target.id,
            startCell: clamped,
            horizontal: nextHoriz
          });
        }
      }
    }
  };

  // Dual 60 FPS 10x10 Naval Warfare Canvas Engine
  useEffect(() => {
    const rCanvas = radarCanvasRef.current;
    const fCanvas = fleetCanvasRef.current;
    if (!rCanvas || !fCanvas) return;

    const rMgr = new CanvasManager(rCanvas);
    const fMgr = new CanvasManager(fCanvas);
    let clock = 0;

    const getCell = (canvas: HTMLCanvasElement, e: PointerEvent): number | null => {
      const gs = gameStateRef.current;
      const n = gs?.gridSize || gridSizeRef.current;
      const cellPx = AREA / n;
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;
      const x = ((e.clientX - rect.left) / rect.width) * GRID_PX;
      const y = ((e.clientY - rect.top) / rect.height) * GRID_PX;
      const c = Math.floor((x - PAD_L) / cellPx);
      const r = Math.floor((y - PAD_T) / cellPx);
      if (r < 0 || r >= n || c < 0 || c >= n) return null;
      return r * n + c;
    };

    const onRadarMove = (e: PointerEvent) => {
      hoverRadarCellRef.current = getCell(rCanvas, e);
    };
    const onRadarLeave = () => {
      hoverRadarCellRef.current = null;
    };
    const onRadarDown = (e: PointerEvent) => {
      const gs = gameStateRef.current;
      const uid = playerUidRef.current;
      if (!gs || gs.phase !== 'combat' || gs.currentTurn !== uid) return;
      const cell = getCell(rCanvas, e);
      if (cell === null) return;
      if ((gs.shots?.[uid] || []).some((s) => s.cell === cell)) return;
      hoverRadarCellRef.current = null;
      onDispatchRef.current('NAVAL_FIRE', { cell });
    };

    const onFleetMove = (e: PointerEvent) => {
      hoverFleetCellRef.current = getCell(fCanvas, e);
    };
    const onFleetLeave = () => {
      hoverFleetCellRef.current = null;
    };
    const onFleetDown = (e: PointerEvent) => {
      const gs = gameStateRef.current;
      const uid = playerUidRef.current;
      const n = gs?.gridSize || gridSizeRef.current;
      const cellPx = AREA / n;
      if (!gs || gs.phase !== 'deploy' || gs.ready?.[uid]) return;
      const cell = getCell(fCanvas, e);
      if (cell === null) return;
      const fleet = gs.fleets?.[uid] || [];

      const clickedShip = fleet.find((s) => s.cells.includes(cell));
      if (clickedShip) {
        if (clickedShip.id !== selectedShipIdRef.current) {
          soundService.playClick();
          setSelectedShipId(clickedShip.id);
          const horiz = clickedShip.cells.length < 2 || Math.abs(clickedShip.cells[1] - clickedShip.cells[0]) === 1;
          setIsHorizontal(horiz);
          return;
        } else {
          const flippedHoriz = !isHorizontalRef.current;
          const clamped = clampShipStartCell(clickedShip.cells[0], clickedShip.length, flippedHoriz, n);
          if (canPlaceShipAt(fleet, clickedShip.id, clamped, clickedShip.length, flippedHoriz, n)) {
            soundService.playMove();
            setIsHorizontal(flippedHoriz);
            onDispatchRef.current('NAVAL_PLACE_SHIP', {
              shipId: clickedShip.id,
              startCell: clamped,
              horizontal: flippedHoriz
            });
            return;
          }
        }
      }

      const ship = fleet.find((s) => s.id === selectedShipIdRef.current);
      if (!ship) return;
      const clampedStart = clampShipStartCell(cell, ship.length, isHorizontalRef.current, n);
      const cand = canPlaceShipAt(fleet, ship.id, clampedStart, ship.length, isHorizontalRef.current, n);
      if (!cand) {
        soundService.playFalseStart();
        fleetJuiceRef.current.addTrauma(0.18);
        fleetJuiceRef.current.emitFloatingText(
          PAD_L + (cell % n) * cellPx + cellPx / 2,
          PAD_T + Math.floor(cell / n) * cellPx,
          'BLOCKED!',
          '#fda4af',
          13,
          '#450a0a',
          0.65
        );
        return;
      }
      soundService.playMove();
      onDispatchRef.current('NAVAL_PLACE_SHIP', {
        shipId: ship.id,
        startCell: clampedStart,
        horizontal: isHorizontalRef.current
      });
    };

    rCanvas.addEventListener('pointermove', onRadarMove);
    rCanvas.addEventListener('pointerleave', onRadarLeave);
    rCanvas.addEventListener('pointerdown', onRadarDown);
    fCanvas.addEventListener('pointermove', onFleetMove);
    fCanvas.addEventListener('pointerleave', onFleetLeave);
    fCanvas.addEventListener('pointerdown', onFleetDown);

    // Pro 6-Class Naval Warship Silhouette & Wake Renderer
    const drawWarship = (
      ctx: CanvasRenderingContext2D,
      cells: number[],
      shipId: string,
      n: number,
      cellPx: number,
      mode: 'friendly' | 'sunk' | 'preview_ok' | 'preview_bad',
      isSelected: boolean = false
    ) => {
      if (!cells || cells.length === 0) return;
      const sorted = [...cells].sort((a, b) => a - b);
      const horiz = sorted.length === 1 || Math.abs(sorted[1] - sorted[0]) === 1;
      const r0 = Math.floor(sorted[0] / n);
      const c0 = sorted[0] % n;
      const rLast = Math.floor(sorted[sorted.length - 1] / n);
      const cLast = sorted[sorted.length - 1] % n;

      const x0 = PAD_L + c0 * cellPx + 4;
      const y0 = PAD_T + r0 * cellPx + 4;
      const w = (cLast - c0 + 1) * cellPx - 8;
      const h = (rLast - r0 + 1) * cellPx - 8;
      const cx = x0 + w / 2;
      const cy = y0 + h / 2;

      ctx.save();

      if (mode === 'friendly' || mode === 'sunk') {
        const wakeAlpha = mode === 'sunk' ? 0.24 : 0.16 + Math.sin(clock * 3 + cells[0]) * 0.04;
        ctx.fillStyle = mode === 'sunk' ? `rgba(225, 29, 72, ${wakeAlpha})` : `rgba(125, 211, 252, ${wakeAlpha})`;
        ctx.beginPath();
        ctx.roundRect(x0 - 3, y0 - 3, w + 6, h + 6, 14);
        ctx.fill();

        ctx.fillStyle = 'rgba(2, 6, 23, 0.65)';
        ctx.beginPath();
        ctx.roundRect(x0 + 2, y0 + 4, w, h, 10);
        ctx.fill();
      }

      if (isSelected && mode === 'friendly') {
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 2.4;
        ctx.setLineDash([5, 3]);
        ctx.beginPath();
        ctx.roundRect(x0 - 4, y0 - 4, w + 8, h + 8, 12);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      let hiColor = '#cbd5e1';
      let midColor = '#64748b';
      let loColor = '#1e293b';
      let rimColor = '#f1f5f9';

      if (shipId === 'corvette' && mode === 'friendly') {
        hiColor = '#94a3b8';
        midColor = '#475569';
        loColor = '#0f172a';
        rimColor = '#38bdf8';
      }

      if (mode === 'sunk') {
        hiColor = '#991b1b';
        midColor = '#450a0a';
        loColor = '#1c0505';
        rimColor = '#fb7185';
      } else if (mode === 'preview_ok') {
        hiColor = 'rgba(52, 211, 153, 0.72)';
        midColor = 'rgba(16, 185, 129, 0.6)';
        loColor = 'rgba(6, 78, 59, 0.75)';
        rimColor = '#6ee7b7';
      } else if (mode === 'preview_bad') {
        hiColor = 'rgba(251, 113, 133, 0.72)';
        midColor = 'rgba(225, 29, 72, 0.6)';
        loColor = 'rgba(127, 29, 29, 0.75)';
        rimColor = '#fda4af';
      }

      const hullGrad = horiz
        ? ctx.createLinearGradient(x0, y0, x0, y0 + h)
        : ctx.createLinearGradient(x0, y0, x0 + w, y0);
      hullGrad.addColorStop(0, hiColor);
      hullGrad.addColorStop(0.5, midColor);
      hullGrad.addColorStop(1, loColor);

      ctx.fillStyle = hullGrad;
      ctx.strokeStyle = rimColor;
      ctx.lineWidth = 1.6;

      ctx.beginPath();
      if (shipId === 'submarine') {
        ctx.roundRect(x0 + 2, y0 + 4, w - 4, h - 8, Math.min(w, h) * 0.48);
      } else if (shipId === 'carrier') {
        // Wide rectangular angled aircraft carrier deck
        ctx.roundRect(x0 + 1, y0 + 2, w - 2, h - 4, 6);
      } else if (horiz) {
        const bow = Math.min(20, w * 0.24);
        ctx.moveTo(x0, y0 + 4);
        ctx.lineTo(x0 + w - bow, y0 + 2);
        ctx.lineTo(x0 + w, cy);
        ctx.lineTo(x0 + w - bow, y0 + h - 2);
        ctx.lineTo(x0, y0 + h - 4);
        ctx.closePath();
      } else {
        const bow = Math.min(20, h * 0.24);
        ctx.moveTo(x0 + 4, y0 + h);
        ctx.lineTo(x0 + 2, y0 + bow);
        ctx.lineTo(cx, y0);
        ctx.lineTo(x0 + w - 2, y0 + bow);
        ctx.lineTo(x0 + w - 4, y0 + h);
        ctx.closePath();
      }
      ctx.fill();
      ctx.stroke();

      // Deck Superstructure Details by Vehicle Class
      if (mode === 'friendly' || mode === 'sunk') {
        if (shipId === 'carrier') {
          // Runway center strip + twin island + parked deck jet silhouette!
          ctx.strokeStyle = mode === 'sunk' ? 'rgba(254,202,202,0.35)' : 'rgba(253, 224, 71, 0.72)';
          ctx.lineWidth = 1.8;
          ctx.setLineDash([6, 4]);
          ctx.beginPath();
          if (horiz) {
            ctx.moveTo(x0 + 10, cy + 2);
            ctx.lineTo(x0 + w - 14, cy + 2);
          } else {
            ctx.moveTo(cx + 2, y0 + h - 10);
            ctx.lineTo(cx + 2, y0 + 14);
          }
          ctx.stroke();
          ctx.setLineDash([]);

          // Control Island
          ctx.fillStyle = mode === 'sunk' ? '#450a0a' : '#0f172a';
          ctx.beginPath();
          ctx.roundRect(horiz ? cx - 10 : cx - 13, horiz ? y0 + 4 : cy - 8, horiz ? 22 : 10, horiz ? 10 : 22, 2);
          ctx.fill();
        } else if (shipId === 'battleship' || shipId === 'dreadnought') {
          // Fore & Aft Double Gun Turrets
          const turOffsets = horiz ? [0.24, 0.78] : [0.76, 0.22];
          turOffsets.forEach((f) => {
            const tx = horiz ? x0 + w * f : cx;
            const ty = horiz ? cy : y0 + h * f;
            ctx.fillStyle = mode === 'sunk' ? '#7f1d1d' : '#1e293b';
            ctx.beginPath();
            ctx.arc(tx, ty, 5.5, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = rimColor;
            ctx.stroke();
            const dirSign = (horiz && f < 0.5) || (!horiz && f > 0.5) ? -1 : 1;
            ctx.strokeStyle = '#e2e8f0';
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            if (horiz) {
              ctx.moveTo(tx, ty - 1.8); ctx.lineTo(tx + 10 * dirSign, ty - 1.8);
              ctx.moveTo(tx, ty + 1.8); ctx.lineTo(tx + 10 * dirSign, ty + 1.8);
            } else {
              ctx.moveTo(tx - 1.8, ty); ctx.lineTo(tx - 1.8, ty - 10 * dirSign);
              ctx.moveTo(tx + 1.8, ty); ctx.lineTo(tx + 1.8, ty - 10 * dirSign);
            }
            ctx.stroke();
          });
        } else if (shipId === 'submarine') {
          ctx.fillStyle = mode === 'sunk' ? '#450a0a' : '#0f172a';
          ctx.beginPath();
          ctx.roundRect(cx - (horiz ? 10 : 5), cy - (horiz ? 5 : 10), horiz ? 20 : 10, horiz ? 10 : 20, 4);
          ctx.fill();
          ctx.fillStyle = mode === 'sunk' ? '#f43f5e' : '#38bdf8';
          ctx.beginPath();
          ctx.arc(cx, cy, 2.5, 0, Math.PI * 2);
          ctx.fill();
        } else if (shipId === 'corvette') {
          // Stealth Missile Vertical Launch Cells
          ctx.fillStyle = mode === 'sunk' ? '#7f1d1d' : '#f59e0b';
          [-7, 0, 7].forEach((off) => {
            ctx.beginPath();
            ctx.arc(horiz ? cx + off : cx, horiz ? cy : cy + off, 2.2, 0, Math.PI * 2);
            ctx.fill();
          });
        } else {
          // Cruiser / Patrol Radar & Bridge
          ctx.fillStyle = mode === 'sunk' ? '#450a0a' : '#1e293b';
          ctx.beginPath();
          ctx.roundRect(cx - 6, cy - 6, 12, 12, 3);
          ctx.fill();
          ctx.save();
          ctx.translate(cx, cy);
          ctx.rotate(clock * 2.8);
          ctx.strokeStyle = mode === 'sunk' ? '#fb7185' : '#38bdf8';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(-5, 0); ctx.lineTo(5, 0);
          ctx.stroke();
          ctx.restore();
        }
      }

      ctx.restore();
    };

    const drawOceanBoard = (
      ctx: CanvasRenderingContext2D,
      width: number,
      juice: JuiceEngine,
      isRadar: boolean,
      fleet: NavalShip[],
      shots: NavalShot[],
      missiles: MissileFlight[],
      hiddenSet: Set<number>
    ) => {
      const gs = gameStateRef.current;
      const uid = playerUidRef.current;
      const n = gs?.gridSize || 10;
      const cellPx = AREA / n;
      const scale = width / GRID_PX;

      ctx.save();
      ctx.scale(scale, scale);

      const ocean = ctx.createRadialGradient(GRID_PX / 2, GRID_PX / 2, 16, GRID_PX / 2, GRID_PX / 2, 350);
      if (isRadar) {
        ocean.addColorStop(0, '#073b54');
        ocean.addColorStop(0.55, '#032030');
        ocean.addColorStop(1, '#02101a');
      } else {
        ocean.addColorStop(0, '#08324a');
        ocean.addColorStop(0.55, '#041c2c');
        ocean.addColorStop(1, '#020e17');
      }
      ctx.fillStyle = ocean;
      ctx.fillRect(0, 0, GRID_PX, GRID_PX);

      ctx.translate(juice.offsetX, juice.offsetY);
      ctx.translate(GRID_PX / 2, GRID_PX / 2);
      ctx.scale(juice.zoom, juice.zoom);
      ctx.translate(-GRID_PX / 2, -GRID_PX / 2);

      // Animated Ocean Wave Streaks
      ctx.save();
      ctx.strokeStyle = isRadar ? 'rgba(56, 189, 248, 0.11)' : 'rgba(56, 189, 248, 0.09)';
      ctx.lineWidth = 2;
      for (let w = 0; w < 10; w++) {
        const wy = PAD_T + ((w * 45 + clock * 16) % AREA);
        ctx.beginPath();
        for (let px = PAD_L; px <= PAD_L + AREA; px += 18) {
          const offsetY = Math.sin(px * 0.045 + clock * 2.1 + w) * 3.5;
          if (px === PAD_L) ctx.moveTo(px, wy + offsetY);
          else ctx.lineTo(px, wy + offsetY);
        }
        ctx.stroke();
      }
      ctx.restore();

      // Axis Coordinate Labels A-J / 1-10
      ctx.fillStyle = isRadar ? 'rgba(56, 189, 248, 0.85)' : 'rgba(110, 231, 183, 0.85)';
      ctx.font = '800 10px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (let i = 0; i < n; i++) {
        ctx.fillText(COLS[i] || String(i + 1), PAD_L + i * cellPx + cellPx / 2, 15);
        ctx.fillText(String(i + 1), 15, PAD_T + i * cellPx + cellPx / 2);
      }

      // 10x10 Grid Lines
      ctx.strokeStyle = isRadar ? 'rgba(34, 211, 238, 0.22)' : 'rgba(16, 185, 129, 0.2)';
      ctx.lineWidth = 1;
      for (let i = 0; i <= n; i++) {
        ctx.beginPath();
        ctx.moveTo(PAD_L + i * cellPx, PAD_T);
        ctx.lineTo(PAD_L + i * cellPx, PAD_T + AREA);
        ctx.moveTo(PAD_L, PAD_T + i * cellPx);
        ctx.lineTo(PAD_L + AREA, PAD_T + i * cellPx);
        ctx.stroke();
      }

      // Continuous Sweeping Sonar Radar Beam
      if (isRadar && gs?.phase !== 'deploy') {
        const cx = PAD_L + AREA / 2;
        const cy = PAD_T + AREA / 2;
        const sweep = (clock * 1.35) % (Math.PI * 2);
        ctx.save();
        ctx.beginPath();
        ctx.rect(PAD_L, PAD_T, AREA, AREA);
        ctx.clip();

        ctx.strokeStyle = 'rgba(34, 211, 238, 0.16)';
        [75, 150, 222].forEach((rr) => {
          ctx.beginPath();
          ctx.arc(cx, cy, rr, 0, Math.PI * 2);
          ctx.stroke();
        });

        const beamGrad = ctx.createRadialGradient(cx, cy, 10, cx, cy, 320);
        beamGrad.addColorStop(0, 'rgba(34, 211, 238, 0.3)');
        beamGrad.addColorStop(0.6, 'rgba(16, 185, 129, 0.14)');
        beamGrad.addColorStop(1, 'rgba(6, 182, 212, 0)');
        ctx.fillStyle = beamGrad;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.arc(cx, cy, 320, sweep - 0.68, sweep);
        ctx.closePath();
        ctx.fill();

        ctx.strokeStyle = 'rgba(103, 232, 249, 0.78)';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + Math.cos(sweep) * 320, cy + Math.sin(sweep) * 320);
        ctx.stroke();
        ctx.restore();
      }

      fleet.forEach((ship) => {
        const isSel = !isRadar && gs?.phase === 'deploy' && ship.id === selectedShipIdRef.current;
        if (isRadar) {
          if (ship.sunk || gs?.phase === 'finished') {
            drawWarship(ctx, ship.cells, ship.id, n, cellPx, ship.sunk ? 'sunk' : 'friendly', false);
          }
        } else {
          drawWarship(ctx, ship.cells, ship.id, n, cellPx, ship.sunk ? 'sunk' : 'friendly', isSel);
        }
      });

      // Deploy Blueprint Preview Ghost Warship
      if (!isRadar && gs?.phase === 'deploy' && !gs.ready?.[uid] && hoverFleetCellRef.current !== null) {
        const sel = fleet.find((s) => s.id === selectedShipIdRef.current);
        if (sel) {
          const clamped = clampShipStartCell(hoverFleetCellRef.current, sel.length, isHorizontalRef.current, n);
          const cand = canPlaceShipAt(fleet, sel.id, clamped, sel.length, isHorizontalRef.current, n);
          if (cand) {
            drawWarship(ctx, cand, sel.id, n, cellPx, 'preview_ok', false);
          } else {
            const hr = Math.floor(hoverFleetCellRef.current / n);
            const hc = hoverFleetCellRef.current % n;
            ctx.fillStyle = 'rgba(244, 63, 94, 0.45)';
            ctx.fillRect(PAD_L + hc * cellPx + 2, PAD_T + hr * cellPx + 2, cellPx - 4, cellPx - 4);
          }
        }
      }

      // Shot Splash & Burning Damage Flames
      shots.forEach((shot) => {
        if (hiddenSet.has(shot.cell)) return;
        const r = Math.floor(shot.cell / n);
        const c = shot.cell % n;
        const tx = PAD_L + c * cellPx + cellPx / 2;
        const ty = PAD_T + r * cellPx + cellPx / 2;

        if (shot.result === 'miss') {
          const rip = (Math.sin(clock * 3.2 + shot.cell) + 1) * 1.8;
          ctx.strokeStyle = 'rgba(186, 230, 253, 0.55)';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(tx, ty, 7 + rip, 0, Math.PI * 2);
          ctx.stroke();
          ctx.fillStyle = 'rgba(56, 189, 248, 0.72)';
          ctx.beginPath();
          ctx.arc(tx, ty, 3, 0, Math.PI * 2);
          ctx.fill();
        } else {
          const sway = Math.sin(clock * 14 + shot.cell * 2) * 2.5;
          ctx.save();
          const glow = ctx.createRadialGradient(tx, ty, 2, tx, ty, 19);
          glow.addColorStop(0, 'rgba(249, 115, 22, 0.75)');
          glow.addColorStop(1, 'rgba(249, 115, 22, 0)');
          ctx.fillStyle = glow;
          ctx.beginPath();
          ctx.arc(tx, ty, 19, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = '#ea580c';
          ctx.beginPath();
          ctx.moveTo(tx - 8, ty + 7);
          ctx.quadraticCurveTo(tx + sway, ty - 15, tx + 8, ty + 7);
          ctx.closePath();
          ctx.fill();

          ctx.fillStyle = '#fde047';
          ctx.beginPath();
          ctx.moveTo(tx - 4.5, ty + 6);
          ctx.quadraticCurveTo(tx + sway * 0.5, ty - 8, tx + 4.5, ty + 6);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }
      });

      // Radar Aiming Reticle
      if (isRadar && gs?.phase === 'combat' && gs.currentTurn === uid && hoverRadarCellRef.current !== null) {
        const hcCell = hoverRadarCellRef.current;
        if (!shots.some((s) => s.cell === hcCell)) {
          const r = Math.floor(hcCell / n);
          const c = hcCell % n;
          const rx = PAD_L + c * cellPx + cellPx / 2;
          const ry = PAD_T + r * cellPx + cellPx / 2;

          ctx.save();
          ctx.fillStyle = 'rgba(34, 211, 238, 0.16)';
          ctx.fillRect(PAD_L + c * cellPx + 1, PAD_T + r * cellPx + 1, cellPx - 2, cellPx - 2);

          ctx.strokeStyle = 'rgba(34, 211, 238, 0.35)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(rx, PAD_T); ctx.lineTo(rx, PAD_T + AREA);
          ctx.moveTo(PAD_L, ry); ctx.lineTo(PAD_L + AREA, ry);
          ctx.stroke();

          ctx.translate(rx, ry);
          ctx.rotate(clock * 2.4);
          ctx.strokeStyle = '#67e8f9';
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.arc(0, 0, 15, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();

          ctx.fillStyle = '#fde047';
          ctx.font = '900 10px "JetBrains Mono", monospace';
          ctx.fillText(`${COLS[c]}${r + 1}`, rx, Math.max(PAD_T + 10, ry - 20));
        }
      }

      // Parabolic Ballistic Missiles
      missiles.forEach((m) => {
        const p = Math.min(1, m.progress);
        const mx = m.startX + (m.targetX - m.startX) * p;
        const myBase = m.startY + (m.targetY - m.startY) * p;
        const arcHeight = Math.sin(p * Math.PI) * 68;
        const my = myBase - arcHeight;

        ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
        ctx.beginPath();
        ctx.ellipse(mx, myBase, 6, 3, 0, 0, Math.PI * 2);
        ctx.fill();

        const dx = m.targetX - m.startX;
        const dy = (m.targetY - m.startY) - Math.cos(p * Math.PI) * 165;
        const angle = Math.atan2(dy, dx);

        ctx.save();
        ctx.translate(mx, my);
        ctx.rotate(angle);
        ctx.fillStyle = '#f8fafc';
        ctx.beginPath();
        ctx.moveTo(11, 0);
        ctx.lineTo(-8, -4.5);
        ctx.lineTo(-8, 4.5);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = '#fbbf24';
        ctx.beginPath();
        ctx.arc(-9.5, 0, 4.2 + Math.random() * 2, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      });

      ctx.strokeStyle = isRadar ? 'rgba(34, 211, 238, 0.5)' : 'rgba(16, 185, 129, 0.5)';
      ctx.lineWidth = 2.4;
      ctx.strokeRect(PAD_L, PAD_T, AREA, AREA);

      juice.renderParticles(ctx, 1);
      juice.renderFlash(ctx, GRID_PX, GRID_PX);
      ctx.restore();
    };

    const stepMissiles = (missiles: MissileFlight[], juice: JuiceEngine, hiddenSet: Set<number>, dt: number) => {
      for (let i = missiles.length - 1; i >= 0; i--) {
        const m = missiles[i];
        m.progress += dt / 0.28;
        const p = Math.min(1, m.progress);
        const mx = m.startX + (m.targetX - m.startX) * p;
        const my = m.startY + (m.targetY - m.startY) * p - Math.sin(p * Math.PI) * 68;

        if (Math.random() < 0.85) {
          juice.emitSmoke(mx, my, 1, 'rgba(203, 213, 225, 0.72)', 0.9, 4.5);
          juice.emitSparks(mx, my, 2, '#fef08a', '#f97316', 1.8);
        }

        if (m.progress >= 1 && !m.impacted) {
          m.impacted = true;
          hiddenSet.delete(m.cell);
          if (m.result === 'sunk') {
            soundService.playVictory();
            juice.addTrauma(0.7);
            juice.pulseZoom(1.1);
            juice.triggerFlash('#ef4444', 0.35);
            juice.triggerSpeedLines('#fbbf24', 0.7);
            juice.emitFireball(m.targetX, m.targetY, 1.5);
            juice.emitDebris(m.targetX, m.targetY, 18, '#94a3b8', '#0f172a', 260, 260);
            juice.emitFloatingText(m.targetX, Math.max(46, m.targetY - 16), 'SUNK!!', '#fde047', 24, '#7f1d1d', 1.1);
          } else if (m.result === 'hit') {
            soundService.playCannon();
            juice.addTrauma(0.45);
            juice.pulseZoom(1.06);
            juice.triggerFlash('#f97316', 0.24);
            juice.emitFireball(m.targetX, m.targetY, 1.1);
            juice.emitDebris(m.targetX, m.targetY, 12, '#cbd5e1', '#1e293b', 200, 240);
            juice.emitFloatingText(m.targetX, Math.max(46, m.targetY - 14), 'HIT!', '#fef08a', 21, '#7c2d12', 0.9);
          } else {
            soundService.playMove();
            juice.emitRing(m.targetX, m.targetY, 42, '#e0f2fe', 3.2);
            juice.emitRing(m.targetX, m.targetY, 26, '#38bdf8', 2.2);
            juice.emitSmoke(m.targetX, m.targetY, 5, 'rgba(224, 242, 254, 0.7)', 1.6, 5);
            juice.emitSparks(m.targetX, m.targetY, 16, '#ffffff', '#38bdf8', 3.6);
            juice.emitFloatingText(m.targetX, Math.max(46, m.targetY - 12), 'SPLASH', '#7dd3fc', 15, '#082f49', 0.75);
          }
          missiles.splice(i, 1);
        }
      }
    };

    const loop = new GameLoop({
      update: (dt) => {
        const cdt = Math.min(0.04, dt);
        clock += cdt;
        radarJuiceRef.current.update(cdt);
        fleetJuiceRef.current.update(cdt);

        stepMissiles(radarMissilesRef.current, radarJuiceRef.current, hiddenCellsRef.current.radar, cdt);
        stepMissiles(fleetMissilesRef.current, fleetJuiceRef.current, hiddenCellsRef.current.fleet, cdt);

        const gs = gameStateRef.current;
        const uid = playerUidRef.current;
        const oUid = oppUidRef.current;
        const n = gs?.gridSize || 10;
        const cellPx = AREA / n;
        if (gs && Math.random() < 0.28) {
          const rHits = (gs.shots?.[uid] || []).filter((s) => s.result !== 'miss');
          if (rHits.length > 0) {
            const pick = rHits[Math.floor(Math.random() * rHits.length)];
            if (!hiddenCellsRef.current.radar.has(pick.cell)) {
              const hx = PAD_L + (pick.cell % n) * cellPx + cellPx / 2;
              const hy = PAD_T + Math.floor(pick.cell / n) * cellPx + cellPx / 2;
              radarJuiceRef.current.emitSmoke(hx, hy - 6, 1, 'rgba(100, 116, 139, 0.55)', 0.7, 5);
            }
          }
          const fHits = (gs.shots?.[oUid] || []).filter((s) => s.result !== 'miss');
          if (fHits.length > 0) {
            const pick = fHits[Math.floor(Math.random() * fHits.length)];
            if (!hiddenCellsRef.current.fleet.has(pick.cell)) {
              const hx = PAD_L + (pick.cell % n) * cellPx + cellPx / 2;
              const hy = PAD_T + Math.floor(pick.cell / n) * cellPx + cellPx / 2;
              fleetJuiceRef.current.emitSmoke(hx, hy - 6, 1, 'rgba(100, 116, 139, 0.55)', 0.7, 5);
            }
          }
        }
      },
      render: () => {
        const gs = gameStateRef.current;
        if (!gs) return;
        const uid = playerUidRef.current;
        const oUid = oppUidRef.current;

        drawOceanBoard(
          rMgr.ctx,
          rMgr.width,
          radarJuiceRef.current,
          true,
          gs.fleets?.[oUid] || [],
          gs.shots?.[uid] || [],
          radarMissilesRef.current,
          hiddenCellsRef.current.radar
        );
        drawOceanBoard(
          fMgr.ctx,
          fMgr.width,
          fleetJuiceRef.current,
          false,
          gs.fleets?.[uid] || [],
          gs.shots?.[oUid] || [],
          fleetMissilesRef.current,
          hiddenCellsRef.current.fleet
        );
      }
    });

    loop.start();
    return () => {
      loop.stop();
      rMgr.destroy();
      fMgr.destroy();
      rCanvas.removeEventListener('pointermove', onRadarMove);
      rCanvas.removeEventListener('pointerleave', onRadarLeave);
      rCanvas.removeEventListener('pointerdown', onRadarDown);
      fCanvas.removeEventListener('pointermove', onFleetMove);
      fCanvas.removeEventListener('pointerleave', onFleetLeave);
      fCanvas.removeEventListener('pointerdown', onFleetDown);
    };
  }, []);

  const totalEnemyCells = oppFleet.reduce((acc, s) => acc + s.length, 0) || 20;
  const totalHitsLanded = myShots.filter((s) => s.result !== 'miss').length;
  const myRemainingShips = myFleet.filter((s) => !s.sunk).length;
  const oppRemainingShips = oppFleet.filter((s) => !s.sunk).length;

  // Render purely visual segmented ship block bars (ZERO chopped words like "Dreadn"!)
  const renderFleetBars = (fleet: NavalShip[], selectable: boolean) => (
    <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
      {fleet.map((ship) => {
        const isSel = selectable && selectedShipId === ship.id;
        return (
          <button
            key={ship.id}
            type="button"
            disabled={!selectable}
            onClick={() => {
              if (!selectable) return;
              soundService.playClick();
              setSelectedShipId(ship.id);
            }}
            className={`px-2 py-2 rounded-xl border flex items-center justify-center gap-1 transition ${
              ship.sunk
                ? 'bg-rose-950/70 border-rose-500/60 opacity-65'
                : isSel
                ? 'bg-amber-500/20 border-amber-400 shadow-md shadow-amber-500/25 scale-[1.03]'
                : 'bg-slate-900/85 border-white/10 hover:border-white/25'
            } ${selectable ? 'cursor-pointer' : 'cursor-default'}`}
          >
            {Array.from({ length: ship.length }).map((_, segIdx) => {
              const damaged = !selectable && segIdx < ship.hits.length;
              return (
                <span
                  key={segIdx}
                  className={`h-2.5 flex-1 max-w-[10px] rounded-sm ${
                    ship.sunk || damaged
                      ? 'bg-rose-500 shadow-[0_0_6px_#f43f5e]'
                      : isSel
                      ? 'bg-amber-400'
                      : 'bg-emerald-400/85'
                  }`}
                />
              );
            })}
          </button>
        );
      })}
    </div>
  );

  return (
    <div className="w-full max-w-[1320px] mx-auto flex flex-col items-center select-none gap-2.5 px-1 sm:px-3">
      {/* Command Status Strip */}
      <div className="w-full console-bezel rounded-2xl px-3.5 sm:px-5 py-2.5 border border-cyan-500/35 flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm">
        <div className="flex items-center gap-2">
          <Shield className="w-4 h-4 text-emerald-400" />
          <span className="font-bold text-slate-300">Yours:</span>
          <span className="font-['Outfit'] font-black text-emerald-300">{myRemainingShips}/{myFleet.length || 6}</span>
        </div>

        <div
          className={`px-3 py-1 rounded-full text-[11px] font-black uppercase tracking-wider border ${
            isDeploy
              ? 'bg-amber-500/20 border-amber-400/50 text-amber-300'
              : gameState?.phase === 'finished'
              ? 'bg-emerald-500/20 border-emerald-400/60 text-emerald-300'
              : isMyTurn
              ? 'bg-cyan-500/20 border-cyan-400/70 text-cyan-300 animate-pulse'
              : 'bg-rose-500/20 border-rose-400/50 text-rose-300'
          }`}
        >
          {isDeploy
            ? amIReady
              ? 'Fleet Ready • Waiting for Rival'
              : 'Step 1 • Position Fleet & Launch'
            : gameState?.phase === 'finished'
            ? 'Naval Battle Complete'
            : isMyTurn
            ? '🎯 Your Turn — Fire Enemy Radar!'
            : `⏳ ${opponent?.nickname?.split(' ')[0] || 'CyberBot'} Firing...`}
        </div>

        <div className="flex items-center gap-2">
          <Crosshair className="w-4 h-4 text-rose-400" />
          <span className="font-bold text-slate-300">Enemy:</span>
          <span className="font-['Outfit'] font-black text-rose-300">{oppRemainingShips}/{oppFleet.length || 6}</span>
        </div>
      </div>

      {/* Mobile-Only Instant View Switcher so phones get FULL-WIDTH 10x10 grids without endless scrolling! */}
      <div className="flex lg:hidden w-full max-w-[440px] gap-2">
        <button
          type="button"
          onClick={() => {
            soundService.playClick();
            setMobileTab('radar');
          }}
          className={`flex-1 py-2 rounded-xl font-['Outfit'] font-black text-xs flex items-center justify-center gap-1.5 border transition ${
            mobileTab === 'radar'
              ? 'bg-cyan-500 text-slate-950 border-cyan-300 shadow-lg'
              : 'bg-slate-900/90 text-slate-300 border-white/10'
          }`}
        >
          <Crosshair className="w-3.5 h-3.5" />
          <span>Attack Radar ({totalHitsLanded}/{totalEnemyCells})</span>
        </button>
        <button
          type="button"
          onClick={() => {
            soundService.playClick();
            setMobileTab('fleet');
          }}
          className={`flex-1 py-2 rounded-xl font-['Outfit'] font-black text-xs flex items-center justify-center gap-1.5 border transition ${
            mobileTab === 'fleet'
              ? 'bg-emerald-500 text-slate-950 border-emerald-300 shadow-lg'
              : 'bg-slate-900/90 text-slate-300 border-white/10'
          }`}
        >
          <Anchor className="w-3.5 h-3.5" />
          <span>Your Fleet ({myRemainingShips}/6)</span>
        </button>
      </div>

      {salvoAlert && (
        <div
          className={`px-4 py-1.5 rounded-full text-xs font-black tracking-wide uppercase border animate-slam-in ${
            salvoAlert.tone === 'sunk'
              ? 'bg-rose-600/30 border-rose-400 text-yellow-200'
              : salvoAlert.tone === 'hit'
              ? 'bg-amber-500/25 border-amber-400 text-amber-200'
              : 'bg-cyan-950/80 border-cyan-500/50 text-cyan-200'
          }`}
        >
          {salvoAlert.text}
        </div>
      )}

      {/* Spacious Side-by-Side 10x10 Warfare Canvases (500px desktop, Tabbed full-width mobile) */}
      <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        {/* ENEMY SONAR RADAR */}
        <div
          className={`lg:col-span-6 console-bezel rounded-3xl p-3 sm:p-4 border-2 transition relative ${
            isMyTurn ? 'border-cyan-400/65 shadow-[0_0_40px_rgba(6,182,212,0.2)]' : 'border-white/10'
          } ${mobileTab === 'radar' ? 'flex' : 'hidden lg:flex'} flex-col justify-between gap-2.5`}
        >
          <div className="flex items-center justify-between">
            <span className="font-['Outfit'] font-black text-sm sm:text-base text-cyan-300 flex items-center gap-1.5">
              <Crosshair className="w-4 h-4" />
              Enemy Sonar Radar (10×10)
            </span>
            <span className="text-xs font-mono font-bold text-slate-300">
              {totalHitsLanded} / {totalEnemyCells} Hits
            </span>
          </div>

          <div
            className="mx-auto aspect-square rounded-2xl overflow-hidden border-2 border-cyan-500/40 bg-[#02101a] shadow-2xl cursor-crosshair relative"
            style={{ width: 'min(100%, 58dvh, 510px)' }}
          >
            <canvas
              ref={radarCanvasRef}
              style={{ touchAction: 'manipulation' }}
              className="w-full h-full block select-none"
            />

            {isDeploy && !amIReady && (
              <div className="absolute inset-0 bg-slate-950/75 backdrop-blur-[2px] flex flex-col items-center justify-center p-5 text-center gap-3">
                <Rocket className="w-10 h-10 text-cyan-400 animate-bounce" />
                <div>
                  <h4 className="font-['Outfit'] font-black text-lg text-white">
                    Radar Locked During Setup
                  </h4>
                  <p className="text-xs text-slate-300 mt-1 max-w-[270px]">
                    Arrange all 6 warships on Home Waters or deploy immediately to begin combat!
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    soundService.playGoal();
                    onDispatchAction('NAVAL_READY', {});
                  }}
                  className="btn-arcade btn-arcade-cyan px-5 py-3 rounded-2xl text-slate-950 font-black text-sm"
                >
                  🚀 Deploy Fleet &amp; Fire First
                </button>
              </div>
            )}
          </div>

          {renderFleetBars(oppFleet, false)}
        </div>

        {/* YOUR HOME WATERS & 6-SHIP FLEET */}
        <div
          className={`lg:col-span-6 console-bezel rounded-3xl p-3 sm:p-4 border-2 transition ${
            isDeploy && !amIReady ? 'border-amber-400/65 shadow-[0_0_40px_rgba(245,158,11,0.18)]' : 'border-white/10'
          } ${mobileTab === 'fleet' ? 'flex' : 'hidden lg:flex'} flex-col justify-between gap-2.5`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="font-['Outfit'] font-black text-sm sm:text-base text-emerald-300 flex items-center gap-1.5">
              <Anchor className="w-4 h-4" />
              Your Home Waters (6 Ships)
            </span>
            {isDeploy && !amIReady ? (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleRotateSelected}
                  className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-white/15 text-[11px] font-bold text-amber-300 flex items-center gap-1 cursor-pointer"
                >
                  <RotateCw className="w-3 h-3" />
                  <span>{isHorizontal ? 'Horizontal' : 'Vertical'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    soundService.playClick();
                    onDispatchAction('NAVAL_RANDOMIZE', {});
                  }}
                  className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-white/15 text-[11px] font-bold text-cyan-300 flex items-center gap-1 cursor-pointer"
                >
                  <Shuffle className="w-3 h-3" />
                  <span>Shuffle</span>
                </button>
              </div>
            ) : (
              <span className="text-[11px] font-mono text-slate-400">Defense Harbor</span>
            )}
          </div>

          <div
            className={`mx-auto aspect-square rounded-2xl overflow-hidden border-2 border-emerald-500/40 bg-[#020e17] shadow-2xl ${
              isDeploy && !amIReady ? 'cursor-pointer' : ''
            }`}
            style={{ width: 'min(100%, 58dvh, 510px)' }}
          >
            <canvas
              ref={fleetCanvasRef}
              style={{ touchAction: 'manipulation' }}
              className="w-full h-full block select-none"
            />
          </div>

          {renderFleetBars(myFleet, isDeploy && !amIReady)}

          {isDeploy && !amIReady && (
            <button
              type="button"
              onClick={() => {
                soundService.playGoal();
                onDispatchAction('NAVAL_READY', {});
              }}
              className="w-full lg:hidden btn-arcade btn-arcade-cyan py-3 rounded-2xl text-slate-950 font-black text-sm"
            >
              🚀 Deploy Fleet &amp; Begin Battle
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
