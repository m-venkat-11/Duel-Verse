import React, { useEffect, useState, useRef } from 'react';
import type { ReactionRushState } from '../../types/game';
import type { AuthoritativeRoomState } from '../../types/room';
import { soundService } from '../../services/sound';

interface ReactionRushViewProps {
  room: AuthoritativeRoomState<ReactionRushState>;
  playerUid: string;
  onDispatchAction: (type: string, payload: any) => void;
}

export const ReactionRushView: React.FC<ReactionRushViewProps> = ({
  room,
  playerUid,
  onDispatchAction
}) => {
  const gameState = room.gameState;
  const [isSignalActive, setIsSignalActive] = useState(false);
  const [elapsedMs, setElapsedMs] = useState<number | null>(null);
  const tickRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const signalTimeRef = useRef<number | null>(null);

  useEffect(() => {
    let active = true;
    const initTimer = setTimeout(() => {
      if (!active) return;
      if (gameState.phase !== 'countdown') {
        setIsSignalActive(false);
        setElapsedMs(null);
        signalTimeRef.current = null;
        return;
      }

      const remainingMs = gameState.signalScheduledAt - Date.now();
      if (remainingMs <= 0) {
        setIsSignalActive(true);
        signalTimeRef.current = Date.now() - Math.abs(remainingMs);
        soundService.playSignalAlert?.();
      } else {
        setIsSignalActive(false);
        setElapsedMs(null);
        signalTimeRef.current = null;
      }
    }, 0);

    let signalTimer: ReturnType<typeof setTimeout> | null = null;
    if (gameState.phase === 'countdown') {
      const remainingMs = gameState.signalScheduledAt - Date.now();
      if (remainingMs > 0) {
        signalTimer = setTimeout(() => {
          if (!active) return;
          setIsSignalActive(true);
          signalTimeRef.current = Date.now();
          soundService.playSignalAlert?.();
        }, remainingMs);
      }
    }

    return () => {
      active = false;
      clearTimeout(initTimer);
      if (signalTimer) clearTimeout(signalTimer);
    };
  }, [gameState.phase, gameState.signalScheduledAt]);

  // Live elapsed timer while green signal is active
  useEffect(() => {
    if (isSignalActive && gameState.phase === 'countdown') {
      tickRef.current = setInterval(() => {
        if (signalTimeRef.current) {
          setElapsedMs(Date.now() - signalTimeRef.current);
        }
      }, 50);
    }
    return () => {
      if (tickRef.current) {
        clearInterval(tickRef.current);
        tickRef.current = null;
      }
    };
  }, [isSignalActive, gameState.phase]);

  const handleTap = () => {
    if (gameState.phase === 'round_result') return;
    soundService.playClick();
    onDispatchAction('REACTION_TAP', { tapTimestamp: Date.now() });
  };

  const myReactionMs = gameState.reactionTimes?.[playerUid];
  const myFalseStart = gameState.falseStarts?.[playerUid];
  const isRoundWinner = gameState.roundWinner === playerUid;

  const getReactionTier = (ms: number) => {
    if (ms < 160) return { label: '⚡ Super Fast!', color: 'text-violet-300' };
    if (ms < 230) return { label: '🔥 Lightning Reflex!', color: 'text-amber-300' };
    if (ms < 330) return { label: '👍 Nice Speed!', color: 'text-emerald-300' };
    if (ms < 450) return { label: 'Good', color: 'text-cyan-300' };
    return { label: 'A bit slow', color: 'text-rose-300' };
  };

  return (
    <div className="w-full max-w-4xl mx-auto flex flex-col items-center select-none gap-3 px-2">
      {/* Main Tap Pad */}
      <button
        onClick={handleTap}
        className={`w-full rounded-3xl flex flex-col items-center justify-center p-8 text-center cursor-pointer shadow-2xl transition-all duration-75 border-4 active:scale-95 select-none touch-manipulation ${
          gameState.phase === 'round_result'
            ? myFalseStart
              ? 'bg-rose-950 border-rose-500 shadow-rose-500/20'
              : isRoundWinner
              ? 'bg-emerald-950 border-emerald-400 shadow-emerald-500/20'
              : 'bg-slate-900 border-slate-700'
            : isSignalActive
            ? 'bg-emerald-500 border-white shadow-[0_0_60px_rgba(16,185,129,0.6)] scale-[1.02]'
            : 'bg-slate-900 border-rose-500/60 shadow-rose-900/20'
        }`}
        style={{ minHeight: 'min(60dvh, 460px)' }}
      >
        {gameState.phase === 'round_result' ? (
          <div className="flex flex-col items-center gap-3 animate-pop-in">
            {myFalseStart ? (
              <>
                <span className="text-6xl">⛔</span>
                <h3 className="text-3xl font-black font-['Outfit'] text-rose-400 tracking-tight">
                  Too Early!
                </h3>
                <p className="text-sm text-rose-200 font-medium">
                  Wait until the pad turns green before tapping!
                </p>
              </>
            ) : isRoundWinner ? (
              <>
                <span className="text-6xl">🏆</span>
                <h3 className="text-2xl font-black font-['Outfit'] text-emerald-300 tracking-tight">
                  Round Won!
                </h3>
                {myReactionMs && (
                  <div className="flex flex-col items-center gap-1">
                    <span className="text-5xl font-black font-['Outfit'] text-white tabular-nums">
                      {myReactionMs}
                      <span className="text-2xl text-emerald-400 ml-1">ms</span>
                    </span>
                    <span className={`text-sm font-bold ${getReactionTier(myReactionMs).color}`}>
                      {getReactionTier(myReactionMs).label}
                    </span>
                  </div>
                )}
              </>
            ) : (
              <>
                <span className="text-6xl">💨</span>
                <h3 className="text-2xl font-black font-['Outfit'] text-slate-200">
                  Opponent Was Faster
                </h3>
                <p className="text-xs text-slate-400 font-medium">Next round starting soon...</p>
              </>
            )}
          </div>
        ) : isSignalActive ? (
          <div className="flex flex-col items-center gap-2 animate-pop-in">
            <span className="text-7xl font-black text-slate-950">⚡</span>
            <h2 className="text-6xl font-black font-['Outfit'] text-slate-950 tracking-tight drop-shadow">
              TAP NOW!
            </h2>
            {elapsedMs !== null && (
              <span className="text-2xl font-black font-mono text-slate-800 tabular-nums">
                {elapsedMs}ms
              </span>
            )}
          </div>
        ) : (
          <div className="flex flex-col items-center gap-3">
            <div className="w-16 h-16 rounded-full border-4 border-rose-400/60 border-t-rose-400 animate-spin" />
            <h3 className="text-3xl font-black font-['Outfit'] text-rose-400 tracking-tight">
              WAIT...
            </h3>
            <p className="text-sm text-rose-200/75 font-medium">
              Get ready! Tap as soon as it turns green.
            </p>
          </div>
        )}
      </button>

      <p className="text-xs text-slate-400 font-medium text-center">
        Do not tap while red — tap fast as soon as you see green!
      </p>
    </div>
  );
};
