import { SoundEngine } from './audio';
import {
  AmbientMote,
  ArenaBounds,
  ChargerObstacle,
  Coin,
  FloatingText,
  GameOverReason,
  GameStatus,
  HudSnapshot,
  Obstacle,
  Particle,
  Player,
  SpikePlateObstacle,
  SpinnerObstacle,
} from './types';

const BEST_SCORE_KEY = 'coin_dash_best_score_v1';

const GAME_DURATION = 60;
const COIN_POINTS = 10;
const MAX_HEARTS = 3;
const DASH_DURATION = 0.15;
const DASH_COOLDOWN = 1.1;
const INVULN_DURATION = 1.4;
const STREAK_TIMEOUT = 2.6;
const PARTICLE_POOL_SIZE = 160;
const TEXT_POOL_SIZE = 28;
const MOTE_COUNT = 24;

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export class CoinDashEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private sound: SoundEngine;
  private onHudUpdate: (snapshot: HudSnapshot) => void;

  private rafId: number | null = null;
  private lastFrameTime = 0;
  private elapsedTotal = 0;

  // Viewport & arena dimensions (CSS pixels)
  private viewW = 1280;
  private viewH = 720;
  private dpr = 1;
  private bounds: ArenaBounds = {
    left: 24,
    top: 84,
    right: 1256,
    bottom: 696,
    width: 1232,
    height: 612,
    scale: 1,
  };
  private touchLayoutActive = false;

  // Game state
  private status: GameStatus = 'TITLE_MENU';
  private score = 0;
  private coinsCollected = 0;
  private timeLeft = GAME_DURATION;
  private hearts = MAX_HEARTS;
  private bestScore = 0;
  private isNewBest = false;
  private gameOverReason: GameOverReason = null;
  private streak = 0;
  private bestStreak = 0;
  private streakTimer = 0;
  private lastTickSecond = 11;
  private difficultyStage = 0;
  private nextEntityId = 1;

  // Juice & feedback timers
  private hitstopTimer = 0;
  private shakeMagnitude = 0;
  private screenFlashAlpha = 0;
  private screenFlashColor = '#FB7185';
  private stepDustTimer = 0;

  // Input state
  private heldKeys = new Set<string>();
  private analogInput = { x: 0, y: 0 };
  private dashBufferTimer = 0;

  // Entities
  private player: Player;
  private coins: Coin[] = [];
  private obstacles: Obstacle[] = [];
  private particles: Particle[] = [];
  private floatingTexts: FloatingText[] = [];
  private motes: AmbientMote[] = [];

  // HUD push throttling
  private lastHudPushTime = 0;
  private lastPushedSecond = GAME_DURATION;
  private lastPushedScore = -1;
  private lastPushedHearts = -1;
  private lastPushedStatus: GameStatus = 'TITLE_MENU';
  private lastPushedDashReady = true;

  constructor(
    canvas: HTMLCanvasElement,
    sound: SoundEngine,
    onHudUpdate: (snapshot: HudSnapshot) => void
  ) {
    this.canvas = canvas;
    const context = canvas.getContext('2d', { alpha: false });
    if (!context) {
      throw new Error('Could not initialize 2D canvas context');
    }
    this.ctx = context;
    this.sound = sound;
    this.onHudUpdate = onHudUpdate;

    this.bestScore = this.loadBestScore();
    this.initPools();
    this.player = this.createPlayer(640, 360);
    this.resize(window.innerWidth, window.innerHeight, false);
    this.initMotes();
    this.pushHud(true);
  }

  private loadBestScore(): number {
    try {
      const raw = localStorage.getItem(BEST_SCORE_KEY);
      const parsed = raw ? parseInt(raw, 10) : 0;
      return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
    } catch {
      return 0;
    }
  }

  private saveBestScore(score: number): void {
    try {
      localStorage.setItem(BEST_SCORE_KEY, String(score));
    } catch {
      // Ignore storage errors
    }
  }

  private initPools(): void {
    this.particles = Array.from({ length: PARTICLE_POOL_SIZE }, () => ({
      active: false,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      size: 4,
      color: '#FDE047',
      life: 0,
      maxLife: 0.4,
      shape: 'circle',
    }));

    this.floatingTexts = Array.from({ length: TEXT_POOL_SIZE }, () => ({
      active: false,
      x: 0,
      y: 0,
      vy: -50,
      text: '+10',
      color: '#FDE047',
      life: 0,
      maxLife: 0.7,
      scale: 1,
    }));
  }

  private initMotes(): void {
    this.motes = Array.from({ length: MOTE_COUNT }, () => ({
      x: this.bounds.left + Math.random() * this.bounds.width,
      y: this.bounds.top + Math.random() * this.bounds.height,
      vx: 8 + Math.random() * 14,
      vy: -5 + Math.random() * 10,
      size: 1.5 + Math.random() * 2.5,
      phase: Math.random() * Math.PI * 2,
    }));
  }

  private createPlayer(x: number, y: number): Player {
    const scarf = Array.from({ length: 6 }, () => ({ x, y }));
    return {
      x,
      y,
      vx: 0,
      vy: 0,
      radius: 20 * this.bounds.scale,
      facingX: 1,
      facingY: 0,
      scaleX: 1,
      scaleY: 1,
      invulnTimer: 0,
      hitFlashTimer: 0,
      dashTimer: 0,
      dashCooldown: 0,
      dashDirX: 1,
      dashDirY: 0,
      walkCycle: 0,
      blinkTimer: 2.2,
      isBlinking: false,
      scarf,
    };
  }

  public startLoop(): void {
    if (this.rafId !== null) return;
    this.lastFrameTime = performance.now();
    const tick = (now: number) => {
      const rawDt = (now - this.lastFrameTime) / 1000;
      this.lastFrameTime = now;
      const dt = Math.min(Math.max(rawDt, 0), 0.05);

      this.update(dt);
      this.render();

      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  public destroy(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.heldKeys.clear();
  }

  public resize(width: number, height: number, isTouchLayout: boolean): void {
    this.viewW = Math.max(320, width);
    this.viewH = Math.max(360, height);
    this.touchLayoutActive = isTouchLayout;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);

    this.canvas.width = Math.round(this.viewW * this.dpr);
    this.canvas.height = Math.round(this.viewH * this.dpr);
    this.canvas.style.width = `${this.viewW}px`;
    this.canvas.style.height = `${this.viewH}px`;

    const isNarrow = this.viewW < 640;
    const sidePad = isNarrow ? 14 : 26;
    const topPad = isNarrow ? 70 : 78;
    const bottomPad = isTouchLayout ? (isNarrow ? 156 : 136) : 24;

    const left = sidePad;
    const right = this.viewW - sidePad;
    const top = topPad;
    const bottom = Math.max(top + 220, this.viewH - bottomPad);
    const arenaW = right - left;
    const arenaH = bottom - top;
    const minDim = Math.min(arenaW, arenaH);
    const scale = clamp(minDim / 640, 0.72, 1.12);

    this.bounds = {
      left,
      top,
      right,
      bottom,
      width: arenaW,
      height: arenaH,
      scale,
    };

    // Keep player & entities inside resized courtyard
    if (this.player) {
      this.player.radius = 20 * scale;
      this.player.x = clamp(
        this.player.x,
        left + this.player.radius,
        right - this.player.radius
      );
      this.player.y = clamp(
        this.player.y,
        top + this.player.radius,
        bottom - this.player.radius
      );
    }

    for (const coin of this.coins) {
      coin.radius = 15 * scale;
      coin.x = clamp(coin.x, left + coin.radius + 10, right - coin.radius - 10);
      coin.y = clamp(coin.y, top + coin.radius + 10, bottom - coin.radius - 10);
    }

    for (const obs of this.obstacles) {
      obs.x = clamp(obs.x, left + obs.radius + 6, right - obs.radius - 6);
      obs.y = clamp(obs.y, top + obs.radius + 6, bottom - obs.radius - 6);
    }
  }

  public startNewGame(): void {
    this.sound.unlock();
    this.sound.playStart();

    this.status = 'PLAYING';
    this.score = 0;
    this.coinsCollected = 0;
    this.timeLeft = GAME_DURATION;
    this.hearts = MAX_HEARTS;
    this.isNewBest = false;
    this.gameOverReason = null;
    this.streak = 0;
    this.bestStreak = 0;
    this.streakTimer = 0;
    this.lastTickSecond = 11;
    this.difficultyStage = 0;
    this.hitstopTimer = 0;
    this.shakeMagnitude = 0;
    this.screenFlashAlpha = 0;
    this.dashBufferTimer = 0;

    const cx = this.bounds.left + this.bounds.width * 0.5;
    const cy = this.bounds.top + this.bounds.height * 0.5;
    this.player = this.createPlayer(cx, cy);

    this.coins = [];
    this.obstacles = [];
    for (const p of this.particles) p.active = false;
    for (const ft of this.floatingTexts) ft.active = false;

    // Initial inviting coins
    const initialCoinCount = 6;
    for (let i = 0; i < initialCoinCount; i++) {
      this.spawnCoin();
    }

    // Initial fair obstacles (spawning far from player center with telegraph)
    this.spawnSpinner(1.0);
    this.spawnSpinner(1.05);
    this.spawnSpikePlate();

    this.pushHud(true);
  }

  public togglePause(): void {
    if (this.status === 'PLAYING') {
      this.status = 'PAUSED';
      this.clearInputs();
      this.pushHud(true);
    } else if (this.status === 'PAUSED') {
      this.status = 'PLAYING';
      this.lastFrameTime = performance.now();
      this.pushHud(true);
    }
  }

  public resumeGame(): void {
    if (this.status === 'PAUSED') {
      this.status = 'PLAYING';
      this.lastFrameTime = performance.now();
      this.pushHud(true);
    }
  }

  public returnToTitle(): void {
    this.status = 'TITLE_MENU';
    this.clearInputs();
    this.pushHud(true);
  }

  public getStatus(): GameStatus {
    return this.status;
  }

  public setKeyDown(code: string): void {
    if (
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight' ||
      code === 'KeyW' ||
      code === 'KeyA' ||
      code === 'KeyS' ||
      code === 'KeyD'
    ) {
      this.heldKeys.add(code);
    }
    if (code === 'Space' || code === 'ShiftLeft' || code === 'ShiftRight') {
      this.triggerDash();
    }
  }

  public setKeyUp(code: string): void {
    this.heldKeys.delete(code);
  }

  public setAnalogInput(x: number, y: number): void {
    const mag = Math.hypot(x, y);
    if (mag > 1) {
      this.analogInput.x = x / mag;
      this.analogInput.y = y / mag;
    } else {
      this.analogInput.x = x;
      this.analogInput.y = y;
    }
  }

  public triggerDash(): void {
    if (this.status !== 'PLAYING') return;
    this.dashBufferTimer = 0.14;
  }

  public clearInputs(): void {
    this.heldKeys.clear();
    this.analogInput.x = 0;
    this.analogInput.y = 0;
    this.dashBufferTimer = 0;
  }

  private getTargetCoinCount(): number {
    if (this.timeLeft <= 15) return 8;
    if (this.timeLeft <= 35) return 7;
    return 6;
  }

  private spawnCoin(): void {
    const pad = 34 * this.bounds.scale;
    const minX = this.bounds.left + pad;
    const maxX = this.bounds.right - pad;
    const minY = this.bounds.top + pad;
    const maxY = this.bounds.bottom - pad;
    const radius = 15 * this.bounds.scale;

    let bestX = minX + Math.random() * Math.max(10, maxX - minX);
    let bestY = minY + Math.random() * Math.max(10, maxY - minY);

    for (let attempt = 0; attempt < 18; attempt++) {
      const cx = minX + Math.random() * Math.max(10, maxX - minX);
      const cy = minY + Math.random() * Math.max(10, maxY - minY);

      const distPlayer = Math.hypot(cx - this.player.x, cy - this.player.y);
      if (distPlayer < 85 * this.bounds.scale) continue;

      let tooClose = false;
      for (const other of this.coins) {
        if (Math.hypot(cx - other.x, cy - other.y) < 58 * this.bounds.scale) {
          tooClose = true;
          break;
        }
      }
      if (tooClose) continue;

      for (const obs of this.obstacles) {
        if (obs.kind === 'spike_plate') {
          if (Math.hypot(cx - obs.x, cy - obs.y) < obs.radius + 32 * this.bounds.scale) {
            tooClose = true;
            break;
          }
        }
      }
      if (tooClose) continue;

      bestX = cx;
      bestY = cy;
      break;
    }

    this.coins.push({
      id: this.nextEntityId++,
      x: bestX,
      y: bestY,
      radius,
      spawnAnim: 0,
      phase: Math.random() * Math.PI * 2,
    });
  }

  private findSafeObstaclePos(radius: number, minDistFromPlayer: number): { x: number; y: number } {
    const pad = radius + 24 * this.bounds.scale;
    const minX = this.bounds.left + pad;
    const maxX = Math.max(minX + 10, this.bounds.right - pad);
    const minY = this.bounds.top + pad;
    const maxY = Math.max(minY + 10, this.bounds.bottom - pad);

    let fallbackX = minX;
    let fallbackY = minY;
    let bestDist = -1;

    for (let i = 0; i < 24; i++) {
      const x = minX + Math.random() * (maxX - minX);
      const y = minY + Math.random() * (maxY - minY);
      const d = Math.hypot(x - this.player.x, y - this.player.y);
      if (d > bestDist) {
        bestDist = d;
        fallbackX = x;
        fallbackY = y;
      }
      if (d >= minDistFromPlayer) {
        return { x, y };
      }
    }
    return { x: fallbackX, y: fallbackY };
  }

  private spawnSpinner(speedMult: number): void {
    const radius = 21 * this.bounds.scale;
    const pos = this.findSafeObstaclePos(radius, 180 * this.bounds.scale);
    const angle = Math.random() * Math.PI * 2;
    const speed = (135 + Math.random() * 40) * speedMult * this.bounds.scale;
    const spinner: SpinnerObstacle = {
      kind: 'spinner',
      id: this.nextEntityId++,
      x: pos.x,
      y: pos.y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      radius,
      angle: 0,
      spawnTimer: 0.75,
    };
    this.obstacles.push(spinner);
  }

  private spawnCharger(): void {
    const radius = 19 * this.bounds.scale;
    const pos = this.findSafeObstaclePos(radius, 210 * this.bounds.scale);
    const charger: ChargerObstacle = {
      kind: 'charger',
      id: this.nextEntityId++,
      x: pos.x,
      y: pos.y,
      vx: 0,
      vy: 0,
      radius,
      angle: 0,
      phase: 'patrol',
      phaseTimer: 1.5 + Math.random() * 0.9,
      targetX: this.player.x,
      targetY: this.player.y,
      chargeDirX: 1,
      chargeDirY: 0,
      spawnTimer: 0.85,
    };
    this.obstacles.push(charger);
  }

  private spawnSpikePlate(): void {
    const radius = 28 * this.bounds.scale;
    const pos = this.findSafeObstaclePos(radius, 140 * this.bounds.scale);
    const plate: SpikePlateObstacle = {
      kind: 'spike_plate',
      id: this.nextEntityId++,
      x: pos.x,
      y: pos.y,
      radius,
      phase: 'telegraph',
      phaseTimer: 1.2,
      extendAmount: 0,
    };
    this.obstacles.push(plate);
  }

  private updateDifficulty(): void {
    const elapsed = GAME_DURATION - this.timeLeft;
    if (this.difficultyStage === 0 && elapsed >= 12) {
      this.difficultyStage = 1;
      this.spawnCharger();
    } else if (this.difficultyStage === 1 && elapsed >= 25) {
      this.difficultyStage = 2;
      this.spawnSpinner(1.16);
      this.spawnSpikePlate();
    } else if (this.difficultyStage === 2 && elapsed >= 40) {
      this.difficultyStage = 3;
      this.spawnCharger();
    } else if (this.difficultyStage === 3 && elapsed >= 50) {
      this.difficultyStage = 4;
      this.spawnSpinner(1.25);
    }
  }

  private update(dt: number): void {
    this.elapsedTotal += dt;
    this.updateMotes(dt);

    if (this.status !== 'PLAYING') {
      // Gently decay visual effects even on pause/game over
      this.shakeMagnitude = Math.max(0, this.shakeMagnitude - dt * 36);
      this.screenFlashAlpha = Math.max(0, this.screenFlashAlpha - dt * 2.5);
      return;
    }

    // Hitstop freeze for heavy collision impact
    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      this.shakeMagnitude = Math.max(0, this.shakeMagnitude - dt * 20);
      return;
    }

    // Countdown timer
    this.timeLeft = Math.max(0, this.timeLeft - dt);
    const ceilSec = Math.ceil(this.timeLeft);
    if (ceilSec <= 10 && ceilSec >= 1 && ceilSec < this.lastTickSecond) {
      this.lastTickSecond = ceilSec;
      this.sound.playTick(ceilSec <= 3);
    }

    if (this.timeLeft <= 0) {
      this.finishGame('TIME_UP');
      return;
    }

    this.updateDifficulty();

    // Streak timer
    if (this.streak > 0) {
      this.streakTimer -= dt;
      if (this.streakTimer <= 0) {
        this.streak = 0;
      }
    }

    // Visual decay
    this.shakeMagnitude = Math.max(0, this.shakeMagnitude - dt * 42);
    this.screenFlashAlpha = Math.max(0, this.screenFlashAlpha - dt * 3.0);

    this.updatePlayer(dt);
    this.updateCoins(dt);
    this.updateObstacles(dt);
    this.updateParticles(dt);
    this.updateFloatingTexts(dt);

    this.pushHud(false);
  }

  private updateMotes(dt: number): void {
    for (const m of this.motes) {
      m.x += m.vx * dt;
      m.y += m.vy * dt + Math.sin(this.elapsedTotal * 1.4 + m.phase) * 5 * dt;
      if (m.x > this.bounds.right + 12) m.x = this.bounds.left - 12;
      if (m.y < this.bounds.top - 12) m.y = this.bounds.bottom + 12;
      if (m.y > this.bounds.bottom + 12) m.y = this.bounds.top - 12;
    }
  }

  private updatePlayer(dt: number): void {
    const p = this.player;
    const s = this.bounds.scale;

    if (p.invulnTimer > 0) p.invulnTimer = Math.max(0, p.invulnTimer - dt);
    if (p.hitFlashTimer > 0) p.hitFlashTimer = Math.max(0, p.hitFlashTimer - dt);
    if (p.dashCooldown > 0) p.dashCooldown = Math.max(0, p.dashCooldown - dt);
    if (this.dashBufferTimer > 0) this.dashBufferTimer = Math.max(0, this.dashBufferTimer - dt);

    // Combine keyboard + analog stick input
    let inputX = this.analogInput.x;
    let inputY = this.analogInput.y;

    let kbX = 0;
    let kbY = 0;
    if (this.heldKeys.has('ArrowLeft') || this.heldKeys.has('KeyA')) kbX -= 1;
    if (this.heldKeys.has('ArrowRight') || this.heldKeys.has('KeyD')) kbX += 1;
    if (this.heldKeys.has('ArrowUp') || this.heldKeys.has('KeyW')) kbY -= 1;
    if (this.heldKeys.has('ArrowDown') || this.heldKeys.has('KeyS')) kbY += 1;

    if (kbX !== 0 || kbY !== 0) {
      const len = Math.hypot(kbX, kbY);
      inputX = kbX / len;
      inputY = kbY / len;
    }

    const inputMag = Math.hypot(inputX, inputY);
    if (inputMag > 0.08) {
      p.facingX = inputX / inputMag;
      p.facingY = inputY / inputMag;
    }

    // Consume buffered dash
    if (this.dashBufferTimer > 0 && p.dashCooldown <= 0 && p.dashTimer <= 0) {
      this.dashBufferTimer = 0;
      p.dashTimer = DASH_DURATION;
      p.dashCooldown = DASH_COOLDOWN;
      p.dashDirX = p.facingX;
      p.dashDirY = p.facingY;
      p.scaleX = 1.32;
      p.scaleY = 0.74;
      this.sound.playDash();
      this.spawnBurst(p.x, p.y, 10, '#7DD3FC', 110 * s);
    }

    const baseMaxSpeed = 335 * s;

    if (p.dashTimer > 0) {
      p.dashTimer = Math.max(0, p.dashTimer - dt);
      const dashSpeed = baseMaxSpeed * 2.35;
      p.vx = p.dashDirX * dashSpeed;
      p.vy = p.dashDirY * dashSpeed;

      // Dash trail sparkles
      this.spawnParticle(
        p.x - p.dashDirX * p.radius * 0.5 + (Math.random() - 0.5) * 10,
        p.y - p.dashDirY * p.radius * 0.5 + (Math.random() - 0.5) * 10,
        -p.dashDirX * 35,
        -p.dashDirY * 35,
        5 * s,
        '#BAE6FD',
        0.22,
        'circle'
      );
    } else {
      const accel = 2850 * s;
      const targetVx = inputX * baseMaxSpeed;
      const targetVy = inputY * baseMaxSpeed;

      if (inputMag > 0.05) {
        const dx = targetVx - p.vx;
        const dy = targetVy - p.vy;
        const dist = Math.hypot(dx, dy);
        const step = accel * dt;
        if (dist <= step) {
          p.vx = targetVx;
          p.vy = targetVy;
        } else {
          p.vx += (dx / dist) * step;
          p.vy += (dy / dist) * step;
        }
      } else {
        // Crisp arcade deceleration
        const drag = Math.exp(-15 * dt);
        p.vx *= drag;
        p.vy *= drag;
        if (Math.hypot(p.vx, p.vy) < 8) {
          p.vx = 0;
          p.vy = 0;
        }
      }
    }

    p.x += p.vx * dt;
    p.y += p.vy * dt;

    // Clamp to courtyard walls with gentle bounce squash
    const minX = this.bounds.left + p.radius;
    const maxX = this.bounds.right - p.radius;
    const minY = this.bounds.top + p.radius;
    const maxY = this.bounds.bottom - p.radius;

    if (p.x < minX) {
      p.x = minX;
      p.vx = Math.max(0, p.vx);
    } else if (p.x > maxX) {
      p.x = maxX;
      p.vx = Math.min(0, p.vx);
    }
    if (p.y < minY) {
      p.y = minY;
      p.vy = Math.max(0, p.vy);
    } else if (p.y > maxY) {
      p.y = maxY;
      p.vy = Math.min(0, p.vy);
    }

    // Walk animation & footstep dust
    const speed = Math.hypot(p.vx, p.vy);
    if (speed > 25) {
      p.walkCycle += dt * (8 + (speed / baseMaxSpeed) * 7);
      this.stepDustTimer -= dt;
      if (this.stepDustTimer <= 0 && p.dashTimer <= 0) {
        this.stepDustTimer = 0.14;
        this.spawnParticle(
          p.x - p.facingX * p.radius * 0.5,
          p.y + p.radius * 0.65,
          -p.vx * 0.12 + (Math.random() - 0.5) * 18,
          -p.vy * 0.12 + (Math.random() - 0.5) * 14,
          4.2 * s,
          '#CCFBF1',
          0.26,
          'circle'
        );
      }
    }

    // Spring squash & stretch back to (1, 1)
    p.scaleX = lerp(p.scaleX, 1, Math.min(1, dt * 14));
    p.scaleY = lerp(p.scaleY, 1, Math.min(1, dt * 14));

    // Natural eye blink
    p.blinkTimer -= dt;
    if (p.blinkTimer <= 0) {
      if (p.isBlinking) {
        p.isBlinking = false;
        p.blinkTimer = 2.4 + Math.random() * 2.5;
      } else {
        p.isBlinking = true;
        p.blinkTimer = 0.11;
      }
    }

    // Flowing scarf physics
    p.scarf[0].x = p.x - p.facingX * p.radius * 0.45;
    p.scarf[0].y = p.y - p.facingY * p.radius * 0.3 + 2 * s;
    const segLen = 7.5 * s;
    for (let i = 1; i < p.scarf.length; i++) {
      const prev = p.scarf[i - 1];
      const curr = p.scarf[i];
      // Flutter gently behind movement
      curr.x += (-p.facingX * 22 * s + Math.sin(this.elapsedTotal * 9 + i) * 12 * s) * dt;
      curr.y += (-p.facingY * 22 * s + Math.cos(this.elapsedTotal * 8 + i) * 10 * s) * dt;
      const dx = curr.x - prev.x;
      const dy = curr.y - prev.y;
      const d = Math.hypot(dx, dy) || 0.001;
      if (d > segLen) {
        curr.x = prev.x + (dx / d) * segLen;
        curr.y = prev.y + (dy / d) * segLen;
      }
    }
  }

  private updateCoins(dt: number): void {
    const p = this.player;
    const s = this.bounds.scale;

    for (let i = this.coins.length - 1; i >= 0; i--) {
      const coin = this.coins[i];
      coin.spawnAnim = Math.min(1, coin.spawnAnim + dt * 5.2);

      const dx = p.x - coin.x;
      const dy = p.y - coin.y;
      const dist = Math.hypot(dx, dy);

      // Gentle magnetic pull right next to player for snappy arcade feel
      const magnetDist = p.radius + coin.radius + 26 * s;
      if (dist < magnetDist && dist > 1) {
        const pull = 360 * s * dt;
        coin.x += (dx / dist) * pull;
        coin.y += (dy / dist) * pull;
      }

      // Generous pickup radius
      const collectRadius = p.radius + coin.radius * 1.15;
      if (dist <= collectRadius) {
        this.collectCoin(coin, i);
      }
    }

    const targetCoins = this.getTargetCoinCount();
    while (this.coins.length < targetCoins) {
      this.spawnCoin();
    }
  }

  private collectCoin(coin: Coin, index: number): void {
    this.coins.splice(index, 1);

    this.score += COIN_POINTS;
    this.coinsCollected += 1;
    this.streak += 1;
    this.streakTimer = STREAK_TIMEOUT;
    if (this.streak > this.bestStreak) {
      this.bestStreak = this.streak;
    }

    if (this.score > this.bestScore) {
      this.bestScore = this.score;
      this.isNewBest = true;
      this.saveBestScore(this.bestScore);
    }

    // Tactile player bounce & sparkle burst
    this.player.scaleX = 1.2;
    this.player.scaleY = 0.84;
    this.sound.playCoin(this.streak);

    this.spawnBurst(coin.x, coin.y, 12, '#FDE047', 145 * this.bounds.scale);
    this.spawnParticle(coin.x, coin.y, 0, 0, coin.radius * 1.35, '#FEF08A', 0.28, 'ring');
    this.spawnFloatingText(
      coin.x,
      coin.y - 10 * this.bounds.scale,
      `+${COIN_POINTS}`,
      this.streak >= 5 ? '#FEF08A' : '#FACC15',
      this.streak >= 5 ? 1.18 : 1.0
    );

    this.pushHud(true);
  }

  private updateObstacles(dt: number): void {
    const p = this.player;
    const s = this.bounds.scale;

    for (let i = 0; i < this.obstacles.length; i++) {
      const obs = this.obstacles[i];

      if (obs.kind === 'spinner') {
        if (obs.spawnTimer > 0) {
          obs.spawnTimer = Math.max(0, obs.spawnTimer - dt);
          obs.angle += dt * 4;
          continue;
        }

        obs.x += obs.vx * dt;
        obs.y += obs.vy * dt;
        obs.angle += dt * 7.2;

        // Bounce cleanly off arena walls
        if (obs.x - obs.radius < this.bounds.left) {
          obs.x = this.bounds.left + obs.radius;
          obs.vx = Math.abs(obs.vx);
        } else if (obs.x + obs.radius > this.bounds.right) {
          obs.x = this.bounds.right - obs.radius;
          obs.vx = -Math.abs(obs.vx);
        }
        if (obs.y - obs.radius < this.bounds.top) {
          obs.y = this.bounds.top + obs.radius;
          obs.vy = Math.abs(obs.vy);
        } else if (obs.y + obs.radius > this.bounds.bottom) {
          obs.y = this.bounds.bottom - obs.radius;
          obs.vy = -Math.abs(obs.vy);
        }

        // Check collision with player
        if (p.invulnTimer <= 0) {
          const hitDist = p.radius * 0.85 + obs.radius * 0.8;
          if (Math.hypot(p.x - obs.x, p.y - obs.y) < hitDist) {
            this.damagePlayer(obs.x, obs.y);
          }
        }
      } else if (obs.kind === 'charger') {
        if (obs.spawnTimer > 0) {
          obs.spawnTimer = Math.max(0, obs.spawnTimer - dt);
          continue;
        }

        obs.phaseTimer -= dt;

        if (obs.phase === 'patrol') {
          // Gently drift toward player angle while preparing
          const dx = p.x - obs.x;
          const dy = p.y - obs.y;
          obs.angle = Math.atan2(dy, dx);
          const driftSpeed = 48 * s;
          obs.x += Math.cos(obs.angle) * driftSpeed * dt;
          obs.y += Math.sin(obs.angle) * driftSpeed * dt;

          if (obs.phaseTimer <= 0) {
            obs.phase = 'telegraph';
            obs.phaseTimer = 0.88;
            obs.targetX = p.x;
            obs.targetY = p.y;
            const len = Math.hypot(dx, dy) || 1;
            obs.chargeDirX = dx / len;
            obs.chargeDirY = dy / len;
            obs.angle = Math.atan2(obs.chargeDirY, obs.chargeDirX);
            this.sound.playWarn();
          }
        } else if (obs.phase === 'telegraph') {
          if (obs.phaseTimer <= 0) {
            obs.phase = 'charge';
            obs.phaseTimer = 0.72;
            const chargeSpeed = 435 * s;
            obs.vx = obs.chargeDirX * chargeSpeed;
            obs.vy = obs.chargeDirY * chargeSpeed;
          }
        } else if (obs.phase === 'charge') {
          obs.x += obs.vx * dt;
          obs.y += obs.vy * dt;

          // Dust trail during charge
          if (Math.random() < 0.45) {
            this.spawnParticle(
              obs.x - obs.chargeDirX * obs.radius * 0.6,
              obs.y - obs.chargeDirY * obs.radius * 0.6,
              (Math.random() - 0.5) * 35,
              (Math.random() - 0.5) * 35,
              4.5 * s,
              '#FDBA74',
              0.24,
              'circle'
            );
          }

          let hitWall = false;
          if (obs.x - obs.radius < this.bounds.left) {
            obs.x = this.bounds.left + obs.radius;
            hitWall = true;
          } else if (obs.x + obs.radius > this.bounds.right) {
            obs.x = this.bounds.right - obs.radius;
            hitWall = true;
          }
          if (obs.y - obs.radius < this.bounds.top) {
            obs.y = this.bounds.top + obs.radius;
            hitWall = true;
          } else if (obs.y + obs.radius > this.bounds.bottom) {
            obs.y = this.bounds.bottom - obs.radius;
            hitWall = true;
          }

          if (hitWall || obs.phaseTimer <= 0) {
            obs.phase = 'recover';
            obs.phaseTimer = 1.05;
            obs.vx = 0;
            obs.vy = 0;
          }
        } else if (obs.phase === 'recover') {
          if (obs.phaseTimer <= 0) {
            obs.phase = 'patrol';
            obs.phaseTimer = 1.4 + Math.random() * 0.8;
          }
        }

        // Clamp within courtyard
        obs.x = clamp(obs.x, this.bounds.left + obs.radius, this.bounds.right - obs.radius);
        obs.y = clamp(obs.y, this.bounds.top + obs.radius, this.bounds.bottom - obs.radius);

        if (p.invulnTimer <= 0) {
          const hitDist = p.radius * 0.85 + obs.radius * 0.78;
          if (Math.hypot(p.x - obs.x, p.y - obs.y) < hitDist) {
            this.damagePlayer(obs.x, obs.y);
          }
        }
      } else if (obs.kind === 'spike_plate') {
        obs.phaseTimer -= dt;
        if (obs.phase === 'telegraph') {
          obs.extendAmount = Math.max(0, obs.extendAmount - dt * 5);
          if (obs.phaseTimer <= 0) {
            obs.phase = 'active';
            obs.phaseTimer = 3.2;
          }
        } else if (obs.phase === 'active') {
          obs.extendAmount = Math.min(1, obs.extendAmount + dt * 10);
          if (p.invulnTimer <= 0 && obs.extendAmount > 0.65) {
            const hitDist = p.radius * 0.78 + obs.radius * 0.76;
            if (Math.hypot(p.x - obs.x, p.y - obs.y) < hitDist) {
              this.damagePlayer(obs.x, obs.y);
            }
          }
          if (obs.phaseTimer <= 0) {
            obs.phase = 'retract';
            obs.phaseTimer = 0.55;
          }
        } else if (obs.phase === 'retract') {
          obs.extendAmount = Math.max(0, obs.extendAmount - dt * 6);
          if (obs.phaseTimer <= 0) {
            // Relocate to a fresh safe position
            const nextPos = this.findSafeObstaclePos(obs.radius, 150 * s);
            obs.x = nextPos.x;
            obs.y = nextPos.y;
            obs.phase = 'telegraph';
            obs.phaseTimer = 1.25;
            obs.extendAmount = 0;
          }
        }
      }
    }
  }

  private damagePlayer(fromX: number, fromY: number): void {
    const p = this.player;
    const s = this.bounds.scale;

    this.hearts = Math.max(0, this.hearts - 1);
    this.streak = 0;
    this.streakTimer = 0;
    p.invulnTimer = INVULN_DURATION;
    p.hitFlashTimer = 0.18;
    p.dashTimer = 0;

    // Knockback away from hazard
    const dx = p.x - fromX;
    const dy = p.y - fromY;
    const dist = Math.hypot(dx, dy) || 1;
    p.vx = (dx / dist) * 380 * s;
    p.vy = (dy / dist) * 380 * s;
    p.scaleX = 0.72;
    p.scaleY = 1.32;

    this.hitstopTimer = 0.055;
    this.shakeMagnitude = 12 * s;
    this.screenFlashAlpha = 0.34;
    this.screenFlashColor = '#F43F5E';

    this.sound.playHit();
    this.spawnBurst(p.x, p.y, 16, '#FB7185', 180 * s);
    this.spawnParticle(p.x, p.y, 0, 0, p.radius * 2.2, '#F43F5E', 0.32, 'ring');
    this.spawnFloatingText(p.x, p.y - 18 * s, '-1 HEART', '#FDA4AF', 1.05);

    if (this.hearts <= 0) {
      this.finishGame('OUT_OF_HEARTS');
    } else {
      this.pushHud(true);
    }
  }

  private finishGame(reason: GameOverReason): void {
    this.status = 'GAME_OVER';
    this.gameOverReason = reason;
    this.clearInputs();
    if (this.score > this.bestScore) {
      this.bestScore = this.score;
      this.isNewBest = true;
      this.saveBestScore(this.bestScore);
    }
    this.sound.playGameOver(reason === 'TIME_UP');
    this.pushHud(true);
  }

  private spawnParticle(
    x: number,
    y: number,
    vx: number,
    vy: number,
    size: number,
    color: string,
    maxLife: number,
    shape: 'circle' | 'spark' | 'ring'
  ): void {
    for (let i = 0; i < this.particles.length; i++) {
      const pt = this.particles[i];
      if (!pt.active) {
        pt.active = true;
        pt.x = x;
        pt.y = y;
        pt.vx = vx;
        pt.vy = vy;
        pt.size = size;
        pt.color = color;
        pt.life = maxLife;
        pt.maxLife = maxLife;
        pt.shape = shape;
        return;
      }
    }
  }

  private spawnBurst(x: number, y: number, count: number, color: string, speed: number): void {
    for (let i = 0; i < count; i++) {
      const a = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.45;
      const spd = speed * (0.45 + Math.random() * 0.75);
      this.spawnParticle(
        x,
        y,
        Math.cos(a) * spd,
        Math.sin(a) * spd,
        (3.5 + Math.random() * 3.5) * this.bounds.scale,
        i % 3 === 0 ? '#FFFFFF' : color,
        0.28 + Math.random() * 0.22,
        i % 2 === 0 ? 'spark' : 'circle'
      );
    }
  }

  private spawnFloatingText(
    x: number,
    y: number,
    text: string,
    color: string,
    scale: number
  ): void {
    for (let i = 0; i < this.floatingTexts.length; i++) {
      const ft = this.floatingTexts[i];
      if (!ft.active) {
        ft.active = true;
        ft.x = x;
        ft.y = y;
        ft.vy = -58 * this.bounds.scale;
        ft.text = text;
        ft.color = color;
        ft.life = 0.72;
        ft.maxLife = 0.72;
        ft.scale = scale;
        return;
      }
    }
  }

  private updateParticles(dt: number): void {
    for (let i = 0; i < this.particles.length; i++) {
      const pt = this.particles[i];
      if (!pt.active) continue;
      pt.life -= dt;
      if (pt.life <= 0) {
        pt.active = false;
        continue;
      }
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vx *= Math.exp(-5.5 * dt);
      pt.vy *= Math.exp(-5.5 * dt);
    }
  }

  private updateFloatingTexts(dt: number): void {
    for (let i = 0; i < this.floatingTexts.length; i++) {
      const ft = this.floatingTexts[i];
      if (!ft.active) continue;
      ft.life -= dt;
      if (ft.life <= 0) {
        ft.active = false;
        continue;
      }
      ft.y += ft.vy * dt;
      ft.vy *= Math.exp(-3.2 * dt);
    }
  }

  private pushHud(force: boolean): void {
    const now = performance.now();
    const displaySec = Math.ceil(this.timeLeft);
    const dashReady = this.player.dashCooldown <= 0;
    const changed =
      force ||
      displaySec !== this.lastPushedSecond ||
      this.score !== this.lastPushedScore ||
      this.hearts !== this.lastPushedHearts ||
      this.status !== this.lastPushedStatus ||
      dashReady !== this.lastPushedDashReady ||
      (!dashReady && now - this.lastHudPushTime > 85);

    if (!changed) return;

    this.lastHudPushTime = now;
    this.lastPushedSecond = displaySec;
    this.lastPushedScore = this.score;
    this.lastPushedHearts = this.hearts;
    this.lastPushedStatus = this.status;
    this.lastPushedDashReady = dashReady;

    this.onHudUpdate({
      status: this.status,
      score: this.score,
      coinsCollected: this.coinsCollected,
      timeLeft: displaySec,
      hearts: this.hearts,
      maxHearts: MAX_HEARTS,
      bestScore: this.bestScore,
      streak: this.streak,
      bestStreak: this.bestStreak,
      dashCooldownRatio: clamp(this.player.dashCooldown / DASH_COOLDOWN, 0, 1),
      gameOverReason: this.gameOverReason,
      isNewBest: this.isNewBest,
    });
  }

  // ==================== RENDERING ====================

  private render(): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.scale(this.dpr, this.dpr);

    // Camera shake offset
    if (this.shakeMagnitude > 0.2) {
      const ox = (Math.random() - 0.5) * this.shakeMagnitude;
      const oy = (Math.random() - 0.5) * this.shakeMagnitude;
      ctx.translate(ox, oy);
    }

    this.renderBackdropAndCourtyard(ctx);
    this.renderSpikePlates(ctx);
    this.renderCoins(ctx);
    this.renderMovingObstacles(ctx);
    this.renderPlayer(ctx);
    this.renderParticles(ctx);
    this.renderFloatingTexts(ctx);
    this.renderLanternGlowsAndMotes(ctx);

    // Subtle impact screen flash
    if (this.screenFlashAlpha > 0.01) {
      ctx.fillStyle = this.screenFlashColor;
      ctx.globalAlpha = this.screenFlashAlpha;
      ctx.fillRect(0, 0, this.viewW, this.viewH);
      ctx.globalAlpha = 1;
    }

    ctx.restore();
  }

  private renderBackdropAndCourtyard(ctx: CanvasRenderingContext2D): void {
    const { left, top, width, height, right, bottom, scale } = this.bounds;

    // Deep sky-teal outer frame matching the illustrated key art
    ctx.fillStyle = '#072B38';
    ctx.fillRect(0, 0, this.viewW, this.viewH);

    // Subtle warm sunlit outer glow behind the courtyard
    const bgGrad = ctx.createRadialGradient(
      this.viewW * 0.82,
      this.viewH * 0.14,
      20,
      this.viewW * 0.5,
      this.viewH * 0.5,
      Math.max(this.viewW, this.viewH) * 0.85
    );
    bgGrad.addColorStop(0, '#134D59');
    bgGrad.addColorStop(0.55, '#09313F');
    bgGrad.addColorStop(1, '#051E28');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, this.viewW, this.viewH);

    const wallRadius = 18 * scale;

    // Outer jade stone ledge drop shadow
    ctx.fillStyle = '#03151D';
    this.roundRect(ctx, left - 6, top - 2, width + 12, height + 14, wallRadius + 4);
    ctx.fill();

    // Sculpted jade-turquoise balustrade border
    ctx.fillStyle = '#2B8A82';
    this.roundRect(ctx, left - 7, top - 7, width + 14, height + 14, wallRadius + 3);
    ctx.fill();

    // Warm sunlit top highlight on stone curb
    ctx.strokeStyle = '#5EEAD4';
    ctx.globalAlpha = 0.35;
    ctx.lineWidth = 2;
    this.roundRect(ctx, left - 6, top - 6, width + 12, height + 12, wallRadius + 2);
    ctx.stroke();
    ctx.globalAlpha = 1;

    // Clip to inner sunlit stone courtyard
    ctx.save();
    this.roundRect(ctx, left, top, width, height, wallRadius);
    ctx.clip();

    // Base rich jade-emerald floor
    ctx.fillStyle = '#145858';
    ctx.fillRect(left, top, width, height);

    // Crisp sunlit checkerboard courtyard flagstones
    const tileSize = Math.round(58 * scale);
    const cols = Math.ceil(width / tileSize);
    const rows = Math.ceil(height / tileSize);

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const tx = left + c * tileSize;
        const ty = top + r * tileSize;
        ctx.fillStyle = (r + c) % 2 === 0 ? '#186464' : '#135557';
        ctx.fillRect(tx, ty, tileSize, tileSize);

        // Subtle beveled top-left stone sheen
        ctx.fillStyle = 'rgba(255, 250, 230, 0.035)';
        ctx.fillRect(tx + 2, ty + 2, tileSize - 4, 2);
      }
    }

    // Diagonal warm golden hour sunbeam sweep across the upper-right courtyard
    const sunGrad = ctx.createLinearGradient(right, top, left, bottom);
    sunGrad.addColorStop(0, 'rgba(254, 240, 138, 0.14)');
    sunGrad.addColorStop(0.45, 'rgba(254, 240, 138, 0.03)');
    sunGrad.addColorStop(1, 'rgba(5, 30, 40, 0.14)');
    ctx.fillStyle = sunGrad;
    ctx.fillRect(left, top, width, height);

    // Ornate carved stone center medallion
    const cx = left + width * 0.5;
    const cy = top + height * 0.5;
    const medRadius = Math.min(width, height) * 0.22;

    ctx.strokeStyle = 'rgba(153, 246, 228, 0.16)';
    ctx.lineWidth = 2.5 * scale;
    ctx.beginPath();
    ctx.arc(cx, cy, medRadius, 0, Math.PI * 2);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(cx, cy, medRadius * 0.72, 0, Math.PI * 2);
    ctx.stroke();

    // 4-point courtyard compass motif
    ctx.fillStyle = 'rgba(153, 246, 228, 0.08)';
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const ang = (i * Math.PI) / 4;
      const rad = i % 2 === 0 ? medRadius * 0.65 : medRadius * 0.24;
      const px = cx + Math.cos(ang) * rad;
      const py = cy + Math.sin(ang) * rad;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();

    // Inner curb shadow for depth
    ctx.strokeStyle = 'rgba(4, 24, 30, 0.42)';
    ctx.lineWidth = 10 * scale;
    this.roundRect(ctx, left, top, width, height, wallRadius);
    ctx.stroke();

    ctx.restore();

    // 4 Corner stone pillars with warm glowing lanterns
    const corners = [
      { x: left + 3, y: top + 3 },
      { x: right - 3, y: top + 3 },
      { x: left + 3, y: bottom - 3 },
      { x: right - 3, y: bottom - 3 },
    ];
    for (const corner of corners) {
      ctx.fillStyle = '#1E6D68';
      ctx.beginPath();
      ctx.arc(corner.x, corner.y, 10 * scale, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#5EEAD4';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.fillStyle = '#FDE047';
      ctx.beginPath();
      ctx.arc(corner.x, corner.y, 4.2 * scale, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  private renderSpikePlates(ctx: CanvasRenderingContext2D): void {
    const s = this.bounds.scale;

    for (const obs of this.obstacles) {
      if (obs.kind !== 'spike_plate') continue;

      ctx.save();
      ctx.translate(obs.x, obs.y);

      // Dark stone recess
      ctx.fillStyle = '#0D363A';
      ctx.beginPath();
      ctx.arc(0, 0, obs.radius, 0, Math.PI * 2);
      ctx.fill();

      // Rim border
      ctx.strokeStyle = obs.phase === 'active' ? '#FB7185' : '#F59E0B';
      ctx.lineWidth = 2.5 * s;
      ctx.stroke();

      // Telegraph pulsing warning fill before spikes pop
      if (obs.phase === 'telegraph') {
        const pulse = 0.5 + 0.5 * Math.sin(this.elapsedTotal * 18);
        const progress = clamp(1 - obs.phaseTimer / 1.25, 0, 1);

        ctx.fillStyle = `rgba(251, 146, 60, ${0.14 + pulse * 0.2})`;
        ctx.beginPath();
        ctx.arc(0, 0, obs.radius * progress, 0, Math.PI * 2);
        ctx.fill();

        // Exclamation warning icon inside plate
        ctx.fillStyle = '#FDE68A';
        ctx.font = `700 ${Math.round(18 * s)}px "Bricolage Grotesque", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('!', 0, 1);
      }

      // Extended razor spikes
      if (obs.extendAmount > 0.02) {
        const ext = obs.extendAmount;
        const spikeOffsets = [
          { x: 0, y: 0, r: 9.5 * s },
          { x: -12 * s, y: -8 * s, r: 6.5 * s },
          { x: 12 * s, y: -8 * s, r: 6.5 * s },
          { x: -12 * s, y: 9 * s, r: 6.5 * s },
          { x: 12 * s, y: 9 * s, r: 6.5 * s },
        ];

        for (const sp of spikeOffsets) {
          const h = sp.r * 1.45 * ext;
          // Base shadow
          ctx.fillStyle = 'rgba(0,0,0,0.35)';
          ctx.beginPath();
          ctx.arc(sp.x, sp.y + 2, sp.r * 0.72, 0, Math.PI * 2);
          ctx.fill();

          // Coral-crimson metallic spike pyramid
          ctx.fillStyle = '#F43F5E';
          ctx.beginPath();
          ctx.moveTo(sp.x, sp.y - h);
          ctx.lineTo(sp.x - sp.r * 0.72, sp.y + sp.r * 0.4);
          ctx.lineTo(sp.x + sp.r * 0.72, sp.y + sp.r * 0.4);
          ctx.closePath();
          ctx.fill();

          // Highlight facet
          ctx.fillStyle = '#FDA4AF';
          ctx.beginPath();
          ctx.moveTo(sp.x, sp.y - h);
          ctx.lineTo(sp.x, sp.y + sp.r * 0.4);
          ctx.lineTo(sp.x + sp.r * 0.72, sp.y + sp.r * 0.4);
          ctx.closePath();
          ctx.fill();
        }
      }

      ctx.restore();
    }
  }

  private renderCoins(ctx: CanvasRenderingContext2D): void {
    const s = this.bounds.scale;

    for (const coin of this.coins) {
      const bob = Math.sin(this.elapsedTotal * 4.4 + coin.phase) * 3.5 * s;
      const spin = Math.cos(this.elapsedTotal * 3.8 + coin.phase);
      const widthScale = Math.max(0.24, Math.abs(spin));
      const pop = this.easeOutBack(coin.spawnAnim);
      const r = coin.radius * pop;

      ctx.save();
      ctx.translate(coin.x, coin.y);

      // Soft ground shadow
      ctx.fillStyle = 'rgba(3, 24, 30, 0.36)';
      ctx.beginPath();
      ctx.ellipse(0, r * 0.92, r * 0.85 * (0.75 + widthScale * 0.25), r * 0.34, 0, 0, Math.PI * 2);
      ctx.fill();

      // Subtle warm golden aura behind coin
      ctx.fillStyle = 'rgba(253, 224, 71, 0.16)';
      ctx.beginPath();
      ctx.arc(0, bob, r * 1.45, 0, Math.PI * 2);
      ctx.fill();

      // 3D Coin rim thickness
      ctx.translate(0, bob);
      ctx.fillStyle = '#B45309';
      ctx.beginPath();
      ctx.ellipse(spin >= 0 ? 2.2 * s : -2.2 * s, 0, r * widthScale, r, 0, 0, Math.PI * 2);
      ctx.fill();

      // Main golden coin face
      const faceGrad = ctx.createLinearGradient(-r, -r, r, r);
      faceGrad.addColorStop(0, '#FEF08A');
      faceGrad.addColorStop(0.45, '#FACC15');
      faceGrad.addColorStop(1, '#D97706');
      ctx.fillStyle = faceGrad;
      ctx.beginPath();
      ctx.ellipse(0, 0, r * widthScale, r, 0, 0, Math.PI * 2);
      ctx.fill();

      // Crisp inner ring & star emblem
      ctx.strokeStyle = '#FFFBEB';
      ctx.lineWidth = 1.6 * s;
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 0.68 * widthScale, r * 0.68, 0, 0, Math.PI * 2);
      ctx.stroke();

      if (widthScale > 0.36) {
        ctx.fillStyle = '#FEF9C3';
        ctx.beginPath();
        ctx.moveTo(0, -r * 0.38);
        ctx.lineTo(r * 0.2 * widthScale, 0);
        ctx.lineTo(0, r * 0.38);
        ctx.lineTo(-r * 0.2 * widthScale, 0);
        ctx.closePath();
        ctx.fill();
      }

      ctx.restore();
    }
  }

  private renderMovingObstacles(ctx: CanvasRenderingContext2D): void {
    const s = this.bounds.scale;

    for (const obs of this.obstacles) {
      if (obs.kind === 'spinner') {
        ctx.save();
        ctx.translate(obs.x, obs.y);

        if (obs.spawnTimer > 0) {
          const progress = 1 - obs.spawnTimer / 0.75;
          ctx.strokeStyle = '#FB7185';
          ctx.lineWidth = 3 * s;
          ctx.setLineDash([6 * s, 5 * s]);
          ctx.beginPath();
          ctx.arc(0, 0, obs.radius * (1.35 - progress * 0.35), 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.globalAlpha = 0.35 + progress * 0.55;
        }

        // Ground shadow
        ctx.fillStyle = 'rgba(3, 24, 30, 0.38)';
        ctx.beginPath();
        ctx.ellipse(0, obs.radius * 0.78, obs.radius * 0.92, obs.radius * 0.4, 0, 0, Math.PI * 2);
        ctx.fill();

        // Rotating 8-tooth crimson-coral saw blade
        ctx.rotate(obs.angle);
        const teeth = 8;
        const outerR = obs.radius * 1.12;
        const innerR = obs.radius * 0.72;

        ctx.fillStyle = '#E11D48';
        ctx.beginPath();
        for (let i = 0; i < teeth * 2; i++) {
          const a = (i * Math.PI) / teeth;
          const rad = i % 2 === 0 ? outerR : innerR;
          const px = Math.cos(a) * rad;
          const py = Math.sin(a) * rad;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();

        ctx.strokeStyle = '#FDA4AF';
        ctx.lineWidth = 1.8 * s;
        ctx.stroke();

        // Dark metallic core hub
        ctx.fillStyle = '#3B0718';
        ctx.beginPath();
        ctx.arc(0, 0, obs.radius * 0.48, 0, Math.PI * 2);
        ctx.fill();

        // Glowing amber core eye
        ctx.fillStyle = '#FDBA74';
        ctx.beginPath();
        ctx.arc(0, 0, obs.radius * 0.22, 0, Math.PI * 2);
        ctx.fill();

        ctx.restore();
      } else if (obs.kind === 'charger') {
        // Draw telegraph lock-on laser line BEFORE body
        if (obs.spawnTimer <= 0 && obs.phase === 'telegraph') {
          ctx.save();
          const pulse = 0.45 + 0.55 * Math.sin(this.elapsedTotal * 26);
          ctx.strokeStyle = `rgba(251, 146, 60, ${0.45 + pulse * 0.45})`;
          ctx.lineWidth = 3.5 * s;
          ctx.setLineDash([10 * s, 8 * s]);
          ctx.beginPath();
          ctx.moveTo(obs.x, obs.y);
          ctx.lineTo(
            obs.x + obs.chargeDirX * 320 * s,
            obs.y + obs.chargeDirY * 320 * s
          );
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.restore();
        }

        ctx.save();
        const jitter =
          obs.phase === 'telegraph' ? (Math.random() - 0.5) * 4 * s : 0;
        ctx.translate(obs.x + jitter, obs.y + jitter);

        if (obs.spawnTimer > 0) {
          const progress = 1 - obs.spawnTimer / 0.85;
          ctx.strokeStyle = '#FB923C';
          ctx.lineWidth = 3 * s;
          ctx.beginPath();
          ctx.arc(0, 0, obs.radius * (1.4 - progress * 0.4), 0, Math.PI * 2);
          ctx.stroke();
          ctx.globalAlpha = 0.35 + progress * 0.55;
        }

        // Ground shadow
        ctx.fillStyle = 'rgba(3, 24, 30, 0.38)';
        ctx.beginPath();
        ctx.ellipse(0, obs.radius * 0.72, obs.radius * 0.95, obs.radius * 0.42, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.rotate(obs.angle);

        // Armored horned dash beetle
        const r = obs.radius;
        ctx.fillStyle = obs.phase === 'charge' ? '#EA580C' : '#DC2626';
        ctx.beginPath();
        ctx.ellipse(0, 0, r * 1.08, r * 0.88, 0, 0, Math.PI * 2);
        ctx.fill();

        // Warm orange shell stripe
        ctx.fillStyle = '#FB923C';
        ctx.beginPath();
        ctx.ellipse(-r * 0.15, 0, r * 0.55, r * 0.5, 0, 0, Math.PI * 2);
        ctx.fill();

        // Front pincer horns pointing in charge direction
        ctx.fillStyle = '#FEF3C7';
        ctx.beginPath();
        ctx.moveTo(r * 0.7, -r * 0.45);
        ctx.lineTo(r * 1.42, -r * 0.18);
        ctx.lineTo(r * 0.82, -r * 0.08);
        ctx.closePath();
        ctx.fill();

        ctx.beginPath();
        ctx.moveTo(r * 0.7, r * 0.45);
        ctx.lineTo(r * 1.42, r * 0.18);
        ctx.lineTo(r * 0.82, r * 0.08);
        ctx.closePath();
        ctx.fill();

        // Angry bright eyes
        ctx.fillStyle = '#FEF08A';
        ctx.beginPath();
        ctx.arc(r * 0.45, -r * 0.3, r * 0.16, 0, Math.PI * 2);
        ctx.arc(r * 0.45, r * 0.3, r * 0.16, 0, Math.PI * 2);
        ctx.fill();

        ctx.restore();
      }
    }
  }

  private renderPlayer(ctx: CanvasRenderingContext2D): void {
    const p = this.player;
    const s = this.bounds.scale;

    // Invulnerability blink visibility
    if (p.invulnTimer > 0 && Math.floor(p.invulnTimer * 16) % 2 === 0 && p.hitFlashTimer <= 0) {
      ctx.save();
      ctx.globalAlpha = 0.42;
      this.drawPlayerGeometry(ctx, p, s);
      ctx.restore();
      return;
    }

    this.drawPlayerGeometry(ctx, p, s);
  }

  private drawPlayerGeometry(ctx: CanvasRenderingContext2D, p: Player, s: number): void {
    const speed = Math.hypot(p.vx, p.vy);
    const bob = speed > 20 ? Math.abs(Math.sin(p.walkCycle)) * 4.2 * s : Math.sin(this.elapsedTotal * 3.5) * 1.5 * s;

    // 1. Flowing coral-red scarf behind player
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let i = 0; i < p.scarf.length - 1; i++) {
      const a = p.scarf[i];
      const b = p.scarf[i + 1];
      ctx.strokeStyle = i % 2 === 0 ? '#FB7185' : '#F43F5E';
      ctx.lineWidth = Math.max(3, (11 - i * 1.4) * s);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
    ctx.restore();

    ctx.save();
    ctx.translate(p.x, p.y);

    // 2. Soft ground shadow
    ctx.fillStyle = 'rgba(3, 24, 30, 0.38)';
    ctx.beginPath();
    ctx.ellipse(0, p.radius * 0.88, p.radius * 0.92, p.radius * 0.38, 0, 0, Math.PI * 2);
    ctx.fill();

    // 3. Subtle dash-ready halo ring when dashing
    if (p.dashTimer > 0) {
      ctx.strokeStyle = '#BAE6FD';
      ctx.lineWidth = 3 * s;
      ctx.beginPath();
      ctx.arc(0, -bob, p.radius * 1.28, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Apply bouncy squash & stretch
    ctx.translate(0, -bob);
    ctx.scale(p.scaleX, p.scaleY);

    const r = p.radius;

    // Little animated arcade shoes
    const footSwing = speed > 20 ? Math.sin(p.walkCycle) * 5 * s : 0;
    ctx.fillStyle = '#0F172A';
    ctx.beginPath();
    ctx.ellipse(-r * 0.42, r * 0.72 + footSwing * 0.35, r * 0.32, r * 0.22, 0, 0, Math.PI * 2);
    ctx.ellipse(r * 0.42, r * 0.72 - footSwing * 0.35, r * 0.32, r * 0.22, 0, 0, Math.PI * 2);
    ctx.fill();

    // Vibrant azure-sky rounded hero body
    const bodyGrad = ctx.createRadialGradient(-r * 0.25, -r * 0.35, r * 0.1, 0, 0, r * 1.15);
    if (p.hitFlashTimer > 0) {
      bodyGrad.addColorStop(0, '#FFFFFF');
      bodyGrad.addColorStop(1, '#FDA4AF');
    } else {
      bodyGrad.addColorStop(0, '#7DD3FC');
      bodyGrad.addColorStop(0.55, '#0EA5E9');
      bodyGrad.addColorStop(1, '#0369A1');
    }

    ctx.fillStyle = bodyGrad;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();

    // Crisp rim outline
    ctx.strokeStyle = '#E0F2FE';
    ctx.lineWidth = 2.2 * s;
    ctx.stroke();

    // Coral explorer headband / collar accent
    ctx.strokeStyle = '#FB7185';
    ctx.lineWidth = 3.5 * s;
    ctx.beginPath();
    ctx.arc(0, r * 0.12, r * 0.84, 0.22 * Math.PI, 0.78 * Math.PI);
    ctx.stroke();

    // Expressive eyes tracking movement direction
    const lookX = p.facingX * r * 0.24;
    const lookY = p.facingY * r * 0.16 - r * 0.08;
    const eyeSpacing = r * 0.34;

    if (p.isBlinking) {
      ctx.strokeStyle = '#082F49';
      ctx.lineWidth = 2.4 * s;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(lookX - eyeSpacing - 3 * s, lookY);
      ctx.lineTo(lookX - eyeSpacing + 3 * s, lookY);
      ctx.moveTo(lookX + eyeSpacing - 3 * s, lookY);
      ctx.lineTo(lookX + eyeSpacing + 3 * s, lookY);
      ctx.stroke();
    } else {
      // Eye whites
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.ellipse(lookX - eyeSpacing, lookY, r * 0.2, r * 0.25, 0, 0, Math.PI * 2);
      ctx.ellipse(lookX + eyeSpacing, lookY, r * 0.2, r * 0.25, 0, 0, Math.PI * 2);
      ctx.fill();

      // Pupils
      ctx.fillStyle = '#082F49';
      ctx.beginPath();
      ctx.arc(lookX - eyeSpacing + p.facingX * 1.8 * s, lookY + p.facingY * 1.4 * s, r * 0.11, 0, Math.PI * 2);
      ctx.arc(lookX + eyeSpacing + p.facingX * 1.8 * s, lookY + p.facingY * 1.4 * s, r * 0.11, 0, Math.PI * 2);
      ctx.fill();

      // Tiny eye shine
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(lookX - eyeSpacing - 1.2 * s, lookY - 2.2 * s, r * 0.05, 0, Math.PI * 2);
      ctx.arc(lookX + eyeSpacing - 1.2 * s, lookY - 2.2 * s, r * 0.05, 0, Math.PI * 2);
      ctx.fill();
    }

    // Rosy arcade cheeks
    ctx.fillStyle = 'rgba(251, 113, 133, 0.55)';
    ctx.beginPath();
    ctx.ellipse(lookX - eyeSpacing - 3.5 * s, lookY + r * 0.24, r * 0.14, r * 0.08, 0, 0, Math.PI * 2);
    ctx.ellipse(lookX + eyeSpacing + 3.5 * s, lookY + r * 0.24, r * 0.14, r * 0.08, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  private renderParticles(ctx: CanvasRenderingContext2D): void {
    for (let i = 0; i < this.particles.length; i++) {
      const pt = this.particles[i];
      if (!pt.active) continue;
      const t = pt.life / pt.maxLife;

      ctx.save();
      ctx.globalAlpha = clamp(t, 0, 1);

      if (pt.shape === 'ring') {
        const expand = 1 + (1 - t) * 1.1;
        ctx.strokeStyle = pt.color;
        ctx.lineWidth = Math.max(1.5, 4 * t);
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.size * expand, 0, Math.PI * 2);
        ctx.stroke();
      } else if (pt.shape === 'spark') {
        ctx.translate(pt.x, pt.y);
        ctx.rotate(Math.atan2(pt.vy, pt.vx));
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.ellipse(0, 0, pt.size * 1.45 * t, pt.size * 0.55 * t, 0, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.size * t, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
    }
  }

  private renderFloatingTexts(ctx: CanvasRenderingContext2D): void {
    const s = this.bounds.scale;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    for (let i = 0; i < this.floatingTexts.length; i++) {
      const ft = this.floatingTexts[i];
      if (!ft.active) continue;
      const t = ft.life / ft.maxLife;
      const popScale = t > 0.8 ? lerp(1.3, 1.0, (1 - t) / 0.2) : 1;

      ctx.globalAlpha = clamp(t * 1.4, 0, 1);
      ctx.font = `800 ${Math.round(18 * s * ft.scale * popScale)}px "Bricolage Grotesque", sans-serif`;

      ctx.lineWidth = 4 * s;
      ctx.strokeStyle = 'rgba(6, 36, 48, 0.85)';
      ctx.strokeText(ft.text, ft.x, ft.y);

      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
    }

    ctx.restore();
  }

  private renderLanternGlowsAndMotes(ctx: CanvasRenderingContext2D): void {
    const { left, top, right, bottom, scale } = this.bounds;
    const flicker = 0.88 + 0.12 * Math.sin(this.elapsedTotal * 5.2);

    const corners = [
      { x: left + 3, y: top + 3 },
      { x: right - 3, y: top + 3 },
      { x: left + 3, y: bottom - 3 },
      { x: right - 3, y: bottom - 3 },
    ];

    for (const c of corners) {
      const rad = 52 * scale * flicker;
      const grad = ctx.createRadialGradient(c.x, c.y, 2, c.x, c.y, rad);
      grad.addColorStop(0, 'rgba(253, 224, 71, 0.26)');
      grad.addColorStop(1, 'rgba(253, 224, 71, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(c.x, c.y, rad, 0, Math.PI * 2);
      ctx.fill();
    }

    // Floating sunlit pollen motes
    ctx.fillStyle = '#FEF9C3';
    for (const m of this.motes) {
      const alpha = 0.16 + 0.16 * Math.sin(this.elapsedTotal * 2 + m.phase);
      ctx.globalAlpha = alpha;
      ctx.beginPath();
      ctx.arc(m.x, m.y, m.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  private roundRect(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    r: number
  ): void {
    const rad = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.arcTo(x + w, y, x + w, y + h, rad);
    ctx.arcTo(x + w, y + h, x, y + h, rad);
    ctx.arcTo(x, y + h, x, y, rad);
    ctx.arcTo(x, y, x + w, y, rad);
    ctx.closePath();
  }

  private easeOutBack(x: number): number {
    const c1 = 1.70158;
    const c3 = c1 + 1;
    return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
  }
}
