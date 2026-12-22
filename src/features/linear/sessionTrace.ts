import {
  MAX_TRACE_EVENTS,
  applyEvent,
  bumpVersion,
  classifyEventForTape,
  compactPrefix,
  markTargetKey,
  rebalanceCheckpoints,
  resetCheckpointsToBase,
  snapshotWorld,
  type EngineController,
  type ExecEvent,
  type MarkFlag,
  type TraceSegment,
  type World,
  type WorldSnapshot,
} from '@/core';
import {
  formatLinearOpLabel,
  type LinearOperation,
  type LinearStructureDefinition,
} from '@/algorithms/linear/types';

export const LINEAR_SESSION_MAX_EVENTS = Math.min(2_000, MAX_TRACE_EVENTS);

export interface BranchImpact {
  readonly futureEvents: number;
  readonly futureSegments: number;
}

export interface AppendSegmentResult {
  readonly segment: TraceSegment;
  readonly compactedEvents: number;
}

let segmentCounter = 0;

function nextSegmentId(): string {
  segmentCounter += 1;
  return `seg-${segmentCounter}`;
}

function createScratchWorld(base: WorldSnapshot): World {
  return {
    ...snapshotWorld(base),
    versions: new Map<string, number>(),
  };
}

/**
 * Returns a snapshot matching the state at the end of `engine.trace.events`
 * without mutating `engine.world` or changing `engine.trace.cursor`.
 */
export function computeWorldAtEnd(engine: EngineController): WorldSnapshot {
  const { trace, world } = engine;
  const target = trace.events.length;
  if (trace.cursor === target) {
    return snapshotWorld(world);
  }
  const scratch = createScratchWorld(world);
  for (let i = trace.cursor; i < target; i++) {
    const ev = trace.events[i];
    if (ev) {
      applyEvent(scratch, ev);
    }
  }
  return snapshotWorld(scratch);
}

/**
 * Computes how many events and segments would be discarded if a new operation
 * is issued while rewound before the end of the session trace.
 */
export function getBranchImpact(engine: EngineController): BranchImpact {
  const { events, cursor, segments } = engine.trace;
  const futureEvents = Math.max(0, events.length - cursor);
  if (futureEvents === 0) {
    return { futureEvents: 0, futureSegments: 0 };
  }
  let futureSegments = 0;
  for (const seg of segments) {
    if (seg.end > cursor) {
      futureSegments += 1;
    }
  }
  return { futureEvents, futureSegments };
}

function rebuildTapeKinds(engine: EngineController): void {
  const total = engine.trace.events.length;
  const needed = Math.max(1024, total);
  if (engine.tapeKinds.length < needed) {
    engine.tapeKinds = new Uint8Array(needed);
  } else {
    engine.tapeKinds.fill(0);
  }
  for (let i = 0; i < total; i++) {
    const ev = engine.trace.events[i];
    if (ev) {
      engine.tapeKinds[i] = classifyEventForTape(ev);
    }
  }
}

/**
 * Truncates all events, tick totals, checkpoints, and segments strictly after
 * the current cursor so a new branch of operations can be appended cleanly.
 */
export function discardAfterCursor(engine: EngineController): BranchImpact {
  const impact = getBranchImpact(engine);
  if (impact.futureEvents === 0) {
    return impact;
  }

  const cut = engine.trace.cursor;
  engine.trace.events.length = cut;
  engine.trace.tickPrefix.length = cut + 1;

  const keptSegments: TraceSegment[] = [];
  for (const seg of engine.trace.segments) {
    if (seg.start >= cut) continue;
    if (seg.end > cut) {
      const label = seg.label.endsWith(' (partial)') ? seg.label : `${seg.label} (partial)`;
      keptSegments.push({ id: seg.id, label, start: seg.start, end: cut });
    } else {
      keptSegments.push(seg);
    }
  }
  engine.trace.segments.length = 0;
  engine.trace.segments.push(...keptSegments);

  const entries = engine.trace.checkpoints.entries;
  let write = 0;
  for (let read = 0; read < entries.length; read++) {
    const entry = entries[read];
    if (entry && entry.cursor <= cut) {
      entries[write] = entry;
      write += 1;
    }
  }
  entries.length = write;
  rebalanceCheckpoints(engine.trace.checkpoints, cut);

  engine.tapeKinds.fill(0, cut);
  engine.tapeVersion += 1;
  engine.setRecordingStatus('complete');
  return impact;
}

