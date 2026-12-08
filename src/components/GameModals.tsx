import React from 'react';
import { HudSnapshot } from '../game/types';

interface GameModalsProps {
  hud: HudSnapshot;
  onResume: () => void;
  onRestart: () => void;
  onReturnToTitle: () => void;
}

export const GameModals: React.FC<GameModalsProps> = ({
  hud,
  onResume,
  onRestart,
  onReturnToTitle,
}) => {
  if (hud.status === 'PAUSED') {
    return (
      <div
        className="fixed inset-0 z-30 flex items-center justify-center bg-[#03151D]/76 p-5"
        role="dialog"
        aria-modal="true"
        aria-labelledby="pause-modal-title"
      >
        <div className="animate-modal-enter w-full max-w-sm rounded-2xl border border-[#2B8A82] bg-[#072B38] p-7 text-center shadow-[0_24px_48px_rgba(3,21,29,0.65)]">
          <h2
            id="pause-modal-title"
            className="font-display text-3xl font-extrabold tracking-tight text-[#FFFDF5]"
          >
            Paused
          </h2>
          <p className="mt-1.5 text-sm text-[#99F6E4]">
            Take a breather — your score and timer are saved right where you left them.
          </p>

          <div className="mt-6 flex flex-col gap-3">
            <button
              type="button"
              onClick={onResume}
              className="inline-flex h-12 w-full items-center justify-center rounded-xl bg-[#FACC15] px-6 font-display text-base font-extrabold text-[#062430] shadow-[0_4px_0_#B45309] transition-transform duration-150 hover:-translate-y-0.5 hover:bg-[#FDE047] active:translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FFFDF5] whitespace-nowrap cursor-pointer"
            >
              Resume Game
            </button>

            <button
              type="button"
              onClick={onRestart}
              className="inline-flex h-11 w-full items-center justify-center rounded-xl border border-[#2B8A82] bg-[#0C3C4A] px-6 text-sm font-bold text-[#FFFDF5] transition-colors duration-150 hover:border-[#5EEAD4] hover:bg-[#124B5B] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FACC15] whitespace-nowrap cursor-pointer"
            >
              Restart Game
            </button>

            <button
              type="button"
              onClick={onReturnToTitle}
              className="inline-flex h-11 w-full items-center justify-center rounded-xl px-6 text-sm font-semibold text-[#99F6E4] transition-colors duration-150 hover:bg-[#0D3C4A]/70 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FACC15] whitespace-nowrap cursor-pointer"
            >
              Title Screen
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (hud.status === 'GAME_OVER') {
    const isTimeUp = hud.gameOverReason === 'TIME_UP';

    return (
      <div
        className="fixed inset-0 z-30 flex items-center justify-center bg-[#03151D]/80 p-5"
        role="dialog"
        aria-modal="true"
        aria-labelledby="gameover-modal-title"
      >
        <div className="animate-modal-enter w-full max-w-md rounded-2xl border border-[#2B8A82] bg-[#072B38] p-7 text-center shadow-[0_24px_56px_rgba(3,21,29,0.72)]">
          {/* Status Kicker */}
          <p className="text-sm font-semibold text-[#5EEAD4]">
            {isTimeUp ? "Time's Up" : 'All Hearts Lost'}
          </p>

          <h2
            id="gameover-modal-title"
            className="mt-1 font-display text-4xl font-extrabold tracking-tight text-[#FFFDF5]"
          >
            Game Over
          </h2>

          {hud.isNewBest && hud.score > 0 && (
            <p className="mt-2 text-sm font-bold text-[#FDE047]">
              New High Score Achieved
            </p>
          )}

          {/* Clean Hairline Stat Breakdown — Zero Cards-Within-Cards */}
          <div className="mt-6 grid grid-cols-3 divide-x divide-[#2B8A82]/50 border-y border-[#2B8A82]/50 py-5">
            <div className="px-2">
              <div className="text-xs font-semibold text-[#99F6E4]">Score</div>
              <div className="mt-1 font-mono text-2xl sm:text-3xl font-bold tabular-nums text-[#FDE047]">
                {hud.score}
              </div>
            </div>

            <div className="px-2">
              <div className="text-xs font-semibold text-[#99F6E4]">Coins</div>
              <div className="mt-1 font-mono text-2xl sm:text-3xl font-bold tabular-nums text-[#FFFDF5]">
                {hud.coinsCollected}
              </div>
            </div>

            <div className="px-2">
              <div className="text-xs font-semibold text-[#99F6E4]">Best</div>
              <div className="mt-1 font-mono text-2xl sm:text-3xl font-bold tabular-nums text-[#CCFBF1]">
                {hud.bestScore}
              </div>
            </div>
          </div>

          {hud.bestStreak >= 3 && (
            <p className="mt-4 text-xs font-medium text-[#99F6E4]">
              Longest Coin Streak ·{' '}
              <span className="font-mono font-bold tabular-nums text-[#FFFDF5]">
                {hud.bestStreak} in a row
              </span>
            </p>
          )}

          <div className="mt-7 flex flex-col gap-3 sm:flex-row">
            <button
              type="button"
              onClick={onRestart}
              className="inline-flex h-13 flex-1 items-center justify-center gap-2 rounded-xl bg-[#FACC15] px-6 font-display text-base font-extrabold text-[#062430] shadow-[0_5px_0_#B45309] transition-transform duration-150 hover:-translate-y-0.5 hover:bg-[#FDE047] active:translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FFFDF5] whitespace-nowrap cursor-pointer"
            >
              <svg
                viewBox="0 0 24 24"
                className="h-5 w-5"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
                <path d="M3 3v5h5" />
              </svg>
              <span>Restart Game</span>
            </button>

            <button
              type="button"
              onClick={onReturnToTitle}
              className="inline-flex h-13 items-center justify-center rounded-xl border border-[#2B8A82] bg-[#0C3C4A] px-5 text-sm font-bold text-[#CCFBF1] transition-colors duration-150 hover:border-[#5EEAD4] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FACC15] whitespace-nowrap cursor-pointer"
            >
              Title
            </button>
          </div>
        </div>
      </div>
    );
  }

  return null;
};
