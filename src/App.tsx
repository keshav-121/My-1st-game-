import { useCallback, useEffect, useRef, useState } from 'react';
import { GameHud } from './components/GameHud';
import { GameModals } from './components/GameModals';
import { TitleScreen } from './components/TitleScreen';
import { TouchControls } from './components/TouchControls';
import { SoundEngine } from './game/audio';
import { CoinDashEngine } from './game/engine';
import { HudSnapshot } from './game/types';

function detectTouchLayout(): boolean {
  if (typeof window === 'undefined') return false;
  const coarse = window.matchMedia?.('(pointer: coarse)').matches ?? false;
  const hasTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
  return coarse || hasTouch || window.innerWidth < 860;
}

const INITIAL_HUD: HudSnapshot = {
  status: 'TITLE_MENU',
  score: 0,
  coinsCollected: 0,
  timeLeft: 60,
  hearts: 3,
  maxHearts: 3,
  bestScore: 0,
  streak: 0,
  bestStreak: 0,
  dashCooldownRatio: 0,
  gameOverReason: null,
  isNewBest: false,
};

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<CoinDashEngine | null>(null);
  const soundRef = useRef<SoundEngine | null>(null);

  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [isTouchLayout, setIsTouchLayout] = useState<boolean>(() => detectTouchLayout());

  // Initialize isolated 60fps canvas engine once on mount
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const sound = new SoundEngine();
    soundRef.current = sound;
    setIsMuted(sound.isMuted());

    const engine = new CoinDashEngine(canvas, sound, (snapshot) => {
      setHud(snapshot);
    });
    engineRef.current = engine;

    const touchNow = detectTouchLayout();
    setIsTouchLayout(touchNow);
    engine.resize(window.innerWidth, window.innerHeight, touchNow);
    engine.startLoop();

    const handleResize = () => {
      const nextTouch = detectTouchLayout();
      setIsTouchLayout(nextTouch);
      engine.resize(window.innerWidth, window.innerHeight, nextTouch);
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      const status = engine.getStatus();

      if (
        e.code === 'ArrowUp' ||
        e.code === 'ArrowDown' ||
        e.code === 'ArrowLeft' ||
        e.code === 'ArrowRight' ||
        e.code === 'Space'
      ) {
        e.preventDefault();
      }

      if (status === 'TITLE_MENU' && (e.code === 'Enter' || e.code === 'Space')) {
        engine.startNewGame();
        return;
      }

      if (status === 'GAME_OVER' && (e.code === 'Enter' || e.code === 'Space' || e.code === 'KeyR')) {
        engine.startNewGame();
        return;
      }

      if ((status === 'PLAYING' || status === 'PAUSED') && (e.code === 'Escape' || e.code === 'KeyP')) {
        engine.togglePause();
        return;
      }

      if (status === 'PLAYING') {
        engine.setKeyDown(e.code);
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      engine.setKeyUp(e.code);
    };

    const handleBlur = () => {
      engine.clearInputs();
    };

    const handleVisibilityChange = () => {
      if (document.hidden && engine.getStatus() === 'PLAYING') {
        engine.togglePause();
      } else {
        engine.clearInputs();
      }
    };

    window.addEventListener('resize', handleResize);
    window.addEventListener('keydown', handleKeyDown, { passive: false });
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', handleBlur);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', handleBlur);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      engine.destroy();
      engineRef.current = null;
    };
  }, []);

  const handleStart = useCallback(() => {
    engineRef.current?.startNewGame();
  }, []);

  const handleTogglePause = useCallback(() => {
    engineRef.current?.togglePause();
  }, []);

  const handleResume = useCallback(() => {
    engineRef.current?.resumeGame();
  }, []);

  const handleReturnToTitle = useCallback(() => {
    engineRef.current?.returnToTitle();
  }, []);

  const handleToggleMute = useCallback(() => {
    const sound = soundRef.current;
    if (!sound) return;
    setIsMuted(sound.toggleMute());
  }, []);

  const handleMoveVector = useCallback((x: number, y: number) => {
    engineRef.current?.setAnalogInput(x, y);
  }, []);

  const handleDash = useCallback(() => {
    engineRef.current?.triggerDash();
  }, []);

  return (
    <main className="relative h-[100dvh] w-screen overflow-hidden bg-[#062430] select-none">
      {/* Isolated 60fps Game Canvas — unaffected by React state re-renders */}
      <canvas
        ref={canvasRef}
        className="block h-full w-full touch-none"
        aria-label="Coin Dash game playfield"
      />

      {/* Title Screen */}
      {hud.status === 'TITLE_MENU' && (
        <TitleScreen
          bestScore={hud.bestScore}
          isMuted={isMuted}
          isTouchLayout={isTouchLayout}
          onStart={handleStart}
          onToggleMute={handleToggleMute}
        />
      )}

      {/* Active Gameplay HUD */}
      {hud.status !== 'TITLE_MENU' && (
        <GameHud
          hud={hud}
          isMuted={isMuted}
          onTogglePause={handleTogglePause}
          onToggleMute={handleToggleMute}
        />
      )}

      {/* Responsive Mobile Touch Controls */}
      {hud.status === 'PLAYING' && isTouchLayout && (
        <TouchControls
          dashCooldownRatio={hud.dashCooldownRatio}
          onMoveVector={handleMoveVector}
          onDash={handleDash}
        />
      )}

      {/* Pause & Game Over Modals */}
      <GameModals
        hud={hud}
        onResume={handleResume}
        onRestart={handleStart}
        onReturnToTitle={handleReturnToTitle}
      />
    </main>
  );
}
