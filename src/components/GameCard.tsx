import React from 'react';
import { Play } from 'lucide-react';
import type { GameMetadata } from '../config/games';
import { GameArtwork } from './artwork/GameArtwork';
import { soundService } from '../services/sound';

interface GameCardProps {
  game: GameMetadata;
  isSelected?: boolean;
  onSelect: (gameId: string) => void;
  variant?: 'default' | 'hero' | 'compact';
}

export const GameCard: React.FC<GameCardProps> = ({
  game,
  isSelected = false,
  onSelect,
  variant = 'default'
}) => {
  const isSolo =
    game.category === 'solo' ||
    game.id === 'flappyspidey' ||
    game.id === 'cyber2048' ||
    game.id === 'cybersudoku';

  if (variant === 'hero') {
    return (
      <button
        type="button"
        onClick={() => {
          soundService.playClick();
          onSelect(game.id);
        }}
        className="group relative w-full aspect-[16/9] rounded-2xl overflow-hidden text-left border border-white/10 hover:border-cyan-400/60 shadow-xl transition-all duration-200 hover:-translate-y-1 cursor-pointer bg-slate-900"
      >
        <GameArtwork gameId={game.id} fill showBadge={false} className="rounded-none" />
        <div className="absolute inset-0 bg-gradient-to-t from-[#070b14]/95 via-[#070b14]/35 to-transparent pointer-events-none" />

        <div className="absolute top-3 left-3 flex items-center gap-1.5">
          <span className="px-2.5 py-1 rounded-full bg-amber-400 text-slate-950 text-[10px] font-black uppercase tracking-wider shadow">
            Hot
          </span>
          <span className="px-2.5 py-1 rounded-full bg-black/70 backdrop-blur-md border border-white/15 text-white text-[10px] font-bold">
            {isSolo ? 'Solo' : '1v1 / vs Bot'}
          </span>
        </div>

        <div className="absolute inset-x-0 bottom-0 p-4 sm:p-5 flex items-end justify-between gap-3">
          <div className="min-w-0">
            <h3 className="font-['Outfit'] font-black text-xl sm:text-2xl text-white leading-tight truncate group-hover:text-cyan-300 transition-colors">
              {game.title}
            </h3>
            <p className="text-xs sm:text-sm text-slate-200/90 mt-0.5 line-clamp-1">
              {game.tagline}
            </p>
          </div>

          <span className="shrink-0 w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-cyan-500 group-hover:bg-cyan-400 text-slate-950 flex items-center justify-center shadow-lg transition-transform group-hover:scale-105">
            <Play className="w-5 h-5 fill-current ml-0.5" />
          </span>
        </div>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={() => {
        soundService.playClick();
        onSelect(game.id);
      }}
      className={`group arcade-cartridge w-full text-left rounded-2xl overflow-hidden flex flex-col cursor-pointer transition-all duration-200 hover:-translate-y-1.5 ${
        isSelected ? 'ring-2 ring-cyan-400 border-cyan-400' : ''
      }`}
      style={{
        boxShadow: isSelected ? `0 12px 30px -8px ${game.accentColor}66` : undefined
      }}
    >
      {/* Full-bleed 16:9 Artwork */}
      <div className="relative w-full">
        <GameArtwork
          gameId={game.id}
          showBadge={false}
          className="rounded-none border-0"
        />

        <span
          className={`absolute top-2.5 left-2.5 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold tracking-wide shadow-md border ${
            isSolo
              ? 'bg-violet-950/95 text-violet-100 border-violet-400/80'
              : 'bg-slate-950/92 text-cyan-200 border-cyan-400/75'
          }`}
        >
          {isSolo ? 'Solo' : '1v1'}
        </span>
      </div>

      {/* Clean Footer Below Thumbnail (Zero Clipping, High Readability) */}
      <div className="p-3 sm:p-3.5 flex items-center justify-between gap-2.5 w-full">
        <div className="min-w-0 flex-1">
          <h3 className="font-['Outfit'] font-bold text-sm sm:text-base text-white group-hover:text-cyan-300 transition-colors leading-snug truncate">
            {game.title}
          </h3>
          {variant !== 'compact' && (
            <p className="text-xs text-slate-400 line-clamp-1 mt-0.5">
              {game.tagline}
            </p>
          )}
        </div>

        <span
          className={`shrink-0 inline-flex items-center justify-center w-8 h-8 rounded-xl transition ${
            isSolo
              ? 'bg-violet-600/90 group-hover:bg-violet-500 text-white'
              : 'bg-cyan-500 group-hover:bg-cyan-400 text-slate-950'
          }`}
        >
          <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
        </span>
      </div>
    </button>
  );
};
