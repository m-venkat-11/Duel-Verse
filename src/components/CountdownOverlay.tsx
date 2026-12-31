import React, { useEffect, useState } from 'react';
import { soundService } from '../services/sound';

interface CountdownOverlayProps {
  onComplete: () => void;
}

export const CountdownOverlay: React.FC<CountdownOverlayProps> = ({ onComplete }) => {
  const [count, setCount] = useState<number>(3);

  useEffect(() => {
    soundService.playCountdown(count);

    if (count > 0) {
      const timer = setTimeout(() => {
        setCount((prev) => prev - 1);
      }, 750);
      return () => clearTimeout(timer);
    } else {
      const endTimer = setTimeout(() => {
        onComplete();
      }, 620);
      return () => clearTimeout(endTimer);
    }
  }, [count, onComplete]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm pointer-events-none overflow-hidden">
      {/* Radiant animated starburst ring */}
      <div
        className={`w-72 h-72 sm:w-96 sm:h-96 rounded-full blur-3xl absolute transition-colors duration-300 ${
          count === 0 ? 'bg-amber-500/40' : 'bg-cyan-500/30'
        }`}
      />

      <div
        key={count}
        style={{ animation: 'countdownZoom 0.75s cubic-bezier(0.16, 1, 0.3, 1)' }}
        className="relative flex flex-col items-center select-none"
      >
        <div
          className={`px-8 sm:px-12 py-4 rounded-3xl border-4 shadow-2xl -skew-x-6 ${
            count > 0
              ? 'bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 border-cyan-400 shadow-cyan-500/40'
              : 'bg-gradient-to-r from-amber-500 via-orange-500 to-rose-500 border-yellow-200 shadow-amber-500/60'
          }`}
        >
          <span
            className={`block font-black font-['Outfit'] tracking-tighter leading-none ${
              count > 0
                ? 'text-7xl sm:text-9xl text-transparent bg-clip-text bg-gradient-to-b from-white via-cyan-200 to-cyan-500 drop-shadow-[0_6px_0_rgba(0,0,0,0.6)]'
                : 'text-5xl sm:text-8xl text-slate-950 drop-shadow-[0_4px_0_rgba(255,255,255,0.4)]'
            }`}
          >
            {count > 0 ? count : 'FIGHT!'}
          </span>
        </div>

        <p className="text-xs sm:text-sm font-black tracking-[0.28em] uppercase text-white/90 mt-4 drop-shadow">
          {count > 0 ? 'Get Ready' : 'Go! Go! Go!'}
        </p>
      </div>
    </div>
  );
};
