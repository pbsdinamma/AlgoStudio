import { appendEvents, createTrace, seekTo } from '../../src/core';
import { buildInitialWorld, type BenchScenario } from './synthetic-worker';

declare global {
  interface Window {
    __runBench?: (scenario: BenchScenario) => Promise<{
      scenario: BenchScenario;
      eventCount: number;
      chunkSize: number;
      chunkCount: number;
      opCounts: Record<string, number>;
      recordMs: number;
      workerPostMs: number;
      transferWallMs: number;
      ingestMs: number;
      maxChunkIngestMs: number;
      checkpointBuildMs: number;
      checkpointCount: number;
      checkpointInterval: number;
      typicalSeeksMs: { min: number; median: number; p95: number; max: number; avg: number };
      worstSeeksMs: { min: number; median: number; max: number; avg: number; targets: number[] };
      phase: string;
    }>;
    __benchState?: {
      trace: ReturnType<typeof createTrace> | null;
      world: ReturnType<typeof buildInitialWorld> | null;
      clearCheckpoints: () => void;
      buildCheckpoints: () => { checkpointBuildMs: number; checkpointCount: number; checkpointInterval: number };
      runSeeks: () => {
        typicalSeeksMs: { min: number; median: number; p95: number; max: number; avg: number };
        worstSeeksMs: { min: number; median: number; max: number; avg: number; targets: number[] };
      };
      clearAll: () => void;
    };
  }
}

function stats(values: number[]): { min: number; median: number; p95: number; max: number; avg: number } {
  const sorted = [...values].sort((a, b) => a - b);
  const sum = sorted.reduce((acc, v) => acc + v, 0);
  const min = sorted[0] ?? 0;
  const max = sorted[sorted.length - 1] ?? 0;
  const median = sorted[Math.floor(sorted.length / 2)] ?? 0;
  const p95 = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))] ?? 0;
  return {
    min: Number(min.toFixed(2)),
    median: Number(median.toFixed(2)),
    p95: Number(p95.toFixed(2)),
    max: Number(max.toFixed(2)),
    avg: Number((sum / Math.max(1, sorted.length)).toFixed(2)),
  };
}

const state: NonNullable<Window['__benchState']> = {
  trace: null,
  world: null,
  clearCheckpoints: () => {
    if (state.trace) {
      state.trace.checkpoints.entries.length = 1;
    }
  },
  buildCheckpoints: () => {
    if (!state.trace || !state.world) {
      throw new Error('No trace loaded');
    }
    const t0 = performance.now();
    // Advance once to end so checkpoints at every interval mark are recorded.
    seekTo(state.world, state.trace, state.trace.events.length);
    const checkpointBuildMs = Number((performance.now() - t0).toFixed(2));
    return {
      checkpointBuildMs,
      checkpointCount: state.trace.checkpoints.entries.length,
      checkpointInterval: state.trace.checkpoints.interval,
    };
  },
  runSeeks: () => {
    if (!state.trace || !state.world) {
      throw new Error('No trace loaded');
    }
    const interval = state.trace.checkpoints.interval;
    const total = state.trace.events.length;

    const typicalTargets = [
      12345, 187432, 42100, 99800, 1500, 164200, 77320, 5200, 194100, 128000,
      33450, 149999, 64020, 18800, 111250, 88500, 175600, 2900, 141234, 62000,
    ];
    const typicalTimes: number[] = [];
    for (const target of typicalTargets) {
      const t0 = performance.now();
      seekTo(state.world, state.trace, target);
      typicalTimes.push(performance.now() - t0);
    }

    // Worst-case targets sit exactly halfway between consecutive checkpoints (interval / 2 steps away).
    const half = Math.floor(interval / 2);
    const worstTargets = [
      half,
      total - half,
      interval * 25 + half,
      interval * 2 + half,
      interval * 40 + half,
      interval * 12 + half,
    ].map((t) => Math.max(0, Math.min(total, t)));

    const worstTimes: number[] = [];
    for (const target of worstTargets) {
      // First place cursor far away on an exact checkpoint boundary to force max distance.
      const far = target < total / 2 ? total : 0;
      seekTo(state.world, state.trace, far);
      const t0 = performance.now();
      seekTo(state.world, state.trace, target);
      worstTimes.push(performance.now() - t0);
    }

    const worst = stats(worstTimes);
    return {
      typicalSeeksMs: stats(typicalTimes),
      worstSeeksMs: { min: worst.min, median: worst.median, max: worst.max, avg: worst.avg, targets: worstTargets },
    };
  },
  clearAll: () => {
    state.trace = null;
    state.world = null;
  },
};

window.__benchState = state;

window.__runBench = (scenario: BenchScenario) =>
  new Promise((resolve, reject) => {
    const eventCount = 200_000;
    const chunkSize = 5_000;
    const initial = buildInitialWorld(scenario);
    const trace = createTrace(initial, eventCount);
    state.world = initial;
    state.trace = trace;

    const worker = new Worker('./synthetic-worker.js', { type: 'module' });
    let firstChunkAt = 0;
    let ingestMs = 0;
    let maxChunkIngestMs = 0;

    worker.onerror = (err) => {
      worker.terminate();
      reject(new Error(err.message));
    };

    worker.onmessage = (ev: MessageEvent) => {
      const msg = ev.data as
        | { type: 'chunk'; chunkIndex: number; sentAt: number; events: Parameters<typeof appendEvents>[1] }
        | { type: 'done'; recordMs: number; workerPostMs: number; chunkCount: number; eventCount: number; counts: Record<string, number> };

      if (msg.type === 'chunk') {
        const now = performance.now();
        if (firstChunkAt === 0) firstChunkAt = now;
        const t0 = performance.now();
        appendEvents(trace, msg.events);
        const dt = performance.now() - t0;
        ingestMs += dt;
        if (dt > maxChunkIngestMs) maxChunkIngestMs = dt;
        return;
      }

      const doneAt = performance.now();
      const transferWallMs = firstChunkAt > 0 ? doneAt - firstChunkAt : 0;
      worker.terminate();
      resolve({
        scenario,
        eventCount: msg.eventCount,
        chunkSize,
        chunkCount: msg.chunkCount,
        opCounts: msg.counts,
        recordMs: Number(msg.recordMs.toFixed(2)),
        workerPostMs: Number(msg.workerPostMs.toFixed(2)),
        transferWallMs: Number(transferWallMs.toFixed(2)),
        ingestMs: Number(ingestMs.toFixed(2)),
        maxChunkIngestMs: Number(maxChunkIngestMs.toFixed(2)),
        checkpointBuildMs: 0,
        checkpointCount: trace.checkpoints.entries.length,
        checkpointInterval: trace.checkpoints.interval,
        typicalSeeksMs: { min: 0, median: 0, p95: 0, max: 0, avg: 0 },
        worstSeeksMs: { min: 0, median: 0, max: 0, avg: 0, targets: [] },
        phase: 'loaded',
      });
    };

    worker.postMessage({ cmd: 'record', scenario, eventCount, chunkSize });
  });
