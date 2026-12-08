export type GameStatus = 'TITLE_MENU' | 'PLAYING' | 'PAUSED' | 'GAME_OVER';

export type GameOverReason = 'TIME_UP' | 'OUT_OF_HEARTS' | null;

export interface HudSnapshot {
  status: GameStatus;
  score: number;
  coinsCollected: number;
  timeLeft: number;
  hearts: number;
  maxHearts: number;
  bestScore: number;
  streak: number;
  bestStreak: number;
  dashCooldownRatio: number; // 0 = ready, 1 = full cooldown
  gameOverReason: GameOverReason;
  isNewBest: boolean;
}

export interface Vector2 {
  x: number;
  y: number;
}

export interface Player {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  facingX: number;
  facingY: number;
  scaleX: number;
  scaleY: number;
  invulnTimer: number;
  hitFlashTimer: number;
  dashTimer: number;
  dashCooldown: number;
  dashDirX: number;
  dashDirY: number;
  walkCycle: number;
  blinkTimer: number;
  isBlinking: boolean;
  scarf: Vector2[];
}

export interface Coin {
  id: number;
  x: number;
  y: number;
  radius: number;
  spawnAnim: number; // 0 -> 1
  phase: number;
}

export type ObstacleKind = 'spinner' | 'charger' | 'spike_plate';

export interface SpinnerObstacle {
  kind: 'spinner';
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  angle: number;
  spawnTimer: number; // > 0 while spawning in (harmless telegraph)
}

export type ChargerPhase = 'patrol' | 'telegraph' | 'charge' | 'recover';

export interface ChargerObstacle {
  kind: 'charger';
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  angle: number;
  phase: ChargerPhase;
  phaseTimer: number;
  targetX: number;
  targetY: number;
  chargeDirX: number;
  chargeDirY: number;
  spawnTimer: number;
}

export type SpikePhase = 'telegraph' | 'active' | 'retract';

export interface SpikePlateObstacle {
  kind: 'spike_plate';
  id: number;
  x: number;
  y: number;
  radius: number;
  phase: SpikePhase;
  phaseTimer: number;
  extendAmount: number; // 0..1
}

export type Obstacle = SpinnerObstacle | ChargerObstacle | SpikePlateObstacle;

export interface Particle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
  shape: 'circle' | 'spark' | 'ring';
}

export interface FloatingText {
  active: boolean;
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
  scale: number;
}

export interface AmbientMote {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  phase: number;
}

export interface ArenaBounds {
  left: number;
  top: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
  scale: number;
}
