import React, { useState } from 'react';

interface GameArtworkProps {
  gameId: string;
  className?: string;
  size?: 'sm' | 'md' | 'lg' | 'hero';
  showBadge?: boolean;
  fill?: boolean;
}

const COVER_MAP: Record<string, { image: string; fallbackGradient: string; title: string }> = {
  luckydice: {
    image: '/assets/lucky_dice_cover.jpg',
    fallbackGradient: 'from-amber-500 via-orange-600 to-rose-600',
    title: 'Lucky Dice Clash'
  },
  cyberreversi: {
    image: '/assets/cyber_reversi_cover.jpg',
    fallbackGradient: 'from-amber-500 via-orange-500 to-cyan-500',
    title: 'Cyber Reversi'
  },
  codebreaker: {
    image: '/assets/codebreaker_cover.jpg',
    fallbackGradient: 'from-violet-600 via-fuchsia-500 to-cyan-500',
    title: 'Codebreaker Duel'
  },
  navalstrike: {
    image: '/assets/naval_strike_cover.jpg',
    fallbackGradient: 'from-cyan-600 via-blue-600 to-emerald-500',
    title: 'Naval Strike'
  },
  neoncheckers: {
    image: '/assets/neon_checkers_cover.jpg',
    fallbackGradient: 'from-amber-500 via-orange-500 to-cyan-500',
    title: 'Neon Checkers'
  },
  laserboxes: {
    image: '/assets/laser_boxes_cover.jpg',
    fallbackGradient: 'from-cyan-500 via-teal-500 to-amber-500',
    title: 'Laser Boxes'
  },
  gomoku: {
    image: '/assets/gomoku_five_cover.jpg',
    fallbackGradient: 'from-amber-500 via-orange-500 to-emerald-500',
    title: 'Five in a Row'
  },
  hexdrop: {
    image: '/assets/hex_drop_cover.svg',
    fallbackGradient: 'from-amber-400 via-fuchsia-600 to-cyan-500',
    title: 'Hex-A-Drop'
  },
  blockdash: {
    image: '/assets/block_dash_cover.svg',
    fallbackGradient: 'from-cyan-500 via-indigo-600 to-rose-500',
    title: 'Block Dash'
  },
  tiledash: {
    image: '/assets/tiptoe_crown_cover.jpg',
    fallbackGradient: 'from-emerald-500 via-teal-500 to-amber-500',
    title: 'Tip-Toe Crown'
  },
  connectfour: {
    image: '/assets/connect_four_cover.jpg',
    fallbackGradient: 'from-blue-600 via-cyan-500 to-indigo-700',
    title: 'Connect Four'
  },
  reactionrush: {
    image: '/assets/reaction_rush_cover.jpg',
    fallbackGradient: 'from-emerald-600 via-teal-500 to-cyan-500',
    title: 'Reaction Rush'
  },
  pong: {
    image: '/assets/pong_battle_cover.jpg',
    fallbackGradient: 'from-purple-600 via-fuchsia-500 to-pink-600',
    title: 'Pong Battle'
  },
  tictactoe: {
    image: '/assets/tictactoe_cover.jpg',
    fallbackGradient: 'from-pink-600 via-rose-500 to-amber-500',
    title: 'Tic-Tac-Toe+'
  },
  rps: {
    image: '/assets/rps_cover.jpg',
    fallbackGradient: 'from-amber-600 via-orange-500 to-red-600',
    title: 'Rock Paper Scissors'
  },
  memorymatch: {
    image: '/assets/memory_match_cover.jpg',
    fallbackGradient: 'from-violet-600 via-purple-500 to-cyan-600',
    title: 'Memory Match'
  },
  numberblitz: {
    image: '/assets/number_blitz_cover.jpg',
    fallbackGradient: 'from-cyan-600 via-blue-500 to-teal-600',
    title: 'Number Blitz'
  },
  tapfrenzy: {
    image: '/assets/tap_frenzy_cover.jpg',
    fallbackGradient: 'from-yellow-500 via-amber-600 to-rose-600',
    title: 'Tap Frenzy'
  },
  tankduel: {
    image: '/assets/tank_duel_cover.jpg',
    fallbackGradient: 'from-emerald-600 via-teal-500 to-cyan-600',
    title: 'Tank Duel'
  },
  slapduel: {
    image: '/assets/slap_duel_cover.jpg',
    fallbackGradient: 'from-rose-600 via-red-500 to-amber-600',
    title: 'Slap Duel'
  },
  knifemaster: {
    image: '/assets/knife_master_cover.jpg',
    fallbackGradient: 'from-cyan-600 via-teal-500 to-emerald-600',
    title: 'Knife Master'
  },

  flappyspidey: {
    image: '/assets/flappy_spidey_cover.jpg',
    fallbackGradient: 'from-red-600 via-rose-500 to-blue-600',
    title: 'Flappy Spidey'
  },
  cyber2048: {
    image: '/assets/cyber_2048_cover.jpg',
    fallbackGradient: 'from-cyan-500 via-purple-600 to-amber-500',
    title: 'Cyber 2048'
  },
  cybersudoku: {
    image: '/assets/cyber_sudoku_cover.jpg',
    fallbackGradient: 'from-indigo-600 via-violet-600 to-cyan-500',
    title: 'Sudoku'
  }
};

export const GameArtwork: React.FC<GameArtworkProps> = ({
  gameId,
  className = '',
  showBadge = true,
  fill = false
}) => {
  const [hasError, setHasError] = useState(false);
  const data = COVER_MAP[gameId] || COVER_MAP.cyberreversi;
  const isSolo =
    gameId === 'flappyspidey' ||
    gameId === 'cyber2048' ||
    gameId === 'cybersudoku';

  return (
    <div
      className={`relative w-full ${fill ? 'h-full' : 'aspect-[16/9]'} overflow-hidden rounded-xl bg-slate-900 ${className}`}
    >
      {!hasError ? (
        <img
          src={data.image}
          alt={data.title}
          onError={() => setHasError(true)}
          className="w-full h-full object-cover object-center group-hover:scale-105 transition-transform duration-300 select-none"
          loading="lazy"
        />
      ) : (
        <div className={`w-full h-full bg-gradient-to-tr ${data.fallbackGradient} flex items-center justify-center p-4 text-center`}>
          <span className="font-['Outfit'] font-black text-white text-lg drop-shadow-md">
            {data.title}
          </span>
        </div>
      )}

      <div className="absolute inset-0 bg-gradient-to-t from-black/45 via-transparent to-white/5 pointer-events-none" />

      {/* Glossy diagonal glass sheen sweep on hover */}
      <div
        className="card-sheen absolute inset-y-0 left-0 w-1/2 pointer-events-none opacity-0 group-hover:opacity-100"
        style={{
          background: 'linear-gradient(90deg, transparent 0%, rgba(255,255,255,0.28) 50%, transparent 100%)',
          transform: 'translateX(-140%) skewX(-22deg)'
        }}
      />

      {showBadge && (
        <span
          className={`absolute top-2 left-2 px-2 py-0.5 rounded-full text-[10px] font-bold tracking-wide backdrop-blur-md border shadow ${
            isSolo
              ? 'bg-violet-950/90 text-violet-200 border-violet-400/50'
              : 'bg-black/75 text-cyan-200 border-cyan-400/40'
          }`}
        >
          {isSolo ? 'Solo' : '1v1'}
        </span>
      )}
    </div>
  );
};
