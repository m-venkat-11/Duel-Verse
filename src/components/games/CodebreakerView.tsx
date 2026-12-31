import React, { useState, useEffect, useRef } from 'react';
import { Lock, Shuffle, Check, RotateCcw, KeyRound, EyeOff } from 'lucide-react';
import type { CodebreakerState } from '../../types/game';
import type { AuthoritativeRoomState } from '../../types/room';
import { GEM_COLORS, generateRandomCipher } from '../../engine/codebreakerEngine';
import { soundService } from '../../services/sound';

interface CodebreakerViewProps {
  room: AuthoritativeRoomState<CodebreakerState>;
  playerUid: string;
  onDispatchAction: (type: string, payload: any) => void;
}

type NoteMark = 'none' | 'ruled_out' | 'confirmed';

export const CodebreakerView: React.FC<CodebreakerViewProps> = ({
  room,
  playerUid,
  onDispatchAction
}) => {
  const gameState = room.gameState;
  const codeLen = gameState?.codeLength || 4;
  const maxAttempts = gameState?.maxAttempts || 10;

  const players = Object.values(room.players);
  const opponent = players.find((p) => p.uid !== playerUid);
  const oppUid = opponent?.uid || 'bot_rival';

  const [secretDraft, setSecretDraft] = useState<number[]>(() => generateRandomCipher(codeLen));
  const [activeSecretSlot, setActiveSecretSlot] = useState<number>(0);

  const [guessDraft, setGuessDraft] = useState<(number | null)[]>(() => Array(codeLen).fill(null));
  const [activeGuessSlot, setActiveGuessSlot] = useState<number>(0);
  const [gemNotes, setGemNotes] = useState<Record<number, NoteMark>>({});
  const [statusBanner, setStatusBanner] = useState<string | null>(null);
  const prevOppCountRef = useRef<number>(0);

  const myGuesses = gameState?.guesses?.[playerUid] || [];
  const oppGuesses = gameState?.guesses?.[oppUid] || [];
  const amILocked = Boolean(gameState?.locked?.[playerUid]);
  const amIExhausted = Boolean(gameState?.exhausted?.[playerUid]);
  const oppSecret = gameState?.secrets?.[oppUid] || [];

  // Play tactile cue when opponent makes a deduction progress
  useEffect(() => {
    if (oppGuesses.length > prevOppCountRef.current) {
      prevOppCountRef.current = oppGuesses.length;
      const last = oppGuesses[oppGuesses.length - 1];
      if (last && last.exact === codeLen) {
        soundService.playDefeat();
        setStatusBanner(`${opponent?.nickname?.split(' ')[0] || 'Rival'} cracked your vault!`);
      } else if (last && last.exact >= 2) {
        soundService.playNotification();
      }
    } else {
      prevOppCountRef.current = oppGuesses.length;
    }
  }, [oppGuesses, codeLen, opponent?.nickname]);

  const handlePickSecretGem = (colorId: number) => {
    soundService.playClick();
    setSecretDraft((prev) => {
      const next = [...prev];
      next[activeSecretSlot] = colorId;
      return next;
    });
    setActiveSecretSlot((prev) => (prev + 1) % codeLen);
  };

  const handleLockSecret = () => {
    soundService.playScore();
    onDispatchAction('CODEBREAKER_LOCK', { secretCode: secretDraft });
  };

  const handlePickGuessGem = (colorId: number) => {
    if (gameState?.phase !== 'cracking' || amIExhausted) return;
    soundService.playMove();
    setGuessDraft((prev) => {
      const next = [...prev];
      next[activeGuessSlot] = colorId;
      const nextEmpty = next.findIndex((val, i) => i > activeGuessSlot && val === null);
      if (nextEmpty !== -1) {
        setActiveGuessSlot(nextEmpty);
      } else {
        const anyEmpty = next.findIndex((val) => val === null);
        setActiveGuessSlot(anyEmpty !== -1 ? anyEmpty : (activeGuessSlot + 1) % codeLen);
      }
      return next;
    });
  };

  const handleSubmitGuess = () => {
    if (gameState?.phase !== 'cracking' || amIExhausted) return;
    if (guessDraft.some((g) => g === null)) return;
    soundService.playImpact(1.1);
    onDispatchAction('CODEBREAKER_GUESS', { guessCode: guessDraft as number[] });
    setGuessDraft(Array(codeLen).fill(null));
    setActiveGuessSlot(0);
  };

  const cycleNote = (colorId: number) => {
    soundService.playClick();
    setGemNotes((prev) => {
      const cur = prev[colorId] || 'none';
      const next: NoteMark = cur === 'none' ? 'ruled_out' : cur === 'ruled_out' ? 'confirmed' : 'none';
      return { ...prev, [colorId]: next };
    });
  };

  const renderGemCircle = (colorId: number | null, sizeClass = 'w-9 h-9 sm:w-10 sm:h-10') => {
    if (colorId === null || !GEM_COLORS[colorId]) {
      return (
        <div
          className={`${sizeClass} rounded-full bg-slate-950/80 border-2 border-dashed border-slate-700 flex items-center justify-center text-slate-600 text-xs font-bold`}
        >
          ?
        </div>
      );
    }
    const g = GEM_COLORS[colorId];
    return (
      <div
        className={`${sizeClass} rounded-full relative flex items-center justify-center shadow-lg border-2`}
        style={{
          background: `radial-gradient(circle at 30% 25%, #ffffff 0%, ${g.hex} 45%, #0f172a 100%)`,
          borderColor: g.ring,
          boxShadow: `0 0 14px ${g.hex}66`
        }}
        title={g.name}
      >
        <span className="text-[10px] font-black text-slate-950/80 drop-shadow-sm">{g.short}</span>
      </div>
    );
  };

  return (
    <div className="w-full max-w-4xl mx-auto flex flex-col items-center select-none gap-3 px-1">
      {/* Phase 1: Quick Vault Secret Setup */}
      {gameState?.phase === 'setup' && (
        <div className="w-full max-w-lg console-bezel rounded-3xl p-5 sm:p-6 border border-violet-500/35 shadow-2xl flex flex-col gap-4 animate-fade-in">
          <div className="text-center">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-violet-500/20 border border-violet-400/40 text-violet-300 text-[11px] font-bold mb-2">
              <KeyRound className="w-3.5 h-3.5" />
              <span>STEP 1 • SET SECRET CIPHER</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-black font-['Outfit'] text-white">
              {amILocked ? 'Cipher Locked! Waiting for Rival...' : 'Create Your 4-Gem Secret Code'}
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              Duplicates are allowed! Choose a tricky combination for {opponent?.nickname || 'your rival'} to crack.
            </p>
          </div>

          {/* 4 Secret Vault Sockets */}
          <div className="flex items-center justify-center gap-3 py-2">
            {secretDraft.map((colorId, idx) => (
              <button
                key={idx}
                type="button"
                disabled={amILocked}
                onClick={() => setActiveSecretSlot(idx)}
                className={`p-1.5 rounded-2xl transition cursor-pointer ${
                  activeSecretSlot === idx && !amILocked
                    ? 'bg-violet-500/25 ring-2 ring-cyan-400 scale-110'
                    : 'bg-slate-900/70'
                }`}
              >
                {renderGemCircle(colorId, 'w-12 h-12 sm:w-14 sm:h-14')}
              </button>
            ))}
          </div>

          {!amILocked && (
            <>
              <div className="grid grid-cols-6 gap-2 pt-1">
                {GEM_COLORS.map((gem) => (
                  <button
                    key={gem.id}
                    type="button"
                    onClick={() => handlePickSecretGem(gem.id)}
                    className="p-2 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-white/10 hover:border-white/30 flex flex-col items-center gap-1 transition active:scale-95 cursor-pointer"
                  >
                    {renderGemCircle(gem.id, 'w-8 h-8')}
                    <span className="text-[10px] font-bold text-slate-300">{gem.name}</span>
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    soundService.playClick();
                    setSecretDraft(generateRandomCipher(codeLen));
                  }}
                  className="px-4 py-3 rounded-2xl bg-slate-800 hover:bg-slate-700 border border-white/10 text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer"
                >
                  <Shuffle className="w-4 h-4 text-amber-400" />
                  <span>Random</span>
                </button>
                <button
                  type="button"
                  onClick={handleLockSecret}
                  className="flex-1 btn-arcade btn-arcade-cyan py-3 rounded-2xl text-slate-950 font-black text-sm flex items-center justify-center gap-2"
                >
                  <Lock className="w-4 h-4" />
                  <span>Lock Secret &amp; Race</span>
                </button>
              </div>
            </>
          )}
        </div>
      )}

      {/* Phase 2 & 3: Parallel Codebreaker Race */}
      {gameState?.phase !== 'setup' && (
        <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-start">
          {/* LEFT: Player Decryption Board */}
          <div className="lg:col-span-7 console-bezel rounded-3xl p-3.5 sm:p-4 border border-violet-500/35 flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="font-['Outfit'] font-black text-base sm:text-lg text-white">
                  Crack {opponent?.nickname?.split(' ')[0] || 'Rival'}&rsquo;s Vault
                </h3>
                <p className="text-[11px] text-slate-400">
                  Attempt {Math.min(maxAttempts, myGuesses.length + (amIExhausted ? 0 : 1))} of {maxAttempts}
                </p>
              </div>

              <div className="flex items-center gap-3 text-[11px] font-bold">
                <span className="flex items-center gap-1 text-emerald-300">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 shadow-[0_0_8px_#10b981]" />
                  Exact Slot
                </span>
                <span className="flex items-center gap-1 text-amber-300">
                  <span className="w-2.5 h-2.5 rounded-full bg-amber-400 shadow-[0_0_8px_#f59e0b]" />
                  Wrong Slot
                </span>
              </div>
            </div>

            {statusBanner && (
              <div className="px-3 py-1.5 rounded-xl bg-rose-500/20 border border-rose-400/40 text-xs font-bold text-rose-200 text-center">
                {statusBanner}
              </div>
            )}

            {/* Revealed secret at game over */}
            {gameState.phase === 'finished' && (
              <div className="p-2.5 rounded-2xl bg-slate-950/90 border border-cyan-400/40 flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-cyan-300">Rival&rsquo;s Secret Code:</span>
                <div className="flex items-center gap-2">
                  {oppSecret.map((cid, i) => (
                    <React.Fragment key={i}>{renderGemCircle(cid, 'w-8 h-8')}</React.Fragment>
                  ))}
                </div>
              </div>
            )}

            {/* Deduction History Table */}
            <div className="space-y-1.5 max-h-[300px] overflow-y-auto pr-1">
              {myGuesses.length === 0 ? (
                <div className="py-6 text-center rounded-2xl bg-slate-950/60 border border-white/5 text-xs text-slate-400">
                  Select 4 colored crystals below to launch your first decryption probe!
                </div>
              ) : (
                myGuesses.map((g, rowIdx) => {
                  const isCrackedRow = g.exact === codeLen;
                  return (
                    <div
                      key={rowIdx}
                      className={`px-3 py-2 rounded-2xl border flex items-center justify-between gap-2 animate-fade-in ${
                        isCrackedRow
                          ? 'bg-emerald-950/60 border-emerald-400/70 shadow-lg shadow-emerald-500/20'
                          : 'bg-slate-900/80 border-white/10'
                      }`}
                    >
                      <span className="text-[11px] font-mono font-bold text-slate-400 w-6">
                        #{rowIdx + 1}
                      </span>

                      <div className="flex items-center gap-2">
                        {g.code.map((cid, ci) => (
                          <React.Fragment key={ci}>{renderGemCircle(cid, 'w-8 h-8 sm:w-9 sm:h-9')}</React.Fragment>
                        ))}
                      </div>

                      {/* Peg Feedback Cluster */}
                      <div className="flex items-center gap-1.5 bg-slate-950/80 px-2.5 py-1.5 rounded-xl border border-white/10">
                        {Array.from({ length: codeLen }).map((_, pi) => {
                          const isExact = pi < g.exact;
                          const isNear = !isExact && pi < g.exact + g.near;
                          return (
                            <span
                              key={pi}
                              className={`w-3 h-3 rounded-full ${
                                isExact
                                  ? 'bg-emerald-400 shadow-[0_0_8px_#10b981]'
                                  : isNear
                                  ? 'bg-amber-400 shadow-[0_0_8px_#f59e0b]'
                                  : 'bg-slate-800 border border-slate-700'
                              }`}
                            />
                          );
                        })}
                        <span className="text-[10px] font-mono font-bold text-slate-300 ml-1">
                          {g.exact}E {g.near}N
                        </span>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Active Probe Draft Controls */}
            {gameState.phase === 'cracking' && !amIExhausted && (
              <div className="pt-2 border-t border-white/10 flex flex-col gap-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {guessDraft.map((cid, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setActiveGuessSlot(idx)}
                        className={`p-1 rounded-2xl transition cursor-pointer ${
                          activeGuessSlot === idx ? 'bg-violet-500/25 ring-2 ring-cyan-400 scale-105' : 'bg-slate-900/60'
                        }`}
                      >
                        {renderGemCircle(cid, 'w-10 h-10 sm:w-11 sm:h-11')}
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setGuessDraft(Array(codeLen).fill(null));
                        setActiveGuessSlot(0);
                      }}
                      className="p-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
                      title="Clear row"
                    >
                      <RotateCcw className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={handleSubmitGuess}
                      disabled={guessDraft.some((x) => x === null)}
                      className="btn-arcade btn-arcade-cyan px-4 py-2.5 min-h-[42px] text-xs font-black disabled:opacity-40"
                    >
                      <Check className="w-4 h-4" />
                      <span>Submit Probe</span>
                    </button>
                  </div>
                </div>

                {/* Crystal Gem Input Palette */}
                <div className="grid grid-cols-6 gap-1.5">
                  {GEM_COLORS.map((gem) => {
                    const note = gemNotes[gem.id] || 'none';
                    return (
                      <button
                        key={gem.id}
                        type="button"
                        onClick={() => handlePickGuessGem(gem.id)}
                        className={`p-2 rounded-xl border flex flex-col items-center gap-1 transition active:scale-95 cursor-pointer ${
                          note === 'ruled_out'
                            ? 'bg-slate-950/60 border-slate-800 opacity-40'
                            : note === 'confirmed'
                            ? 'bg-emerald-950/40 border-emerald-400/60'
                            : 'bg-slate-900/90 hover:bg-slate-800 border-white/10'
                        }`}
                      >
                        {renderGemCircle(gem.id, 'w-7 h-7 sm:w-8 sm:h-8')}
                        <span className="text-[10px] font-bold text-slate-300">{gem.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {amIExhausted && gameState.phase === 'cracking' && (
              <div className="p-3 rounded-2xl bg-amber-950/50 border border-amber-400/40 text-xs font-bold text-amber-200 text-center">
                Max probes used! Waiting for rival to finish cracking...
              </div>
            )}
          </div>

          {/* RIGHT: Deduction Scratchpad & Rival Live Radar */}
          <div className="lg:col-span-5 flex flex-col gap-3">
            {/* Logic Elimination Notes */}
            <div className="console-bezel rounded-3xl p-3.5 border border-white/10 flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-black font-['Outfit'] text-white uppercase tracking-wider">
                  Deduction Notes
                </span>
                <span className="text-[10px] text-slate-400">Tap color to mark ✕ / ★</span>
              </div>
              <div className="grid grid-cols-6 gap-1.5">
                {GEM_COLORS.map((gem) => {
                  const mark = gemNotes[gem.id] || 'none';
                  return (
                    <button
                      key={gem.id}
                      type="button"
                      onClick={() => cycleNote(gem.id)}
                      className={`py-2 px-1 rounded-xl border text-[10px] font-black flex flex-col items-center gap-1 transition cursor-pointer ${
                        mark === 'ruled_out'
                          ? 'bg-rose-950/50 border-rose-500/50 text-rose-300'
                          : mark === 'confirmed'
                          ? 'bg-emerald-950/50 border-emerald-400/60 text-emerald-300'
                          : 'bg-slate-900/70 border-slate-700 text-slate-400 hover:text-white'
                      }`}
                    >
                      <span
                        className="w-3.5 h-3.5 rounded-full inline-block"
                        style={{ backgroundColor: gem.hex }}
                      />
                      <span>{mark === 'ruled_out' ? '✕ OUT' : mark === 'confirmed' ? '★ IN' : gem.short}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Rival Progress Monitor */}
            <div className="console-bezel rounded-3xl p-3.5 border border-cyan-500/30 flex flex-col gap-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-black font-['Outfit'] text-cyan-300 uppercase tracking-wider">
                  {opponent?.nickname?.split(' ')[0] || 'Rival'}&rsquo;s Progress
                </span>
                <span className="text-[11px] font-mono font-bold text-slate-300">
                  {oppGuesses.length}/{maxAttempts} tries
                </span>
              </div>

              {/* Your Protected Vault Preview */}
              <div className="px-3 py-2 rounded-2xl bg-slate-950/80 border border-white/10 flex items-center justify-between">
                <span className="text-[11px] text-slate-400 font-bold flex items-center gap-1">
                  <EyeOff className="w-3.5 h-3.5 text-amber-400" />
                  Your Vault:
                </span>
                <div className="flex items-center gap-1.5">
                  {(gameState.secrets?.[playerUid] || secretDraft).map((cid, i) => (
                    <React.Fragment key={i}>{renderGemCircle(cid, 'w-6 h-6')}</React.Fragment>
                  ))}
                </div>
              </div>

              {/* Rival Attempt Pin Feed */}
              <div className="space-y-1 max-h-[200px] overflow-y-auto pr-1">
                {oppGuesses.length === 0 ? (
                  <p className="text-[11px] text-slate-500 text-center py-4">
                    Rival hasn&rsquo;t probed your vault yet...
                  </p>
                ) : (
                  oppGuesses.map((g, ri) => (
                    <div
                      key={ri}
                      className="px-2.5 py-1.5 rounded-xl bg-slate-900/75 border border-white/5 flex items-center justify-between text-[11px] font-mono"
                    >
                      <span className="text-slate-400 font-bold">Probe #{ri + 1}</span>
                      <div className="flex items-center gap-1">
                        {Array.from({ length: codeLen }).map((_, pi) => {
                          const isExact = pi < g.exact;
                          const isNear = !isExact && pi < g.exact + g.near;
                          return (
                            <span
                              key={pi}
                              className={`w-2.5 h-2.5 rounded-full ${
                                isExact
                                  ? 'bg-emerald-400'
                                  : isNear
                                  ? 'bg-amber-400'
                                  : 'bg-slate-800'
                              }`}
                            />
                          );
                        })}
                      </div>
                      <span className="text-cyan-300 font-bold">
                        {g.exact}E • {g.near}N
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
