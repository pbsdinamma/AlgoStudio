import { getTransientOverlay } from './apply';
import {
  appendEvents,
  createTrace,
  seekTo,
  type Trace,
} from './trace';
import {
  MAX_TRACE_EVENTS,
  type ExecEvent,
  type RecordingStatus,
  type TransientOverlay,
} from './types';
import {
  getVersion,
  restoreWorldFromSnapshot,
  snapshotWorld,
  type World,
  type WorldSnapshot,
} from './world';

/**
 * Compact 1-byte event classification for fast execution tape bucketing.
 * 0 = other/var/frame, 1 = compare, 2 = swap, 3 = write, 4 = visited/frontier/patch, 5 = done/sorted
 */
export const TapeEventKind = {
  Other: 0,
  Compare: 1,
  Swap: 2,
  Write: 3,
  Visited: 4,
  Done: 5,
} as const;

export type TapeEventKind = (typeof TapeEventKind)[keyof typeof TapeEventKind];

export function classifyEventForTape(event: ExecEvent): TapeEventKind {
  let hasWrite = false;
  let hasCompare = false;
  let hasVisited = false;
  let hasDone = false;

  for (let i = 0; i < event.ops.length; i++) {
    const op = event.ops[i];
    if (!op) continue;
    if (op.t === 'arr.swap') return TapeEventKind.Swap;
    if (op.t === 'arr.write' || op.t === 'cell') hasWrite = true;
    else if (op.t === 'compare') hasCompare = true;
    else if (op.t === 'node.patch' || op.t === 'frontier.insert') hasVisited = true;
    else if (op.t === 'mark' && op.next) {
      if (op.flag === 'swap') return TapeEventKind.Swap;
      if (op.flag === 'write') hasWrite = true;
      else if (op.flag === 'done' || op.flag === 'sorted') hasDone = true;
      else if (op.flag === 'visited' || op.flag === 'frontier') hasVisited = true;
    }
  }

  if (hasWrite) return TapeEventKind.Write;
  if (hasCompare) return TapeEventKind.Compare;
  if (hasDone) return TapeEventKind.Done;
  if (hasVisited) return TapeEventKind.Visited;
  return TapeEventKind.Other;
}

export interface EngineSnapshot {
  readonly cursor: number;
  readonly eventCount: number;
  readonly recordingStatus: RecordingStatus;
  readonly errorMessage: string | null;
  readonly overlay: TransientOverlay | null;
  readonly tapeVersion: number;
  readonly traceId: number;
}

type Listener = () => void;

/**
 * Owns one mutable `World`, one `Trace`, compact tape event kinds, and
 * versioned subscriptions for React `useSyncExternalStore`.
 */
export class EngineController {
  readonly world: World;
  trace: Trace;
  tapeKinds: Uint8Array;
  recordingStatus: RecordingStatus = 'idle';
  errorMessage: string | null = null;
  tapeVersion = 0;
  traceId = 0;

  private readonly listeners = new Set<Listener>();
  private readonly entityListeners = new Map<string, Set<Listener>>();
  private cachedSnapshot: EngineSnapshot;

  constructor(initialWorld: World) {
    this.world = initialWorld;
    this.trace = createTrace(initialWorld);
    this.tapeKinds = new Uint8Array(1024);
    this.cachedSnapshot = this.buildSnapshot();
  }

  private buildSnapshot(): EngineSnapshot {
    return {
      cursor: this.trace.cursor,
      eventCount: this.trace.events.length,
      recordingStatus: this.recordingStatus,
      errorMessage: this.errorMessage,
      overlay: getTransientOverlay(this.trace.events, this.trace.cursor),
      tapeVersion: this.tapeVersion,
      traceId: this.traceId,
    };
  }

  private ensureTapeCapacity(needed: number): void {
    if (needed <= this.tapeKinds.length) return;
    let nextCap = this.tapeKinds.length;
    while (nextCap < needed) {
      nextCap = Math.min(MAX_TRACE_EVENTS + 1, nextCap * 2);
      if (nextCap === this.tapeKinds.length) {
        nextCap = needed;
        break;
      }
    }
    const next = new Uint8Array(nextCap);
    next.set(this.tapeKinds.subarray(0, this.trace.events.length));
    this.tapeKinds = next;
  }

  private notifyAll(prevVersions: ReadonlyMap<string, number>): void {
    this.cachedSnapshot = this.buildSnapshot();
    for (const listener of this.listeners) {
      listener();
    }
    for (const [key, set] of this.entityListeners) {
      if (getVersion(this.world, key) !== (prevVersions.get(key) ?? 0)) {
        for (const listener of set) {
          listener();
        }
      }
    }
  }

  private captureVersions(): Map<string, number> {
    const map = new Map<string, number>();
    for (const key of this.entityListeners.keys()) {
      map.set(key, getVersion(this.world, key));
    }
    return map;
  }

  subscribe = (listener: Listener): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  subscribeEntity = (entityKey: string, listener: Listener): (() => void) => {
    let set = this.entityListeners.get(entityKey);
    if (!set) {
      set = new Set<Listener>();
      this.entityListeners.set(entityKey, set);
    }
    set.add(listener);
    return () => {
      const current = this.entityListeners.get(entityKey);
      if (current) {
        current.delete(listener);
        if (current.size === 0) {
          this.entityListeners.delete(entityKey);
        }
      }
    };
  };

  getSnapshot = (): EngineSnapshot => this.cachedSnapshot;

  getEntityVersion = (entityKey: string): number => getVersion(this.world, entityKey);

  resetTrace(initialWorld: WorldSnapshot, status: RecordingStatus = 'idle', expectedEvents = 0): void {
    const prevVersions = this.captureVersions();
    restoreWorldFromSnapshot(this.world, initialWorld);
    this.trace = createTrace(snapshotWorld(initialWorld), expectedEvents);
    this.tapeKinds = new Uint8Array(Math.max(1024, expectedEvents));
    this.recordingStatus = status;
    this.errorMessage = null;
    this.tapeVersion += 1;
    this.traceId += 1;
    this.notifyAll(prevVersions);
  }

  setRecordingStatus(status: RecordingStatus, errorMessage: string | null = null): void {
    const prevVersions = this.captureVersions();
    this.recordingStatus = status;
    this.errorMessage = errorMessage;
    this.notifyAll(prevVersions);
  }

  appendChunk(chunk: readonly ExecEvent[]): void {
    if (chunk.length === 0) return;
    const prevVersions = this.captureVersions();
    const startIdx = this.trace.events.length;
    const nextLength = startIdx + chunk.length;
    this.ensureTapeCapacity(nextLength);

    for (let i = 0; i < chunk.length; i++) {
      const ev = chunk[i];
      if (ev) {
        this.tapeKinds[startIdx + i] = classifyEventForTape(ev);
      }
    }

    appendEvents(this.trace, chunk);
    this.tapeVersion += 1;
    this.notifyAll(prevVersions);
  }

  seek(targetCursor: number): number {
    const prevVersions = this.captureVersions();
    const prev = this.trace.cursor;
    const next = seekTo(this.world, this.trace, targetCursor);
    if (next !== prev) {
      this.notifyAll(prevVersions);
    }
    return next;
  }
}
