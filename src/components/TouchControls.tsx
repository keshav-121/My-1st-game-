import React, { useRef, useState } from 'react';

interface TouchControlsProps {
  dashCooldownRatio: number;
  onMoveVector: (x: number, y: number) => void;
  onDash: () => void;
}

const MAX_KNOB_OFFSET = 38;

export const TouchControls: React.FC<TouchControlsProps> = ({
  dashCooldownRatio,
  onMoveVector,
  onDash,
}) => {
  const baseRef = useRef<HTMLDivElement | null>(null);
  const activePointerId = useRef<number | null>(null);
  const [knobOffset, setKnobOffset] = useState({ x: 0, y: 0 });
  const [isPressed, setIsPressed] = useState(false);

  const updateStickFromPoint = (clientX: number, clientY: number) => {
    const el = baseRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;

    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);

    if (dist > MAX_KNOB_OFFSET) {
      dx = (dx / dist) * MAX_KNOB_OFFSET;
      dy = (dy / dist) * MAX_KNOB_OFFSET;
    }

    setKnobOffset({ x: dx, y: dy });

    // Apply small deadzone for crisp neutrality
    const normX = dx / MAX_KNOB_OFFSET;
    const normY = dy / MAX_KNOB_OFFSET;
    const mag = Math.hypot(normX, normY);
    if (mag < 0.14) {
      onMoveVector(0, 0);
    } else {
      onMoveVector(normX, normY);
    }
  };

  const handleStickDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (activePointerId.current !== null) return;
    activePointerId.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsPressed(true);
    updateStickFromPoint(e.clientX, e.clientY);
  };

  const handleStickMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== activePointerId.current) return;
    e.preventDefault();
    updateStickFromPoint(e.clientX, e.clientY);
  };

  const handleStickRelease = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== activePointerId.current) return;
    e.preventDefault();
    activePointerId.current = null;
    setIsPressed(false);
    setKnobOffset({ x: 0, y: 0 });
    onMoveVector(0, 0);
  };

  const isDashReady = dashCooldownRatio <= 0.02;
  const ringCircumference = 2 * Math.PI * 33;
  const ringDashOffset = ringCircumference * dashCooldownRatio;

  return (
    <div
      className="pointer-events-none fixed inset-x-0 bottom-0 z-20 flex h-[138px] sm:h-[126px] items-center justify-between px-6 pb-3 sm:px-10"
      aria-label="Touch controls"
    >
      {/* Left Thumb: 360-degree tactile arcade thumbstick with directional markers */}
      <div
        ref={baseRef}
        onPointerDown={handleStickDown}
        onPointerMove={handleStickMove}
        onPointerUp={handleStickRelease}
        onPointerCancel={handleStickRelease}
        role="application"
        aria-label="Movement thumbstick"
        className="pointer-events-auto relative flex h-[116px] w-[116px] touch-none items-center justify-center rounded-full border-2 border-[#2B8A82] bg-[#072B38]/95 shadow-[inset_0_2px_10px_rgba(3,21,29,0.7)]"
      >
        {/* Subtle 4-way directional chevrons */}
        <svg
          viewBox="0 0 116 116"
          className="pointer-events-none absolute inset-0 h-full w-full text-[#5EEAD4]/55"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M52 17 L58 11 L64 17" />
          <path d="M52 99 L58 105 L64 99" />
          <path d="M17 52 L11 58 L17 64" />
          <path d="M99 52 L105 58 L99 64" />
        </svg>

        {/* Responsive Thumb Puck */}
        <div
          style={{
            transform: `translate3d(${knobOffset.x}px, ${knobOffset.y}px, 0)`,
          }}
          className={`pointer-events-none flex h-12 w-12 items-center justify-center rounded-full border-2 transition-colors duration-100 ${
            isPressed
              ? 'border-[#FFFDF5] bg-[#38BDF8] shadow-[0_0_16px_rgba(56,189,248,0.55)]'
              : 'border-[#7DD3FC] bg-[#0EA5E9] shadow-[0_4px_10px_rgba(3,21,29,0.5)]'
          }`}
        >
          <div className="h-4 w-4 rounded-full bg-[#E0F2FE]/60" />
        </div>
      </div>

      {/* Right Thumb: Tactile Dash Action Button with radial cooldown ring */}
      <button
        type="button"
        onPointerDown={(e) => {
          e.preventDefault();
          onDash();
        }}
        aria-label="Dash boost"
        className={`pointer-events-auto relative flex h-[78px] w-[78px] touch-none flex-col items-center justify-center rounded-full border-2 transition-transform duration-100 active:scale-92 cursor-pointer ${
          isDashReady
            ? 'border-[#FEF08A] bg-[#FACC15] text-[#062430] shadow-[0_5px_0_#B45309,0_8px_18px_rgba(3,21,29,0.45)]'
            : 'border-[#2B8A82] bg-[#0A3540] text-[#7DD3FC]/60'
        }`}
      >
        {/* Cooldown progress ring */}
        <svg
          viewBox="0 0 76 76"
          className="pointer-events-none absolute -inset-0.5 h-[78px] w-[78px] -rotate-90"
          aria-hidden="true"
        >
          <circle
            cx="38"
            cy="38"
            r="33"
            fill="none"
            stroke="#5EEAD4"
            strokeWidth="3.5"
            strokeDasharray={ringCircumference}
            strokeDashoffset={ringDashOffset}
            opacity={isDashReady ? 0 : 0.75}
            strokeLinecap="round"
          />
        </svg>

        <svg
          viewBox="0 0 24 24"
          className="h-6 w-6"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M13 2L3 14h7l-1 8 10-12h-7l1-8z" />
        </svg>
        <span className="mt-0.5 font-display text-xs font-extrabold tracking-tight">
          Dash
        </span>
      </button>
    </div>
  );
};
