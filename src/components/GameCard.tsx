import React from 'react';
import { Play } from 'lucide-react';
import type { GameMetadata } from '../config/games';
import { GameArtwork } from './artwork/GameArtwork';
import { soundService } from '../services/sound';

interface GameCardProps {
  game: GameMetadata;
  isSelected?: boolean;
  onSelect: (gameId: string) => void;
  onPlayVsAi?: (gameId: string) => void;
  compact?: boolean;
}

export const GameCard: React.FC<GameCardProps> = ({
  game,
  isSelected = false,
  onSelect,
  compact = false
}) => {
  const isSolo =
    game.category === 'solo' ||
    game.id === 'flappyspidey' ||
    game.id === 'cyber2048' ||
    game.id === 'cybersudoku';

  return (
    <button
      type="button"
      onClick={() => {
        soundService.playClick();
        onSelect(game.id);
      }}
      className={`group arcade-cartridge w-full text-left relative rounded-2xl overflow-hidden flex flex-col justify-between cursor-pointer ${
        isSelected ? 'ring-2 ring-cyan-400 border-cyan-400 -translate-y-1' : ''
      }`}
    >
      {/* Poster Image with Clean Bottom Vignette & Title */}
      <div className="relative w-full">
        <GameArtwork
          gameId={game.id}
          size={compact ? 'sm' : 'md'}
          showBadge={false}
          className="rounded-none border-0 border-b border-white/10"
        />

        {/* Single Clean Mode Badge */}
        <span
          className={`absolute top-2.5 left-2.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold tracking-wide shadow backdrop-blur-md border ${
            isSolo
              ? 'bg-violet-950/90 text-violet-200 border-violet-400/50'
              : 'bg-black/75 text-cyan-200 border-cyan-400/40'
          }`}
        >
          {isSolo ? 'Solo' : '1v1 / vs Bot'}
        </span>

        {/* Title cleanly sitting over dark fade */}
        <div className="absolute inset-x-0 bottom-0 px-3 pb-2.5 pt-8 bg-gradient-to-t from-[#070b17] via-[#070b17]/80 to-transparent">
          <h3 className="font-['Outfit'] font-black text-lg text-white group-hover:text-cyan-300 transition-colors leading-tight truncate">
            {game.title}
          </h3>
        </div>
      </div>

      {/* Plain-English 1-Line Summary & 1 Clear Play CTA */}
      <div className="p-3 pt-2 flex items-center justify-between gap-3 w-full">
        <p className="text-xs text-slate-300 line-clamp-1 flex-1 font-medium">
          {game.tagline}
        </p>

        <span
          className={`shrink-0 inline-flex items-center gap-1 px-3 py-1.5 rounded-xl font-['Outfit'] font-black text-xs transition ${
            isSolo
              ? 'bg-violet-600 group-hover:bg-violet-500 text-white'
              : 'bg-cyan-500 group-hover:bg-cyan-400 text-slate-950'
          }`}
        >
          <Play className="w-3 h-3 fill-current" />
          <span>Play</span>
        </span>
      </div>
    </button>
  );
};
