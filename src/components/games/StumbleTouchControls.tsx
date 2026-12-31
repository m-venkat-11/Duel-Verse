import React, { useRef, useState } from 'react';

interface StumbleTouchControlsProps {
  accent: 'amber' | 'cyan' | 'emerald';
  actionLabel: string;
  actionReady?: boolean;
  onVectorChange: (dx: number, dy: number) => void;
  onActionPress: () => void;
}

/**
 * Shared floating virtual analog thumbstick (left half) and tactile Jump/Dive/Smash
 * action button (bottom-right) for all Stumble Guys–style arenas on mobile & touchscreens.
 */
export const StumbleTouchControls: React.FC<StumbleTouchControlsProps> = ({
  accent,
  actionLabel,
  actionReady = true,
  onVectorChange,
  onActionPress
}) => {
  const joyRef = useRef<{ active: boolean; baseX: number; baseY: number }>({
    active: false,
    baseX: 0,
    baseY: 0
  });
  const [joyUi, setJoyUi] = useState<{ active: boolean; x: number; y: number; dx: number; dy: number }>({
    active: false,
    x: 0,
    y: 0,
    dx: 0,
    dy: 0
  });

  const ringBorder =
    accent === 'amber'
      ? 'border-amber-300/60'
      : accent === 'emerald'
      ? 'border-emerald-300/60'
      : 'border-cyan-300/60';

  const knobBg =
    accent === 'amber'
      ? 'bg-amber-400'
      : accent === 'emerald'
      ? 'bg-emerald-400'
      : 'bg-cyan-400';

  const btnStyle = !actionReady
    ? 'bg-slate-800/80 border-slate-600 text-slate-400'
    : accent === 'amber'
    ? 'bg-gradient-to-br from-amber-400 to-orange-500 border-yellow-200 text-slate-950'
    : accent === 'emerald'
    ? 'bg-gradient-to-br from-emerald-400 to-teal-600 border-emerald-200 text-slate-950'
    : 'bg-gradient-to-br from-cyan-400 to-blue-600 border-sky-200 text-slate-950';

  const handleStart = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    joyRef.current = { active: true, baseX: x, baseY: y };
    setJoyUi({ active: true, x, y, dx: 0, dy: 0 });
  };

  const handleMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!joyRef.current.active) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const vx = e.clientX - rect.left - joyRef.current.baseX;
    const vy = e.clientY - rect.top - joyRef.current.baseY;
    const maxR = 44;
    const d = Math.hypot(vx, vy);
    const clampX = d > maxR ? (vx / d) * maxR : vx;
    const clampY = d > maxR ? (vy / d) * maxR : vy;
    onVectorChange(clampX / maxR, clampY / maxR);
    setJoyUi({ active: true, x: joyRef.current.baseX, y: joyRef.current.baseY, dx: clampX, dy: clampY });
  };

  const handleEnd = () => {
    joyRef.current.active = false;
    onVectorChange(0, 0);
    setJoyUi({ active: false, x: 0, y: 0, dx: 0, dy: 0 });
  };

  return (
    <>
      <div
        onPointerDown={handleStart}
        onPointerMove={handleMove}
        onPointerUp={handleEnd}
        onPointerCancel={handleEnd}
        className="absolute inset-y-0 left-0 w-[62%] z-10 touch-none"
      >
        {joyUi.active && (
          <div
            className={`absolute w-24 h-24 -ml-12 -mt-12 rounded-full border-2 ${ringBorder} bg-black/35 backdrop-blur-sm pointer-events-none flex items-center justify-center`}
            style={{ left: joyUi.x, top: joyUi.y }}
          >
            <div
              className={`w-10 h-10 rounded-full ${knobBg} shadow-lg`}
              style={{ transform: `translate(${joyUi.dx}px, ${joyUi.dy}px)` }}
            />
          </div>
        )}
      </div>

      <button
        type="button"
        onPointerDown={(e) => {
          e.stopPropagation();
          onActionPress();
        }}
        className={`absolute bottom-3.5 right-3.5 z-20 px-5 py-3.5 rounded-2xl font-['Outfit'] font-black text-xs sm:text-sm tracking-wide shadow-2xl border-2 active:scale-90 transition select-none cursor-pointer touch-manipulation ${btnStyle}`}
      >
        {actionLabel}
      </button>
    </>
  );
};
