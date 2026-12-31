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

const COLS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];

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
  const N = gameState?.gridSize || 8;

  const players = Object.values(room.players);
  const opponent = players.find((p) => p.uid !== playerUid);
  const oppUid = opponent?.uid || 'bot_rival';

  const [selectedShipId, setSelectedShipId] = useState<string>('dreadnought');
  const [isHorizontal, setIsHorizontal] = useState<boolean>(true);
  const [salvoAlert, setSalvoAlert] = useState<{ text: string; tone: 'hit' | 'sunk' | 'miss' } | null>(null);

  const radarCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const fleetCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const radarJuiceRef = useRef(new JuiceEngine(360));
  const fleetJuiceRef = useRef(new JuiceEngine(360));
  const radarMissilesRef = useRef<MissileFlight[]>([]);
  const fleetMissilesRef = useRef<MissileFlight[]>([]);
  const hiddenCellsRef = useRef<{ radar: Set<number>; fleet: Set<number> }>({
    radar: new Set(),
    fleet: new Set()
  });

  const hoverRadarCellRef = useRef<number | null>(null);
  const hoverFleetCellRef = useRef<number | null>(null);
  const prevShotTsRef = useRef<number>(0);

  // Ref mirrors for 60 FPS loop
  const gameStateRef = useRef(gameState);
  gameStateRef.current = gameState;
  const playerUidRef = useRef(playerUid);
  playerUidRef.current = playerUid;
  const oppUidRef = useRef(oppUid);
  oppUidRef.current = oppUid;
  const selectedShipIdRef = useRef(selectedShipId);
  selectedShipIdRef.current = selectedShipId;
  const isHorizontalRef = useRef(isHorizontal);
  isHorizontalRef.current = isHorizontal;
  const onDispatchRef = useRef(onDispatchAction);
  onDispatchRef.current = onDispatchAction;

  const myFleet = gameState?.fleets?.[playerUid] || [];
  const oppFleet = gameState?.fleets?.[oppUid] || [];
  const myShots = gameState?.shots?.[playerUid] || [];

  const isDeploy = gameState?.phase === 'deploy';
  const amIReady = Boolean(gameState?.ready?.[playerUid]);
  const isMyTurn = gameState?.phase === 'combat' && gameState?.currentTurn === playerUid;

  // High-resolution spacious tactical canvas dimensions (460x460 internal)
  const GRID_PX = 460;
  const PAD_L = 30;
  const PAD_T = 30;
  const AREA = 408;
  const CELL = AREA / 8;

  // Reset lingering animations when round resets
  useEffect(() => {
    if (gameState?.phase === 'deploy') {
      radarMissilesRef.current = [];
      fleetMissilesRef.current = [];
      hiddenCellsRef.current.radar.clear();
      hiddenCellsRef.current.fleet.clear();
    }
  }, [gameState?.phase, room.currentRound]);

  // Launch animated ballistic missile arc whenever a shot lands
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
          text: `${shooterLabel} SUNK ${info.shipName?.toUpperCase() || 'WARSHIP'}!!`,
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

    // Try rotating the currently selected ship right in place if deploy is active!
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

  // Dual 60 FPS Naval Warfare Canvas Engine
  useEffect(() => {
    const rCanvas = radarCanvasRef.current;
    const fCanvas = fleetCanvasRef.current;
    if (!rCanvas || !fCanvas) return;

    const rMgr = new CanvasManager(rCanvas);
    const fMgr = new CanvasManager(fCanvas);
    let clock = 0;

    const getCell = (canvas: HTMLCanvasElement, e: PointerEvent): number | null => {
      const rect = canvas.getBoundingClientRect();
      const x = ((e.clientX - rect.left) / rect.width) * GRID_PX;
      const y = ((e.clientY - rect.top) / rect.height) * GRID_PX;
      const c = Math.floor((x - PAD_L) / CELL);
      const r = Math.floor((y - PAD_T) / CELL);
      if (r < 0 || r >= 8 || c < 0 || c >= 8) return null;
      return r * 8 + c;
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
      if (!gs || gs.phase !== 'deploy' || gs.ready?.[uid]) return;
      const cell = getCell(fCanvas, e);
      if (cell === null) return;
      const fleet = gs.fleets?.[uid] || [];

      // If user clicked an existing ship directly: select it, or rotate it in place if already selected!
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
          const clamped = clampShipStartCell(clickedShip.cells[0], clickedShip.length, flippedHoriz, 8);
          if (canPlaceShipAt(fleet, clickedShip.id, clamped, clickedShip.length, flippedHoriz, 8)) {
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
      const clampedStart = clampShipStartCell(cell, ship.length, isHorizontalRef.current, 8);
      const cand = canPlaceShipAt(fleet, ship.id, clampedStart, ship.length, isHorizontalRef.current, 8);
      if (!cand) {
        soundService.playFalseStart();
        fleetJuiceRef.current.addTrauma(0.18);
        fleetJuiceRef.current.emitFloatingText(PAD_L + (cell % 8) * CELL + CELL / 2, PAD_T + Math.floor(cell / 8) * CELL, 'BLOCKED!', '#fda4af', 13, '#450a0a', 0.65);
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

    // High-Detail Warship Silhouette & Wake Renderer
    const drawWarship = (
      ctx: CanvasRenderingContext2D,
      cells: number[],
      shipId: string,
      mode: 'friendly' | 'sunk' | 'preview_ok' | 'preview_bad',
      isSelected: boolean = false
    ) => {
      if (!cells || cells.length === 0) return;
      const sorted = [...cells].sort((a, b) => a - b);
      const horiz = sorted.length === 1 || Math.abs(sorted[1] - sorted[0]) === 1;
      const r0 = Math.floor(sorted[0] / 8);
      const c0 = sorted[0] % 8;
      const rLast = Math.floor(sorted[sorted.length - 1] / 8);
      const cLast = sorted[sorted.length - 1] % 8;

      const x0 = PAD_L + c0 * CELL + 5;
      const y0 = PAD_T + r0 * CELL + 5;
      const w = (cLast - c0 + 1) * CELL - 10;
      const h = (rLast - r0 + 1) * CELL - 10;
      const cx = x0 + w / 2;
      const cy = y0 + h / 2;

      ctx.save();

      // Wake Halo & Sea Foam Ripple Around Ship Hull
      if (mode === 'friendly' || mode === 'sunk') {
        const wakeAlpha = mode === 'sunk' ? 0.24 : 0.16 + Math.sin(clock * 3 + cells[0]) * 0.04;
        ctx.fillStyle = mode === 'sunk' ? `rgba(225, 29, 72, ${wakeAlpha})` : `rgba(125, 211, 252, ${wakeAlpha})`;
        ctx.beginPath();
        ctx.roundRect(x0 - 4, y0 - 4, w + 8, h + 8, 16);
        ctx.fill();

        // Crisp Sea Shadow
        ctx.fillStyle = 'rgba(2, 6, 23, 0.65)';
        ctx.beginPath();
        ctx.roundRect(x0 + 2, y0 + 5, w, h, 12);
        ctx.fill();
      }

      if (isSelected && mode === 'friendly') {
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 2.4;
        ctx.setLineDash([5, 3]);
        ctx.beginPath();
        ctx.roundRect(x0 - 5, y0 - 5, w + 10, h + 10, 14);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      let hiColor = '#cbd5e1';
      let midColor = '#64748b';
      let loColor = '#1e293b';
      let rimColor = '#f1f5f9';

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
      hullGrad.addColorStop(0.48, midColor);
      hullGrad.addColorStop(1, loColor);

      ctx.fillStyle = hullGrad;
      ctx.strokeStyle = rimColor;
      ctx.lineWidth = 1.8;

      // Hull Geometry by Vessel Class
      ctx.beginPath();
      if (shipId === 'submarine') {
        ctx.roundRect(x0 + 2, y0 + 4, w - 4, h - 8, Math.min(w, h) * 0.48);
      } else if (horiz) {
        const bow = Math.min(24, w * 0.22);
        const sternCut = shipId === 'dreadnought' ? 3 : 7;
        ctx.moveTo(x0, y0 + sternCut);
        ctx.lineTo(x0 + w - bow, y0 + 2);
        ctx.lineTo(x0 + w, cy);
        ctx.lineTo(x0 + w - bow, y0 + h - 2);
        ctx.lineTo(x0, y0 + h - sternCut);
        ctx.closePath();
      } else {
        const bow = Math.min(24, h * 0.22);
        const sternCut = shipId === 'dreadnought' ? 3 : 7;
        ctx.moveTo(x0 + sternCut, y0 + h);
        ctx.lineTo(x0 + 2, y0 + bow);
        ctx.lineTo(cx, y0);
        ctx.lineTo(x0 + w - 2, y0 + bow);
        ctx.lineTo(x0 + w - sternCut, y0 + h);
        ctx.closePath();
      }
      ctx.fill();
      ctx.stroke();

      // Detailed Deck Flight Stripes, Turrets & Conning Towers
      if (mode === 'friendly' || mode === 'sunk') {
        if (shipId === 'dreadnought') {
          // Flagship Carrier / Dreadnought Deck Runway Stripes + Triple Turrets
          ctx.strokeStyle = mode === 'sunk' ? 'rgba(254,202,202,0.3)' : 'rgba(253, 224, 71, 0.5)';
          ctx.lineWidth = 1.6;
          ctx.setLineDash([6, 5]);
          ctx.beginPath();
          if (horiz) {
            ctx.moveTo(x0 + 12, cy);
            ctx.lineTo(x0 + w - 28, cy);
          } else {
            ctx.moveTo(cx, y0 + h - 12);
            ctx.lineTo(cx, y0 + 28);
          }
          ctx.stroke();
          ctx.setLineDash([]);

          // Control Island + Spinning Radar Dish
          const islandX = horiz ? cx - w * 0.08 : cx + 7;
          const islandY = horiz ? y0 + 9 : cy + h * 0.08;
          ctx.fillStyle = mode === 'sunk' ? '#450a0a' : '#0f172a';
          ctx.strokeStyle = rimColor;
          ctx.lineWidth = 1.3;
          ctx.beginPath();
          ctx.roundRect(islandX - 9, islandY - 6, 18, 12, 3);
          ctx.fill();
          ctx.stroke();

          // Fore & Aft Heavy Gun Turrets
          const turOffsets = horiz ? [0.24, 0.78] : [0.76, 0.22];
          turOffsets.forEach((f) => {
            const tx = horiz ? x0 + w * f : cx;
            const ty = horiz ? cy : y0 + h * f;
            ctx.fillStyle = mode === 'sunk' ? '#7f1d1d' : '#334155';
            ctx.beginPath();
            ctx.arc(tx, ty, 6.5, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();

            const dirSign = (horiz && f < 0.5) || (!horiz && f > 0.5) ? -1 : 1;
            ctx.strokeStyle = '#e2e8f0';
            ctx.lineWidth = 1.7;
            ctx.beginPath();
            if (horiz) {
              ctx.moveTo(tx, ty - 2); ctx.lineTo(tx + 12 * dirSign, ty - 2);
              ctx.moveTo(tx, ty + 2); ctx.lineTo(tx + 12 * dirSign, ty + 2);
            } else {
              ctx.moveTo(tx - 2, ty); ctx.lineTo(tx - 2, ty - 12 * dirSign);
              ctx.moveTo(tx + 2, ty); ctx.lineTo(tx + 2, ty - 12 * dirSign);
            }
            ctx.stroke();
          });
        } else if (shipId === 'submarine') {
          // Streamlined Submarine Sail + Periscope Mast
          ctx.fillStyle = mode === 'sunk' ? '#450a0a' : '#0f172a';
          ctx.strokeStyle = rimColor;
          ctx.lineWidth = 1.3;
          ctx.beginPath();
          ctx.roundRect(cx - (horiz ? 11 : 6), cy - (horiz ? 6 : 11), horiz ? 22 : 12, horiz ? 12 : 22, 5);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = mode === 'sunk' ? '#f43f5e' : '#38bdf8';
          ctx.beginPath();
          ctx.arc(cx, cy, 3, 0, Math.PI * 2);
          ctx.fill();
        } else {
          // Cruiser / Destroyer Superstructure + Fore Cannon Turret
          ctx.fillStyle = mode === 'sunk' ? '#450a0a' : '#1e293b';
          ctx.strokeStyle = rimColor;
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.roundRect(cx - (horiz ? 13 : 8), cy - (horiz ? 8 : 13), horiz ? 26 : 16, horiz ? 16 : 26, 4);
          ctx.fill();
          ctx.stroke();

          // Rotating radar cross bar on deck
          ctx.save();
          ctx.translate(cx, cy);
          ctx.rotate(clock * 2.5);
          ctx.strokeStyle = mode === 'sunk' ? '#fb7185' : '#38bdf8';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(-6, 0); ctx.lineTo(6, 0);
          ctx.stroke();
          ctx.restore();

          const tx = horiz ? x0 + w * 0.74 : cx;
          const ty = horiz ? cy : y0 + h * 0.26;
          ctx.fillStyle = mode === 'sunk' ? '#7f1d1d' : '#475569';
          ctx.beginPath();
          ctx.arc(tx, ty, 6, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.strokeStyle = '#f8fafc';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          if (horiz) {
            ctx.moveTo(tx, ty - 1.8); ctx.lineTo(tx + 11, ty - 1.8);
            ctx.moveTo(tx, ty + 1.8); ctx.lineTo(tx + 11, ty + 1.8);
          } else {
            ctx.moveTo(tx - 1.8, ty); ctx.lineTo(tx - 1.8, ty - 11);
            ctx.moveTo(tx + 1.8, ty); ctx.lineTo(tx + 1.8, ty - 11);
          }
          ctx.stroke();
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
      const scale = width / GRID_PX;

      ctx.save();
      ctx.scale(scale, scale);

      // Layered Deep Sea Bathymetry Backdrop
      const ocean = ctx.createRadialGradient(GRID_PX / 2, GRID_PX / 2, 16, GRID_PX / 2, GRID_PX / 2, 320);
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

      // Drifting Sine Ocean Wave Caustic Streaks
      ctx.save();
      ctx.strokeStyle = isRadar ? 'rgba(56, 189, 248, 0.11)' : 'rgba(56, 189, 248, 0.09)';
      ctx.lineWidth = 2.2;
      for (let w = 0; w < 9; w++) {
        const wy = PAD_T + ((w * 46 + clock * 16) % AREA);
        ctx.beginPath();
        for (let px = PAD_L; px <= PAD_L + AREA; px += 18) {
          const offsetY = Math.sin(px * 0.045 + clock * 2.1 + w) * 4;
          if (px === PAD_L) ctx.moveTo(px, wy + offsetY);
          else ctx.lineTo(px, wy + offsetY);
        }
        ctx.stroke();
      }
      ctx.restore();

      // Axis Coordinate Labels A-H / 1-8
      ctx.fillStyle = isRadar ? 'rgba(56, 189, 248, 0.85)' : 'rgba(110, 231, 183, 0.85)';
      ctx.font = '800 10px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (let i = 0; i < 8; i++) {
        ctx.fillText(COLS[i], PAD_L + i * CELL + CELL / 2, 15);
        ctx.fillText(String(i + 1), 15, PAD_T + i * CELL + CELL / 2);
      }

      // Tactical Grid Lines + Center Intersection Dots
      ctx.strokeStyle = isRadar ? 'rgba(34, 211, 238, 0.22)' : 'rgba(16, 185, 129, 0.2)';
      ctx.lineWidth = 1;
      for (let i = 0; i <= 8; i++) {
        ctx.beginPath();
        ctx.moveTo(PAD_L + i * CELL, PAD_T);
        ctx.lineTo(PAD_L + i * CELL, PAD_T + AREA);
        ctx.moveTo(PAD_L, PAD_T + i * CELL);
        ctx.lineTo(PAD_L + AREA, PAD_T + i * CELL);
        ctx.stroke();
      }

      // Continuous Rotating Sonar Radar Cone on Enemy Radar
      if (isRadar && gs?.phase !== 'deploy') {
        const cx = PAD_L + AREA / 2;
        const cy = PAD_T + AREA / 2;
        const sweep = (clock * 1.35) % (Math.PI * 2);
        ctx.save();
        ctx.beginPath();
        ctx.rect(PAD_L, PAD_T, AREA, AREA);
        ctx.clip();

        ctx.strokeStyle = 'rgba(34, 211, 238, 0.16)';
        [68, 136, 200].forEach((rr) => {
          ctx.beginPath();
          ctx.arc(cx, cy, rr, 0, Math.PI * 2);
          ctx.stroke();
        });

        const beamGrad = ctx.createRadialGradient(cx, cy, 10, cx, cy, 290);
        beamGrad.addColorStop(0, 'rgba(34, 211, 238, 0.3)');
        beamGrad.addColorStop(0.6, 'rgba(16, 185, 129, 0.14)');
        beamGrad.addColorStop(1, 'rgba(6, 182, 212, 0)');
        ctx.fillStyle = beamGrad;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.arc(cx, cy, 290, sweep - 0.68, sweep);
        ctx.closePath();
        ctx.fill();

        ctx.strokeStyle = 'rgba(103, 232, 249, 0.78)';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + Math.cos(sweep) * 290, cy + Math.sin(sweep) * 290);
        ctx.stroke();
        ctx.restore();
      }

      // Render Warships
      fleet.forEach((ship) => {
        const isSel = !isRadar && gs?.phase === 'deploy' && ship.id === selectedShipIdRef.current;
        if (isRadar) {
          if (ship.sunk || gs?.phase === 'finished') {
            drawWarship(ctx, ship.cells, ship.id, ship.sunk ? 'sunk' : 'friendly', false);
          }
        } else {
          drawWarship(ctx, ship.cells, ship.id, ship.sunk ? 'sunk' : 'friendly', isSel);
        }
      });

      // Clamped Deploy Ghost Warship Blueprint
      if (!isRadar && gs?.phase === 'deploy' && !gs.ready?.[uid] && hoverFleetCellRef.current !== null) {
        const sel = fleet.find((s) => s.id === selectedShipIdRef.current);
        if (sel) {
          const clamped = clampShipStartCell(hoverFleetCellRef.current, sel.length, isHorizontalRef.current, 8);
          const cand = canPlaceShipAt(fleet, sel.id, clamped, sel.length, isHorizontalRef.current, 8);
          if (cand) {
            drawWarship(ctx, cand, sel.id, 'preview_ok', false);
          } else {
            const hr = Math.floor(hoverFleetCellRef.current / 8);
            const hc = hoverFleetCellRef.current % 8;
            ctx.fillStyle = 'rgba(244, 63, 94, 0.45)';
            ctx.fillRect(PAD_L + hc * CELL + 2, PAD_T + hr * CELL + 2, CELL - 4, CELL - 4);
          }
        }
      }

      // Shot Markers: Splash Sonar Ripples vs Burning Flames on Warship Hits
      shots.forEach((shot) => {
        if (hiddenSet.has(shot.cell)) return;
        const r = Math.floor(shot.cell / 8);
        const c = shot.cell % 8;
        const tx = PAD_L + c * CELL + CELL / 2;
        const ty = PAD_T + r * CELL + CELL / 2;

        if (shot.result === 'miss') {
          const rip = (Math.sin(clock * 3.2 + shot.cell) + 1) * 2.2;
          ctx.strokeStyle = 'rgba(186, 230, 253, 0.55)';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.arc(tx, ty, 9 + rip, 0, Math.PI * 2);
          ctx.stroke();
          ctx.fillStyle = 'rgba(56, 189, 248, 0.72)';
          ctx.beginPath();
          ctx.arc(tx, ty, 3.5, 0, Math.PI * 2);
          ctx.fill();
        } else {
          const sway = Math.sin(clock * 14 + shot.cell * 2) * 3;
          ctx.save();
          const glow = ctx.createRadialGradient(tx, ty, 2, tx, ty, 22);
          glow.addColorStop(0, 'rgba(249, 115, 22, 0.72)');
          glow.addColorStop(1, 'rgba(249, 115, 22, 0)');
          ctx.fillStyle = glow;
          ctx.beginPath();
          ctx.arc(tx, ty, 22, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = '#ea580c';
          ctx.beginPath();
          ctx.moveTo(tx - 9, ty + 8);
          ctx.quadraticCurveTo(tx + sway, ty - 17, tx + 9, ty + 8);
          ctx.closePath();
          ctx.fill();

          ctx.fillStyle = '#fde047';
          ctx.beginPath();
          ctx.moveTo(tx - 5, ty + 7);
          ctx.quadraticCurveTo(tx + sway * 0.5, ty - 9, tx + 5, ty + 7);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }
      });

      // Rotating Target Aiming Reticle on Enemy Radar
      if (isRadar && gs?.phase === 'combat' && gs.currentTurn === uid && hoverRadarCellRef.current !== null) {
        const hcCell = hoverRadarCellRef.current;
        if (!shots.some((s) => s.cell === hcCell)) {
          const r = Math.floor(hcCell / 8);
          const c = hcCell % 8;
          const rx = PAD_L + c * CELL + CELL / 2;
          const ry = PAD_T + r * CELL + CELL / 2;

          ctx.save();
          ctx.fillStyle = 'rgba(34, 211, 238, 0.14)';
          ctx.fillRect(PAD_L + c * CELL + 1, PAD_T + r * CELL + 1, CELL - 2, CELL - 2);

          ctx.strokeStyle = 'rgba(34, 211, 238, 0.35)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(rx, PAD_T);
          ctx.lineTo(rx, PAD_T + AREA);
          ctx.moveTo(PAD_L, ry);
          ctx.lineTo(PAD_L + AREA, ry);
          ctx.stroke();

          ctx.translate(rx, ry);
          ctx.rotate(clock * 2.4);
          ctx.strokeStyle = '#67e8f9';
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          ctx.arc(0, 0, 17, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();

          ctx.fillStyle = '#fde047';
          ctx.font = '900 11px "JetBrains Mono", monospace';
          ctx.fillText(`${COLS[c]}${r + 1}`, rx, Math.max(PAD_T + 10, ry - 23));
        }
      }

      // Parabolic Ballistic Cruise Missiles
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

      // Outer Sonar Perimeter
      ctx.strokeStyle = isRadar ? 'rgba(34, 211, 238, 0.5)' : 'rgba(16, 185, 129, 0.5)';
      ctx.lineWidth = 2.4;
      ctx.strokeRect(PAD_L, PAD_T, AREA, AREA);

      juice.renderParticles(ctx, 1);
      juice.renderFlash(ctx, GRID_PX, GRID_PX);
      ctx.restore();
    };

    const stepMissiles = (
      missiles: MissileFlight[],
      juice: JuiceEngine,
      hiddenSet: Set<number>,
      dt: number
    ) => {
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
            juice.emitFloatingText(
              m.targetX,
              Math.max(46, m.targetY - 16),
              'SUNK!!',
              '#fde047',
              24,
              '#7f1d1d',
              1.1
            );
          } else if (m.result === 'hit') {
            soundService.playCannon();
            juice.addTrauma(0.45);
            juice.pulseZoom(1.06);
            juice.triggerFlash('#f97316', 0.24);
            juice.emitFireball(m.targetX, m.targetY, 1.1);
            juice.emitDebris(m.targetX, m.targetY, 12, '#cbd5e1', '#1e293b', 200, 240);
            juice.emitFloatingText(
              m.targetX,
              Math.max(46, m.targetY - 14),
              'HIT!',
              '#fef08a',
              21,
              '#7c2d12',
              0.9
            );
          } else {
            soundService.playMove();
            juice.emitRing(m.targetX, m.targetY, 44, '#e0f2fe', 3.5);
            juice.emitRing(m.targetX, m.targetY, 28, '#38bdf8', 2.5);
            juice.emitSmoke(m.targetX, m.targetY, 5, 'rgba(224, 242, 254, 0.7)', 1.6, 5);
            juice.emitSparks(m.targetX, m.targetY, 16, '#ffffff', '#38bdf8', 3.8);
            juice.emitFloatingText(
              m.targetX,
              Math.max(46, m.targetY - 12),
              'SPLASH',
              '#7dd3fc',
              15,
              '#082f49',
              0.75
            );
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
        if (gs && Math.random() < 0.28) {
          const rHits = (gs.shots?.[uid] || []).filter((s) => s.result !== 'miss');
          if (rHits.length > 0) {
            const pick = rHits[Math.floor(Math.random() * rHits.length)];
            if (!hiddenCellsRef.current.radar.has(pick.cell)) {
              const hx = PAD_L + (pick.cell % 8) * CELL + CELL / 2;
              const hy = PAD_T + Math.floor(pick.cell / 8) * CELL + CELL / 2;
              radarJuiceRef.current.emitSmoke(hx, hy - 6, 1, 'rgba(100, 116, 139, 0.55)', 0.7, 5);
            }
          }
          const fHits = (gs.shots?.[oUid] || []).filter((s) => s.result !== 'miss');
          if (fHits.length > 0) {
            const pick = fHits[Math.floor(Math.random() * fHits.length)];
            if (!hiddenCellsRef.current.fleet.has(pick.cell)) {
              const hx = PAD_L + (pick.cell % 8) * CELL + CELL / 2;
              const hy = PAD_T + Math.floor(pick.cell / 8) * CELL + CELL / 2;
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
  }, [CELL]);

  const myRemainingShips = myFleet.filter((s) => !s.sunk).length;
  const oppRemainingShips = oppFleet.filter((s) => !s.sunk).length;

  return (
    <div className="w-full max-w-6xl mx-auto flex flex-col items-center select-none gap-2.5 px-1 sm:px-3">
      {/* Command Status Strip */}
      <div className="w-full console-bezel rounded-2xl px-4 py-2.5 border border-cyan-500/35 flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm">
        <div className="flex items-center gap-2">
          <Shield className="w-4 h-4 text-emerald-400" />
          <span className="font-bold text-slate-300">Your Fleet:</span>
          <span className="font-['Outfit'] font-black text-emerald-300">{myRemainingShips}/4 Afloat</span>
        </div>

        <div
          className={`px-3.5 py-1 rounded-full text-[11px] font-black uppercase tracking-wider border ${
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
              : 'Step 1 • Position Fleet or Launch Battle'
            : gameState?.phase === 'finished'
            ? 'Naval Battle Complete'
            : isMyTurn
            ? '🎯 Your Turn — Click Enemy Sonar to Fire!'
            : `⏳ ${opponent?.nickname?.split(' ')[0] || 'CyberBot'} Firing...`}
        </div>

        <div className="flex items-center gap-2">
          <Crosshair className="w-4 h-4 text-rose-400" />
          <span className="font-bold text-slate-300">Enemy Fleet:</span>
          <span className="font-['Outfit'] font-black text-rose-300">{oppRemainingShips}/4 Afloat</span>
        </div>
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

      {/* Spacious Side-by-Side 60 FPS Tactical Warfare Canvases */}
      <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        {/* ENEMY SONAR RADAR (PRIMARY COMBAT DISPLAY) */}
        <div
          className={`lg:col-span-6 console-bezel rounded-3xl p-3 sm:p-4 border-2 transition relative ${
            isMyTurn ? 'border-cyan-400/65 shadow-[0_0_40px_rgba(6,182,212,0.2)]' : 'border-white/10'
          } flex flex-col justify-between gap-2.5`}
        >
          <div className="flex items-center justify-between">
            <span className="font-['Outfit'] font-black text-sm sm:text-base text-cyan-300 flex items-center gap-1.5">
              <Crosshair className="w-4 h-4" />
              Enemy Sonar Radar
            </span>
            <span className="text-xs font-mono font-bold text-slate-300">
              {myShots.filter((s) => s.result !== 'miss').length} / 11 Hits
            </span>
          </div>

          <div
            className="mx-auto aspect-square rounded-2xl overflow-hidden border-2 border-cyan-500/40 bg-[#02101a] shadow-2xl cursor-crosshair relative"
            style={{ width: 'min(100%, 53dvh, 460px)' }}
          >
            <canvas
              ref={radarCanvasRef}
              style={{ touchAction: 'manipulation' }}
              className="w-full h-full block select-none"
            />

            {/* Clear Deploy Overlay on Enemy Radar so players never click wondering why it won't shoot */}
            {isDeploy && !amIReady && (
              <div className="absolute inset-0 bg-slate-950/70 backdrop-blur-[2px] flex flex-col items-center justify-center p-5 text-center gap-3">
                <Rocket className="w-10 h-10 text-cyan-400 animate-bounce" />
                <div>
                  <h4 className="font-['Outfit'] font-black text-lg text-white">
                    Radar Locked During Setup
                  </h4>
                  <p className="text-xs text-slate-300 mt-1 max-w-[260px]">
                    Click ships on Home Waters to move/rotate, or jump right into combat now!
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

          <div className="grid grid-cols-4 gap-1.5">
            {oppFleet.map((ship) => (
              <div
                key={ship.id}
                className={`px-2 py-1.5 rounded-xl border text-center text-[10px] sm:text-xs font-bold transition ${
                  ship.sunk
                    ? 'bg-rose-950/75 border-rose-400/70 text-rose-300 line-through'
                    : 'bg-slate-900/80 border-white/10 text-slate-300'
                }`}
              >
                {ship.name.slice(0, 6)} ({ship.length})
              </div>
            ))}
          </div>
        </div>

        {/* YOUR HOME WATERS & FLEET SETUP */}
        <div
          className={`lg:col-span-6 console-bezel rounded-3xl p-3 sm:p-4 border-2 transition ${
            isDeploy && !amIReady ? 'border-amber-400/65 shadow-[0_0_40px_rgba(245,158,11,0.18)]' : 'border-white/10'
          } flex flex-col justify-between gap-2.5`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="font-['Outfit'] font-black text-sm sm:text-base text-emerald-300 flex items-center gap-1.5">
              <Anchor className="w-4 h-4" />
              Your Home Waters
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
              <span className="text-[11px] font-mono text-slate-400">Protected Harbor</span>
            )}
          </div>

          <div
            className={`mx-auto aspect-square rounded-2xl overflow-hidden border-2 border-emerald-500/40 bg-[#020e17] shadow-2xl ${
              isDeploy && !amIReady ? 'cursor-pointer' : ''
            }`}
            style={{ width: 'min(100%, 53dvh, 460px)' }}
          >
            <canvas
              ref={fleetCanvasRef}
              style={{ touchAction: 'manipulation' }}
              className="w-full h-full block select-none"
            />
          </div>

          {isDeploy && !amIReady ? (
            <div className="flex flex-col gap-2">
              <div className="grid grid-cols-4 gap-1.5">
                {myFleet.map((ship) => (
                  <button
                    key={ship.id}
                    type="button"
                    onClick={() => {
                      soundService.playClick();
                      setSelectedShipId(ship.id);
                    }}
                    className={`px-2 py-1.5 rounded-xl border text-[10px] sm:text-xs font-bold transition cursor-pointer ${
                      selectedShipId === ship.id
                        ? 'bg-amber-500 text-slate-950 border-amber-300 font-black'
                        : 'bg-slate-900 text-slate-300 border-white/10 hover:border-amber-400/50'
                    }`}
                  >
                    {ship.name.slice(0, 6)} ({ship.length})
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-4 gap-1.5">
              {myFleet.map((ship) => (
                <div
                  key={ship.id}
                  className={`px-2 py-1.5 rounded-xl border text-center text-[10px] sm:text-xs font-bold ${
                    ship.sunk
                      ? 'bg-rose-950/75 border-rose-500/50 text-rose-300 line-through'
                      : 'bg-emerald-950/45 border-emerald-500/40 text-emerald-300'
                  }`}
                >
                  {ship.name.slice(0, 6)} {ship.hits.length}/{ship.length}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
