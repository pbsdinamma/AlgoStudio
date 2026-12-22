import { describe, expect, it } from 'vitest';
import {
  EngineController,
  createSeededRng,
  createWorld,
  parseSourceAnchors,
  snapshotWorld,
  worldEquals,
} from '@/core';
import { getDpAlgorithm, listDpAlgorithms } from '@/algorithms/registry';
import { knapsackBruteForce } from '@/algorithms/dp/knapsack-01/plain';
import { lcsBruteForce } from '@/algorithms/dp/lcs/plain';
import { lisBruteForce } from '@/algorithms/dp/lis/plain';
import {
  coinChangeMinBruteForce,
  coinChangeWaysBruteForce,
} from '@/algorithms/dp/coin-change/plain';
import { matrixChainBruteForce } from '@/algorithms/dp/matrix-chain/plain';
import type { DpInput } from '@/algorithms/dp/types';

function runDp(id: string, input: DpInput) {
  const algo = getDpAlgorithm(id);
  if (!algo) throw new Error(`Missing DP algo ${id}`);
  const engine = new EngineController(createWorld());
  const base = algo.createInitialWorld(input);
  engine.resetTrace(base, 'generating', 64);
  const events = Array.from(algo.run(input));
  engine.appendChunk(events);
  engine.setRecordingStatus('complete');
  engine.seek(events.length);
  return { algo, engine, events };
}

describe('DP registry, anchors, rewind, and 2,500-cell cap', () => {
  it('registers all 5 DP algorithms with unique anchors, valid emitted lines, and full rewind', () => {
    const all = listDpAlgorithms();
    expect(all.map((d) => d.meta.id)).toEqual([
      'knapsack-01',
      'lcs',
      'lis',
      'coin-change',
      'matrix-chain',
    ]);

    const samples: Record<string, DpInput> = {
      'knapsack-01': { weights: [2, 3, 4], values: [3, 4, 5], capacity: 5 },
      lcs: { textA: 'ABCB', textB: 'BDCAB' },
      lis: { sequence: [3, 1, 2, 1, 4] },
      'coin-change': { coins: [1, 3, 4], amount: 6, coinMode: 'min' },
      'matrix-chain': { dims: [10, 30, 5, 60] },
    };

    for (const algo of all) {
      const parsed = parseSourceAnchors(algo.source);
      expect(Object.keys(parsed.anchors).length).toBeGreaterThan(0);

      const { engine, events } = runDp(algo.meta.id, samples[algo.meta.id]!);
      for (const ev of events) {
        expect(
          Object.prototype.hasOwnProperty.call(parsed.anchors, ev.line),
          `${algo.meta.id} emitted unknown anchor "${ev.line}"`,
        ).toBe(true);
        const note = algo.meta.formatNote(ev.note);
        expect(note.length).toBeGreaterThan(0);
        expect(note).not.toBe(ev.note.key);
      }

      const base = snapshotWorld(engine.trace.baseWorld);
      engine.seek(0);
      expect(worldEquals(engine.world, base)).toBe(true);
    }
  });

  it('enforces the 2,500-cell hard cap across DP algorithms', () => {
    expect(
      getDpAlgorithm('knapsack-01')!.validate({
        weights: new Array(50).fill(1),
        values: new Array(50).fill(1),
        capacity: 50,
      }),
    ).toMatch(/2,500/);
    expect(
      getDpAlgorithm('lcs')!.validate({
        textA: 'A'.repeat(50),
        textB: 'B'.repeat(50),
      }),
    ).toMatch(/2,500/);
    expect(
      getDpAlgorithm('lis')!.validate({
        sequence: new Array(1300).fill(1),
      }),
    ).toMatch(/2,500/);
    expect(
      getDpAlgorithm('coin-change')!.validate({
        coins: new Array(50).fill(1),
        amount: 50,
      }),
    ).toMatch(/2,500/);
    expect(
      getDpAlgorithm('matrix-chain')!.validate({
        dims: new Array(52).fill(2),
      }),
    ).toMatch(/2,500/);
  });
});

