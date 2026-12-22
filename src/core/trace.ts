import { applyEvent, getEventTickCost, revertEvent } from './apply';
import {
  createCheckpointStore,
  findNearestCheckpoint,
  rebalanceCheckpoints,
  recordCheckpointIfDue,
  resetCheckpointsToBase,
  type CheckpointStore,
} from './checkpoints';
import type { ExecEvent } from './types';
import {
  InvariantError,
  restoreWorldFromSnapshot,
  snapshotWorld,
  type World,
  type WorldSnapshot,
} from './world';

export interface TraceSegment {
  readonly id: string;
  readonly label: string;
  readonly start: number;
  readonly end: number;
}

export interface Trace {
  baseWorld: WorldSnapshot;
  readonly events: ExecEvent[];
  /** Cumulative compare-clock tick counts: tickPrefix[k] = total ticks in events[0..k-1]. */
  readonly tickPrefix: number[];
  readonly segments: TraceSegment[];
  readonly checkpoints: CheckpointStore;
  compactedEventCount: number;
  cursor: number;
}

export function createTrace(initialWorld: WorldSnapshot, expectedEvents = 0): Trace {
  const baseWorld = snapshotWorld(initialWorld);
  return {
    baseWorld,
    events: [],
    tickPrefix: [0],
    segments: [],
    checkpoints: createCheckpointStore(baseWorld, expectedEvents),
    compactedEventCount: 0,
    cursor: 0,
  };
}

/**
 * Appends a chunk of events to the trace, maintaining cumulative compare-clock
 * tick totals and widening the checkpoint interval when the trace grows.
 */
export function appendEvents(trace: Trace, chunk: readonly ExecEvent[]): void {
  let runningTicks = trace.tickPrefix[trace.tickPrefix.length - 1] ?? 0;
  for (let i = 0; i < chunk.length; i++) {
    const event = chunk[i];
    if (!event) continue;
    trace.events.push(event);
    runningTicks += getEventTickCost(event);
    trace.tickPrefix.push(runningTicks);
  }
  rebalanceCheckpoints(trace.checkpoints, trace.events.length);
}

/**
 * Seeks `world` and `trace.cursor` to `targetCursor`, starting from either the
 * current cursor or the nearest checkpoint, whichever is strictly closer.
 * Records checkpoints automatically when advancing forward across interval marks.
 */
export function seekTo(world: World, trace: Trace, targetCursor: number): number {
  const maxCursor = trace.events.length;
  const clamped = Math.max(0, Math.min(maxCursor, Math.trunc(targetCursor)));
  if (clamped === trace.cursor) {
    return trace.cursor;
  }

  let startCursor = trace.cursor;
  const distFromCurrent = Math.abs(clamped - startCursor);
  const nearest = findNearestCheckpoint(trace.checkpoints, clamped);

  if (nearest && Math.abs(clamped - nearest.cursor) < distFromCurrent) {
    restoreWorldFromSnapshot(world, nearest.snapshot);
    startCursor = nearest.cursor;
  }

  if (clamped > startCursor) {
    for (let i = startCursor; i < clamped; i++) {
      const event = trace.events[i];
      if (!event) {
        throw new InvariantError(`Missing event at index ${i}`);
      }
      applyEvent(world, event);
      recordCheckpointIfDue(trace.checkpoints, i + 1, world);
    }
  } else {
    for (let i = startCursor - 1; i >= clamped; i--) {
      const event = trace.events[i];
      if (!event) {
        throw new InvariantError(`Missing event at index ${i}`);
      }
      revertEvent(world, event);
    }
  }

  trace.cursor = clamped;
  return clamped;
}

/**
 * Sequential replay helper from `initialWorld` for verification and tests.
 */
export function replaySequential(
  targetWorld: World,
  initialWorld: WorldSnapshot,
  events: readonly ExecEvent[],
  targetCursor: number,
): void {
  const clamped = Math.max(0, Math.min(events.length, Math.trunc(targetCursor)));
  restoreWorldFromSnapshot(targetWorld, initialWorld);
  for (let i = 0; i < clamped; i++) {
    const event = events[i];
    if (!event) {
      throw new InvariantError(`Missing event at index ${i}`);
    }
    applyEvent(targetWorld, event);
  }
}

/**
 * Returns the event cursor corresponding to the first event where cumulative
 * ticks >= `targetTick` (used by Compare mode's shared operation clock).
 */
export function eventCursorForTick(trace: Trace, targetTick: number): number {
  const totalTicks = trace.tickPrefix[trace.tickPrefix.length - 1] ?? 0;
  const clamped = Math.max(0, Math.min(totalTicks, Math.trunc(targetTick)));
  let lo = 0;
  let hi = trace.tickPrefix.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    const val = trace.tickPrefix[mid] ?? 0;
    if (val < clamped) {
      lo = mid + 1;
    } else {
      hi = mid;
    }
  }
  return lo;
}

/**
 * Folds the oldest events up to `foldCount` into `trace.baseWorld` (Override 8).
 * After compaction, Reset (seekTo 0) returns to the start of retained history.
 */
export function compactPrefix(world: World, trace: Trace, foldCount: number): number {
  const count = Math.max(0, Math.min(trace.events.length, Math.trunc(foldCount)));
  if (count === 0) {
    return 0;
  }

  // Fold strictly from baseWorld forward to avoid disturbing unrelated live cursor.
  const foldWorld = restoreScratchWorld(trace.baseWorld);
  for (let i = 0; i < count; i++) {
    const event = trace.events[i];
    if (!event) {
      throw new InvariantError(`Missing event during compaction at index ${i}`);
    }
    applyEvent(foldWorld, event);
  }

  trace.baseWorld = snapshotWorld(foldWorld);
  trace.events.splice(0, count);

  const removedTicks = trace.tickPrefix[count] ?? 0;
  trace.tickPrefix.splice(0, count);
  for (let i = 0; i < trace.tickPrefix.length; i++) {
    trace.tickPrefix[i] = (trace.tickPrefix[i] ?? 0) - removedTicks;
  }

  const shiftedSegments: TraceSegment[] = [];
  for (const seg of trace.segments) {
    if (seg.end <= count) continue;
    shiftedSegments.push({
      id: seg.id,
      label: seg.label,
      start: Math.max(0, seg.start - count),
      end: seg.end - count,
    });
  }
  trace.segments.length = 0;
  trace.segments.push(...shiftedSegments);

  trace.compactedEventCount += count;
  resetCheckpointsToBase(trace.checkpoints, trace.baseWorld, trace.events.length);

  if (trace.cursor < count) {
    restoreWorldFromSnapshot(world, trace.baseWorld);
    trace.cursor = 0;
  } else {
    trace.cursor -= count;
  }

  return count;
}

function restoreScratchWorld(snapshot: WorldSnapshot): World {
  const copy = snapshotWorld(snapshot);
  return {
    ...copy,
    versions: new Map<string, number>(),
  };
}
