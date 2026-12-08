import React, { useState } from 'react';

interface TitleScreenProps {
  bestScore: number;
  isMuted: boolean;
  isTouchLayout: boolean;
  onStart: () => void;
  onToggleMute: () => void;
}

const BACKDROP_URL = '/src/assets/images/coin_dash_title_backdrop_1796740389450.jpg';

export const TitleScreen: React.FC<TitleScreenProps> = ({
  bestScore,
  isMuted,
  isTouchLayout,
  onStart,
  onToggleMute,
}) => {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <div className="fixed inset-0 z-30 flex flex-col justify-between overflow-hidden bg-[#062430]">
      {/* Resilient full-bleed key art backdrop with CSS fallback */}
      <div
        className="absolute inset-0 bg-gradient-to-br from-[#062430] via-[#0F4952] to-[#176865]"
        aria-hidden="true"
      >
        {!imgFailed && (
          <img
            src={BACKDROP_URL}
            alt="Sunlit sky courtyard lined with glowing golden coins"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="h-full w-full object-cover object-right md:object-center"
          />
        )}
        {/* Measured contrast scrim keeping upper-left negative space crisp for legibility */}
        <div className="absolute inset-0 bg-gradient-to-r from-[#041A24]/92 via-[#062430]/62 to-[#062430]/18" />
        <div className="absolute inset-0 bg-gradient-to-t from-[#041A24]/85 via-transparent to-[#041A24]/35" />
      </div>

      {/* Top corner mute control */}
      <div className="relative z-10 flex items-center justify-end p-5 sm:p-7">
        <button
          type="button"
          onClick={onToggleMute}
          aria-label={isMuted ? 'Unmute sound effects' : 'Mute sound effects'}
          className="flex h-11 w-11 items-center justify-center rounded-xl border border-[#2B8A82]/70 bg-[#072B38]/90 text-[#CCFBF1] transition-transform duration-150 hover:scale-105 hover:border-[#5EEAD4] hover:text-white active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FACC15] cursor-pointer"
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
      </div>

      {/* Left-aligned focal anchor over calm sky negative space */}
      <div className="relative z-10 mx-auto flex w-full max-w-6xl flex-1 flex-col justify-center px-6 pb-8 sm:px-10">
        <div className="max-w-lg">
          {/* Bespoke inline SVG Arcade Title Lockup */}
          <div className="animate-float-gentle mb-5">
            <svg
              viewBox="0 0 460 156"
              className="h-auto w-full max-w-[380px] sm:max-w-[440px] drop-shadow-[0_10px_22px_rgba(3,21,29,0.72)]"
              role="img"
              aria-label="Coin Dash"
            >
              <defs>
                <linearGradient id="coinGoldGrad" x1="0%" y1="0%" x2="0%" y2="100%">
                  <stop offset="0%" stopColor="#FEF08A" />
                  <stop offset="48%" stopColor="#FACC15" />
                  <stop offset="100%" stopColor="#D97706" />
                </linearGradient>
                <linearGradient id="dashTextGrad" x1="0%" y1="0%" x2="0%" y2="100%">
                  <stop offset="0%" stopColor="#FFFDF5" />
                  <stop offset="65%" stopColor="#CCFBF1" />
                  <stop offset="100%" stopColor="#5EEAD4" />
                </linearGradient>
              </defs>

              {/* Decorative gleaming arcade coin emblem */}
              <g transform="translate(46, 52)">
                <circle cx="3" cy="5" r="34" fill="#041A24" opacity="0.7" />
                <circle cx="0" cy="0" r="34" fill="#B45309" />
                <circle cx="-2" cy="-2" r="31" fill="url(#coinGoldGrad)" stroke="#FEF9C3" strokeWidth="3" />
                <circle cx="-2" cy="-2" r="22" fill="none" stroke="#FFFBEB" strokeWidth="2.2" opacity="0.85" />
                <path
                  d="M-2 -15 L5 -2 L-2 11 L-9 -2 Z"
                  fill="#FFFBEB"
                />
                <circle cx="-13" cy="-14" r="3.5" fill="#FFFFFF" opacity="0.9" />
              </g>

              {/* COIN — extruded gold arcade display word */}
              <text
                x="100"
                y="74"
                fontFamily="'Bricolage Grotesque', sans-serif"
                fontWeight="800"
                fontSize="68"
                letterSpacing="-1.5"
                fill="#041A24"
                stroke="#041A24"
                strokeWidth="12"
                strokeLinejoin="round"
              >
                COIN
              </text>
              <text
                x="100"
                y="68"
                fontFamily="'Bricolage Grotesque', sans-serif"
                fontWeight="800"
                fontSize="68"
                letterSpacing="-1.5"
                fill="url(#coinGoldGrad)"
                stroke="#78350F"
                strokeWidth="2.5"
                strokeLinejoin="round"
              >
                COIN
              </text>

              {/* DASH — crisp sky-cream extruded word */}
              <text
                x="16"
                y="142"
                fontFamily="'Bricolage Grotesque', sans-serif"
                fontWeight="800"
                fontSize="74"
                letterSpacing="1"
                fill="#041A24"
                stroke="#041A24"
                strokeWidth="12"
                strokeLinejoin="round"
              >
                DASH
              </text>
              <text
                x="16"
                y="136"
                fontFamily="'Bricolage Grotesque', sans-serif"
                fontWeight="800"
                fontSize="74"
                letterSpacing="1"
                fill="url(#dashTextGrad)"
                stroke="#0F484D"
                strokeWidth="2.2"
                strokeLinejoin="round"
              >
                DASH
              </text>

              {/* Dynamic speed accent streaks */}
              <path
                d="M250 108 H332 M268 122 H316"
                stroke="#FB7185"
                strokeWidth="6"
                strokeLinecap="round"
              />
              <circle cx="348" cy="108" r="4" fill="#FDE047" />
            </svg>
          </div>

          <p className="mb-7 max-w-md text-base leading-relaxed text-[#E2F7F4] sm:text-lg" style={{ textWrap: 'balance' }}>
            Sweep the sunlit courtyard for golden coins (+10 each), weave past spinning blades and charging beetles, and outscore the 60-second clock.
          </p>

          {/* Primary Action + Unboxed Best Score */}
          <div className="flex flex-wrap items-center gap-6">
            <button
              type="button"
              onClick={onStart}
              className="group inline-flex h-14 items-center justify-center gap-3 rounded-xl bg-[#FACC15] px-8 font-display text-lg font-extrabold tracking-tight text-[#062430] shadow-[0_6px_0_#B45309,0_12px_24px_rgba(3,21,29,0.45)] transition-transform duration-150 hover:-translate-y-0.5 hover:bg-[#FDE047] active:translate-y-1 active:shadow-[0_2px_0_#B45309] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#FFFDF5] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>Start Game</span>
              <svg
                viewBox="0 0 24 24"
                className="h-5 w-5 transition-transform duration-150 group-hover:translate-x-0.5"
                fill="currentColor"
                aria-hidden="true"
              >
                <path d="M8 5.14v14l11-7-11-7z" />
              </svg>
            </button>

            {bestScore > 0 && (
              <div className="flex items-baseline gap-2.5 text-sm font-semibold text-[#CCFBF1]">
                <span className="text-[#99F6E4]">Best Score</span>
                <span aria-hidden="true" className="text-[#2B8A82]">·</span>
                <span className="font-mono text-lg font-bold tabular-nums text-[#FDE047]">
                  {bestScore}
                </span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Single flat control-hint line */}
      <footer className="relative z-10 mx-auto w-full max-w-6xl px-6 pb-6 sm:px-10 sm:pb-8">
        <p className="text-xs font-medium tracking-wide text-[#99F6E4]/90 sm:text-sm">
          {isTouchLayout
            ? 'Drag Thumbstick Move · Tap Dash · 3 Hearts · 60s Round'
            : 'WASD / Arrows Move · Space Dash · Esc Pause · Enter Start'}
        </p>
      </footer>
    </div>
  );
};
