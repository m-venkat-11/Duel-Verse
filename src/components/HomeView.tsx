import React, { useState } from 'react';
import {
  ArrowRight,
  X,
  Bot,
  Play,
  Search,
  Users
} from 'lucide-react';
import { GAMES_CATALOG, type GameCategory, type GameMetadata } from '../config/games';
import { GameCard } from './GameCard';
import { GameArtwork } from './artwork/GameArtwork';
import { soundService } from '../services/sound';
import { type LocalPlayerProfile } from '../services/player';
import type { BotDifficulty } from '../engine/cyberBotAi';

interface HomeViewProps {
  profile: LocalPlayerProfile;
  botDifficulty?: BotDifficulty;
  onSelectBotDifficulty?: (diff: BotDifficulty) => void;
  onCreateRoom: (gameId: string, maxRounds: number, withBot?: boolean) => void;
  onJoinRoom: (roomId: string) => void;
  onOpenProfile: () => void;
}

export const HomeView: React.FC<HomeViewProps> = ({
  onCreateRoom,
  onJoinRoom
}) => {
  const [selectedCategory, setSelectedCategory] = useState<GameCategory>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [showJoinBox, setShowJoinBox] = useState<boolean>(false);
  const [roomCodeInput, setRoomCodeInput] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Simple 2-Choice Modal when tapping a multiplayer game
  const [pickedGame, setPickedGame] = useState<GameMetadata | null>(null);

  const filteredGames = GAMES_CATALOG.filter((g) => {
    const matchesCat = selectedCategory === 'all' || g.category === selectedCategory;
    const q = searchQuery.trim().toLowerCase();
    const matchesSearch =
      !q ||
      g.title.toLowerCase().includes(q) ||
      g.tagline.toLowerCase().includes(q);
    return matchesCat && matchesSearch;
  });

  const handleCardTap = (gameId: string) => {
    soundService.playClick();
    const g = GAMES_CATALOG.find((item) => item.id === gameId);
    if (!g) return;

    const isSolo =
      g.category === 'solo' ||
      g.id === 'flappyspidey' ||
      g.id === 'cyber2048' ||
      g.id === 'cybersudoku';

    if (isSolo) {
      // Solo games launch immediately in 1 tap!
      onCreateRoom(g.id, 1, false);
      return;
    }

    // Show clean 2-choice picker: vs Bot OR vs Friend
    setPickedGame(g);
  };

  const handleJoinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCode = roomCodeInput.trim().toUpperCase();
    if (!cleanCode) {
      setErrorMsg('Please type a room code like DV-8492');
      return;
    }
    soundService.playClick();
    onJoinRoom(cleanCode);
  };

  const handlePasteCode = async () => {
    try {
      soundService.playClick();
      const text = await navigator.clipboard.readText();
      const match = text.match(/(DV-[A-Z0-9]{4,6}|[A-Z0-9]{4,6})/i);
      setRoomCodeInput(match ? match[0].toUpperCase() : text.trim().toUpperCase());
    } catch {}
  };

  const categories: { id: GameCategory; label: string; icon: string }[] = [
    { id: 'all', label: 'All Games', icon: '🎮' },
    { id: 'physics', label: 'Action', icon: '⚔️' },
    { id: 'reflex', label: 'Speed', icon: '⚡' },
    { id: 'foundational', label: 'Classics', icon: '🎲' },
    { id: 'brain', label: 'Brain', icon: '🧠' },
    { id: 'solo', label: 'Solo', icon: '🕹️' }
  ];

  return (
    <div className="w-full max-w-6xl mx-auto px-3 sm:px-5 py-3 flex flex-col gap-5">
      {/* =================================================================== */}
      {/* 1. CLEAN HERO WELCOME BAR (Crystal Clear, Zero Clutter)             */}
      {/* =================================================================== */}
      <section className="console-bezel rounded-3xl p-5 sm:p-7 relative overflow-hidden">
        <div className="absolute inset-0 z-0 opacity-20 pointer-events-none">
          <img src="/assets/hero_banner.jpg" alt="" className="w-full h-full object-cover" />
          <div className="absolute inset-0 bg-gradient-to-r from-[#070b17] via-[#070b17]/85 to-transparent" />
        </div>

        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-5">
          <div className="max-w-xl">
            <h1 className="text-2xl sm:text-4xl font-black font-['Outfit'] text-white tracking-tight leading-tight">
              Pick a game and play in seconds.
            </h1>
            <p className="text-sm text-slate-300 mt-1.5 font-medium">
              Challenge the computer bot right away, or share a code to play live with a friend on two phones.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              onClick={() => {
                soundService.playClick();
                onCreateRoom('tankduel', 3, true);
              }}
              className="btn-arcade btn-arcade-cyan px-5 py-3 text-sm font-black flex items-center gap-2"
            >
              <Bot className="w-4 h-4" />
              <span>Quick Play vs Bot</span>
            </button>

            <button
              onClick={() => {
                soundService.playClick();
                setShowJoinBox((prev) => !prev);
              }}
              className="px-4 py-3 rounded-2xl bg-slate-800/90 hover:bg-slate-700 border border-white/15 text-white font-['Outfit'] font-bold text-sm flex items-center gap-2 transition cursor-pointer"
            >
              <Users className="w-4 h-4 text-cyan-400" />
              <span>Join Friend Code</span>
            </button>
          </div>
        </div>

        {/* Simple Join Code Bar (Hidden until clicked) */}
        {showJoinBox && (
          <form
            onSubmit={handleJoinSubmit}
            className="relative z-10 mt-4 pt-4 border-t border-white/10 flex flex-col sm:flex-row items-stretch sm:items-center gap-2 max-w-md"
          >
            <input
              type="text"
              maxLength={10}
              placeholder="Enter friend's code (e.g. DV-8492)"
              value={roomCodeInput}
              onChange={(e) => {
                setRoomCodeInput(e.target.value.toUpperCase());
                setErrorMsg(null);
              }}
              className="flex-1 px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white font-mono font-bold text-sm uppercase focus:outline-none focus:border-cyan-400"
            />
            <div className="flex gap-2">
              <button
                type="button"
                onClick={handlePasteCode}
                className="px-3 py-2.5 rounded-xl bg-slate-800 text-xs font-bold text-cyan-300 hover:text-white"
              >
                Paste
              </button>
              <button
                type="submit"
                className="px-5 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-['Outfit'] font-black text-sm flex items-center gap-1"
              >
                <span>Join</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
            {errorMsg && <p className="text-xs text-rose-400 mt-1">{errorMsg}</p>}
          </form>
        )}
      </section>

      {/* =================================================================== */}
      {/* 2. SIMPLE CATEGORY FILTER & SEARCH + CLEAN GAME GRID                */}
      {/* =================================================================== */}
      <section className="flex flex-col gap-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          {/* Clean Horizontal Filter Pills */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1 sm:pb-0">
            {categories.map((cat) => (
              <button
                key={cat.id}
                onClick={() => {
                  soundService.playClick();
                  setSelectedCategory(cat.id);
                }}
                className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold font-['Outfit'] transition flex items-center gap-1.5 shrink-0 whitespace-nowrap cursor-pointer ${
                  selectedCategory === cat.id
                    ? 'bg-cyan-500 text-slate-950 font-black shadow-md shadow-cyan-500/25'
                    : 'bg-slate-900/90 text-slate-300 hover:bg-slate-800 border border-white/10'
                }`}
              >
                <span>{cat.icon}</span>
                <span>{cat.label}</span>
              </button>
            ))}
          </div>

          {/* Search Input */}
          <div className="relative shrink-0">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search games..."
              className="w-full sm:w-52 pl-9 pr-8 py-2 rounded-xl bg-slate-900/90 border border-white/10 text-xs sm:text-sm text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Clean 3-Column / 4-Column Game Cards */}
        {filteredGames.length === 0 ? (
          <div className="py-12 rounded-3xl console-bezel text-center">
            <p className="text-sm text-slate-400">No games found for "{searchQuery}".</p>
            <button
              onClick={() => {
                setSearchQuery('');
                setSelectedCategory('all');
              }}
              className="mt-3 px-4 py-2 rounded-xl bg-cyan-500 text-slate-950 font-bold text-xs"
            >
              Show All Games
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredGames.map((game) => (
              <GameCard key={game.id} game={game} onSelect={handleCardTap} />
            ))}
          </div>
        )}
      </section>

      {/* =================================================================== */}
      {/* 3. ULTRA-SIMPLE 2-CHOICE LAUNCH POPUP WHEN TAPPING A GAME           */}
      {/* =================================================================== */}
      {pickedGame && (
        <div
          onClick={() => setPickedGame(null)}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-fade-in"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="console-bezel max-w-sm w-full p-5 rounded-3xl border border-white/15 shadow-2xl flex flex-col gap-4"
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-xl font-black font-['Outfit'] text-white">
                  {pickedGame.title}
                </h3>
                <p className="text-xs text-slate-300 mt-0.5 leading-relaxed">
                  {pickedGame.howToPlay}
                </p>
              </div>
              <button
                onClick={() => setPickedGame(null)}
                className="p-1.5 rounded-full bg-slate-800 text-slate-400 hover:text-white shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Clean Artwork */}
            <GameArtwork gameId={pickedGame.id} size="sm" showBadge={false} />

            {/* ONLY TWO OBVIOUS CHOICES — ZERO EXTRA SETTINGS CLUTTER */}
            <div className="flex flex-col gap-2.5">
              <button
                onClick={() => {
                  soundService.playClick();
                  const id = pickedGame.id;
                  setPickedGame(null);
                  onCreateRoom(id, 3, true);
                }}
                className="w-full py-3.5 px-4 rounded-2xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-['Outfit'] font-black text-base flex items-center justify-center gap-2 shadow-lg transition active:scale-95 cursor-pointer"
              >
                <Bot className="w-5 h-5" />
                <span>Play vs Computer</span>
              </button>

              <button
                onClick={() => {
                  soundService.playClick();
                  const id = pickedGame.id;
                  setPickedGame(null);
                  onCreateRoom(id, 3, false);
                }}
                className="w-full py-3.5 px-4 rounded-2xl bg-gradient-to-r from-rose-500 to-violet-600 hover:brightness-110 text-white font-['Outfit'] font-black text-base flex items-center justify-center gap-2 shadow-lg transition active:scale-95 cursor-pointer"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>Invite a Friend (2 Players)</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