/**
 * Removes stale highlight marks left behind on `trace.baseWorld` after folding
 * an older segment, ONLY when the retained events immediately clear each mark
 * (`prev: true, next: false`) before touching it again. This keeps step 0 visually
 * clean while preserving exact `seek(k) === replaySequential(k)` consistency.
 */
function stripResidualMarksFromCompactedBase(engine: EngineController): void {
  const { trace, world } = engine;
  if (trace.baseWorld.marks.size === 0 || trace.events.length === 0) {
    return;
  }

  const candidates = new Map<string, Set<MarkFlag>>();
  for (const [key, flagSet] of trace.baseWorld.marks) {
    candidates.set(key, new Set(flagSet));
  }

  const toStrip: Array<{ eventIndex: number; opIndex: number; key: string; flag: MarkFlag }> = [];
  const unresolved = new Map<string, Set<MarkFlag>>();
  for (const [key, flagSet] of candidates) {
    unresolved.set(key, new Set(flagSet));
  }

  for (let ei = 0; ei < trace.events.length && unresolved.size > 0; ei++) {
    const ev = trace.events[ei];
    if (!ev) continue;
    for (let oi = 0; oi < ev.ops.length; oi++) {
      const op = ev.ops[oi];
      if (!op || op.t !== 'mark') continue;
      const key = markTargetKey(op.target);
      const pending = unresolved.get(key);
      if (!pending || !pending.has(op.flag)) continue;

      if (op.prev && !op.next) {
        toStrip.push({ eventIndex: ei, opIndex: oi, key, flag: op.flag });
      }
      // First touch resolved (either stripped or mutated unexpectedly, stop tracking).
      pending.delete(op.flag);
      if (pending.size === 0) unresolved.delete(key);
    }
  }

  if (toStrip.length === 0) {
    return;
  }

  const removeByEvent = new Map<number, Set<number>>();
  for (const entry of toStrip) {
    const baseSet = trace.baseWorld.marks.get(entry.key);
    if (baseSet) {
      baseSet.delete(entry.flag);
      if (baseSet.size === 0) trace.baseWorld.marks.delete(entry.key);
    }

    if (trace.cursor === 0) {
      const liveSet = world.marks.get(entry.key);
      if (liveSet) {
        liveSet.delete(entry.flag);
        if (liveSet.size === 0) world.marks.delete(entry.key);
      }
      if (entry.key.startsWith('s:')) {
        const rest = entry.key.slice(2);
        const sep = rest.lastIndexOf(':');
        if (sep > 0) bumpVersion(world, `arr:${rest.slice(0, sep)}`);
      } else if (entry.key.startsWith('n:')) {
        bumpVersion(world, `node:${entry.key.slice(2)}`);
      }
    }

    let opIndices = removeByEvent.get(entry.eventIndex);
    if (!opIndices) {
      opIndices = new Set<number>();
      removeByEvent.set(entry.eventIndex, opIndices);
    }
    opIndices.add(entry.opIndex);
  }

  for (const [ei, opIndices] of removeByEvent) {
    const ev = trace.events[ei];
    if (!ev) continue;
    trace.events[ei] = {
      ...ev,
      ops: ev.ops.filter((_, idx) => !opIndices.has(idx)),
    };
  }

  resetCheckpointsToBase(trace.checkpoints, trace.baseWorld, trace.events.length);
}

/**
 * Folds the oldest complete segment into `trace.baseWorld` via `compactPrefix`.
 * Always keeps at least the newest segment intact so users can inspect it.
 */
