import type { SortingRunOptions } from '../types';

function pickPivotIndex(arr: readonly number[], lo: number, hi: number, strategy: string): number {
  if (strategy === 'median-of-three' && hi - lo >= 2) {
    const mid = (lo + hi) >> 1;
    const a = arr[lo]!;
    const b = arr[mid]!;
    const c = arr[hi]!;
    if ((a <= b && b <= c) || (c <= b && b <= a)) return mid;
    if ((b <= a && a <= c) || (c <= a && a <= b)) return lo;
    return hi;
  }
  // For plain uninstrumented sort, 'random' uses deterministic middle fallback when no rng is passed.
  return strategy === 'random' ? (lo + hi) >> 1 : hi;
}

export function quickSortPlain(
  input: readonly number[],
  options?: SortingRunOptions,
): number[] {
  const arr = [...input];
  const n = arr.length;
  if (n <= 1) return arr;

  const strategy = options?.pivotStrategy ?? 'median-of-three';
  const stack: Array<[number, number]> = [[0, n - 1]];

  while (stack.length > 0) {
    const range = stack.pop();
    if (!range) continue;
    const [lo, hi] = range;
    if (lo >= hi) continue;

    const pIdx = pickPivotIndex(arr, lo, hi, strategy);
    if (pIdx !== hi) {
      const tmp = arr[pIdx]!;
      arr[pIdx] = arr[hi]!;
      arr[hi] = tmp;
    }

    const pivot = arr[hi]!;
    let i = lo - 1;
    for (let j = lo; j < hi; j++) {
      if (arr[j]! <= pivot) {
        i += 1;
        if (i !== j) {
          const tmp = arr[i]!;
          arr[i] = arr[j]!;
          arr[j] = tmp;
        }
      }
    }
    const pivotPos = i + 1;
    if (pivotPos !== hi) {
      const tmp = arr[pivotPos]!;
      arr[pivotPos] = arr[hi]!;
      arr[hi] = tmp;
    }

    if (pivotPos + 1 < hi) stack.push([pivotPos + 1, hi]);
    if (lo < pivotPos - 1) stack.push([lo, pivotPos - 1]);
  }

  return arr;
}
