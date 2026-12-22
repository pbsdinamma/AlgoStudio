import type { EngineController } from './engine';
import type { PlayerStatus } from './types';

export const MIN_SPEED = 1;
export const MAX_SPEED = 2_000;
export const SPEED_PRESETS: readonly number[] = [
  1, 2, 5, 10, 20, 40, 80, 160, 320, 640, 1000, 1500, 2000,
];

export interface FrameScheduler {
  requestFrame: (cb: (timestampMs: number) => void) => number;
  cancelFrame: (id: number) => void;
}

export interface PlayerSnapshot {
  readonly status: PlayerStatus;
  readonly speed: number;
  readonly cursor: number;
  readonly eventCount: number;
  readonly waitingForStream: boolean;
}

type Listener = () => void;

export function clampSpeed(speed: number): number {
  if (!Number.isFinite(speed)) return MIN_SPEED;
  return Math.max(MIN_SPEED, Math.min(MAX_SPEED, Math.round(speed)));
}

/**
 * Single-loop playback controller. Cursor inside `EngineController` is the sole
 * source of truth; animations never advance execution state.
 */
export class PlayerController {
  private readonly engine: EngineController;
  private readonly scheduler: FrameScheduler;
  private readonly listeners = new Set<Listener>();
  private unsubscribeEngine: (() => void) | null = null;

  private status: PlayerStatus = 'idle';
  private speed: number;
  private rafId: number | null = null;
  private lastTimestamp: number | null = null;
  private accumulator = 0;
  private cachedSnapshot: PlayerSnapshot;

  constructor(engine: EngineController, scheduler: FrameScheduler, initialSpeed = 12) {
    this.engine = engine;
    this.scheduler = scheduler;
    this.speed = clampSpeed(initialSpeed);
    this.cachedSnapshot = this.buildSnapshot();
    this.attach();
  }

  /**
   * Idempotently connects the player to engine updates (safe across React StrictMode
   * dev mount -> cleanup -> remount cycles after `dispose()`).
   */
  attach(): void {
    if (this.unsubscribeEngine) return;
    this.unsubscribeEngine = this.engine.subscribe(() => {
      const snap = this.engine.getSnapshot();
      // If a brand-new trace started, reset player status back to idle.
      if (snap.eventCount === 0 && snap.recordingStatus === 'idle') {
        this.stopLoop();
        this.status = 'idle';
        this.accumulator = 0;
      } else if (snap.recordingStatus === 'error' && this.status === 'playing') {
        this.stopLoop();
        this.status = 'paused';
      } else if (
        this.status === 'playing' &&
        snap.cursor >= snap.eventCount &&
        (snap.recordingStatus === 'complete' || snap.recordingStatus === 'truncated')
      ) {
        this.stopLoop();
        this.status = 'ended';
      } else if (
        this.status === 'idle' &&
        snap.cursor >= snap.eventCount &&
        snap.eventCount > 0 &&
        (snap.recordingStatus === 'complete' || snap.recordingStatus === 'truncated')
      ) {
        this.status = 'ended';
      } else if (this.status === 'playing' && this.rafId === null && snap.cursor < snap.eventCount) {
        this.scheduleNextFrame();
      }
      this.emit();
    });
  }

  private isWaitingForStream(): boolean {
    const snap = this.engine.getSnapshot();
    return (
      this.status === 'playing' &&
      snap.recordingStatus === 'generating' &&
      snap.cursor >= snap.eventCount
    );
  }

  private buildSnapshot(): PlayerSnapshot {
    const snap = this.engine.getSnapshot();
    return {
      status: this.status,
      speed: this.speed,
      cursor: snap.cursor,
      eventCount: snap.eventCount,
      waitingForStream: this.isWaitingForStream(),
    };
  }

  private emit(): void {
    this.cachedSnapshot = this.buildSnapshot();
    for (const listener of this.listeners) {
      listener();
    }
  }

  private stopLoop(): void {
    if (this.rafId !== null) {
      this.scheduler.cancelFrame(this.rafId);
      this.rafId = null;
    }
    this.lastTimestamp = null;
  }

  private scheduleNextFrame(): void {
    if (this.rafId !== null) return;
    this.rafId = this.scheduler.requestFrame(this.onFrame);
  }

