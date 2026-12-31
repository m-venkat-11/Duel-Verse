import React, { useState, useEffect, useRef } from 'react';
import { Lock, Shuffle, Check, RotateCcw, KeyRound, EyeOff, ShieldCheck } from 'lucide-react';
import type { CodebreakerState } from '../../types/game';
import type { AuthoritativeRoomState } from '../../types/room';
import { GEM_COLORS, generateRandomCipher } from '../../engine/codebreakerEngine';
import { soundService } from '../../services/sound';

interface CodebreakerViewProps {
  room: AuthoritativeRoomState<CodebreakerState>;
  playerUid: string;
  onDispatchAction: (type: string, payload: any) => void;
}

const GEM_SYMBOLS: Record<number, string> = {
  0: '◆',
  1: '★',
  2: '⬡',
  3: '▲',
  4: '⚡',
  5: '●'
};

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
  const [ruledOutGems, setRuledOutGems] = useState<Record<number, boolean>>({});
  const [statusBanner, setStatusBanner] = useState<string | null>(null);
  const prevOppCountRef = useRef<number>(0);

  const myGuesses = gameState?.guesses?.[playerUid] || [];
  const oppGuesses = gameState?.guesses?.[oppUid] || [];
  const amILocked = Boolean(gameState?.locked?.[playerUid]);
  const amIExhausted = Boolean(gameState?.exhausted?.[playerUid]);
  const oppSecret = gameState?.secrets?.[oppUid] || [];
  const oppName = opponent?.nickname?.split(' ')[0] || 'CyberBot';

  useEffect(() => {
    if (oppGuesses.length > prevOppCountRef.current) {
      prevOppCountRef.current = oppGuesses.length;
      const last = oppGuesses[oppGuesses.length - 1];
      if (last && last.exact === codeLen) {
        soundService.playDefeat();
        setStatusBanner(`${oppName} cracked your secret code!`);
      } else if (last && last.exact >= 2) {
        soundService.playNotification();
      }
    } else {
      prevOppCountRef.current = oppGuesses.length;
    }
  }, [oppGuesses, codeLen, oppName]);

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

  const toggleRuleOut = (colorId: number, e: React.MouseEvent) => {
    e.stopPropagation();
    soundService.playClick();
    setRuledOutGems((prev) => ({ ...prev, [colorId]: !prev[colorId] }));
  };

  const renderGemCircle = (colorId: number | null, sizeClass = 'w-9 h-9 sm:w-10 sm:h-10', label?: string) => {
    if (colorId === null || !GEM_COLORS[colorId]) {
      return (
        <div
          className={`${sizeClass} rounded-2xl bg-slate-950/90 border-2 border-dashed border-slate-700 flex items-center justify-center text-slate-500 text-xs font-black`}
        >
          {label || '?'}
        </div>
      );
    }
    const g = GEM_COLORS[colorId];
    const symbol = GEM_SYMBOLS[colorId] || g.short;
    return (
      <div
        className={`${sizeClass} rounded-2xl relative flex items-center justify-center shadow-lg border-2 transition-transform`}
        style={{
          background: `radial-gradient(circle at 30% 25%, #ffffff 0%, ${g.hex} 48%, #0f172a 100%)`,
          borderColor: g.ring,
          boxShadow: `0 0 14px ${g.hex}66`
        }}
        title={g.name}
      >
        <span className="text-sm sm:text-base font-black text-slate-950/85 drop-shadow-sm leading-none">
          {symbol}
        </span>
      </div>
    );
  };

  return (
    <div className="w-full max-w-4xl mx-auto flex flex-col items-center select-none gap-2.5 px-1">
      {/* Phase 1: Ultra-Clear 1-Step Secret Setup */}
      {gameState?.phase === 'setup' && (
        <div className="w-full max-w-lg console-bezel rounded-3xl p-5 sm:p-6 border border-violet-500/40 shadow-2xl flex flex-col gap-4 animate-fade-in">
          <div className="text-center">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-violet-500/20 border border-violet-400/40 text-violet-300 text-[11px] font-bold mb-2">
              <KeyRound className="w-3.5 h-3.5" />
              <span>STEP 1 • HIDE YOUR CODE</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-black font-['Outfit'] text-white">
              {amILocked ? `Code Locked! Waiting for ${oppName}...` : 'Pick 4 Secret Gems'}
            </h2>
            <p className="text-xs text-slate-300 mt-1">
              {oppName} has to guess this secret code while you race to guess {oppName}&rsquo;s secret code!
            </p>
          </div>

          {/* Numbered Boxes 1 - 4 */}
          <div className="flex items-center justify-center gap-3 py-1">
            {secretDraft.map((colorId, idx) => (
              <button
                key={idx}
                type="button"
                disabled={amILocked}
                onClick={() => setActiveSecretSlot(idx)}
                className={`flex flex-col items-center gap-1 p-1.5 rounded-2xl transition cursor-pointer ${
                  activeSecretSlot === idx && !amILocked
                    ? 'bg-violet-500/25 ring-2 ring-cyan-400 scale-105'
                    : 'bg-slate-900/70'
                }`}
              >
                {renderGemCircle(colorId, 'w-12 h-12 sm:w-14 sm:h-14')}
                <span className="text-[10px] font-mono font-bold text-slate-400">Box {idx + 1}</span>
              </button>
            ))}
          </div>

          {!amILocked && (
            <>
              <div className="grid grid-cols-6 gap-2">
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

              {/* Mini Clue Preview Box */}
              <div className="rounded-2xl bg-slate-950/75 border border-white/10 p-3 flex flex-col sm:flex-row items-center justify-center gap-3 text-[11px] text-slate-300">
                <span className="flex items-center gap-1.5">
                  <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/50 text-emerald-300 font-bold">
                    ✓ Exact
                  </span>
                  <span>= Right color &amp; box</span>
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="px-2 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/50 text-amber-300 font-bold">
                    ⇄ Moved
                  </span>
                  <span>= Right color, wrong box</span>
                </span>
              </div>

              <div className="flex items-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    soundService.playClick();
                    setSecretDraft(generateRandomCipher(codeLen));
                  }}
                  className="px-4 py-3 rounded-2xl bg-slate-800 hover:bg-slate-700 border border-white/10 text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer"
                >
                  <Shuffle className="w-4 h-4 text-amber-400" />
                  <span>Shuffle</span>
                </button>
                <button
                  type="button"
                  onClick={handleLockSecret}
                  className="flex-1 btn-arcade btn-arcade-cyan py-3 rounded-2xl text-slate-950 font-black text-sm flex items-center justify-center gap-2"
                >
                  <Lock className="w-4 h-4" />
                  <span>Lock Code &amp; Start Duel</span>
                </button>
              </div>
            </>
          )}
        </div>
      )}

      {/* Phase 2 & 3: Parallel Codebreaker Race */}
      {gameState?.phase !== 'setup' && (
        <div className="w-full flex flex-col gap-2.5">
          {/* Top Plain-Language Clue Legend Bar */}
          <div className="w-full console-bezel rounded-2xl px-3.5 py-2.5 border border-white/10 flex flex-wrap items-center justify-between gap-2 text-[11px] sm:text-xs">
            <span className="font-bold text-white flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-cyan-400" />
              Crack {oppName}&rsquo;s 4-gem secret code before they crack yours!
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/50 text-emerald-300 font-bold">
                <span>✓ Exact</span>
                <span className="text-emerald-100/75 font-normal">= right box</span>
              </span>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/50 text-amber-300 font-bold">
                <span>⇄ Moved</span>
                <span className="text-amber-100/75 font-normal">= other box</span>
              </span>
            </div>
          </div>

          <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-start">
            {/* LEFT: Your Decoder Board */}
            <div className="lg:col-span-7 console-bezel rounded-3xl p-3.5 sm:p-4 border border-violet-500/35 flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="font-['Outfit'] font-black text-base sm:text-lg text-white">
                    Your Guesses ({myGuesses.length} / {maxAttempts})
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    Fill Boxes 1–4 below &bull; Repeats allowed (e.g. two Reds)
                  </p>
                </div>
              </div>

              {statusBanner && (
                <div className="px-3 py-1.5 rounded-xl bg-rose-500/20 border border-rose-400/40 text-xs font-bold text-rose-200 text-center">
                  {statusBanner}
                </div>
              )}

              {/* Revealed secret at game over */}
              {gameState.phase === 'finished' && (
                <div className="p-2.5 rounded-2xl bg-slate-950/90 border border-cyan-400/50 flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-cyan-300">{oppName}&rsquo;s Secret Code:</span>
                  <div className="flex items-center gap-2">
                    {oppSecret.map((cid, i) => (
                      <React.Fragment key={i}>{renderGemCircle(cid, 'w-8 h-8')}</React.Fragment>
                    ))}
                  </div>
                </div>
              )}

              {/* Attempt Clue History */}
              <div className="space-y-1.5 max-h-[260px] overflow-y-auto pr-1">
                {myGuesses.length === 0 ? (
                  <div className="py-5 px-4 text-center rounded-2xl bg-slate-950/60 border border-white/5 text-xs text-slate-300">
                    Pick 4 gems below and press <strong className="text-cyan-300">Test Code</strong>! You&rsquo;ll get Exact &amp; Moved hints to narrow down the answer.
                  </div>
                ) : (
                  myGuesses.map((g, rowIdx) => {
                    const isCrackedRow = g.exact === codeLen;
                    return (
                      <div
                        key={rowIdx}
                        className={`px-2.5 sm:px-3 py-2 rounded-2xl border flex items-center justify-between gap-2 animate-fade-in ${
                          isCrackedRow
                            ? 'bg-emerald-950/70 border-emerald-400 shadow-lg shadow-emerald-500/25'
                            : 'bg-slate-900/85 border-white/10'
                        }`}
                      >
                        <span className="text-[11px] font-mono font-bold text-slate-400 w-5">
                          #{rowIdx + 1}
                        </span>

                        <div className="flex items-center gap-1.5 sm:gap-2">
                          {g.code.map((cid, ci) => (
                            <React.Fragment key={ci}>{renderGemCircle(cid, 'w-8 h-8 sm:w-9 sm:h-9')}</React.Fragment>
                          ))}
                        </div>

                        {/* Clear Plain-English Clue Pills + Peg Dots */}
                        <div className="flex items-center gap-1.5">
                          {g.exact > 0 && (
                            <span className="px-2 py-1 rounded-lg bg-emerald-500/20 border border-emerald-400/50 text-emerald-300 text-[11px] font-black whitespace-nowrap">
                              ✓ {g.exact} Exact
                            </span>
                          )}
                          {g.near > 0 && (
                            <span className="px-2 py-1 rounded-lg bg-amber-500/20 border border-amber-400/50 text-amber-300 text-[11px] font-black whitespace-nowrap">
                              ⇄ {g.near} Moved
                            </span>
                          )}
                          {g.exact === 0 && g.near === 0 && (
                            <span className="px-2 py-1 rounded-lg bg-slate-800 border border-slate-700 text-slate-400 text-[11px] font-bold whitespace-nowrap">
                              0 Matches
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Active Decoder Row + Single Unified Gem Picker */}
              {gameState.phase === 'cracking' && !amIExhausted && (
                <div className="pt-2 border-t border-white/10 flex flex-col gap-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      {guessDraft.map((cid, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => setActiveGuessSlot(idx)}
                          className={`flex flex-col items-center gap-0.5 p-1 rounded-2xl transition cursor-pointer ${
                            activeGuessSlot === idx
                              ? 'bg-violet-500/30 ring-2 ring-cyan-400 scale-105'
                              : 'bg-slate-900/60'
                          }`}
                        >
                          {renderGemCircle(cid, 'w-10 h-10 sm:w-11 sm:h-11', String(idx + 1))}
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
                        title="Clear boxes"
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
                        <span>Test Code</span>
                      </button>
                    </div>
                  </div>

                  {/* Single Clean Palette with inline "Cross Out" helper pill below each crystal */}
                  <div className="grid grid-cols-6 gap-1.5">
                    {GEM_COLORS.map((gem) => {
                      const ruledOut = Boolean(ruledOutGems[gem.id]);
                      return (
                        <div key={gem.id} className="flex flex-col items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handlePickGuessGem(gem.id)}
                            className={`w-full p-2 rounded-xl border flex flex-col items-center gap-1 transition active:scale-95 cursor-pointer ${
                              ruledOut
                                ? 'bg-slate-950/60 border-slate-800 opacity-35 grayscale'
                                : 'bg-slate-900/90 hover:bg-slate-800 border-white/10 hover:border-white/30'
                            }`}
                          >
                            {renderGemCircle(gem.id, 'w-7 h-7 sm:w-8 sm:h-8')}
                            <span className="text-[10px] font-bold text-slate-200">{gem.name}</span>
                          </button>
                          <button
                            type="button"
                            onClick={(e) => toggleRuleOut(gem.id, e)}
                            className={`text-[9px] font-bold px-1.5 py-0.5 rounded-md cursor-pointer transition ${
                              ruledOut
                                ? 'bg-rose-500/25 text-rose-300 border border-rose-400/40'
                                : 'text-slate-500 hover:text-slate-300'
                            }`}
                            title={`Mark ${gem.name} as ruled out`}
                          >
                            {ruledOut ? '✕ Ruled out' : '✕ Cross'}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {amIExhausted && gameState.phase === 'cracking' && (
                <div className="p-3 rounded-2xl bg-amber-950/50 border border-amber-400/40 text-xs font-bold text-amber-200 text-center">
                  All {maxAttempts} guesses used! Waiting for {oppName} to finish...
                </div>
              )}
            </div>

            {/* RIGHT: Protected Secret + Live Opponent Progress */}
            <div className="lg:col-span-5 console-bezel rounded-3xl p-3.5 sm:p-4 border border-cyan-500/30 flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <span className="text-xs sm:text-sm font-black font-['Outfit'] text-cyan-300 uppercase tracking-wider">
                  {oppName}&rsquo;s Cracking Feed
                </span>
                <span className="text-xs font-mono font-bold text-slate-300">
                  {oppGuesses.length} / {maxAttempts} tries
                </span>
              </div>

              {/* Your Protected Vault */}
              <div className="px-3 py-2.5 rounded-2xl bg-slate-950/80 border border-white/10 flex items-center justify-between">
                <span className="text-[11px] text-slate-300 font-bold flex items-center gap-1.5">
                  <EyeOff className="w-3.5 h-3.5 text-amber-400" />
                  Your Secret:
                </span>
                <div className="flex items-center gap-1.5">
                  {(gameState.secrets?.[playerUid] || secretDraft).map((cid, i) => (
                    <React.Fragment key={i}>{renderGemCircle(cid, 'w-7 h-7')}</React.Fragment>
                  ))}
                </div>
              </div>

              {/* Plain-English Rival Feed */}
              <div className="space-y-1.5 max-h-[240px] overflow-y-auto pr-1">
                {oppGuesses.length === 0 ? (
                  <p className="text-xs text-slate-400 text-center py-6">
                    {oppName} is analyzing clues before launching Guess #1...
                  </p>
                ) : (
                  oppGuesses.map((g, ri) => (
                    <div
                      key={ri}
                      className="px-3 py-2 rounded-xl bg-slate-900/80 border border-white/5 flex items-center justify-between text-xs"
                    >
                      <span className="text-slate-300 font-mono font-bold">Guess #{ri + 1}</span>
                      <div className="flex items-center gap-1.5">
                        <span className="px-2 py-0.5 rounded-md bg-emerald-500/20 text-emerald-300 font-bold text-[11px]">
                          ✓ {g.exact} Exact
                        </span>
                        <span className="px-2 py-0.5 rounded-md bg-amber-500/20 text-amber-300 font-bold text-[11px]">
                          ⇄ {g.near} Moved
                        </span>
                      </div>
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
