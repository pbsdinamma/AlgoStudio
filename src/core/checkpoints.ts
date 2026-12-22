import { MAX_CHECKPOINTS, MIN_CHECKPOINT_INTERVAL } from './types';
import { snapshotWorld, type WorldSnapshot } from './world';

export interface Checkpoint {
  readonly cursor: number;
  readonly snapshot: WorldSnapshot;
}

export interface CheckpointStore {
  interval: number;
  readonly entries: Checkpoint[];
}

export function computeCheckpointInterval(eventCount: number): number {
  return Math.max(MIN_CHECKPOINT_INTERVAL, Math.ceil(eventCount / MAX_CHECKPOINTS));
}

export function createCheckpointStore(baseWorld: WorldSnapshot, expectedEvents = 0): CheckpointStore {
  return {
    interval: computeCheckpointInterval(expectedEvents),
    entries: [
      {
        cursor: 0,
        snapshot: snapshotWorld(baseWorld),
      },
    ],
  };
}

/**
 * Widens checkpoint spacing during chunked recording and prunes unaligned
 * intermediate checkpoints so retained snapshots stay bounded (~50 copies).
 * Always retains cursor 0.
 */
export function rebalanceCheckpoints(store: CheckpointStore, totalEvents: number): boolean {
  const nextInterval = computeCheckpointInterval(totalEvents);
  if (nextInterval <= store.interval) {
    return false;
  }
  store.interval = nextInterval;
  let write = 0;
  for (let read = 0; read < store.entries.length; read++) {
    const entry = store.entries[read];
    if (entry && (entry.cursor === 0 || entry.cursor % nextInterval === 0)) {
      store.entries[write] = entry;
      write += 1;
    }
  }
  store.entries.length = write;
  return true;
}

export function recordCheckpointIfDue(
  store: CheckpointStore,
  cursor: number,
  world: WorldSnapshot,
): boolean {
  if (cursor <= 0 || cursor % store.interval !== 0) {
    return false;
  }
  const last = store.entries[store.entries.length - 1];
  if (last && last.cursor === cursor) {
    return false;
  }
  if (last && last.cursor > cursor) {
    // Only append monotonically during replay/recording.
    return false;
  }
  store.entries.push({
    cursor,
    snapshot: snapshotWorld(world),
  });
  return true;
}

/**
 * Returns the checkpoint whose cursor minimizes |targetCursor - checkpoint.cursor|.
 */
export function findNearestCheckpoint(
  store: CheckpointStore,
  targetCursor: number,
): Checkpoint | null {
  const entries = store.entries;
  if (entries.length === 0) {
    return null;
  }

  let lo = 0;
  let hi = entries.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    const entry = entries[mid];
    if (entry && entry.cursor < targetCursor) {
      lo = mid + 1;
    } else {
      hi = mid;
    }
  }

  const candidate = entries[lo] ?? null;
  const prev = lo > 0 ? (entries[lo - 1] ?? null) : null;
  if (!candidate) return prev;
  if (!prev) return candidate;

  const distCand = Math.abs(candidate.cursor - targetCursor);
  const distPrev = Math.abs(prev.cursor - targetCursor);
  return distPrev <= distCand ? prev : candidate;
}

export function resetCheckpointsToBase(
  store: CheckpointStore,
  baseWorld: WorldSnapshot,
  totalEvents = 0,
): void {
  store.interval = computeCheckpointInterval(totalEvents);
  store.entries.length = 0;
  store.entries.push({
    cursor: 0,
    snapshot: snapshotWorld(baseWorld),
  });
}
