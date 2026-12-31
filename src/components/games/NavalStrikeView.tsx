import React, { useState, useEffect, useRef } from 'react';
import { Crosshair, RotateCw, Shuffle, Anchor, Shield } from 'lucide-react';
import type { NavalShip, NavalShot, NavalStrikeState } from '../../types/game';
import type { AuthoritativeRoomState } from '../../types/room';
import { canPlaceShipAt } from '../../engine/navalStrikeEngine';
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

  const radarJuiceRef = useRef(new JuiceEngine(320));
  const fleetJuiceRef = useRef(new JuiceEngine(320));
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

  const GRID_PX = 360;
  const PAD_L = 26;
  const PAD_T = 26;
  const AREA = 312;
  const CELL = AREA / 8;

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
        startX: isPlayerShot ? tx * 0.4 + 108 : tx * 0.4 + 108,
        startY: isPlayerShot ? GRID_PX + 10 : -10,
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
          text: isPlayerShot ? 'DIRECT HIT! FIRE BONUS SHOT!' : `${shooterLabel} HIT YOUR SHIP!`,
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
  }, [gameState?.lastShotInfo, opponent?.nickname, playerUid, N]);

  // Dual 60 FPS Naval Warfare Canvas Engine (Ocean Waves, 3D Shaded Ships, Radar Sweep, Missiles & Fireballs)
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
      const ship = fleet.find((s) => s.id === selectedShipIdRef.current);
      if (!ship) return;
      const cand = canPlaceShipAt(fleet, ship.id, cell, ship.length, isHorizontalRef.current, 8);
      if (!cand) {
        soundService.playFalseStart();
        fleetJuiceRef.current.addTrauma(0.18);
        return;
      }
      soundService.playMove();
      onDispatchRef.current('NAVAL_PLACE_SHIP', {
        shipId: ship.id,
        startCell: cell,
        horizontal: isHorizontalRef.current
      });
    };

    rCanvas.addEventListener('pointermove', onRadarMove);
    rCanvas.addEventListener('pointerleave', onRadarLeave);
    rCanvas.addEventListener('pointerdown', onRadarDown);
    fCanvas.addEventListener('pointermove', onFleetMove);
    fCanvas.addEventListener('pointerleave', onFleetLeave);
    fCanvas.addEventListener('pointerdown', onFleetDown);

    // Pro Warship Silhouette Renderer
    const drawWarship = (
      ctx: CanvasRenderingContext2D,
      cells: number[],
      shipId: string,
      mode: 'friendly' | 'sunk' | 'preview_ok' | 'preview_bad'
    ) => {
      if (!cells || cells.length === 0) return;
      const sorted = [...cells].sort((a, b) => a - b);
      const horiz = sorted.length === 1 || Math.abs(sorted[1] - sorted[0]) === 1;
      const r0 = Math.floor(sorted[0] / 8);
      const c0 = sorted[0] % 8;
      const rLast = Math.floor(sorted[sorted.length - 1] / 8);
      const cLast = sorted[sorted.length - 1] % 8;

      const x0 = PAD_L + c0 * CELL + 4;
      const y0 = PAD_T + r0 * CELL + 4;
      const w = (cLast - c0 + 1) * CELL - 8;
      const h = (rLast - r0 + 1) * CELL - 8;

      ctx.save();

      // Wake Halo in Water
      if (mode === 'friendly' || mode === 'sunk') {
        ctx.fillStyle = mode === 'sunk' ? 'rgba(225, 29, 72, 0.2)' : 'rgba(56, 189, 248, 0.16)';
        ctx.beginPath();
        ctx.roundRect(x0 - 3, y0 - 3, w + 6, h + 6, 14);
        ctx.fill();
      }

      // Hull Metallic Colors
      let topHull = '#94a3b8';
      let botHull = '#334155';
      let strokeCol = '#e2e8f0';
      if (mode === 'sunk') {
        topHull = '#7f1d1d';
        botHull = '#2c0909';
        strokeCol = '#f43f5e';
      } else if (mode === 'preview_ok') {
        topHull = 'rgba(16, 185, 129, 0.65)';
        botHull = 'rgba(6, 95, 70, 0.65)';
        strokeCol = '#6ee7b7';
      } else if (mode === 'preview_bad') {
        topHull = 'rgba(244, 63, 94, 0.6)';
        botHull = 'rgba(127, 29, 29, 0.6)';
        strokeCol = '#fda4af';
      }

      const hullGrad = horiz
        ? ctx.createLinearGradient(x0, y0, x0, y0 + h)
        : ctx.createLinearGradient(x0, y0, x0 + w, y0);
      hullGrad.addColorStop(0, topHull);
      hullGrad.addColorStop(0.55, mode === 'friendly' ? '#64748b' : topHull);
      hullGrad.addColorStop(1, botHull);

      ctx.fillStyle = hullGrad;
      ctx.strokeStyle = strokeCol;
      ctx.lineWidth = 1.6;

      // Draw Ship Polygon (Pointed Prow on Warships, Capsule Hull on Submarine)
      ctx.beginPath();
      if (shipId === 'submarine') {
        ctx.roundRect(x0 + 2, y0 + 2, w - 4, h - 4, Math.min(w, h) / 2);
      } else if (horiz) {
        const nose = Math.min(18, w * 0.24);
        ctx.moveTo(x0, y0 + 5);
        ctx.lineTo(x0 + w - nose, y0 + 2);
        ctx.lineTo(x0 + w, y0 + h / 2);
        ctx.lineTo(x0 + w - nose, y0 + h - 2);
        ctx.lineTo(x0, y0 + h - 5);
        ctx.closePath();
      } else {
        const nose = Math.min(18, h * 0.24);
        ctx.moveTo(x0 + 5, y0 + h);
        ctx.lineTo(x0 + 2, y0 + nose);
        ctx.lineTo(x0 + w / 2, y0);
        ctx.lineTo(x0 + w - 2, y0 + nose);
        ctx.lineTo(x0 + w - 5, y0 + h);
        ctx.closePath();
      }
      ctx.fill();
      ctx.stroke();

      // Superstructure & Gun Turrets (only solid hulls)
      if (mode === 'friendly' || mode === 'sunk') {
        const cx = x0 + w / 2;
        const cy = y0 + h / 2;
        ctx.fillStyle = mode === 'sunk' ? '#450a0a' : '#1e293b';
        ctx.strokeStyle = mode === 'sunk' ? '#fb7185' : '#cbd5e1';
        ctx.lineWidth = 1.2;

        if (shipId === 'submarine') {
          // Conning tower
          ctx.beginPath();
          ctx.roundRect(cx - 7, cy - 5, 14, 10, 4);
          ctx.fill();
          ctx.stroke();
        } else {
          // Center Armored Bridge
          ctx.beginPath();
          ctx.roundRect(cx - (horiz ? 11 : 7), cy - (horiz ? 7 : 11), horiz ? 22 : 14, horiz ? 14 : 22, 3);
          ctx.fill();
          ctx.stroke();

          // Gun Turret near bow
          const tx = horiz ? x0 + w * 0.72 : cx;
          const ty = horiz ? cy : y0 + h * 0.28;
          ctx.fillStyle = mode === 'sunk' ? '#7f1d1d' : '#475569';
          ctx.beginPath();
          ctx.arc(tx, ty, 5.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

          // Twin barrel cannons
          ctx.strokeStyle = mode === 'sunk' ? '#fca5a5' : '#f8fafc';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          if (horiz) {
            ctx.moveTo(tx, ty - 2);
            ctx.lineTo(tx + 9, ty - 2);
            ctx.moveTo(tx, ty + 2);
            ctx.lineTo(tx + 9, ty + 2);
          } else {
            ctx.moveTo(tx - 2, ty);
            ctx.lineTo(tx - 2, ty - 9);
            ctx.moveTo(tx + 2, ty);
            ctx.lineTo(tx + 2, ty - 9);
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

      // Deep Oceanic Depth Water Backdrop
      const ocean = ctx.createRadialGradient(GRID_PX / 2, GRID_PX / 2, 16, GRID_PX / 2, GRID_PX / 2, 260);
      if (isRadar) {
        ocean.addColorStop(0, '#062f42');
        ocean.addColorStop(0.65, '#031d2c');
        ocean.addColorStop(1, '#02101a');
      } else {
        ocean.addColorStop(0, '#072a3d');
        ocean.addColorStop(0.65, '#041a28');
        ocean.addColorStop(1, '#020e17');
      }
      ctx.fillStyle = ocean;
      ctx.fillRect(0, 0, GRID_PX, GRID_PX);

      // Screen shake & impact zoom
      ctx.translate(juice.offsetX, juice.offsetY);
      ctx.translate(GRID_PX / 2, GRID_PX / 2);
      ctx.scale(juice.zoom, juice.zoom);
      ctx.translate(-GRID_PX / 2, -GRID_PX / 2);

      // Animated Diagonal Ocean Caustic Wave Streaks
      ctx.save();
      ctx.strokeStyle = isRadar ? 'rgba(34, 211, 238, 0.08)' : 'rgba(56, 189, 248, 0.07)';
      ctx.lineWidth = 2;
      for (let w = 0; w < 7; w++) {
        const wy = PAD_T + ((w * 48 + clock * 14) % AREA);
        ctx.beginPath();
        for (let px = PAD_L; px <= PAD_L + AREA; px += 16) {
          const offsetY = Math.sin(px * 0.05 + clock * 2.2 + w) * 3.5;
          if (px === PAD_L) ctx.moveTo(px, wy + offsetY);
          else ctx.lineTo(px, wy + offsetY);
        }
        ctx.stroke();
      }
      ctx.restore();

      // Axis Coordinate Labels A-H / 1-8
      ctx.fillStyle = isRadar ? 'rgba(34, 211, 238, 0.72)' : 'rgba(110, 231, 183, 0.72)';
      ctx.font = '800 9px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (let i = 0; i < 8; i++) {
        ctx.fillText(COLS[i], PAD_L + i * CELL + CELL / 2, 13);
        ctx.fillText(String(i + 1), 13, PAD_T + i * CELL + CELL / 2);
      }

      // Tactical Grid Lines
      ctx.strokeStyle = isRadar ? 'rgba(34, 211, 238, 0.2)' : 'rgba(16, 185, 129, 0.18)';
      ctx.lineWidth = 1;
      for (let i = 0; i <= 8; i++) {
        ctx.beginPath();
        ctx.moveTo(PAD_L + i * CELL, PAD_T);
        ctx.lineTo(PAD_L + i * CELL, PAD_T + AREA);
        ctx.moveTo(PAD_L, PAD_T + i * CELL);
        ctx.lineTo(PAD_L + AREA, PAD_T + i * CELL);
        ctx.stroke();
      }

      // Sweeping Sonar Radar Beam on Enemy Radar
      if (isRadar) {
        const cx = PAD_L + AREA / 2;
        const cy = PAD_T + AREA / 2;
        const sweep = (clock * 1.45) % (Math.PI * 2);
        ctx.save();
        ctx.beginPath();
        ctx.rect(PAD_L, PAD_T, AREA, AREA);
        ctx.clip();

        // Faint range rings
        ctx.strokeStyle = 'rgba(34, 211, 238, 0.14)';
        [52, 104, 152].forEach((rr) => {
          ctx.beginPath();
          ctx.arc(cx, cy, rr, 0, Math.PI * 2);
          ctx.stroke();
        });

        // Rotating Radar Cone Slice
        const beamGrad = ctx.createRadialGradient(cx, cy, 8, cx, cy, 220);
        beamGrad.addColorStop(0, 'rgba(34, 211, 238, 0.28)');
        beamGrad.addColorStop(0.6, 'rgba(16, 185, 129, 0.14)');
        beamGrad.addColorStop(1, 'rgba(6, 182, 212, 0)');
        ctx.fillStyle = beamGrad;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.arc(cx, cy, 220, sweep - 0.65, sweep);
        ctx.closePath();
        ctx.fill();

        // Leading Sonar Beam Hairline
        ctx.strokeStyle = 'rgba(103, 232, 249, 0.72)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + Math.cos(sweep) * 220, cy + Math.sin(sweep) * 220);
        ctx.stroke();
        ctx.restore();
      }

      // Render Warships (Friendly fleet always visible; Enemy ships revealed when SUNK or match over!)
      fleet.forEach((ship) => {
        if (isRadar) {
          const revealed = ship.sunk || gs?.phase === 'finished';
          if (revealed) {
            drawWarship(ctx, ship.cells, ship.id, ship.sunk ? 'sunk' : 'friendly');
          }
        } else {
          drawWarship(ctx, ship.cells, ship.id, ship.sunk ? 'sunk' : 'friendly');
        }
      });

      // Deploy Blueprint Preview Ghost Ship on Home Waters
      if (!isRadar && gs?.phase === 'deploy' && !gs.ready?.[uid] && hoverFleetCellRef.current !== null) {
        const sel = fleet.find((s) => s.id === selectedShipIdRef.current);
        if (sel) {
          const cand = canPlaceShipAt(fleet, sel.id, hoverFleetCellRef.current, sel.length, isHorizontalRef.current, 8);
          if (cand) {
            drawWarship(ctx, cand, sel.id, 'preview_ok');
          } else {
            const hr = Math.floor(hoverFleetCellRef.current / 8);
            const hc = hoverFleetCellRef.current % 8;
            ctx.fillStyle = 'rgba(244, 63, 94, 0.45)';
            ctx.fillRect(PAD_L + hc * CELL + 2, PAD_T + hr * CELL + 2, CELL - 4, CELL - 4);
          }
        }
      }

      // Draw Shot Markers (Splash Buoys & Burning Hull Fires)
      shots.forEach((shot) => {
        if (hiddenSet.has(shot.cell)) return;
        const r = Math.floor(shot.cell / 8);
        const c = shot.cell % 8;
        const tx = PAD_L + c * CELL + CELL / 2;
        const ty = PAD_T + r * CELL + CELL / 2;

        if (shot.result === 'miss') {
          const rip = (Math.sin(clock * 3 + shot.cell) + 1) * 1.8;
          ctx.strokeStyle = 'rgba(186, 230, 253, 0.55)';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.arc(tx, ty, 7 + rip, 0, Math.PI * 2);
          ctx.stroke();
          ctx.fillStyle = 'rgba(56, 189, 248, 0.65)';
          ctx.beginPath();
          ctx.arc(tx, ty, 3, 0, Math.PI * 2);
          ctx.fill();
        } else {
          // Animated Burning Fire Flame on Hit / Sunk Cell
          const sway = Math.sin(clock * 14 + shot.cell * 2) * 2.5;
          ctx.save();
          // Ember glow
          const glow = ctx.createRadialGradient(tx, ty, 2, tx, ty, 18);
          glow.addColorStop(0, 'rgba(249, 115, 22, 0.65)');
          glow.addColorStop(1, 'rgba(249, 115, 22, 0)');
          ctx.fillStyle = glow;
          ctx.beginPath();
          ctx.arc(tx, ty, 18, 0, Math.PI * 2);
          ctx.fill();

          // Outer flame
          ctx.fillStyle = '#f97316';
          ctx.beginPath();
          ctx.moveTo(tx - 7, ty + 6);
          ctx.quadraticCurveTo(tx + sway, ty - 14, tx + 7, ty + 6);
          ctx.closePath();
          ctx.fill();

          // Bright white-yellow core
          ctx.fillStyle = '#fef08a';
          ctx.beginPath();
          ctx.moveTo(tx - 4, ty + 6);
          ctx.quadraticCurveTo(tx + sway * 0.5, ty - 7, tx + 4, ty + 6);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }
      });

      // Radar Aiming Reticle on Hover
      if (isRadar && gs?.phase === 'combat' && gs.currentTurn === uid && hoverRadarCellRef.current !== null) {
        const hcCell = hoverRadarCellRef.current;
        if (!shots.some((s) => s.cell === hcCell)) {
          const r = Math.floor(hcCell / 8);
          const c = hcCell % 8;
          const rx = PAD_L + c * CELL + CELL / 2;
          const ry = PAD_T + r * CELL + CELL / 2;

          ctx.save();
          ctx.strokeStyle = 'rgba(34, 211, 238, 0.35)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(rx, PAD_T);
          ctx.lineTo(rx, PAD_T + AREA);
          ctx.moveTo(PAD_L, ry);
          ctx.lineTo(PAD_L + AREA, ry);
          ctx.stroke();

          ctx.translate(rx, ry);
          ctx.rotate(clock * 2.2);
          ctx.strokeStyle = '#67e8f9';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(0, 0, 14, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();

          // Target Coordinate Tag
          ctx.fillStyle = '#fef08a';
          ctx.font = '900 10px "JetBrains Mono", monospace';
          ctx.fillText(`${COLS[c]}${r + 1}`, rx, Math.max(PAD_T + 8, ry - 18));
        }
      }

      // Render In-Flight Ballistic Missiles
      missiles.forEach((m) => {
        const p = Math.min(1, m.progress);
        const mx = m.startX + (m.targetX - m.startX) * p;
        const myBase = m.startY + (m.targetY - m.startY) * p;
        const arcHeight = Math.sin(p * Math.PI) * 58;
        const my = myBase - arcHeight;

        // Ground shadow
        ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
        ctx.beginPath();
        ctx.ellipse(mx, myBase, 5, 2.5, 0, 0, Math.PI * 2);
        ctx.fill();

        // Missile nose + fiery tail
        const dx = m.targetX - m.startX;
        const dy = (m.targetY - m.startY) - Math.cos(p * Math.PI) * 140;
        const angle = Math.atan2(dy, dx);

        ctx.save();
        ctx.translate(mx, my);
        ctx.rotate(angle);
        ctx.fillStyle = '#f8fafc';
        ctx.beginPath();
        ctx.moveTo(9, 0);
        ctx.lineTo(-7, -3.5);
        ctx.lineTo(-7, 3.5);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = '#fbbf24';
        ctx.beginPath();
        ctx.arc(-8, 0, 3.5 + Math.random() * 2, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      });

      // Outer Sonar Frame
      ctx.strokeStyle = isRadar ? 'rgba(34, 211, 238, 0.45)' : 'rgba(16, 185, 129, 0.45)';
      ctx.lineWidth = 2;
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
        const my = m.startY + (m.targetY - m.startY) * p - Math.sin(p * Math.PI) * 58;

        if (Math.random() < 0.75) {
          juice.emitSmoke(mx, my, 1, 'rgba(203, 213, 225, 0.65)', 0.8, 4);
          juice.emitSparks(mx, my, 2, '#fef08a', '#f97316', 1.6);
        }

        if (m.progress >= 1 && !m.impacted) {
          m.impacted = true;
          hiddenSet.delete(m.cell);
          if (m.result === 'sunk') {
            soundService.playVictory();
            juice.addTrauma(0.7);
            juice.pulseZoom(1.1);
            juice.triggerFlash('#ef4444', 0.35);
            juice.triggerSpeedLines('#fbbf24', 0.65);
            juice.emitFireball(m.targetX, m.targetY, 1.45);
            juice.emitDebris(m.targetX, m.targetY, 16, '#94a3b8', '#0f172a', 240, 260);
            juice.emitFloatingText(
              m.targetX,
              Math.max(40, m.targetY - 14),
              'SUNK!!',
              '#fde047',
              22,
              '#7f1d1d',
              1.1
            );
          } else if (m.result === 'hit') {
            soundService.playCannon();
            juice.addTrauma(0.42);
            juice.pulseZoom(1.06);
            juice.triggerFlash('#f97316', 0.24);
            juice.emitFireball(m.targetX, m.targetY, 1.05);
            juice.emitDebris(m.targetX, m.targetY, 10, '#cbd5e1', '#1e293b', 180, 240);
            juice.emitFloatingText(
              m.targetX,
              Math.max(40, m.targetY - 12),
              'HIT!',
              '#fef08a',
              19,
              '#7c2d12',
              0.9
            );
          } else {
            soundService.playMove();
            juice.emitRing(m.targetX, m.targetY, 38, '#e0f2fe', 3);
            juice.emitRing(m.targetX, m.targetY, 24, '#38bdf8', 2);
            juice.emitSparks(m.targetX, m.targetY, 14, '#ffffff', '#38bdf8', 3.4);
            juice.emitFloatingText(
              m.targetX,
              Math.max(40, m.targetY - 10),
              'SPLASH',
              '#7dd3fc',
              14,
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

        // Ambient burning smoke rising from damaged hull tiles
        const gs = gameStateRef.current;
        const uid = playerUidRef.current;
        const oUid = oppUidRef.current;
        if (gs && Math.random() < 0.25) {
          const rHits = (gs.shots?.[uid] || []).filter((s) => s.result !== 'miss');
          if (rHits.length > 0) {
            const pick = rHits[Math.floor(Math.random() * rHits.length)];
            if (!hiddenCellsRef.current.radar.has(pick.cell)) {
              const hx = PAD_L + (pick.cell % 8) * CELL + CELL / 2;
              const hy = PAD_T + Math.floor(pick.cell / 8) * CELL + CELL / 2;
              radarJuiceRef.current.emitSmoke(hx, hy - 4, 1, 'rgba(100, 116, 139, 0.5)', 0.6, 4);
            }
          }
          const fHits = (gs.shots?.[oUid] || []).filter((s) => s.result !== 'miss');
          if (fHits.length > 0) {
            const pick = fHits[Math.floor(Math.random() * fHits.length)];
            if (!hiddenCellsRef.current.fleet.has(pick.cell)) {
              const hx = PAD_L + (pick.cell % 8) * CELL + CELL / 2;
              const hy = PAD_T + Math.floor(pick.cell / 8) * CELL + CELL / 2;
              fleetJuiceRef.current.emitSmoke(hx, hy - 4, 1, 'rgba(100, 116, 139, 0.5)', 0.6, 4);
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

  const myRemainingShips = myFleet.filter((s) => !s.sunk).length;
  const oppRemainingShips = oppFleet.filter((s) => !s.sunk).length;

  return (
    <div className="w-full max-w-4xl mx-auto flex flex-col items-center select-none gap-2.5 px-1">
      {/* Command Status Strip */}
      <div className="w-full console-bezel rounded-2xl p-3 border border-cyan-500/30 flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm">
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
              : 'Step 1 • Position Your Fleet Below'
            : gameState?.phase === 'finished'
            ? 'Naval Battle Complete'
            : isMyTurn
            ? '🎯 Your Salvo — Click Enemy Radar'
            : `⏳ ${opponent?.nickname?.split(' ')[0] || 'CyberBot'} Firing...`}
        </div>

        <div className="flex items-center gap-2">
          <Crosshair className="w-4 h-4 text-rose-400" />
          <span className="font-bold text-slate-300">Hostile Fleet:</span>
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

      {/* Twin 60 FPS Ocean Warfare Canvases */}
      <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-start">
        {/* ENEMY SONAR RADAR CANVAS */}
        <div
          className={`lg:col-span-6 console-bezel rounded-3xl p-3 sm:p-4 border-2 transition ${
            isMyTurn ? 'border-cyan-400/60 shadow-[0_0_35px_rgba(6,182,212,0.18)]' : 'border-white/10'
          } flex flex-col gap-2.5`}
        >
          <div className="flex items-center justify-between">
            <span className="font-['Outfit'] font-black text-sm sm:text-base text-cyan-300 flex items-center gap-1.5">
              <Crosshair className="w-4 h-4" />
              Enemy Sonar Radar
            </span>
            <span className="text-[11px] font-mono text-slate-400">
              {myShots.filter((s) => s.result !== 'miss').length} / 11 Hits
            </span>
          </div>

          <div className="w-full max-w-[340px] mx-auto aspect-square rounded-2xl overflow-hidden border border-cyan-500/35 bg-[#02101a] shadow-2xl cursor-crosshair">
            <canvas
              ref={radarCanvasRef}
              style={{ touchAction: 'manipulation' }}
              className="w-full h-full block select-none"
            />
          </div>

          <div className="grid grid-cols-4 gap-1.5">
            {oppFleet.map((ship) => (
              <div
                key={ship.id}
                className={`px-2 py-1.5 rounded-xl border text-center text-[10px] font-bold transition ${
                  ship.sunk
                    ? 'bg-rose-950/70 border-rose-400/60 text-rose-300 line-through'
                    : 'bg-slate-900/80 border-white/10 text-slate-300'
                }`}
              >
                {ship.name.slice(0, 5)} ({ship.length})
              </div>
            ))}
          </div>
        </div>

        {/* YOUR HOME WATERS CANVAS & DEPLOYMENT */}
        <div
          className={`lg:col-span-6 console-bezel rounded-3xl p-3 sm:p-4 border-2 transition ${
            isDeploy && !amIReady ? 'border-amber-400/60 shadow-[0_0_35px_rgba(245,158,11,0.16)]' : 'border-white/10'
          } flex flex-col gap-2.5`}
        >
          <div className="flex items-center justify-between">
            <span className="font-['Outfit'] font-black text-sm sm:text-base text-emerald-300 flex items-center gap-1.5">
              <Anchor className="w-4 h-4" />
              Your Home Waters
            </span>
            {isDeploy && !amIReady && (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    soundService.playClick();
                    setIsHorizontal((h) => !h);
                  }}
                  className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-white/10 text-[11px] font-bold text-amber-300 flex items-center gap-1 cursor-pointer"
                >
                  <RotateCw className="w-3 h-3" />
                  <span>{isHorizontal ? 'Horiz' : 'Vert'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    soundService.playClick();
                    onDispatchAction('NAVAL_RANDOMIZE', {});
                  }}
                  className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-white/10 text-[11px] font-bold text-cyan-300 flex items-center gap-1 cursor-pointer"
                >
                  <Shuffle className="w-3 h-3" />
                  <span>Shuffle</span>
                </button>
              </div>
            )}
          </div>

          <div
            className={`w-full max-w-[340px] mx-auto aspect-square rounded-2xl overflow-hidden border border-emerald-500/35 bg-[#020e17] shadow-2xl ${
              isDeploy && !amIReady ? 'cursor-pointer' : ''
            }`}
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
                    className={`px-2 py-1.5 rounded-xl border text-[10px] font-bold transition cursor-pointer ${
                      selectedShipId === ship.id
                        ? 'bg-amber-500 text-slate-950 border-amber-300 font-black'
                        : 'bg-slate-900 text-slate-300 border-white/10 hover:border-amber-400/50'
                    }`}
                  >
                    {ship.name.slice(0, 5)} ({ship.length})
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => {
                  soundService.playGoal();
                  onDispatchAction('NAVAL_READY', {});
                }}
                className="w-full btn-arcade btn-arcade-cyan py-3 rounded-2xl text-slate-950 font-black text-sm"
              >
                🚀 Deploy Fleet &amp; Begin Battle
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-4 gap-1.5">
              {myFleet.map((ship) => (
                <div
                  key={ship.id}
                  className={`px-2 py-1.5 rounded-xl border text-center text-[10px] font-bold ${
                    ship.sunk
                      ? 'bg-rose-950/70 border-rose-500/50 text-rose-300 line-through'
                      : 'bg-emerald-950/40 border-emerald-500/35 text-emerald-300'
                  }`}
                >
                  {ship.name.slice(0, 5)} {ship.hits.length}/{ship.length}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