export function compactOldestSegment(engine: EngineController): number {
  const { segments } = engine.trace;
  if (segments.length <= 1) {
    return 0;
  }
  const oldest = segments[0];
  if (!oldest || oldest.end <= 0) {
    return 0;
  }

  const foldCount = oldest.end;
  // Advance engine cursor to foldCount first (if rewound inside oldest segment)
  // so EngineController notifies entity subscribers before compactPrefix shifts cursor to 0.
  if (engine.trace.cursor < foldCount) {
    engine.seek(foldCount);
  }

  const folded = compactPrefix(engine.world, engine.trace, foldCount);
  if (folded > 0) {
    stripResidualMarksFromCompactedBase(engine);
    rebuildTapeKinds(engine);
    engine.tapeVersion += 1;
    engine.setRecordingStatus('complete');
  }
  return folded;
}

/**
 * Folds oldest complete segments while total retained events exceed `maxEvents`,
 * never folding past the current live cursor or removing the newest segment.
 */
export function compactIfOverLimit(
  engine: EngineController,
  maxEvents: number = LINEAR_SESSION_MAX_EVENTS,
  allowAdvancePastCursor = false,
): number {
  let totalFolded = 0;
  while (
    engine.trace.events.length > maxEvents &&
    engine.trace.segments.length > 1
  ) {
    const oldest = engine.trace.segments[0];
    if (!oldest || oldest.end <= 0) break;
    if (!allowAdvancePastCursor && oldest.end > engine.trace.cursor) {
      break;
    }
    const folded = compactOldestSegment(engine);
    if (folded <= 0) break;
    totalFolded += folded;
  }
  return totalFolded;
}

export interface AppendOperationOptions {
  readonly maxEvents?: number;
  readonly seekToEnd?: boolean;
}

/**
 * Appends any pre-recorded event segment onto a persistent session trace,
 * reusing exact segment bookkeeping and auto-compaction.
 */
export function appendCustomSegment(
  engine: EngineController,
  label: string,
  events: readonly ExecEvent[],
  options?: AppendOperationOptions,
): AppendSegmentResult | null {
  if (events.length === 0) {
    return null;
  }

  const start = engine.trace.events.length;
  const end = start + events.length;
  const segmentId = nextSegmentId();

  engine.trace.segments.push({ id: segmentId, label, start, end });
  engine.appendChunk(events);
  engine.setRecordingStatus('complete');

  if (options?.seekToEnd) {
    engine.seek(end);
  }

  const maxEvents = options?.maxEvents ?? LINEAR_SESSION_MAX_EVENTS;
  const compactedEvents = compactIfOverLimit(engine, maxEvents, Boolean(options?.seekToEnd));

  const shifted =
    engine.trace.segments.find((seg) => seg.id === segmentId) ?? {
      id: segmentId,
      label,
      start: Math.max(0, start - compactedEvents),
      end: Math.max(0, end - compactedEvents),
    };

  return { segment: shifted, compactedEvents };
}

/**
 * Appends a single interactive operation as a new segment on the persistent
 * session trace, returning the shifted segment bounds and any compacted event count.
 */
export function appendOperationSegment(
  engine: EngineController,
  def: LinearStructureDefinition,
  op: LinearOperation,
  options?: AppendOperationOptions,
): AppendSegmentResult | null {
  const endWorld = computeWorldAtEnd(engine);
  const events = def.runOperation(endWorld, op);
  return appendCustomSegment(engine, formatLinearOpLabel(op), events, options);
}

/**
 * Completely resets the persistent session trace to a brand-new empty structure
 * (clears compactedEventCount, segments, and cursor).
 */
export function clearLinearSession(
  engine: EngineController,
  def: LinearStructureDefinition,
  capacity: number,
): void {
  const initialWorld = def.createInitialWorld(capacity);
  engine.resetTrace(initialWorld, 'idle', 64);
}
