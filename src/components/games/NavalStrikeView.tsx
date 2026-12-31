import React, { useState, useEffect, useRef } from 'react';
import { Crosshair, RotateCw, Shuffle, Anchor, Shield, Flame } from 'lucide-react';
import type { NavalStrikeState } from '../../types/game';
import type { AuthoritativeRoomState } from '../../types/room';
import { canPlaceShipAt } from '../../engine/navalStrikeEngine';
import { soundService } from '../../services/sound';

interface NavalStrikeViewProps {
  room: AuthoritativeRoomState<NavalStrikeState>;
  playerUid: string;
  onDispatchAction: (type: string, payload: any) => void;
}

const COLS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];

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
  const [hoverDeployCell, setHoverDeployCell] = useState<number | null>(null);
  const [salvoAlert, setSalvoAlert] = useState<{ text: string; tone: 'hit' | 'sunk' | 'miss' } | null>(null);
  const prevShotTsRef = useRef<number>(0);

  const myFleet = gameState?.fleets?.[playerUid] || [];
  const oppFleet = gameState?.fleets?.[oppUid] || [];
  const myShots = gameState?.shots?.[playerUid] || [];
  const oppShots = gameState?.shots?.[oppUid] || [];

  const myShotMap = new Map(myShots.map((s) => [s.cell, s]));
  const oppShotMap = new Map(oppShots.map((s) => [s.cell, s]));
  const isDeploy = gameState?.phase === 'deploy';
  const amIReady = Boolean(gameState?.ready?.[playerUid]);
  const isMyTurn = gameState?.phase === 'combat' && gameState?.currentTurn === playerUid;

  // Audio & dramatic tactical alert on incoming / outgoing shots
  useEffect(() => {
    const info = gameState?.lastShotInfo;
    if (info && info.timestamp > prevShotTsRef.current) {
      prevShotTsRef.current = info.timestamp;
      const shooterLabel = info.shooterUid === playerUid ? 'YOU' : opponent?.nickname?.split(' ')[0] || 'RIVAL';

      if (info.result === 'sunk') {
        soundService.playVictory();
        soundService.triggerHaptic([40, 25, 70]);
        setSalvoAlert({
          text: `${shooterLabel} SUNK ${info.shipName?.toUpperCase() || 'WARSHIP'}!!`,
          tone: 'sunk'
        });
      } else if (info.result === 'hit') {
        soundService.playCannon();
        soundService.triggerHaptic(35);
        setSalvoAlert({
          text: info.shooterUid === playerUid ? 'DIRECT HIT! BONUS SHOT!' : `${shooterLabel} HIT YOUR HULL!`,
          tone: 'hit'
        });
      } else {
        soundService.playMove();
        setSalvoAlert({
          text: `${shooterLabel} MISSED — SPLASH!`,
          tone: 'miss'
        });
      }

      const timer = window.setTimeout(() => setSalvoAlert(null), 1800);
      return () => window.clearTimeout(timer);
    }
  }, [gameState?.lastShotInfo, opponent?.nickname, playerUid]);

  const handleDeployCellClick = (cellIdx: number) => {
    if (!isDeploy || amIReady) return;
    const cand = canPlaceShipAt(
      myFleet,
      selectedShipId,
      cellIdx,
      myFleet.find((s) => s.id === selectedShipId)?.length || 2,
      isHorizontal,
      N
    );
    if (!cand) {
      soundService.playFalseStart();
      return;
    }
    soundService.playMove();
    onDispatchAction('NAVAL_PLACE_SHIP', {
      shipId: selectedShipId,
      startCell: cellIdx,
      horizontal: isHorizontal
    });
  };

  const handleFireRadar = (cellIdx: number) => {
    if (!isMyTurn || myShotMap.has(cellIdx)) return;
    onDispatchAction('NAVAL_FIRE', { cell: cellIdx });
  };

  const selectedShipObj = myFleet.find((s) => s.id === selectedShipId);
  const previewCells =
    isDeploy && !amIReady && hoverDeployCell !== null && selectedShipObj
      ? canPlaceShipAt(myFleet, selectedShipId, hoverDeployCell, selectedShipObj.length, isHorizontal, N)
      : null;

  const previewSet = new Set(previewCells || []);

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
              : 'Deployment • Position Your Fleet'
            : gameState?.phase === 'finished'
            ? 'Naval Battle Complete'
            : isMyTurn
            ? '🎯 Your Salvo — Fire Radar'
            : `⏳ ${opponent?.nickname?.split(' ')[0] || 'Rival'} Aiming...`}
        </div>

        <div className="flex items-center gap-2">
          <Crosshair className="w-4 h-4 text-rose-400" />
          <span className="font-bold text-slate-300">Hostile Fleet:</span>
          <span className="font-['Outfit'] font-black text-rose-300">{oppRemainingShips}/4 Afloat</span>
        </div>
      </div>

      {/* Live Strike Alert Banner */}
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

      {/* Dual Tactical Grids */}
      <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* ENEMY SONAR RADAR (Combat Primary) */}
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

          <div
            className="rounded-2xl p-2 bg-[#02121d] border border-cyan-500/25 relative overflow-hidden w-full max-w-[340px] mx-auto"
            style={{ boxShadow: 'inset 0 0 30px rgba(6, 182, 212, 0.12)' }}
          >
            <div className="grid grid-cols-8 gap-1 mb-1 text-center text-[9px] font-mono font-bold text-cyan-500/60">
              {COLS.map((c) => (
                <span key={c}>{c}</span>
              ))}
            </div>

            <div className="grid grid-cols-8 gap-1 aspect-square relative z-10">
              {Array.from({ length: N * N }).map((_, cellIdx) => {
                const shot = myShotMap.get(cellIdx);
                const sunkShip = oppFleet.find((s) => s.sunk && s.cells.includes(cellIdx));
                const revealRemaining =
                  gameState?.phase === 'finished' && oppFleet.some((s) => s.cells.includes(cellIdx));
                const canFire = isMyTurn && !shot;

                return (
                  <button
                    key={cellIdx}
                    type="button"
                    disabled={!canFire}
                    onClick={() => handleFireRadar(cellIdx)}
                    className={`rounded-md sm:rounded-lg aspect-square flex items-center justify-center text-xs sm:text-sm font-black transition-all relative ${
                      sunkShip
                        ? 'bg-rose-700/80 border border-rose-300 shadow-[0_0_12px_rgba(244,63,94,0.5)]'
                        : shot?.result === 'hit'
                        ? 'bg-amber-600/75 border border-amber-300 animate-pulse'
                        : shot?.result === 'miss'
                        ? 'bg-slate-900/90 border border-cyan-900/50'
                        : revealRemaining
                        ? 'bg-rose-950/60 border border-rose-500/40'
                        : canFire
                        ? 'bg-cyan-950/45 hover:bg-cyan-500/35 border border-cyan-500/25 hover:border-cyan-300 cursor-crosshair hover:scale-105'
                        : 'bg-cyan-950/25 border border-cyan-500/15 cursor-default'
                    }`}
                  >
                    {sunkShip ? (
                      <span>☠️</span>
                    ) : shot?.result === 'hit' ? (
                      <Flame className="w-3.5 h-3.5 text-yellow-200 fill-amber-400" />
                    ) : shot?.result === 'miss' ? (
                      <span className="w-2 h-2 rounded-full bg-cyan-400/50" />
                    ) : revealRemaining ? (
                      <span className="w-2 h-2 rounded-sm bg-rose-400/70" />
                    ) : null}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Hostile Ship Sink Checklist */}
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

        {/* YOUR HOME FLEET GRID & DEPLOYMENT CONTROLS */}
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

          <div className="rounded-2xl p-2 bg-[#04131c] border border-emerald-500/25 w-full max-w-[340px] mx-auto">
            <div className="grid grid-cols-8 gap-1 mb-1 text-center text-[9px] font-mono font-bold text-emerald-500/60">
              {COLS.map((c) => (
                <span key={c}>{c}</span>
              ))}
            </div>

            <div className="grid grid-cols-8 gap-1 aspect-square">
              {Array.from({ length: N * N }).map((_, cellIdx) => {
                const ship = myFleet.find((s) => s.cells.includes(cellIdx));
                const shot = oppShotMap.get(cellIdx);
                const isSelectedShip = isDeploy && !amIReady && ship?.id === selectedShipId;
                const isPreview = previewSet.has(cellIdx);
                const isBadHover = isDeploy && !amIReady && hoverDeployCell === cellIdx && !previewCells;

                return (
                  <button
                    key={cellIdx}
                    type="button"
                    disabled={!isDeploy || amIReady}
                    onMouseEnter={() => isDeploy && !amIReady && setHoverDeployCell(cellIdx)}
                    onMouseLeave={() => hoverDeployCell === cellIdx && setHoverDeployCell(null)}
                    onClick={() => handleDeployCellClick(cellIdx)}
                    className={`rounded-md sm:rounded-lg aspect-square flex items-center justify-center transition-all relative ${
                      shot && ship
                        ? ship.sunk
                          ? 'bg-rose-700/85 border border-rose-300'
                          : 'bg-amber-600/80 border border-amber-300 animate-pulse'
                        : isPreview
                        ? 'bg-emerald-500/50 border-2 border-emerald-300'
                        : isBadHover
                        ? 'bg-rose-500/40 border border-rose-400'
                        : ship
                        ? isSelectedShip
                          ? 'bg-amber-500/65 border-2 border-amber-300'
                          : 'bg-emerald-600/65 border border-emerald-400/70'
                        : shot?.result === 'miss'
                        ? 'bg-slate-900/90 border border-cyan-900/40'
                        : 'bg-slate-900/55 border border-white/5'
                    } ${isDeploy && !amIReady ? 'cursor-pointer' : 'cursor-default'}`}
                  >
                    {shot && ship ? (
                      <Flame className="w-3.5 h-3.5 text-yellow-200 fill-rose-500" />
                    ) : shot?.result === 'miss' ? (
                      <span className="w-2 h-2 rounded-full bg-cyan-400/45" />
                    ) : ship ? (
                      <span className="w-2 h-2 rounded-sm bg-white/60" />
                    ) : null}
                  </button>
                );
              })}
            </div>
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
