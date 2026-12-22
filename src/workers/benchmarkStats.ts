export interface SpreadStats {
  readonly min: number;
  readonly p25: number;
  readonly median: number;
  readonly p75: number;
  readonly max: number;
  readonly iqr: number;
}

function percentile(sorted: readonly number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = (sorted.length - 1) * p;
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  const a = sorted[lo] ?? 0;
  const b = sorted[hi] ?? a;
  return a + (b - a) * (idx - lo);
}

export function computeSpreadStats(samples: readonly number[]): SpreadStats {
  if (samples.length === 0) {
    return { min: 0, p25: 0, median: 0, p75: 0, max: 0, iqr: 0 };
  }
  const sorted = [...samples].sort((a, b) => a - b);
  const min = sorted[0] ?? 0;
  const max = sorted[sorted.length - 1] ?? 0;
  const p25 = percentile(sorted, 0.25);
  const median = percentile(sorted, 0.5);
  const p75 = percentile(sorted, 0.75);
  return {
    min,
    p25,
    median,
    p75,
    max,
    iqr: p75 - p25,
  };
}

/**
 * Lightweight output checksum consumed by the benchmark harness so JS engines
 * cannot dead-code-eliminate the sort call.
 */
export function computeArrayChecksum(arr: readonly number[]): number {
  if (arr.length === 0) return 0;
  let hash = arr.length | 0;
  const stride = Math.max(1, arr.length >> 4);
  for (let i = 0; i < arr.length; i += stride) {
    const val = Math.trunc(arr[i] ?? 0);
    hash = (Math.imul(hash, 31) + val) | 0;
  }
  const last = Math.trunc(arr[arr.length - 1] ?? 0);
  return (Math.imul(hash, 31) + last) >>> 0;
}

export function formatDurationMs(ms: number): string {
  if (ms < 0.001) return `${(ms * 1_000_000).toFixed(0)} ns`;
  if (ms < 1) return `${(ms * 1_000).toFixed(1)} µs`;
  return `${ms.toFixed(2)} ms`;
}