describe('DP differential tests vs brute-force solvers (incl. empty & impossible)', () => {
  it('matches brute force on random small inputs across all 5 DP algorithms', () => {
    const rng = createSeededRng(2026);

    // 0/1 Knapsack
    for (let t = 0; t < 15; t++) {
      const n = Math.floor(rng() * 6);
      const weights = Array.from({ length: n }, () => 1 + Math.floor(rng() * 5));
      const values = Array.from({ length: n }, () => Math.floor(rng() * 10));
      const capacity = Math.floor(rng() * 10);
      const { events } = runDp('knapsack-01', { weights, values, capacity });
      expect(events.at(-1)?.note.args['best']).toBe(knapsackBruteForce(weights, values, capacity));
    }

    // LCS
    const alphabet = 'ABC';
    for (let t = 0; t < 15; t++) {
      const m = Math.floor(rng() * 7);
      const n = Math.floor(rng() * 7);
      const textA = Array.from({ length: m }, () => alphabet[Math.floor(rng() * 3)]!).join('');
      const textB = Array.from({ length: n }, () => alphabet[Math.floor(rng() * 3)]!).join('');
      const { events } = runDp('lcs', { textA, textB });
      const last = events.at(-1)!;
      expect(last.note.args['len']).toBe(lcsBruteForce(textA, textB));
      expect(String(last.note.args['seq']).length).toBe(lcsBruteForce(textA, textB));
    }

    // LIS
    for (let t = 0; t < 15; t++) {
      const n = Math.floor(rng() * 8);
      const sequence = Array.from({ length: n }, () => Math.floor(rng() * 12) - 4);
      const { events } = runDp('lis', { sequence });
      const last = events.at(-1)!;
      const expected = lisBruteForce(sequence);
      if (n === 0) {
        expect(last.note.key).toBe('empty');
      } else {
        expect(last.note.args['len']).toBe(expected);
      }
    }

    // Coin Change (min & ways)
    for (let t = 0; t < 12; t++) {
      const c = Math.floor(rng() * 4);
      const coins = Array.from({ length: c }, () => 1 + Math.floor(rng() * 5));
      const amount = Math.floor(rng() * 10);
      const minRun = runDp('coin-change', { coins, amount, coinMode: 'min' });
      const expectedMin = coinChangeMinBruteForce(coins, amount);
      if (expectedMin === null) {
        expect(minRun.events.at(-1)?.note.key).toBe('impossible');
      } else {
        expect(minRun.events.at(-1)?.note.args['best']).toBe(expectedMin);
      }

      const waysRun = runDp('coin-change', { coins, amount, coinMode: 'ways' });
      expect(waysRun.events.at(-1)?.note.args['ways']).toBe(coinChangeWaysBruteForce(coins, amount));
    }

    // Matrix Chain Multiplication
    for (let t = 0; t < 10; t++) {
      const matrices = 1 + Math.floor(rng() * 5);
      const dims = Array.from({ length: matrices + 1 }, () => 1 + Math.floor(rng() * 8));
      const { events } = runDp('matrix-chain', { dims });
      expect(events.at(-1)?.note.args['cost']).toBe(matrixChainBruteForce(dims));
    }
  });

  it('handles explicit impossible and empty edge cases', () => {
    // Impossible Coin Change (even coins summing to odd amount)
    const imp = runDp('coin-change', { coins: [2, 4], amount: 7, coinMode: 'min' });
    expect(imp.events.at(-1)?.note.key).toBe('impossible');
    const zeroWays = runDp('coin-change', { coins: [2, 4], amount: 7, coinMode: 'ways' });
    expect(zeroWays.events.at(-1)?.note.args['ways']).toBe(0);

    // Empty inputs
    expect(runDp('knapsack-01', { weights: [], values: [], capacity: 5 }).events.at(-1)?.note.args['best']).toBe(0);
    expect(runDp('lcs', { textA: '', textB: 'ABC' }).events.at(-1)?.note.args['len']).toBe(0);
    expect(runDp('lis', { sequence: [] }).events.at(-1)?.note.key).toBe('empty');
    expect(runDp('matrix-chain', { dims: [5, 10] }).events.at(-1)?.note.args['cost']).toBe(0);
  });
});
