import React, { useState } from 'react';
import { Volume2, VolumeX, QrCode, Copy, Check, ExternalLink, Sparkles, ArrowLeft, ArrowRight } from 'lucide-react';
import { soundService } from '../services/sound';
import type { AuthoritativeRoomState } from '../types/room';
import { getPlayerRank } from '../services/player';

interface HeaderProps {
  room: AuthoritativeRoomState | null;
  playerUid: string;
  isMuted: boolean;
  onToggleMute: () => void;
  onShowQR: () => void;
  onOpenTestWindow: () => void;
  onLeaveRoom: () => void;
  onOpenProfile: () => void;
  onShowIntro?: () => void;
  onQuickJoinRoom?: (roomId: string) => void;
  playerAvatar: string;
  playerNickname: string;
  playerWins?: number;
}

export const Header: React.FC<HeaderProps> = ({
  room,
  playerUid,
  isMuted,
  onToggleMute,
  onShowQR,
  onOpenTestWindow,
  onLeaveRoom,
  onOpenProfile,
  onShowIntro,
  onQuickJoinRoom,
  playerAvatar,
  playerNickname,
  playerWins = 0
}) => {
  const [copied, setCopied] = useState(false);
  const [quickCode, setQuickCode] = useState('');

  const handleCopyCode = () => {
    if (!room) return;
    soundService.playClick();
    navigator.clipboard.writeText(room.roomId);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleHeaderJoin = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = quickCode.trim().toUpperCase();
    if (!cleaned || !onQuickJoinRoom) return;
    soundService.playClick();
    onQuickJoinRoom(cleaned);
    setQuickCode('');
  };

  const opponent = room ? Object.values(room.players).find((p) => p.uid !== playerUid) : null;
  const isOpponentConnected = opponent ? opponent.isConnected : false;
  const rank = getPlayerRank(playerWins);

  return (
    <header className="safe-top w-full border-b border-white/10 bg-[#070b17]/95 backdrop-blur-xl sticky top-0 z-40 px-2.5 sm:px-5 py-2 shadow-lg">
      <div className="max-w-7xl mx-auto flex items-center justify-between gap-2">
        {/* Left: Brand Console Logo or Lobby Back */}
        <div className="flex items-center gap-2 shrink-0">
          {room ? (
            <button
              onClick={() => {
                soundService.playClick();
                onLeaveRoom();
              }}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-violet-600/30 hover:bg-violet-600/50 border border-violet-400/50 text-white transition active:scale-95 shadow-md"
              title="Back to Arcade Library"
            >
              <ArrowLeft className="w-4 h-4 text-violet-300 stroke-[2.5]" />
              <span className="font-['Outfit'] font-black text-xs sm:text-sm">Arcade</span>
            </button>
          ) : (
            <div
              className="flex items-center gap-2.5 cursor-pointer group shrink-0"
              onClick={() => {
                soundService.playClick();
                onShowIntro?.();
              }}
              title="DuelVerse Console"
            >
              <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl overflow-hidden border border-cyan-400/60 shadow-[0_0_16px_rgba(6,182,212,0.3)] group-hover:scale-105 transition-transform bg-slate-950 shrink-0">
                <img src="/assets/duelverse_logo.jpg" alt="DuelVerse" className="w-full h-full object-cover" />
              </div>
              <div className="leading-none">
                <div className="flex items-center gap-1.5">
                  <span className="font-black text-lg sm:text-xl tracking-tight text-white font-['Outfit'] group-hover:text-cyan-300 transition-colors">
                    DUEL<span className="text-cyan-400">VERSE</span>
                  </span>
                  <span className="hidden sm:inline text-[9px] px-1.5 py-0.5 rounded bg-cyan-500/15 border border-cyan-400/30 text-cyan-300 font-mono font-bold tracking-wider">
                    ARCADE
                  </span>
                </div>
                <span className="hidden sm:block text-[10px] text-slate-400 font-mono mt-0.5">
                  17 Games • Instant P2P &amp; AI
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Center: Quick Join Code (Home) OR Room Status Pill (Lobby) */}
        {!room && onQuickJoinRoom ? (
          <form
            onSubmit={handleHeaderJoin}
            className="hidden md:flex items-center gap-1.5 px-2 py-1 rounded-xl bg-slate-900/90 border border-white/10 focus-within:border-cyan-400/60 transition"
          >
            <span className="text-[10px] font-mono font-bold text-slate-400 pl-1.5 uppercase">Join Room:</span>
            <input
              type="text"
              maxLength={10}
              value={quickCode}
              onChange={(e) => setQuickCode(e.target.value.toUpperCase())}
              placeholder="DV-XXXX"
              className="w-24 bg-transparent text-xs font-mono font-black text-cyan-300 placeholder-slate-600 focus:outline-none uppercase tracking-wider"
            />
            <button
              type="submit"
              disabled={!quickCode.trim()}
              className="px-2.5 py-1 rounded-lg bg-cyan-500 hover:bg-cyan-400 disabled:opacity-35 text-slate-950 font-black text-[11px] font-mono flex items-center gap-1 transition cursor-pointer"
            >
              <span>GO</span>
              <ArrowRight className="w-3 h-3 stroke-[3]" />
            </button>
          </form>
        ) : room ? (
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              onClick={handleCopyCode}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-slate-900 border border-violet-500/40 text-white hover:border-cyan-400 transition active:scale-95"
              title="Copy room code"
            >
              <span className="text-[10px] text-slate-400 font-mono hidden md:inline">ROOM</span>
              <span className="text-xs font-black font-mono tracking-wider text-violet-300">{room.roomId}</span>
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-400 stroke-[3]" /> : <Copy className="w-3.5 h-3.5 text-slate-400" />}
            </button>

            <div
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-mono font-bold border ${
                opponent
                  ? isOpponentConnected
                    ? 'bg-emerald-950/60 text-emerald-300 border-emerald-500/40'
                    : 'bg-amber-950/60 text-amber-300 border-amber-500/40 animate-pulse'
                  : 'bg-slate-900 text-slate-400 border-slate-700'
              }`}
            >
              <span className={`w-2 h-2 rounded-full ${opponent ? (isOpponentConnected ? 'bg-emerald-400' : 'bg-amber-400') : 'bg-slate-500'}`} />
              <span className="hidden sm:inline">{opponent ? (isOpponentConnected ? '2/2 Linked' : 'Syncing...') : '1/2 Waiting'}</span>
            </div>
          </div>
        ) : null}

        {/* Right: Actions + Player Gamer Tag */}
        <div className="flex items-center gap-1.5 shrink-0">
          {room && (
            <>
              <button
                onClick={onOpenTestWindow}
                className="hidden lg:flex p-2 rounded-xl bg-cyan-950/50 text-cyan-300 border border-cyan-500/30 hover:bg-cyan-900/50 transition items-center gap-1.5 text-xs font-mono font-bold active:scale-95"
                title="Open 2nd Player Test Tab"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>2P Test</span>
              </button>
              <button
                onClick={onShowQR}
                className="w-9 h-9 rounded-xl bg-slate-900 text-violet-300 border border-slate-700 hover:border-cyan-400 transition flex items-center justify-center active:scale-95"
                title="Scan Room QR"
              >
                <QrCode className="w-4 h-4" />
              </button>
            </>
          )}

          {!room && onShowIntro && (
            <button
              onClick={onShowIntro}
              className="hidden lg:flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-900 text-amber-300 border border-slate-700 hover:border-amber-400/50 transition active:scale-95 text-xs font-mono font-bold"
              title="Replay Title Screen"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Intro</span>
            </button>
          )}

          <button
            onClick={onToggleMute}
            className={`w-9 h-9 rounded-xl border transition flex items-center justify-center active:scale-95 shrink-0 ${
              isMuted
                ? 'bg-rose-950/50 border-rose-500/50 text-rose-400'
                : 'bg-slate-900 border-slate-700 text-slate-200 hover:border-slate-500'
            }`}
            title={isMuted ? 'Unmute Sound' : 'Mute Sound'}
          >
            {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>

          <button
            onClick={onOpenProfile}
            className="flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-slate-900 border border-violet-500/40 hover:border-cyan-400 transition active:scale-95 shadow-sm shrink-0"
            title="Edit Fighter Profile"
          >
            <span className="text-lg leading-none">{playerAvatar}</span>
            <div className="hidden sm:flex flex-col items-start leading-none">
              <span className="text-xs font-black text-white font-['Outfit'] max-w-[96px] truncate">
                {playerNickname}
              </span>
              <span className="text-[9px] font-mono font-bold mt-0.5" style={{ color: rank.color }}>
                {rank.badge} {rank.tier}
              </span>
            </div>
          </button>
        </div>
      </div>
    </header>
  );
};
