import React, { useState, useEffect } from 'react';
import {
  Plus,
  ArrowRight,
  Gamepad2,
  Swords,
  X,
  Trophy,
  Minus,
  Bot,
  Play,
  Search,
  ChevronLeft,
  ChevronRight,
  Sparkles,
  Users
} from 'lucide-react';
import { GAMES_CATALOG, type GameCategory, type GameMetadata } from '../config/games';
import { GameCard } from './GameCard';
import { GameArtwork } from './artwork/GameArtwork';
import { soundService } from '../services/sound';
import { getPlayerRank, type LocalPlayerProfile } from '../services/player';
import type { BotDifficulty } from '../engine/cyberBotAi';

interface HomeViewProps {
  profile: LocalPlayerProfile;
  botDifficulty?: BotDifficulty;
  onSelectBotDifficulty?: (diff: BotDifficulty) => void;
  onCreateRoom: (gameId: string, maxRounds: number, withBot?: boolean) => void;
  onJoinRoom: (roomId: string) => void;
  onOpenProfile: () => void;
}

const SPOTLIGHT_IDS = ['tankduel', 'luckydice', 'sumospin', 'obstaclerush', 'slapduel', 'flappyspidey'];

export const HomeView: React.FC<HomeViewProps> = ({
  profile,
  botDifficulty = 'master',
  onSelectBotDifficulty,
  onCreateRoom,
  onJoinRoom,
  onOpenProfile
}) => {
  const [selectedCategory, setSelectedCategory] = useState<GameCategory>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [spotlightIdx, setSpotlightIdx] = useState<number>(0);
  const [roomCodeInput, setRoomCodeInput] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Match Customization Setup Modal
  const [setupGame, setSetupGame] = useState<GameMetadata | null>(null);
  const [setupWithBot, setSetupWithBot] = useState<boolean>(false);
  const [setupPoints, setSetupPoints] = useState<number>(3);

  const spotlightGame =
    GAMES_CATALOG.find((g) => g.id === SPOTLIGHT_IDS[spotlightIdx % SPOTLIGHT_IDS.length]) || GAMES_CATALOG[0];
  const isSpotlightSolo =
    spotlightGame.category === 'solo' ||
    spotlightGame.id === 'flappyspidey' ||
    spotlightGame.id === 'cyber2048' ||
    spotlightGame.id === 'cybersudoku';

  // Auto-cycle featured console spotlight gently every 6.5s
  useEffect(() => {
    const id = setInterval(() => {
      setSpotlightIdx((prev) => (prev + 1) % SPOTLIGHT_IDS.length);
    }, 6500);
    return () => clearInterval(id);
  }, []);

  const filteredGames = GAMES_CATALOG.filter((g) => {
    const matchesCat = selectedCategory === 'all' || g.category === selectedCategory;
    const q = searchQuery.trim().toLowerCase();
    const matchesSearch =
      !q ||
      g.title.toLowerCase().includes(q) ||
      g.tagline.toLowerCase().includes(q) ||
      g.category.toLowerCase().includes(q);
    return matchesCat && matchesSearch;
  });

  const handleOpenSetup = (gameId: string = 'tankduel', withBot: boolean = false) => {
    soundService.playClick();
    const g = GAMES_CATALOG.find((item) => item.id === gameId) || GAMES_CATALOG[0];
    if (g.category === 'solo' || g.id === 'flappyspidey' || g.id === 'cyber2048' || g.id === 'cybersudoku') {
      onCreateRoom(g.id, 1, false);
      return;
    }
    if (withBot) {
      onCreateRoom(g.id, 3, true);
      return;
    }
    setSetupGame(g);
    setSetupWithBot(withBot);
    setSetupPoints(3);
  };

  const handleLaunchDuel = () => {
    if (!setupGame) return;
    soundService.playClick();
    onCreateRoom(setupGame.id, setupPoints, setupWithBot);
    setSetupGame(null);
  };

  const handleJoinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCode = roomCodeInput.trim().toUpperCase();
    if (!cleanCode) {
      setErrorMsg('Enter a 6-character code');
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
    { id: 'all', label: `All (${GAMES_CATALOG.length})`, icon: '🎮' },
    { id: 'physics', label: 'Action', icon: '⚔️' },
    { id: 'reflex', label: 'Reflex', icon: '⚡' },
    { id: 'foundational', label: 'Classics', icon: '🎲' },
    { id: 'brain', label: 'Strategy', icon: '🧠' },
    { id: 'solo', label: 'Solo', icon: '🕹️' }
  ];

  const totalMatches = profile.stats.wins + profile.stats.losses + profile.stats.draws;
  const rank = getPlayerRank(profile.stats.wins);
  const winRate = totalMatches > 0 ? Math.round((profile.stats.wins / totalMatches) * 100) : 0;

  return (
    <div className="w-full max-w-7xl mx-auto px-2 sm:px-5 py-2 flex flex-col gap-5">
      {/* =================================================================== */}
      {/* 1. CONSOLE COMMAND DECK (Spotlight Cartridge + Fighter/Join Dock)   */}
      {/* =================================================================== */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-stretch">
        {/* LEFT: Interactive Featured Game Spotlight */}
        <div className="lg:col-span-7 console-bezel rounded-3xl overflow-hidden relative min-h-[250px] sm:min-h-[280px] flex flex-col justify-end group">
          {/* Background Game Art */}
          <div className="absolute inset-0 z-0">
            <GameArtwork
              gameId={spotlightGame.id}
              showBadge={false}
              className="!aspect-auto h-full w-full !rounded-none !border-0 opacity-75"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#050811] via-[#050811]/70 to-transparent" />
            <div className="absolute inset-0 bg-gradient-to-r from-[#050811]/95 via-[#050811]/55 to-transparent" />
          </div>

          {/* Spotlight Switcher Controls Top */}
          <div className="relative z-10 flex items-center justify-between p-4 sm:p-5 pb-0">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-cyan-500/20 border border-cyan-400/40 text-cyan-200 text-[10px] font-mono font-black tracking-wider backdrop-blur-md">
              <span className="w-2 h-2 rounded-full bg-cyan-400 animate-ping" />
              <span>FEATURED ARENA • {spotlightGame.category.toUpperCase()}</span>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                onClick={() => setSpotlightIdx((prev) => (prev - 1 + SPOTLIGHT_IDS.length) % SPOTLIGHT_IDS.length)}
                className="w-8 h-8 rounded-xl bg-black/60 hover:bg-slate-800 border border-white/15 flex items-center justify-center text-white transition cursor-pointer"
                title="Previous Featured Game"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                onClick={() => setSpotlightIdx((prev) => (prev + 1) % SPOTLIGHT_IDS.length)}
                className="w-8 h-8 rounded-xl bg-black/60 hover:bg-slate-800 border border-white/15 flex items-center justify-center text-white transition cursor-pointer"
                title="Next Featured Game"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Spotlight Bottom Content */}
          <div className="relative z-10 p-4 sm:p-6 flex flex-col gap-3 mt-auto">
            <div>
              <h1 className="text-2xl sm:text-4xl font-black font-['Outfit'] tracking-tight text-white leading-none drop-shadow-lg">
                {spotlightGame.title}
              </h1>
              <p className="text-xs sm:text-sm text-slate-300 mt-1.5 max-w-xl line-clamp-2 font-medium">
                {spotlightGame.tagline}
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                {isSpotlightSolo ? (
                  <button
                    onClick={() => handleOpenSetup(spotlightGame.id, false)}
                    className="btn-arcade px-5 py-2.5 text-sm font-black flex items-center gap-2"
                  >
                    <Play className="w-4 h-4 fill-current" />
                    <span>PLAY SOLO NOW</span>
                  </button>
                ) : (
                  <>
                    <button
                      id="btn-quick-bot"
                      onClick={() => handleOpenSetup(spotlightGame.id, true)}
                      className="btn-arcade btn-arcade-cyan px-5 py-2.5 text-xs sm:text-sm font-black flex items-center gap-2"
                    >
                      <Bot className="w-4 h-4" />
                      <span>PLAY VS CYBERBOT</span>
                    </button>
                    <button
                      id="btn-create-room"
                      onClick={() => handleOpenSetup(spotlightGame.id, false)}
                      className="btn-arcade btn-arcade-rose px-5 py-2.5 text-xs sm:text-sm font-black flex items-center gap-1.5"
                    >
                      <Swords className="w-4 h-4" />
                      <span>HOST 2P DUEL</span>
                    </button>
                  </>
                )}
              </div>

              {/* Dots */}
              <div className="flex items-center gap-1.5">
                {SPOTLIGHT_IDS.map((sid, idx) => (
                  <button
                    key={sid}
                    onClick={() => setSpotlightIdx(idx)}
                    className={`h-2 rounded-full transition-all cursor-pointer ${
                      idx === spotlightIdx ? 'w-6 bg-cyan-400 shadow-[0_0_8px_#22d3ee]' : 'w-2 bg-white/25 hover:bg-white/50'
                    }`}
                    aria-label={`Highlight ${sid}`}
                  />
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* RIGHT: Player Hub + Friend Room Join Console */}
        <div className="lg:col-span-5 console-bezel rounded-3xl p-4 sm:p-5 flex flex-col justify-between gap-3.5">
          {/* Fighter Compact Card */}
          <div
            onClick={onOpenProfile}
            className="p-3 rounded-2xl bg-slate-900/80 border border-white/10 hover:border-violet-400/60 transition cursor-pointer flex items-center justify-between gap-3 group"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div
                className="w-12 h-12 rounded-2xl flex items-center justify-center text-2xl border-2 shrink-0 transition-transform group-hover:scale-105"
                style={{
                  backgroundColor: `${profile.accentColor || '#8B5CF6'}22`,
                  borderColor: profile.accentColor || '#8B5CF6'
                }}
              >
                {profile.avatarId}
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="font-black text-white font-['Outfit'] text-base truncate">
                    {profile.nickname}
                  </span>
                  <span
                    className="text-[9px] px-1.5 py-0.5 rounded font-mono font-black uppercase shrink-0"
                    style={{ backgroundColor: rank.color, color: '#000' }}
                  >
                    {rank.badge} {rank.tier}
                  </span>
                </div>
                <div className="flex items-center gap-2.5 text-[11px] font-mono font-bold mt-0.5">
                  <span className="text-amber-400">{profile.stats.wins}W</span>
                  <span className="text-rose-400">{profile.stats.losses}L</span>
                  <span className="text-emerald-400">{winRate}% WR</span>
                  {Boolean(profile.stats.currentStreak) && (
                    <span className="text-orange-400">🔥 {profile.stats.currentStreak}</span>
                  )}
                </div>
              </div>
            </div>
            <span className="text-[11px] font-mono font-bold text-slate-400 group-hover:text-cyan-300 flex items-center gap-1 shrink-0">
              <Sparkles className="w-3.5 h-3.5 text-amber-400" />
              Edit
            </span>
          </div>

          {/* CyberBot Skill Selector */}
          {onSelectBotDifficulty && (
            <div className="p-3 rounded-2xl bg-slate-900/75 border border-cyan-500/20 flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-mono font-bold text-cyan-300">
                <Bot className="w-4 h-4 text-cyan-400 shrink-0" />
                <span>BOT SKILL</span>
              </div>
              <div className="flex items-center gap-1">
                {(['casual', 'pro', 'master'] as BotDifficulty[]).map((diff) => (
                  <button
                    key={diff}
                    onClick={() => {
                      soundService.playClick();
                      onSelectBotDifficulty(diff);
                    }}
                    className={`px-2.5 py-1 rounded-xl text-[10px] font-mono font-black uppercase transition cursor-pointer ${
                      botDifficulty === diff
                        ? diff === 'master'
                          ? 'bg-rose-500 text-white shadow-md shadow-rose-500/30'
                          : diff === 'pro'
                          ? 'bg-amber-400 text-slate-950 shadow-md shadow-amber-400/30'
                          : 'bg-emerald-400 text-slate-950 shadow-md shadow-emerald-400/30'
                        : 'bg-slate-800 text-slate-400 hover:text-white'
                    }`}
                  >
                    {diff === 'casual' ? 'Casual' : diff === 'pro' ? 'Pro' : 'Master'}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Join Friend by Code */}
          <form
            onSubmit={handleJoinSubmit}
            className="p-3 rounded-2xl bg-slate-950/90 border border-violet-500/35 flex flex-col gap-2"
          >
            <div className="flex items-center justify-between text-[11px] font-mono font-bold text-slate-300">
              <span className="flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5 text-violet-400" />
                <span>JOIN FRIEND ROOM CODE</span>
              </span>
              <button
                type="button"
                onClick={handlePasteCode}
                className="text-cyan-400 hover:text-white underline cursor-pointer"
              >
                Paste
              </button>
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                maxLength={10}
                placeholder="e.g. DV-8492"
                value={roomCodeInput}
                onChange={(e) => {
                  setRoomCodeInput(e.target.value.toUpperCase());
                  setErrorMsg(null);
                }}
                className="flex-1 min-w-0 px-3.5 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white font-mono font-black text-sm uppercase tracking-wider focus:outline-none focus:border-cyan-400"
              />
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-['Outfit'] font-black text-xs sm:text-sm flex items-center gap-1 shrink-0 transition active:scale-95 cursor-pointer"
              >
                <span>JOIN</span>
                <ArrowRight className="w-4 h-4 stroke-[3]" />
              </button>
            </div>
            {errorMsg && <p className="text-[11px] text-rose-400 font-mono">{errorMsg}</p>}
          </form>
        </div>
      </section>

      {/* =================================================================== */}
      {/* 2. EASY VIEW ARCADE LIBRARY GRID                                    */}
      {/* =================================================================== */}
      <section className="w-full flex flex-col gap-3.5">
        {/* Clean Single Library Toolbar */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-2.5 p-2.5 sm:px-4 rounded-2xl console-bezel">
          <div className="flex items-center gap-2.5">
            <Gamepad2 className="w-5 h-5 text-cyan-400 shrink-0" />
            <h2 className="text-lg sm:text-xl font-black font-['Outfit'] text-white tracking-tight">
              GAME LIBRARY
            </h2>
            <span className="text-[10px] px-2 py-0.5 rounded-full bg-violet-500/20 border border-violet-400/30 text-violet-300 font-mono font-bold">
              {filteredGames.length} / {GAMES_CATALOG.length}
            </span>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 max-w-full">
            {/* Compact Search Input */}
            <div className="relative shrink-0">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search games..."
                className="w-full sm:w-44 pl-8 pr-7 py-1.5 rounded-xl bg-slate-950/90 border border-white/10 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400 font-mono"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>

            {/* Category Tabs */}
            <div className="flex items-center gap-1 p-1 bg-slate-950/90 rounded-xl border border-white/10 overflow-x-auto no-scrollbar">
              {categories.map((cat) => (
                <button
                  key={cat.id}
                  onClick={() => {
                    soundService.playClick();
                    setSelectedCategory(cat.id);
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-black font-['Outfit'] transition flex items-center gap-1.5 shrink-0 whitespace-nowrap cursor-pointer ${
                    selectedCategory === cat.id
                      ? 'bg-gradient-to-r from-violet-600 to-cyan-600 text-white shadow-md'
                      : 'text-slate-400 hover:text-white hover:bg-slate-800/80'
                  }`}
                >
                  <span>{cat.icon}</span>
                  <span>{cat.label}</span>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Clean 4-col Ultra-Wide / 3-col Desktop / 2-col Tablet / 1-col Mobile Shelf */}
        {filteredGames.length === 0 ? (
          <div className="w-full py-12 rounded-3xl console-bezel text-center">
            <p className="text-sm font-mono text-slate-400">No games match "{searchQuery}".</p>
            <button
              onClick={() => {
                setSearchQuery('');
                setSelectedCategory('all');
              }}
              className="mt-3 px-4 py-1.5 rounded-xl bg-cyan-500 text-slate-950 text-xs font-black"
            >
              Reset Filter
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5 sm:gap-4">
            {filteredGames.map((game) => (
              <GameCard
                key={game.id}
                game={game}
                onSelect={(gameId) => handleOpenSetup(gameId, false)}
                onPlayVsAi={(gameId) => handleOpenSetup(gameId, true)}
              />
            ))}
          </div>
        )}
      </section>

      {/* Compact Playbook Footer */}
      <footer className="w-full border-t border-white/10 pt-3 pb-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] font-mono text-slate-500">
        <div className="flex items-center gap-2 text-slate-300 font-bold">
          <Swords className="w-3.5 h-3.5 text-cyan-400" />
          <span>DUELVERSE CONSOLE</span>
          <span className="text-slate-600">•</span>
          <span className="text-slate-400 font-normal">Pick Title → Share Code / QR → Play Live</span>
        </div>
        <span>Zero downloads • Real-time P2P &amp; Master CyberBot AI</span>
      </footer>

      {/* MATCH CUSTOMIZATION SETUP MODAL */}
      {setupGame && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md animate-fade-in">
          <div className="console-bezel max-w-lg w-full p-5 sm:p-6 relative border border-cyan-500/40 shadow-2xl flex flex-col rounded-3xl">
            <div className="flex items-center justify-between pb-3 border-b border-white/10">
              <div className="flex items-center gap-2">
                <Swords className="w-5 h-5 text-cyan-400" />
                <h3 className="text-xl font-black font-['Outfit'] text-white">
                  Launch Match
                </h3>
              </div>
              <button
                onClick={() => setSetupGame(null)}
                className="p-1.5 rounded-full bg-slate-800 text-slate-400 hover:text-white transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex items-center gap-3.5 my-4 p-3 rounded-2xl bg-slate-900/90 border border-slate-800">
              <div className="w-24 shrink-0">
                <GameArtwork gameId={setupGame.id} size="sm" />
              </div>
              <div className="min-w-0">
                <h4 className="text-base font-extrabold text-white font-['Outfit'] truncate">
                  {setupGame.title}
                </h4>
                <p className="text-xs text-slate-400 truncate mt-0.5">{setupGame.tagline}</p>
                <span className="inline-block mt-1 text-[10px] font-mono px-2 py-0.5 rounded-full bg-cyan-500/20 text-cyan-300 font-bold uppercase">
                  {setupGame.category}
                </span>
              </div>
            </div>

            <div className="mb-4">
              <span className="text-xs font-mono text-slate-400 uppercase font-bold block mb-2">
                Select Opponent:
              </span>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  onClick={() => { soundService.playClick(); setSetupWithBot(false); }}
                  className={`p-3 rounded-2xl border text-xs font-black font-['Outfit'] flex items-center justify-center gap-2 transition ${
                    !setupWithBot
                      ? 'bg-rose-600/30 border-rose-500 text-white shadow-lg shadow-rose-600/20'
                      : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                  }`}
                >
                  <Users className="w-4 h-4 text-rose-400" />
                  <span>Invite Friend (2P)</span>
                </button>
                <button
                  onClick={() => { soundService.playClick(); setSetupWithBot(true); }}
                  className={`p-3 rounded-2xl border text-xs font-black font-['Outfit'] flex items-center justify-center gap-2 transition ${
                    setupWithBot
                      ? 'bg-cyan-600/30 border-cyan-500 text-white shadow-lg shadow-cyan-600/20'
                      : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                  }`}
                >
                  <Bot className="w-4 h-4 text-cyan-400" />
                  <span>Play vs CyberBot</span>
                </button>
              </div>

              {setupWithBot && onSelectBotDifficulty && (
                <div className="mt-3 p-3 rounded-2xl bg-slate-900/90 border border-cyan-500/30 flex items-center justify-between gap-2">
                  <span className="text-[11px] font-mono font-bold text-cyan-300 uppercase">AI Skill:</span>
                  <div className="flex gap-1.5">
                    {(['casual', 'pro', 'master'] as BotDifficulty[]).map((diff) => (
                      <button
                        key={diff}
                        onClick={() => {
                          soundService.playClick();
                          onSelectBotDifficulty(diff);
                        }}
                        className={`px-2.5 py-1 rounded-xl text-[11px] font-mono font-black uppercase transition ${
                          botDifficulty === diff
                            ? diff === 'master'
                              ? 'bg-rose-500 text-white shadow'
                              : diff === 'pro'
                              ? 'bg-amber-400 text-slate-950 shadow'
                              : 'bg-emerald-400 text-slate-950 shadow'
                            : 'bg-slate-800 text-slate-400 hover:text-white'
                        }`}
                      >
                        {diff}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="mb-5 p-3.5 rounded-2xl bg-slate-900/80 border border-slate-800">
              <div className="flex items-center justify-between mb-2.5">
                <span className="text-xs font-mono text-slate-300 uppercase font-bold flex items-center gap-1.5">
                  <Trophy className="w-4 h-4 text-amber-400" />
                  Target Score:
                </span>
                <span className="text-sm font-black font-mono text-amber-400">
                  First to {setupPoints}
                </span>
              </div>

              <div className="flex items-center justify-between gap-2.5 mb-2.5">
                <button
                  onClick={() => {
                    soundService.playClick();
                    setSetupPoints(Math.max(1, setupPoints - 1));
                  }}
                  disabled={setupPoints <= 1}
                  className="w-9 h-9 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-white flex items-center justify-center font-black border border-slate-700"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <div className="flex-1 py-1.5 rounded-xl bg-slate-950 border border-amber-500/40 text-center font-mono font-black text-amber-300 text-sm">
                  {setupPoints} {setupPoints === 1 ? 'POINT' : 'POINTS'}
                </div>
                <button
                  onClick={() => {
                    soundService.playClick();
                    setSetupPoints(Math.min(15, setupPoints + 1));
                  }}
                  disabled={setupPoints >= 15}
                  className="w-9 h-9 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-white flex items-center justify-center font-black border border-slate-700"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-4 gap-2">
                {[1, 3, 5, 10].map((pts) => (
                  <button
                    key={pts}
                    onClick={() => { soundService.playClick(); setSetupPoints(pts); }}
                    className={`py-1.5 rounded-xl text-xs font-bold font-mono transition ${
                      setupPoints === pts
                        ? 'bg-amber-500 text-slate-950 font-black shadow-md'
                        : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                    }`}
                  >
                    {pts === 1 ? '⚡ 1 Pt' : `${pts} Pts`}
                  </button>
                ))}
              </div>
            </div>

            <button
              onClick={handleLaunchDuel}
              className="w-full btn-arcade btn-arcade-rose py-3.5 text-base font-black flex items-center justify-center gap-2 shadow-2xl"
            >
              <Swords className="w-5 h-5 stroke-[2.5]" />
              <span>ENTER ARENA (FIRST TO {setupPoints})</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
