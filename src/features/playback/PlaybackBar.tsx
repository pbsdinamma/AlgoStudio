'use client';

import { useSyncExternalStore } from 'react';
import { Pause, Play, RotateCcw, SkipBack, SkipForward } from 'lucide-react';
import { MAX_SPEED, MIN_SPEED, type EngineController, type PlayerController } from '@/core';
import { Badge, type BadgeTone } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Kbd } from '@/components/ui/Kbd';

export interface PlaybackBarProps {
  engine: EngineController;
  player: PlayerController;
}

const SLIDER_MAX = 1000;

function speedToSlider(speed: number): number {
  const clamped = Math.max(MIN_SPEED, Math.min(MAX_SPEED, speed));
  const ratio = Math.log(clamped / MIN_SPEED) / Math.log(MAX_SPEED / MIN_SPEED);
  return Math.round(ratio * SLIDER_MAX);
}

function sliderToSpeed(sliderValue: number): number {
  const ratio = Math.max(0, Math.min(1, sliderValue / SLIDER_MAX));
  return Math.round(MIN_SPEED * Math.pow(MAX_SPEED / MIN_SPEED, ratio));
}

function recordingBadgeProps(status: string): { label: string; tone: BadgeTone } {
  switch (status) {
    case 'generating':
      return { label: 'GENERATING', tone: 'visited' };
    case 'complete':
      return { label: 'TRACE READY', tone: 'done' };
    case 'truncated':
      return { label: 'TRUNCATED', tone: 'compare' };
    case 'error':
      return { label: 'ERROR', tone: 'swap' };
    default:
      return { label: 'IDLE', tone: 'neutral' };
  }
}

export function PlaybackBar({ engine, player }: PlaybackBarProps) {
  const playerSnap = useSyncExternalStore(
    player.subscribe,
    player.getSnapshot,
    player.getSnapshot,
  );
  const engineSnap = useSyncExternalStore(
    engine.subscribe,
    engine.getSnapshot,
    engine.getSnapshot,
  );

  const isPlaying = playerSnap.status === 'playing';
  const hasEvents = engineSnap.eventCount > 0;
  const canPlay =
    engineSnap.recordingStatus !== 'error' &&
    (hasEvents || engineSnap.recordingStatus === 'generating');
  const pct =
    engineSnap.eventCount > 0
      ? ((playerSnap.cursor / engineSnap.eventCount) * 100).toFixed(1)
      : '0.0';

  const statusDotClass =
    playerSnap.status === 'playing'
      ? 'bg-done'
      : playerSnap.status === 'paused'
        ? 'bg-compare'
        : playerSnap.status === 'ended'
          ? 'bg-visited'
          : 'bg-idle';

  const recBadge = recordingBadgeProps(engineSnap.recordingStatus);

  return (
    <div
      className="flex min-h-12 flex-wrap items-center justify-between gap-x-3 gap-y-2 px-3 py-1.5 sm:px-4"
      data-testid="playback-bar"
    >
      {/* Left: separate playerStatus and recordingStatus */}
      <div className="flex items-center gap-2">
        <span
          data-testid="player-status"
          className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase text-text"
        >
          <span className={`h-1.5 w-1.5 rounded-full ${statusDotClass}`} aria-hidden="true" />
          {playerSnap.waitingForStream ? 'BUFFERING' : playerSnap.status.toUpperCase()}
        </span>
        <span className="font-mono text-[11px] tabular-nums text-text-muted">{pct}%</span>
        <Badge tone={recBadge.tone}>
          <span data-testid="recording-status">{recBadge.label}</span>
        </Badge>
      </div>

      {/* Center: transport controls + logarithmic speed slider */}
      <div className="flex flex-wrap items-center gap-1.5">
        <Button
          variant="icon"
          size="md"
          onClick={() => player.reset()}
          disabled={!hasEvents}
          aria-label="Reset playback"
          title="Reset (R)"
          data-testid="btn-reset"
        >
          <RotateCcw className="h-3.5 w-3.5 stroke-[1.5]" aria-hidden="true" />
        </Button>

        <Button
          variant="icon"
          size="md"
          onClick={() => player.stepBack(1)}
          disabled={!hasEvents || playerSnap.cursor === 0}
          aria-label="Step back"
          title="Step back (←)"
          data-testid="btn-step-back"
        >
          <SkipBack className="h-3.5 w-3.5 stroke-[1.5]" aria-hidden="true" />
        </Button>

        <Button
          variant="primary"
          size="md"
          onClick={() => player.togglePlay()}
          disabled={!canPlay}
          aria-label={isPlaying ? 'Pause' : 'Play'}
          data-testid="btn-play-pause"
          className="min-w-[82px]"
        >
          {isPlaying ? (
            <>
              <Pause className="h-3.5 w-3.5 stroke-[1.75]" aria-hidden="true" />
              <span>Pause</span>
            </>
          ) : (
            <>
              <Play className="h-3.5 w-3.5 stroke-[1.75]" aria-hidden="true" />
              <span>Play</span>
            </>
          )}
        </Button>

        <Button
          variant="icon"
          size="md"
          onClick={() => player.stepForward(1)}
          disabled={!hasEvents || playerSnap.cursor >= engineSnap.eventCount}
          aria-label="Step forward"
          title="Step forward (→)"
          data-testid="btn-step-forward"
        >
          <SkipForward className="h-3.5 w-3.5 stroke-[1.5]" aria-hidden="true" />
        </Button>

        <div className="mx-1 hidden h-5 w-px bg-border sm:block" aria-hidden="true" />

        <label className="flex items-center gap-2 rounded-[6px] border border-border bg-bg px-2 py-1">
          <span className="font-mono text-[10px] uppercase text-text-muted">Speed</span>
          <input
            type="range"
            min={0}
            max={SLIDER_MAX}
            value={speedToSlider(playerSnap.speed)}
            onChange={(event) => player.setSpeed(sliderToSpeed(Number(event.target.value)))}
            aria-label="Playback speed in steps per second"
            data-testid="speed-slider"
            className="h-1 w-20 cursor-pointer accent-primary sm:w-24"
          />
          <span
            data-testid="speed-readout"
            className="w-[74px] text-right font-mono text-[11px] tabular-nums text-text"
          >
            {playerSnap.speed.toLocaleString()} /s
          </span>
        </label>
      </div>

      {/* Right: shortcut hints */}
      <div className="hidden items-center gap-2.5 font-mono text-[11px] text-text-muted xl:flex">
        <span className="inline-flex items-center gap-1">
          <Kbd>Space</Kbd> play
        </span>
        <span className="inline-flex items-center gap-1">
          <Kbd>←</Kbd>
          <Kbd>→</Kbd> step
        </span>
        <span className="inline-flex items-center gap-1">
          <Kbd>Shift+←/→</Kbd> ±10
        </span>
        <span className="inline-flex items-center gap-1">
          <Kbd>R</Kbd> reset
        </span>
        <span className="inline-flex items-center gap-1">
          <Kbd>[</Kbd>
          <Kbd>]</Kbd> speed
        </span>
      </div>
    </div>
  );
}
