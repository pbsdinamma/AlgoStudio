import { getSortingAlgorithm } from '@/algorithms/registry';
import {
  computeArrayChecksum,
  computeSpreadStats,
} from './benchmarkStats';
import type {
  BenchmarkWorkerRequest,
  BenchmarkWorkerResponse,
} from './benchmarkProtocol';

function post(message: BenchmarkWorkerResponse): void {
  self.postMessage(message);
}

self.onmessage = (event: MessageEvent<BenchmarkWorkerRequest>) => {
  const req = event.data;
  if (req.type !== 'run') return;

  const { runId, algorithmIds, input, options } = req;
  const batches = Math.max(5, Math.min(25, req.batches ?? 9));
  const minBatchMs = Math.max(5, Math.min(100, req.minBatchMs ?? 12));
  const frozenBase = input.slice();

  for (let idx = 0; idx < algorithmIds.length; idx++) {
    const algorithmId = algorithmIds[idx];
    if (!algorithmId) continue;

    const algo = getSortingAlgorithm(algorithmId);
    if (!algo) {
      post({
        type: 'error',
        runId,
        algorithmId,
        message: `Unknown algorithm: ${algorithmId}`,
      });
      continue;
    }

    try {
      // Warm-up passes (unmeasured) so V8 JIT compiles the plain function first.
      let sink = 0;
      const warmupRuns = frozenBase.length > 800 ? 5 : 15;
      for (let w = 0; w < warmupRuns; w++) {
        const copy = frozenBase.slice();
        const out = algo.plain(copy, options);
        sink = (sink ^ computeArrayChecksum(out)) >>> 0;
      }

      // Calibrate batch size so each timed batch exceeds the coarsened browser timer.
      let batchSize = 1;
      for (let attempt = 0; attempt < 16; attempt++) {
        const copies = new Array<number[]>(batchSize);
        for (let i = 0; i < batchSize; i++) copies[i] = frozenBase.slice();

        const t0 = performance.now();
        for (let i = 0; i < batchSize; i++) {
          const out = algo.plain(copies[i]!, options);
          sink = (sink ^ computeArrayChecksum(out)) >>> 0;
        }
        const elapsed = performance.now() - t0;
        if (elapsed >= minBatchMs || batchSize >= 4_096) {
          break;
        }
        const factor = elapsed > 0.2 ? Math.min(16, Math.ceil((minBatchMs * 1.25) / elapsed)) : 4;
        batchSize = Math.min(4_096, Math.max(batchSize * 2, batchSize * factor));
      }

      // Measure `batches` independent batches with all input copies pre-allocated outside timing.
      const perRunMsSamples: number[] = [];
      for (let b = 0; b < batches; b++) {
        const copies = new Array<number[]>(batchSize);
        for (let i = 0; i < batchSize; i++) {
          copies[i] = frozenBase.slice();
        }

        const t0 = performance.now();
        for (let i = 0; i < batchSize; i++) {
          const out = algo.plain(copies[i]!, options);
          sink = (sink ^ computeArrayChecksum(out)) >>> 0;
        }
        const elapsed = performance.now() - t0;
        perRunMsSamples.push(elapsed / batchSize);
      }

      post({
        type: 'result',
        runId,
        row: {
          algorithmId,
          name: algo.meta.name,
          stats: computeSpreadStats(perRunMsSamples),
          batchSize,
          batches,
          totalRuns: batchSize * batches,
          checksum: sink >>> 0,
        },
      });
      post({
        type: 'progress',
        runId,
        algorithmId,
        completed: idx + 1,
        total: algorithmIds.length,
      });
    } catch (err) {
      post({
        type: 'error',
        runId,
        algorithmId,
        message: err instanceof Error ? err.message : 'Benchmark failed.',
      });
    }
  }

  post({ type: 'done', runId });
};
