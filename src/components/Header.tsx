import React, { useState } from 'react';
import { Volume2, VolumeX, QrCode, Copy, Check, ExternalLink, ArrowLeft } from 'lucide-react';
import { soundService } from '../services/sound';
import type { AuthoritativeRoomState } from '../types/room';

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
  playerAvatar,
  playerNickname
}) => {
  const [copied, setCopied] = useState(false);

  const handleCopyCode = () => {
    if (!room) return;
    soundService.playClick();
    navigator.clipboard.writeText(room.roomId);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const opponent = room ? Object.values(room.players).find((p) => p.uid !== playerUid) : null;

  return (
    <header className="w-full h-16 border-b border-white/[0.07] bg-[#0b0f19]/90 backdrop-blur-xl sticky top-0 z-40">
      <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-3">
        {/* Left: Back button (when inside Lobby) or Clean Brand Logo */}
        {room ? (
          <button
            type="button"
            onClick={() => {
              soundService.playClick();
              onLeaveRoom();
            }}
            className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-slate-800/90 hover:bg-slate-700 border border-white/10 text-white font-['Outfit'] font-bold text-xs sm:text-sm transition active:scale-95 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Games</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => {
              soundService.playClick();
              onShowIntro?.();
            }}
            className="flex items-center gap-2.5 cursor-pointer group shrink-0"
          >
            <div className="w-9 h-9 rounded-xl overflow-hidden border border-cyan-400/50 shadow-md bg-slate-950 shrink-0">
              <img src="/assets/duelverse_logo.jpg" alt="DuelVerse" className="w-full h-full object-cover" />
            </div>
            <span className="font-black text-xl tracking-tight text-white font-['Outfit'] group-hover:text-cyan-300 transition-colors">
              DUEL<span className="text-cyan-400">VERSE</span>
            </span>
          </button>
        )}

        {/* Center (Only inside Lobby): Room Code + Player Status */}
        {room && (
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={handleCopyCode}
              className="flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-slate-900 border border-cyan-500/40 text-white hover:border-cyan-400 transition text-xs font-mono font-bold cursor-pointer"
              title="Copy room code"
            >
              <span className="text-cyan-300">{room.roomId}</span>
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5 text-slate-400" />}
            </button>
            <span className="hidden sm:inline text-xs font-semibold text-slate-300">
              {opponent ? '2 / 2 Connected' : '1 / 2 Waiting'}
            </span>
          </div>
        )}

        {/* Right: Utility Buttons + Profile Chip */}
        <div className="flex items-center gap-2 shrink-0">
          {room && (
            <>
              <button
                type="button"
                onClick={onOpenTestWindow}
                className="hidden lg:flex px-3 py-2 rounded-xl bg-slate-900 border border-white/10 hover:border-cyan-400 text-xs font-semibold text-cyan-300 items-center gap-1.5 transition cursor-pointer"
                title="Open 2nd window to test 2 players"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>2P Test</span>
              </button>
              <button
                type="button"
                onClick={onShowQR}
                className="w-9 h-9 rounded-xl bg-slate-900 border border-white/10 hover:border-cyan-400 text-cyan-300 flex items-center justify-center transition cursor-pointer"
                title="Show QR Code"
              >
                <QrCode className="w-4 h-4" />
              </button>
            </>
          )}

          <button
            type="button"
            onClick={onToggleMute}
            className={`w-9 h-9 rounded-xl border flex items-center justify-center transition cursor-pointer ${
              isMuted
                ? 'bg-rose-950/60 border-rose-500/40 text-rose-400'
                : 'bg-slate-900 border-white/10 text-slate-200 hover:border-white/30'
            }`}
            title={isMuted ? 'Turn Sound On' : 'Mute Sound'}
          >
            {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={onOpenProfile}
            className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-900 border border-white/12 hover:border-cyan-400/70 transition cursor-pointer"
            title="Change Name & Avatar"
          >
            <span className="text-lg leading-none">{playerAvatar}</span>
            <span className="hidden sm:inline text-xs font-bold text-white font-['Outfit'] max-w-[110px] truncate">
              {playerNickname}
            </span>
          </button>
        </div>
      </div>
    </header>
  );
};
