import { getDpAlgorithm, getGraphAlgorithm, getSortingAlgorithm } from '@/algorithms/registry';
import { MAX_TRACE_EVENTS, createSeededRng, type ExecEvent } from '@/core';
import type { TraceWorkerRequest, TraceWorkerResponse } from './traceProtocol';

let activeRunId = 0;

function post(message: TraceWorkerResponse): void {
  self.postMessage(message);
}

self.onmessage = (event: MessageEvent<TraceWorkerRequest>) => {
  const req = event.data;

  if (req.type === 'cancel') {
    if (req.runId === activeRunId) {
      activeRunId = 0;
    }
    return;
  }

  const runId = req.runId;
  activeRunId = runId;

  const chunkSize = Math.max(50, Math.min(10_000, req.chunkSize ?? 2_000));
  const limit = Math.max(1, Math.min(MAX_TRACE_EVENTS, req.maxEvents ?? MAX_TRACE_EVENTS));

  try {
    let gen: Generator<ExecEvent, void, void>;
    if (req.type === 'start-dp') {
      const dpAlgo = getDpAlgorithm(req.algorithmId);
      if (!dpAlgo) {
        post({
          type: 'error',
          runId,
          message: `Unknown DP algorithm: ${req.algorithmId}`,
        });
        return;
      }
      gen = dpAlgo.run(req.dpInput);
    } else if (req.type === 'start-graph') {
      const graphAlgo = getGraphAlgorithm(req.algorithmId);
      if (!graphAlgo) {
        post({
          type: 'error',
          runId,
          message: `Unknown graph algorithm: ${req.algorithmId}`,
        });
        return;
      }
      gen = graphAlgo.run(req.graphInput);
    } else {
      const algo = getSortingAlgorithm(req.algorithmId);
      if (!algo) {
        post({
          type: 'error',
          runId,
          message: `Unknown algorithm: ${req.algorithmId}`,
        });
        return;
      }
      const rng = createSeededRng(req.seed);
      // Operate on a private copy of the input; never mutate caller data.
      gen = algo.run([...req.input], rng, req.options);
    }

    let chunk: ExecEvent[] = [];
    let totalEvents = 0;

    while (activeRunId === runId) {
      const step = gen.next();
      if (step.done) {
        if (chunk.length > 0) {
          post({ type: 'chunk', runId, events: chunk });
          chunk = [];
        }
        post({ type: 'complete', runId, totalEvents });
        return;
      }

      if (totalEvents >= limit) {
        if (chunk.length > 0) {
          post({ type: 'chunk', runId, events: chunk });
          chunk = [];
        }
        post({ type: 'truncated', runId, totalEvents, limit });
        return;
      }

      chunk.push(step.value);
      totalEvents += 1;

      if (chunk.length >= chunkSize) {
        post({ type: 'chunk', runId, events: chunk });
        // Discard chunk reference immediately so the worker never doubles heap usage.
        chunk = [];
      }
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unexpected trace generation error.';
    post({ type: 'error', runId, message });
  }
};
