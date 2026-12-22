import { createSeededRng, randomInt } from '@/core';
import type { SortingPreset } from './types';

export function generateSortingInput(
  preset: SortingPreset,
  size: number,
  seed: number,
  customValues?: readonly number[],
): number[] {
  if (preset === 'custom') {
    return customValues ? [...customValues] : [];
  }

  const n = Math.max(0, Math.trunc(size));
  const rng = createSeededRng(seed);

  switch (preset) {
    case 'random': {
      const out: number[] = [];
      for (let i = 0; i < n; i++) {
        out.push(randomInt(rng, 4, 100));
      }
      return out;
    }

    case 'nearly-sorted': {
      const out: number[] = [];
      for (let i = 0; i < n; i++) {
        out.push(Math.round(((i + 1) / Math.max(1, n)) * 96) + 4);
      }
      const swaps = Math.max(1, Math.floor(n * 0.08));
      for (let s = 0; s < swaps && n >= 2; s++) {
        const i = randomInt(rng, 0, n - 2);
        const j = Math.min(n - 1, i + randomInt(rng, 1, 2));
        const a = out[i];
        const b = out[j];
        if (a !== undefined && b !== undefined) {
          out[i] = b;
          out[j] = a;
        }
      }
      return out;
    }

    case 'reversed': {
      const out: number[] = [];
      for (let i = 0; i < n; i++) {
        out.push(Math.round(((n - i) / Math.max(1, n)) * 96) + 4);
      }
      return out;
    }

    case 'many-duplicates': {
      const buckets = [12, 28, 46, 68, 86];
      const out: number[] = [];
      for (let i = 0; i < n; i++) {
        const value = buckets[randomInt(rng, 0, buckets.length - 1)] ?? 46;
        out.push(value);
      }
      return out;
    }
  }
}