  private onFrame = (timestampMs: number): void => {
    this.rafId = null;
    if (this.status !== 'playing') {
      return;
    }

    if (this.lastTimestamp === null) {
      this.lastTimestamp = timestampMs;
      this.scheduleNextFrame();
      return;
    }

    // Clamp frame delta to 100ms so backgrounding a tab never skips the run.
    const dtMs = Math.min(100, Math.max(0, timestampMs - this.lastTimestamp));
    this.lastTimestamp = timestampMs;
    this.accumulator += (dtMs / 1000) * this.speed;

    const steps = Math.floor(this.accumulator);
    if (steps >= 1) {
      this.accumulator -= steps;
      const snap = this.engine.getSnapshot();
      const target = Math.min(snap.eventCount, snap.cursor + steps);
      if (target > snap.cursor) {
        this.engine.seek(target);
      }
      const after = this.engine.getSnapshot();
      if (after.cursor >= after.eventCount) {
        if (after.recordingStatus === 'complete' || after.recordingStatus === 'truncated') {
          this.stopLoop();
          this.status = 'ended';
          this.accumulator = 0;
          this.emit();
          return;
        }
        if (after.recordingStatus === 'error') {
          this.stopLoop();
          this.status = 'paused';
          this.accumulator = 0;
          this.emit();
          return;
        }
        // Still generating: remain playing (buffering) without entering ended.
        this.accumulator = 0;
        this.emit();
      }
    }

    if (this.status === 'playing') {
      this.scheduleNextFrame();
    }
  };

  subscribe = (listener: Listener): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getSnapshot = (): PlayerSnapshot => this.cachedSnapshot;

  play(): void {
    const snap = this.engine.getSnapshot();
    if (snap.recordingStatus === 'error') {
      return;
    }
    if (snap.eventCount === 0 && snap.recordingStatus !== 'generating') {
      return;
    }
    if (
      snap.cursor >= snap.eventCount &&
      (snap.recordingStatus === 'complete' || snap.recordingStatus === 'truncated')
    ) {
      this.engine.seek(0);
    }
    this.status = 'playing';
    this.lastTimestamp = null;
    this.accumulator = 0;
    this.emit();
    this.scheduleNextFrame();
  }

  pause(): void {
    if (this.status !== 'playing') return;
    this.stopLoop();
    this.status = 'paused';
    this.accumulator = 0;
    this.emit();
  }

  togglePlay(): void {
    if (this.status === 'playing') {
      this.pause();
    } else {
      this.play();
    }
  }

  stepForward(count = 1): void {
    this.pause();
    const snap = this.engine.getSnapshot();
    const target = Math.min(snap.eventCount, snap.cursor + Math.max(1, Math.trunc(count)));
    if (target !== snap.cursor) {
      this.engine.seek(target);
    }
    const after = this.engine.getSnapshot();
    if (
      after.cursor >= after.eventCount &&
      after.eventCount > 0 &&
      (after.recordingStatus === 'complete' || after.recordingStatus === 'truncated')
    ) {
      this.status = 'ended';
    } else if (after.eventCount > 0) {
      this.status = 'paused';
    }
    this.emit();
  }

  stepBack(count = 1): void {
    this.pause();
    const snap = this.engine.getSnapshot();
    const target = Math.max(0, snap.cursor - Math.max(1, Math.trunc(count)));
    if (target !== snap.cursor) {
      this.engine.seek(target);
    }
    this.status = snap.eventCount > 0 ? 'paused' : 'idle';
    this.emit();
  }

  seek(targetCursor: number): void {
    const snap = this.engine.getSnapshot();
    const clamped = Math.max(0, Math.min(snap.eventCount, Math.trunc(targetCursor)));
    const wasPlaying = this.status === 'playing';
    this.accumulator = 0;
    this.lastTimestamp = null;
    if (clamped !== snap.cursor) {
      this.engine.seek(clamped);
    }
    const after = this.engine.getSnapshot();
    if (
      after.cursor >= after.eventCount &&
      after.eventCount > 0 &&
      (after.recordingStatus === 'complete' || after.recordingStatus === 'truncated')
    ) {
      this.stopLoop();
      this.status = 'ended';
    } else if (!wasPlaying) {
      this.status = after.eventCount > 0 ? 'paused' : 'idle';
    }
    this.emit();
  }

  reset(): void {
    this.stopLoop();
    this.accumulator = 0;
    this.engine.seek(0);
    const snap = this.engine.getSnapshot();
    this.status = snap.eventCount > 0 ? 'paused' : 'idle';
    this.emit();
  }

  setSpeed(nextSpeed: number): void {
    const clamped = clampSpeed(nextSpeed);
    if (clamped === this.speed) return;
    this.speed = clamped;
    this.emit();
  }

  stepSpeed(direction: 1 | -1): void {
    if (direction === 1) {
      const higher = SPEED_PRESETS.find((preset) => preset > this.speed);
      this.setSpeed(higher ?? MAX_SPEED);
    } else {
      for (let i = SPEED_PRESETS.length - 1; i >= 0; i--) {
        const preset = SPEED_PRESETS[i];
        if (preset !== undefined && preset < this.speed) {
          this.setSpeed(preset);
          return;
        }
      }
      this.setSpeed(MIN_SPEED);
    }
  }

  dispose(): void {
    this.stopLoop();
    if (this.unsubscribeEngine) {
      this.unsubscribeEngine();
      this.unsubscribeEngine = null;
    }
    this.listeners.clear();
  }
}
