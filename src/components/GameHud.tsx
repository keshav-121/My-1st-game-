import React from 'react';
import { HudSnapshot } from '../game/types';

interface GameHudProps {
  hud: HudSnapshot;
  isMuted: boolean;
  onTogglePause: () => void;
  onToggleMute: () => void;
}

function formatTimer(seconds: number): string {
  const clamped = Math.max(0, Math.ceil(seconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export const GameHud: React.FC<GameHudProps> = ({
  hud,
  isMuted,
  onTogglePause,
  onToggleMute,
}) => {
  const isUrgent = hud.timeLeft <= 10 && hud.status === 'PLAYING';
  const isDashReady = hud.dashCooldownRatio <= 0.02;

  return (
    <header
      className="pointer-events-none fixed inset-x-0 top-0 z-20 flex h-[66px] sm:h-[74px] items-center justify-between px-3.5 sm:px-7"
      aria-label="Game status"
    >
      {/* Left Cluster: Score & Best */}
      <div className="flex items-center gap-3 sm:gap-5">
        <div className="flex items-center gap-2.5">
          {/* Custom Golden Coin SVG */}
          <svg
            viewBox="0 0 28 28"
            className="h-7 w-7 sm:h-8 sm:w-8 shrink-0"
            aria-hidden="true"
          >
            <circle cx="14" cy="14" r="12.5" fill="#B45309" />
            <circle cx="13.5" cy="13.5" r="11" fill="#FACC15" stroke="#FEF08A" strokeWidth="1.8" />
            <path d="M13.5 7.5 L16.8 13.5 L13.5 19.5 L10.2 13.5 Z" fill="#FFFBEB" />
          </svg>
          <div className="flex flex-col leading-none">
            <span className="text-[11px] font-semibold tracking-wide text-[#99F6E4]">
              Score
            </span>
            <span className="font-mono text-xl sm:text-2xl font-bold tabular-nums text-[#FFFDF5]">
              {hud.score}
            </span>
          </div>
        </div>

        <div className="hidden sm:flex items-center gap-2 border-l border-[#2B8A82]/50 pl-4 text-xs font-semibold text-[#99F6E4]">
          <span>Best</span>
          <span className="font-mono text-sm font-bold tabular-nums text-[#FDE047]">
            {hud.bestScore}
          </span>
        </div>

        {/* Streak feedback as clean unboxed text when chaining 3+ coins */}
        {hud.streak >= 3 && (
          <div className="hidden md:flex items-center gap-1.5 border-l border-[#2B8A82]/50 pl-4 text-xs font-bold text-[#FDE047]">
            <span>Streak</span>
            <span className="font-mono text-sm tabular-nums">×{hud.streak}</span>
          </div>
        )}
      </div>

      {/* Center Cluster: 60s Countdown Timer */}
      <div className="flex items-center gap-2 sm:gap-2.5">
        <svg
          viewBox="0 0 24 24"
          className={`h-5 w-5 sm:h-6 sm:w-6 shrink-0 ${
            isUrgent ? 'text-[#FB7185]' : 'text-[#5EEAD4]'
          }`}
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <circle cx="12" cy="13" r="8" />
          <path d="M12 9v4l2.5 1.5" />
          <path d="M9 2h6" />
          <path d="M12 2v3" />
        </svg>
        <div className="flex items-baseline gap-2">
          <span
            className={`font-mono text-2xl sm:text-3xl font-bold tabular-nums tracking-tight ${
              isUrgent ? 'text-[#FDA4AF]' : 'text-[#FFFDF5]'
            }`}
          >
            {formatTimer(hud.timeLeft)}
          </span>
          {isUrgent && (
            <span className="hidden sm:inline text-xs font-bold tracking-wide text-[#FB7185]">
              Hurry
            </span>
          )}
        </div>
      </div>

      {/* Right Cluster: Hearts, Dash indicator (desktop), Mute & Pause */}
      <div className="pointer-events-auto flex items-center gap-2 sm:gap-3">
        {/* Hearts */}
        <div
          className="flex items-center gap-1 sm:gap-1.5 pr-1"
          role="status"
          aria-label={`${hud.hearts} of ${hud.maxHearts} hearts remaining`}
        >
          {Array.from({ length: hud.maxHearts }).map((_, idx) => {
            const filled = idx < hud.hearts;
            return (
              <svg
                key={idx}
                viewBox="0 0 24 24"
                className={`h-5 w-5 sm:h-6 sm:w-6 transition-transform duration-150 ${
                  filled ? 'scale-100 text-[#FB7185]' : 'scale-90 text-[#1D5B61]'
                }`}
                fill={filled ? 'currentColor' : 'none'}
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
              </svg>
            );
          })}
        </div>

        {/* Desktop Dash readiness readout (clean unboxed text) */}
        <div className="hidden lg:flex items-center gap-1.5 border-l border-[#2B8A82]/50 pl-3 pr-1 text-xs font-semibold">
          <span className={isDashReady ? 'text-[#7DD3FC]' : 'text-[#5C8F94]'}>
            {isDashReady ? 'Dash Ready' : 'Recharging'}
          </span>
        </div>

        {/* Mute Button */}
        <button
          type="button"
          onClick={onToggleMute}
          aria-label={isMuted ? 'Unmute sound effects' : 'Mute sound effects'}
          className="flex h-11 w-11 items-center justify-center rounded-xl border border-[#2B8A82]/70 bg-[#072B38] text-[#CCFBF1] transition-colors duration-150 hover:border-[#5EEAD4] hover:text-white active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FACC15] cursor-pointer"
        >
          {isMuted ? (
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M11 5L6 9H2v6h4l5 4V5z" />
              <line x1="23" y1="9" x2="17" y2="15" />
              <line x1="17" y1="9" x2="23" y2="15" />
            </svg>
          ) : (
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M11 5L6 9H2v6h4l5 4V5z" />
              <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
              <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
            </svg>
          )}
        </button>

        {/* Pause Button */}
        <button
          type="button"
          onClick={onTogglePause}
          aria-label={hud.status === 'PAUSED' ? 'Resume game' : 'Pause game'}
          className="flex h-11 w-11 items-center justify-center rounded-xl border border-[#2B8A82]/70 bg-[#072B38] text-[#CCFBF1] transition-colors duration-150 hover:border-[#5EEAD4] hover:text-white active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FACC15] cursor-pointer"
        >
          {hud.status === 'PAUSED' ? (
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor">
              <path d="M8 5.14v14l11-7-11-7z" />
            </svg>
          ) : (
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor">
              <rect x="6" y="5" width="4" height="14" rx="1" />
              <rect x="14" y="5" width="4" height="14" rx="1" />
            </svg>
          )}
        </button>
      </div>
    </header>
  );
};
